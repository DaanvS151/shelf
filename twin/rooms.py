"""The two rooms, built and lit in Blender, for the 3D view in the app.

    python rooms.py SNAPSHOT.json TEXTURES WORK_DIR preview blue-room day
    python rooms.py SNAPSHOT.json TEXTURES WORK_DIR bake    blue-room [--fine]

The bookcases come from the library itself (every compartment where it was measured), the rooms
from the photos. Metres; x to the right, y into the wall, z up; the front of the bookcase is y = 0.
"""

import json
import math
import sys
from pathlib import Path

import bpy  # first: it brings bmesh and mathutils along
import bmesh  # isort: skip
import numpy as np
from mathutils import Matrix, Vector
from shapely.geometry import MultiPolygon, Polygon, box
from shapely.ops import unary_union

SNAPSHOT, TEXTURES, WORK = Path(sys.argv[1]), Path(sys.argv[2]), Path(sys.argv[3])
TASK, SCENE = sys.argv[4], sys.argv[5]
WORK.mkdir(parents=True, exist_ok=True)
DATA = json.loads(SNAPSHOT.read_text())
UNIT = next(u for u in DATA["units"] if u["label"] == {"blue-room": "A", "loft": "B"}[SCENE])
MM = 0.001
W, H, D = UNIT["width"] * MM, UNIT["height"] * MM, UNIT.get("depth", 280) * MM

LID = 0.185  # height of the sloping board, measured upright

# How large one repeat of a texture is, in metres. None: the object has its own 0..1 mapping.
TILE = {
    "paint-black": 0.7, "pine": 0.9, "beam": 1.1, "board-dark": 0.8, "window-wood": 0.5,
    "wall-blue": 1.3, "wall-teal": 1.3, "plaster": 1.3, "ceiling": 1.3, "floor": 0.8,
    "kitchen": 0.6, "linen": 0.3,
}  # fmt: skip
PLAIN = {  # colour (linear), roughness, metallic
    "gold": ((0.75, 0.50, 0.20), 0.3, 1.0), "silver": ((0.38, 0.39, 0.41), 0.36, 0.7),
    "tub": ((0.62, 0.66, 0.68), 0.3, 0.0), "white": ((0.78, 0.76, 0.72), 0.5, 0.0),
    "iron": ((0.03, 0.03, 0.035), 0.5, 0.3), "brass": ((0.62, 0.42, 0.18), 0.35, 1.0),
    "chess-dark": ((0.018, 0.014, 0.012), 0.3, 0.0), "chess-light": ((0.46, 0.22, 0.09), 0.35, 0.0),
    "terracotta": ((0.55, 0.50, 0.44), 0.9, 0.0), "petals": ((0.42, 0.015, 0.02), 0.7, 0.0),
    "stone": ((0.15, 0.10, 0.07), 0.8, 0.0), "table-dark": ((0.035, 0.018, 0.012), 0.35, 0.0),
    "toy-red": ((0.6, 0.06, 0.05), 0.4, 0.0), "toy-blue": ((0.05, 0.16, 0.5), 0.4, 0.0),
    "toy-green": ((0.12, 0.45, 0.10), 0.4, 0.0), "toy-yellow": ((0.75, 0.5, 0.05), 0.4, 0.0),
    "tin": ((0.35, 0.10, 0.12), 0.35, 0.3),
}  # fmt: skip

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
materials: dict[str, bpy.types.Material] = {}
parts: list[bpy.types.Object] = []  # everything that goes to the app
rng = np.random.default_rng(4)
standing_before = False  # while furniture in front of the bookcase is being made


# ------------------------------------------------------------------------------ materials


def material(name: str) -> bpy.types.Material:
    """``name`` may end in "@front": the same surface, on something that stands before the
    bookcase and steps aside when you come close."""
    if name in materials:
        return materials[name]
    m = bpy.data.materials.new(name)
    materials[name] = m
    name = name.partition("@")[0]
    m.use_nodes = True
    shader = m.node_tree.nodes["Principled BSDF"]
    if name in PLAIN:
        colour, rough, metal = PLAIN[name]
        shader.inputs["Base Color"].default_value = (*colour, 1)
        shader.inputs["Roughness"].default_value = rough
        shader.inputs["Metallic"].default_value = metal
    else:
        image = m.node_tree.nodes.new("ShaderNodeTexImage")
        image.image = bpy.data.images.load(str(TEXTURES / f"{name}.webp"))
        uv = m.node_tree.nodes.new("ShaderNodeUVMap")
        uv.uv_map = "tile"
        m.node_tree.links.new(uv.outputs[0], image.inputs[0])
        if name == "garden":  # it shines by itself
            m.node_tree.links.new(image.outputs[0], shader.inputs["Emission Color"])
            shader.inputs["Base Color"].default_value = (0, 0, 0, 1)
            return m
        m.node_tree.links.new(image.outputs[0], shader.inputs["Base Color"])
        shader.inputs["Roughness"].default_value = 0.4 if name in ("paint-black", "floor") else 0.7
    return m


def glow(name: str, colour, strength: float) -> bpy.types.Material:
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    m.node_tree.nodes.clear()
    e = m.node_tree.nodes.new("ShaderNodeEmission")
    o = m.node_tree.nodes.new("ShaderNodeOutputMaterial")
    e.inputs[0].default_value = (*colour, 1)
    e.inputs[1].default_value = strength
    m.node_tree.links.new(e.outputs[0], o.inputs[0])
    materials[name] = m
    return m


# ------------------------------------------------------------------------------- geometry


def finish(ob: bpy.types.Object, mat: str, group: str, grain=None, smooth=False, keep_uv=False):
    """Material, texture coordinates in real size with the grain along ``grain``, and a group:
    'case' and 'room' each get their own light map."""
    ob.data.materials.clear()
    ob.data.materials.append(material(mat + "@front" if standing_before else mat))
    ob["group"] = group
    ob["mat"] = mat
    mesh = ob.data
    if not keep_uv:
        layer = mesh.uv_layers.new(name="tile") if "tile" not in mesh.uv_layers else mesh.uv_layers["tile"]
        size = TILE.get(mat, 1.0)
        g = Vector(grain or (1, 0, 0)).normalized()
        shift = rng.uniform(0, 1, 2) if mat in ("pine", "beam", "paint-black", "window-wood") else (0, 0)
        world = ob.matrix_world
        for face in mesh.polygons:
            n = (world.to_3x3() @ face.normal).normalized()
            along = g - n * g.dot(n)
            if along.length < 0.35:  # looking at the end of a board
                along = Vector((0, 0, 1)) - n * n.z if abs(n.z) < 0.9 else Vector((1, 0, 0))
            along.normalize()
            across = n.cross(along)
            for i in face.loop_indices:
                p = world @ mesh.vertices[mesh.loops[i].vertex_index].co
                layer.data[i].uv = (p.dot(along) / size + shift[0], p.dot(across) / size + shift[1])
    for face in mesh.polygons:
        face.use_smooth = smooth
    parts.append(ob)
    return ob


def new_object(name: str, bm: bmesh.types.BMesh) -> bpy.types.Object:
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    ob = bpy.data.objects.new(name, mesh)
    scene.collection.objects.link(ob)
    return ob


def block(x0, x1, y0, y1, z0, z1, mat, group="room", bevel=0.0, grain=None, turn=0.0):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1)
    c = Vector(((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2))
    bmesh.ops.scale(bm, vec=(x1 - x0, y1 - y0, z1 - z0), verts=bm.verts)
    if bevel:
        bmesh.ops.bevel(bm, geom=bm.edges[:], offset=bevel, segments=2, affect="EDGES", profile=0.6)
    if turn:
        bmesh.ops.rotate(bm, cent=(0, 0, 0), matrix=Matrix.Rotation(turn, 3, "Z"), verts=bm.verts)
    bmesh.ops.translate(bm, vec=c, verts=bm.verts)
    return finish(new_object(mat, bm), mat, group, grain)


def sheet(corners, mat, group="room", grain=None, uv=False, cuts=1):
    """A flat piece from four corners, seen from the side where they run anticlockwise."""
    a, b, c, d = (Vector(p) for p in corners)
    bm = bmesh.new()
    layer = bm.loops.layers.uv.new("tile")
    grid = [[bm.verts.new(a.lerp(b, i / cuts).lerp(d.lerp(c, i / cuts), j / cuts)) for i in range(cuts + 1)] for j in range(cuts + 1)]
    for j in range(cuts):
        for i in range(cuts):
            f = bm.faces.new((grid[j][i], grid[j][i + 1], grid[j + 1][i + 1], grid[j + 1][i]))
            for loop, (u, v) in zip(f.loops, ((i, j), (i + 1, j), (i + 1, j + 1), (i, j + 1)), strict=True):
                loop[layer].uv = (u / cuts, v / cuts)
    return finish(new_object(mat, bm), mat, group, grain, keep_uv=uv)


def board(shape: Polygon, mat, y0, y1, group, grain, bevel=0.0022):
    """A piece of wood cut to ``shape`` (x, z), with softened edges at the front."""
    for piece in shape.geoms if isinstance(shape, MultiPolygon) else [shape]:
        if piece.is_empty or piece.area < 2e-4:
            continue
        curve = bpy.data.curves.new("board", "CURVE")
        curve.dimensions = "2D"
        curve.fill_mode = "BOTH"
        for ring in [piece.exterior, *piece.interiors]:
            points = list(ring.coords)[:-1]
            spline = curve.splines.new("POLY")
            spline.points.add(len(points) - 1)
            for p, (x, z) in zip(spline.points, points, strict=True):
                p.co = (x, z, 0, 1)
            spline.use_cyclic_u = True
        curve.offset = -bevel
        curve.bevel_depth = bevel
        curve.bevel_resolution = 1
        curve.extrude = (y1 - y0) / 2 - bevel
        flat = bpy.data.objects.new("board", curve)
        scene.collection.objects.link(flat)
        mesh = bpy.data.meshes.new_from_object(flat)
        bpy.data.objects.remove(flat)
        # the curve lies in x, y; stand it up: y becomes height, its thickness the depth
        mesh.transform(Matrix(((1, 0, 0, 0), (0, 0, -1, (y0 + y1) / 2), (0, 1, 0, 0), (0, 0, 0, 1))))
        mesh.update()
        ob = bpy.data.objects.new(mat, mesh)
        scene.collection.objects.link(ob)
        finish(ob, mat, group, grain)


def rod(a, b, radius, mat, group="room", sides=10):
    a, b = Vector(a), Vector(b)
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=sides, radius1=radius, radius2=radius, depth=(b - a).length)
    turn = Vector((0, 0, 1)).rotation_difference(b - a).to_matrix()
    bmesh.ops.rotate(bm, cent=(0, 0, 0), matrix=turn, verts=bm.verts)
    bmesh.ops.translate(bm, vec=(a + b) / 2, verts=bm.verts)
    return finish(new_object(mat, bm), mat, group, b - a, smooth=True)


def lathe(profile, at, mat, group="room", sides=28, turn=0.0):
    """Something turned: (radius, height) pairs from the bottom up."""
    bm = bmesh.new()
    rings = [
        [bm.verts.new((r * math.cos(t), r * math.sin(t), z)) for t in np.linspace(0, 2 * math.pi, sides, endpoint=False) + turn]
        for r, z in profile
    ]
    for low, high in zip(rings, rings[1:], strict=False):
        for i in range(sides):
            j = (i + 1) % sides
            bm.faces.new((low[i], low[j], high[j], high[i]))
    bm.faces.new(rings[-1])
    bm.faces.new(rings[0][::-1])
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
    bmesh.ops.translate(bm, vec=at, verts=bm.verts)
    return finish(new_object(mat, bm), mat, group, smooth=True)


def ball(at, radius, mat, group="room", fine=3, squash=1.0):
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=fine, radius=radius)
    bmesh.ops.scale(bm, vec=(1, 1, squash), verts=bm.verts)
    bmesh.ops.translate(bm, vec=at, verts=bm.verts)
    return finish(new_object(mat, bm), mat, group, smooth=True)


def curtain(x, y0, y1, z0, z1, folds, depth, mat="linen"):
    """Cloth in soft folds, hanging along y."""
    n, m = folds * 14, 16
    bm = bmesh.new()
    rows = []
    for j in range(m + 1):
        t = j / m  # from the rail down
        row = []
        for i in range(n + 1):
            s = i / n
            wave = math.sin(s * folds * 2 * math.pi + 0.5 * math.sin(s * 9 + t * 1.2))
            sway = 0.5 * math.sin(s * folds * math.pi * 0.9 + 1.3) * t
            row.append(bm.verts.new((x + depth * (0.55 + 0.45 * t) * wave + depth * 0.5 * sway, y0 + (y1 - y0) * s, z1 + (z0 - z1) * t)))
        rows.append(row)
    for a, b in zip(rows, rows[1:], strict=False):
        for i in range(n):
            bm.faces.new((a[i], a[i + 1], b[i + 1], b[i]))
    return finish(new_object(mat, bm), mat, "room", (0, 0, 1), smooth=True)


# ------------------------------------------------------------------------------ the bookcase


def up(points) -> list[tuple[float, float]]:
    """Millimetres from the top left -> metres from the floor."""
    return [(x * MM, H - y * MM) for x, y in points]


def carcass():
    outline = Polygon(up(UNIT["outline"]))
    holes = [Polygon(up(c["polygon"])) for c in UNIT["compartments"]]
    frame = outline.difference(unary_union(holes))
    k = W / {"A": 2518, "B": 2122}[UNIT["label"]]  # the strips below were read off the survey
    if SCENE == "blue-room":
        paint, back = "paint-black", "paint-black"
        strips = [(-5, 23), (814, 853), (1655, 1690), (2496, 2530)]
        slope = None
    else:
        paint, back = "pine", "board-dark"
        strips = [(-5, 72), (1038, 1082), (2050, 2130)]
        # a wide board lies along the slope, on top of what was measured
        edge = up(UNIT["outline"][1:4])
        steep = (edge[0][1] - edge[2][1]) / (edge[2][0] - edge[0][0])
        a, b = edge[0][1] + steep * (edge[0][0] + 0.004), edge[0][1] - steep * (W + 0.004 - edge[0][0])
        slope = Polygon([(-0.004, a - 0.012), (W + 0.004, b - 0.012), (W + 0.004, b + LID), (-0.004, a + LID)])
    posts = unary_union([box(a * k * MM, -1, b * k * MM, H + 1) for a, b in strips])
    if slope is not None:
        lid = slope.difference(unary_union(holes)).difference(posts.intersection(box(-1, -1, 3, b + LID)))
        board(lid, paint, -0.004, D, "case", (1, 0, -steep))
        frame = frame.difference(lid)
    board(frame.intersection(posts), paint, -0.002, D, "case", (0, 0, 1))
    board(frame.difference(posts), paint, 0.001, D, "case", (1, 0, 0))
    skin = outline.buffer(-0.001)
    bm = bmesh.new()
    face = bm.faces.new([bm.verts.new((x, D - 0.006, z)) for x, z in list(skin.exterior.coords)[:-1]])
    if face.calc_area() and (face.normal_update() or face.normal.y > 0):
        face.normal_flip()
    finish(new_object(back, bm), back, "case", (1, 0, 0))
    if SCENE == "loft":  # above the fourth board the back is plastered grey
        top = Polygon(up([(72 * k, 74 * k), (1038 * k, 803 * k), (1038 * k, 1583 * k), (72 * k, 1583 * k)]))
        bm = bmesh.new()
        f = bm.faces.new([bm.verts.new((x, D - 0.008, z)) for x, z in list(top.exterior.coords)[:-1]])
        if f.normal_update() or f.normal.y > 0:
            f.normal_flip()
        finish(new_object("plaster", bm), "plaster", "case", (1, 0, 0))


def books(objects: list):
    """The books as plain blocks: in the bake they shade the bookcase; the app draws the real ones."""
    shelves = {c["id"]: np.array(c["polygon"]) for c in UNIT["compartments"]}
    for item in DATA["items"]:
        if item["shelf"] not in shelves or item["kind"] != "book" or not item.get("box"):
            continue
        low, high = shelves[item["shelf"]].min(axis=0), shelves[item["shelf"]].max(axis=0)
        x0, y0 = np.maximum(item["box"][:2], low) * MM
        x1, y1 = np.minimum(item["box"][2:], high) * MM
        if x1 - x0 < 0.003 or y1 - y0 < 0.003:
            continue
        bm = bmesh.new()
        bmesh.ops.create_cube(bm, size=1)
        tall = max(x1 - x0, y1 - y0)
        deep = min(D - 0.045, max(0.1, tall * 0.66))
        bmesh.ops.scale(bm, vec=(max(0.004, x1 - x0), deep, max(0.004, y1 - y0)), verts=bm.verts)
        bmesh.ops.translate(bm, vec=((x0 + x1) / 2, 0.03 + deep / 2, H - (y0 + y1) / 2), verts=bm.verts)
        ob = new_object("book", bm)
        colour = item.get("colour", "#777777")
        rgb = [((int(colour[i : i + 2], 16) / 255) ** 2.2) for i in (1, 3, 5)]
        key = "book" + "".join(f"{round(c * 6)}" for c in rgb)
        if key not in materials:
            m = bpy.data.materials.new(key)
            m.use_nodes = True
            m.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = (*rgb, 1)
            m.node_tree.nodes["Principled BSDF"].inputs["Roughness"].default_value = 0.6
            materials[key] = m
        ob.data.materials.append(materials[key])
        objects.append(ob)


# ----------------------------------------------------------------------------- the blue room


def blue_room():
    left, right, front, ceiling = -0.62, 3.32, -4.7, 2.72
    back = D + 0.006
    # the shell, seen from inside
    sheet([(left, front, 0), (right, front, 0), (right, 2.9, 0), (left, 2.9, 0)], "floor")
    sheet([(left, 2.9, ceiling), (right, 2.9, ceiling), (right, front, ceiling), (left, front, ceiling)], "ceiling")
    door0, door1, door_top = 2.56, 3.32, 2.2
    sheet([(left, back, 0), (door0, back, 0), (door0, back, ceiling), (left, back, ceiling)], "wall-blue")
    sheet([(door0, back, door_top), (right, back, door_top), (right, back, ceiling), (door0, back, ceiling)], "wall-blue")
    sheet([(right, front, 0), (right, 2.9, 0), (right, 2.9, ceiling), (right, front, ceiling)][::-1], "wall-teal")
    sheet([(right, front, 0), (left, front, 0), (left, front, ceiling), (right, front, ceiling)], "wall-blue")
    # the end of the wall beside the passage, and the kitchen behind it
    block(door0 - 0.0, door0 + 0.012, back, back + 0.14, 0, door_top, "wall-blue")
    sheet([(door0 + 0.012, back + 0.14, 0), (door0 + 0.012, 2.9, 0), (door0 + 0.012, 2.9, ceiling), (door0 + 0.012, back + 0.14, ceiling)], "kitchen")
    sheet([(door0, 2.9, 0), (right, 2.9, 0), (right, 2.9, ceiling), (door0, 2.9, ceiling)], "kitchen")
    # left wall round the window
    wy0, wy1, wz0, wz1 = -2.35, -1.0, 0.86, 2.12
    for y0, y1, z0, z1 in ((front, wy0, 0, ceiling), (wy1, back, 0, ceiling), (wy0, wy1, 0, wz0), (wy0, wy1, wz1, ceiling)):
        sheet([(left, y1, z0), (left, y0, z0), (left, y0, z1), (left, y1, z1)][::-1], "wall-blue")
    deep = left - 0.16
    for a, b in (((deep, wy0, wz0), (left, wy1, wz0)), ((deep, wy0, wz1 - 0.001), (left, wy1, wz1))):
        block(a[0], b[0], a[1], b[1], a[2] - 0.03, a[2] + 0.001, "wall-blue")
    for y in (wy0, wy1):
        block(deep, left, y - 0.02, y + 0.001, wz0, wz1, "wall-blue")
    w = 0.062
    x0, x1 = left - 0.12, left - 0.065
    block(x0, x1, wy0, wy1, wz0, wz0 + w, "window-wood", bevel=0.004, grain=(0, 1, 0))
    block(x0, x1, wy0, wy1, wz1 - w, wz1, "window-wood", bevel=0.004, grain=(0, 1, 0))
    for y in (wy0, (wy0 + wy1) / 2 - w / 2, wy1 - w):
        block(x0, x1, y, y + w, wz0, wz1, "window-wood", bevel=0.004, grain=(0, 0, 1))
    # the security trellis
    step = 0.17
    n = int((wy1 - wy0) / step) + 1
    for i in range(-8, n + 1):
        for s in (1, -1):
            y = wy0 + i * step if s > 0 else wy1 - i * step
            a, b = (left - 0.03, y, wz0), (left - 0.03, y + s * (wz1 - wz0) * 0.72, wz1)
            t0 = max(0.0, (wy0 - y) / (s * (wz1 - wz0) * 0.72) if s > 0 else (y - wy1) / ((wz1 - wz0) * 0.72))
            t1 = min(1.0, (wy1 - y) / ((wz1 - wz0) * 0.72) if s > 0 else (y - wy0) / ((wz1 - wz0) * 0.72))
            if t1 - t0 > 0.05:
                rod(Vector(a).lerp(Vector(b), t0), Vector(a).lerp(Vector(b), t1), 0.0038, "iron", sides=6)
    outside = sheet([(left - 1.5, -5.2, -0.8), (left - 1.5, 1.6, -0.8), (left - 1.5, 1.6, 3.6), (left - 1.5, -5.2, 3.6)], "garden", "outside", uv=True)
    for ray in ("diffuse", "shadow", "transmission", "volume_scatter"):
        setattr(outside, f"visible_{ray}", False)
    # curtains and their rail
    rail = left + 0.13
    rod((rail, -2.95, 2.36), (rail, -0.42, 2.36), 0.016, "window-wood")
    for y in (-2.95, -0.42):
        ball((rail, y, 2.36), 0.027, "window-wood")
    curtain(rail, -0.95, -0.5, 0.03, 2.35, 5, 0.055)
    curtain(rail, -2.9, -2.45, 0.03, 2.35, 5, 0.055)
    # skirting
    block(left, door0, back - 0.012, back, 0, 0.07, "wall-blue", bevel=0.002)
    # the exercise ball on its tub of balls
    global standing_before
    standing_before = True
    tx, ty = -0.25, -0.34
    block(tx - 0.27, tx + 0.27, ty - 0.2, ty + 0.2, 0.004, 0.30, "tub", bevel=0.025)
    toys = ["toy-red", "toy-blue", "toy-green", "toy-yellow"]
    for i in range(14):
        a = i / 13
        ball((tx - 0.23 + 0.46 * a, ty - 0.17, 0.07 + 0.075 * (i % 3)), 0.036, toys[i % 4], fine=2)
    ball((tx, ty, 0.29 + 0.325), 0.325, "silver", fine=4)
    standing_before = False
    # the clock and the light switch on the right wall
    cx, cy, cz, cw, ch = right, -1.05, 1.78, 0.62, 0.93
    block(cx - 0.065, cx, cy - cw / 2, cy + cw / 2, cz - ch / 2, cz + ch / 2, "white", bevel=0.004)
    f = cx - 0.0665
    sheet([(f, cy + cw / 2, cz - ch / 2), (f, cy - cw / 2, cz - ch / 2), (f, cy - cw / 2, cz + ch / 2), (f, cy + cw / 2, cz + ch / 2)], "clock", uv=True)
    block(right - 0.011, right, -0.42, -0.34, 1.12, 1.24, "white", bevel=0.003)
    block(right - 0.017, right - 0.01, -0.39, -0.37, 1.165, 1.195, "white", bevel=0.002)
    # the wire lamp
    lx, ly, lz = 1.12, -1.75, 2.16
    rod((lx, ly, ceiling), (lx, ly, lz + 0.17), 0.003, "iron", sides=6)
    lathe([(0.045, 0), (0.05, 0.004), (0.05, 0.02), (0.012, 0.03)], (lx, ly, ceiling - 0.03), "gold")
    levels = [(0.03, 0.17), (0.19, 0.06), (0.235, -0.06), (0.10, -0.17)]
    rings = [[Vector((lx + r * math.cos(i * math.pi / 3 + k * math.pi / 6), ly + r * math.sin(i * math.pi / 3 + k * math.pi / 6), lz + z)) for i in range(6)] for k, (r, z) in enumerate(levels)]
    for k, ring in enumerate(rings):
        for i in range(6):
            rod(ring[i], ring[(i + 1) % 6], 0.0032, "gold", sides=6)
            if k:
                rod(ring[i], rings[k - 1][i], 0.0032, "gold", sides=6)
                rod(ring[i], rings[k - 1][(i + 1) % 6], 0.0032, "gold", sides=6)
    lathe([(0.017, 0.10), (0.019, 0.13), (0.013, 0.17)], (lx, ly, lz), "gold", sides=14)
    things_on_shelves()
    return {
        "eye": (W / 2, -3.7, 1.32), "look": (W / 2, 0, 1.18), "lamps": [[lx, lz - 0.005, -ly, 0.036]],
        "window": [left - 0.2, wy0, wy1, wz0, wz1],
    }  # fmt: skip


# ----------------------------------------------------------------------------------- the loft


def loft():
    (x0, y0), (x1, y1) = UNIT["outline"][1], UNIT["outline"][3]
    slope = (y1 - y0) / (x1 - x0)
    front, right = -4.4, W + 0.03
    back = D + 0.006
    left = -0.012
    over = H - (y0 - x0 * slope) * MM + LID + 0.012  # height at the left wall

    def under(x):  # the underside of the ceiling boards
        return over - (x - left) * slope

    sheet([(left, front, 0), (right, front, 0), (right, back, 0), (left, back, 0)], "pine", grain=(0, 1, 0))
    sheet([(left, front, 0), (left, back, 0), (left, back, over), (left, front, over)], "plaster")
    sheet([(right, back, 0), (right, front, 0), (right, front, under(right)), (right, back, under(right))], "plaster")
    sheet([(left, back, over), (right, back, under(right)), (right, front, under(right)), (left, front, over)], "ceiling", cuts=2)
    bm = bmesh.new()
    wall = [(left, back, 0), (right, back, 0), (right, back, under(right)), (left, back, over)]
    bm.faces.new([bm.verts.new(p) for p in wall])
    finish(new_object("plaster", bm), "plaster", "room")
    bm = bmesh.new()
    bm.faces.new([bm.verts.new((x, front, z)) for x, _, z in wall][::-1])
    finish(new_object("plaster", bm), "plaster", "room")
    # rafters run down the slope, thick and orange-brown, with joints in the panels between them
    along = Vector((1, 0, -slope)).normalized()
    normal = Vector((-along.z, 0, along.x))
    a, b = Vector((left, 0, over)), Vector((right, 0, under(right)))
    global standing_before
    for y0, y1, drop in ((-0.62, -0.48, 0.13), (-1.85, -1.71, 0.13), (-3.08, -2.94, 0.13), (-4.31, -4.17, 0.13)):
        standing_before = y0 > -2
        bm = bmesh.new()
        corners = []
        for end in (a - along * 0.02, b + along * 0.1):
            for y in (y0, y1):
                for d in (0.0, -drop):
                    corners.append(bm.verts.new(end + normal * d + Vector((0, y, 0))))
        bmesh.ops.convex_hull(bm, input=corners)
        bmesh.ops.dissolve_limit(bm, angle_limit=0.02, verts=bm.verts, edges=bm.edges)
        bmesh.ops.bevel(bm, geom=bm.edges[:], offset=0.006, segments=2, affect="EDGES", profile=0.6)
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        finish(new_object("beam", bm), "beam", "room", along)
    standing_before = False
    for t in (0.36, 0.78):
        p = a.lerp(b, t) + normal * -0.002
        rod(p + Vector((0, front, 0)), p + Vector((0, back, 0)), 0.004, "plaster", sides=6)
    # the wall lamp: a frosted bowl on a brass bracket
    lx, ly, lz = left, -0.95, 2.22
    lathe([(0.02, 0), (0.055, 0.006), (0.055, 0.02), (0.02, 0.028)], (lx + 0.02, ly, lz - 0.014), "brass")
    block(lx, lx + 0.018, ly - 0.05, ly + 0.05, lz - 0.09, lz + 0.09, "brass", bevel=0.006)
    # a framed print beside it
    py, pz, pw, ph = -1.15, 1.45, 0.62, 0.84
    f = left + 0.022
    for y0, y1, z0, z1 in ((py - pw / 2 - 0.05, py + pw / 2 + 0.05, pz - ph / 2 - 0.05, pz - ph / 2), (py - pw / 2 - 0.05, py + pw / 2 + 0.05, pz + ph / 2, pz + ph / 2 + 0.05), (py - pw / 2 - 0.05, py - pw / 2, pz - ph / 2, pz + ph / 2), (py + pw / 2, py + pw / 2 + 0.05, pz - ph / 2, pz + ph / 2)):
        block(left, left + 0.034, y0, y1, z0, z1, "table-dark", bevel=0.004)
    sheet([(f, py - pw / 2, pz - ph / 2), (f, py + pw / 2, pz - ph / 2), (f, py + pw / 2, pz + ph / 2), (f, py - pw / 2, pz + ph / 2)], "painting", uv=True)
    # the rug
    r0, r1, s0, s1 = 0.12, right - 0.12, -3.2, -0.42
    block(r0, r1, s0, s1, 0.001, 0.009, "linen", bevel=0.002)
    sheet([(r0, s0, 0.0095), (r1, s0, 0.0095), (r1, s1, 0.0095), (r0, s1, 0.0095)], "rug", uv=True)
    # the chess table
    standing_before = True
    size, tall = 0.60, 0.62
    tx, ty, turn = 0.40, -1.02, math.radians(-9)
    top = block(tx - size / 2, tx + size / 2, ty - size / 2, ty + size / 2, tall - 0.028, tall, "table-dark", bevel=0.004, turn=turn)
    spin = Matrix.Translation((tx, ty, 0)) @ Matrix.Rotation(turn, 4, "Z")
    h = size / 2 - 0.004
    sheet([spin @ Vector((sx * h, sy * h, tall + 0.0006)) for sx, sy in ((-1, -1), (1, -1), (1, 1), (-1, 1))], "chessboard", uv=True)
    for sx in (-1, 1):
        for sy in (-1, 1):
            p = spin @ Vector((sx * (h - 0.045), sy * (h - 0.045), 0))
            lathe([(0.016, 0.0), (0.028, tall - 0.12), (0.036, tall - 0.10), (0.036, tall - 0.028)], p, "table-dark", sides=4, turn=turn + math.pi / 4)
    for sx, sy, dx, dy in ((0, -1, 1, 0), (0, 1, 1, 0), (-1, 0, 0, 1), (1, 0, 0, 1)):
        c = spin @ Vector((sx * (h - 0.04), sy * (h - 0.04), 0))
        lx2, ly2 = (h - 0.07 if dx else 0.009), (h - 0.07 if dy else 0.009)
        block(c.x - lx2, c.x + lx2, c.y - ly2, c.y + ly2, tall - 0.105, tall - 0.028, "table-dark", turn=turn)
    del top
    standing_before = False
    things_on_shelves()
    return {
        "eye": (W / 2 + 0.05, -3.55, 1.5), "look": (W / 2, 0, 1.52),
        "lamps": [[lx + 0.115, lz, -ly, 0.0]], "window": None,
    }  # fmt: skip


# ----------------------------------------------------------------------- things among the books

PAWN = [(0.0125, 0), (0.0125, 0.004), (0.0095, 0.007), (0.0055, 0.014), (0.0045, 0.024), (0.0085, 0.027), (0.0055, 0.029), (0.0085, 0.035), (0.0075, 0.041), (0.003, 0.0445)]
TALL = [(0.0165, 0), (0.0165, 0.006), (0.0115, 0.010), (0.0065, 0.022), (0.0055, 0.046), (0.0115, 0.050), (0.0065, 0.053), (0.0095, 0.066), (0.0115, 0.070), (0.006, 0.073), (0.004, 0.080)]
ROOK = [(0.0155, 0), (0.0155, 0.006), (0.0105, 0.010), (0.0085, 0.030), (0.0115, 0.034), (0.0115, 0.046), (0.007, 0.046), (0.007, 0.042)]


def things_on_shelves():
    """Ornaments from the scan, modelled by hand where they are worth it."""
    names = {c["id"]: c for c in UNIT["compartments"]}
    for item in DATA["items"]:
        shelf = names.get(item["shelf"])
        if shelf is None or item["kind"] != "prop" or not item.get("box"):
            continue
        x0, y0, x1, y1 = (v * MM for v in item["box"])
        x, wide, tall, z = (x0 + x1) / 2, x1 - x0, y1 - y0, H - y1
        what = item.get("label", "").lower()
        if "plant pot" in what:
            r = wide * 0.36
            lathe([(r * 0.62, 0), (r * 0.9, tall * 0.22), (r * 1.0, tall * 0.45), (r * 0.98, tall * 0.68), (r * 1.04, tall * 0.72), (r * 0.9, tall * 0.72), (r * 0.86, tall * 0.6)], (x, 0.12, z), "terracotta")
            for i in range(26):
                a, q = i * 2.4, r * 0.8 * math.sqrt((i + 0.5) / 26)
                ball((x + q * math.cos(a), 0.12 + q * math.sin(a), z + tall * (0.80 + 0.07 * math.cos(q / r * 2.4))), r * 0.23, "petals", fine=1, squash=0.7)
        elif "spherical tin" in what:
            ball((x, 0.10, z + tall / 2), tall / 2, "tin", fine=4)
        elif "air freshener" in what:
            block(x - 0.042, x + 0.042, 0.06, 0.14, z, z + tall, "white", bevel=0.018)
        elif "buddha" in what or "owl" in what:
            r = wide * 0.42
            lathe([(r, 0), (r * 1.05, tall * 0.12), (r * 0.8, tall * 0.34), (r * 0.68, tall * 0.56), (r * 0.42, tall * 0.66), (r * 0.46, tall * 0.80), (r * 0.34, tall * 0.93), (r * 0.12, tall)], (x, 0.10, z), "stone")
        elif "green metal tin" in what:
            block(x0, x1, 0.05, 0.09, z, z + tall, "toy-green", bevel=0.006)
    if SCENE == "loft":
        by_label = {c["label"]: c for c in UNIT["compartments"]}
        back_row = [ROOK, TALL, TALL, TALL, TALL, TALL, TALL, ROOK]
        for label, mat, count in (("B-1-6", "chess-dark", 16), ("B-1-7", "chess-light", 15)):
            points = up(by_label[label]["polygon"])
            floor = min(p[1] for p in points)
            left = min(p[0] for p in points)
            for i in range(count):
                piece = back_row[(i // 2) % 8] if i % 2 else PAWN
                lathe(piece, (left + 0.03 + i * 0.0275 + rng.uniform(-0.004, 0.004), 0.017 + rng.uniform(-0.004, 0.004), floor + 0.0005), mat, sides=14)


# ---------------------------------------------------------------------------------- the light


def lamp(kind, name, at, energy, colour, size=0.1, aim=None, size_y=None):
    data = bpy.data.lights.new(name, kind)
    data.energy = energy
    data.color = colour
    if kind == "AREA":
        data.shape = "RECTANGLE"
        data.size, data.size_y = size, size_y or size
    elif kind == "SUN":
        data.angle = size
    else:
        data.shadow_soft_size = size
    ob = bpy.data.objects.new(name, data)
    ob.location = at
    if aim is not None:
        ob.rotation_euler = (Vector(aim) - Vector(at)).to_track_quat("-Z", "Y").to_euler()
    scene.collection.objects.link(ob)
    return ob


def world(colour, strength):
    w = bpy.data.worlds.new("sky")
    w.use_nodes = True
    w.node_tree.nodes["Background"].inputs[0].default_value = (*colour, 1)
    w.node_tree.nodes["Background"].inputs[1].default_value = strength
    scene.world = w


def light(time: str, info: dict):
    for ob in [o for o in scene.objects if o.type == "LIGHT" or o.get("shine")]:
        bpy.data.objects.remove(ob)
    day = time == "day"
    if "garden" in materials:
        shader = materials["garden"].node_tree.nodes["Principled BSDF"]
        shader.inputs["Emission Strength"].default_value = 5.0 if day else 0.12
    if SCENE == "blue-room":
        left, y0, y1, z0, z1 = info["window"]
        mid = (left - 0.05, (y0 + y1) / 2, (z0 + z1) / 2)
        lx, lz, ly, _ = info["lamps"][0]
        if day:
            world((0.62, 0.78, 1.0), 0.0)
            lamp("AREA", "sky", mid, 120, (0.86, 0.94, 1.0), y1 - y0, (2.0, -0.6, 0.9), z1 - z0)
            lamp("SUN", "sun", (-3, -4, 3), 34.0, (1.0, 0.80, 0.56), math.radians(0.9), None)
            scene.objects["sun"].rotation_euler = Vector((1.45, 1.30, -0.60)).to_track_quat("-Z", "Y").to_euler()
            lamp("AREA", "kitchen", (2.95, 2.0, 2.4), 34, (0.95, 0.97, 1.0), 0.6, (2.95, 1.4, 0))
            lamp("AREA", "behind", (1.4, -4.4, 1.7), 34, (1.0, 0.95, 0.88), 2.6, (1.3, 0, 1.1), 1.8)
        else:
            world((0.10, 0.16, 0.34), 0.0)
            lamp("AREA", "dusk", mid, 6, (0.35, 0.5, 1.0), y1 - y0, (2.0, -0.6, 0.9), z1 - z0)
            lamp("POINT", "bulb", (lx, -ly, lz - 0.02), 58, (1.0, 0.66, 0.36), 0.036)
            lamp("AREA", "kitchen", (2.95, 1.9, 2.4), 9, (1.0, 0.72, 0.44), 0.6, (2.95, 1.4, 0))
            lamp("AREA", "behind", (1.4, -4.4, 1.9), 7, (1.0, 0.70, 0.45), 2.4, (1.3, 0, 1.0), 1.6)
    else:
        x, z, y, _ = info["lamps"][0]
        if day:
            world((0.7, 0.8, 1.0), 0.0)
            lamp("AREA", "rooflight", (1.15, -2.7, 2.2), 60, (0.93, 0.97, 1.0), 0.8, (0.9, -0.6, 0.6), 1.1)
            lamp("AREA", "behind", (0.9, -4.2, 1.3), 46, (1.0, 0.95, 0.88), 1.6, (0.95, 0, 1.3), 1.8)
            lamp("POINT", "wall lamp", (x + 0.02, -y, z), 7, (1.0, 0.72, 0.42), 0.06)
        else:
            world((0.10, 0.16, 0.34), 0.0)
            lamp("POINT", "wall lamp", (x + 0.03, -y, z), 30, (1.0, 0.64, 0.33), 0.07)
            lamp("AREA", "dusk", (1.15, -2.7, 2.2), 4, (0.35, 0.5, 1.0), 0.8, (0.9, -0.6, 0.6), 1.1)
            lamp("AREA", "behind", (0.9, -4.2, 1.5), 10, (1.0, 0.68, 0.42), 1.6, (0.95, 0, 1.1), 1.6)


# --------------------------------------------------------------------------------- cycles


def cycles(samples: int, denoise=True):
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = samples
    scene.cycles.use_denoising = denoise
    scene.cycles.use_adaptive_sampling = True
    scene.cycles.adaptive_threshold = 0.03
    scene.cycles.max_bounces = 6
    scene.cycles.diffuse_bounces = 5
    scene.cycles.glossy_bounces = 2
    scene.cycles.caustics_reflective = scene.cycles.caustics_refractive = False
    scene.cycles.sample_clamp_indirect = 6
    scene.view_settings.view_transform = "AgX"


def camera(info, fov=62.0, size=(540, 1000)):
    cam = bpy.data.cameras.new("eye")
    cam.sensor_fit = "VERTICAL"
    cam.angle_y = math.radians(fov)
    cam.clip_start = 0.02
    ob = bpy.data.objects.new("eye", cam)
    ob.location = info["eye"]
    ob.rotation_euler = (Vector(info["look"]) - Vector(info["eye"])).to_track_quat("-Z", "Y").to_euler()
    scene.collection.objects.link(ob)
    scene.camera = ob
    scene.render.resolution_x, scene.render.resolution_y = size


blocks: list = []
carcass()
INFO = {"blue-room": blue_room, "loft": loft}[SCENE]()
books(blocks)
print("parts", len(parts), "triangles", sum(len(p.data.polygons) for p in parts), "books", len(blocks), flush=True)

if TASK == "preview":
    time = sys.argv[6] if len(sys.argv) > 6 else "day"
    wide = "wide" in sys.argv
    light(time, INFO)
    if wide:
        INFO["eye"] = (W / 2 + 0.3, -4.5, 1.5)
    camera(INFO, 62 if not wide else 48, (420, 780) if not wide else (900, 560))
    cycles(48)
    scene.render.filepath = str(WORK / f"{SCENE}-{time}{'-wide' if wide else ''}.png")
    bpy.ops.render.render(write_still=True)
else:
    sys.path.insert(0, str(Path(__file__).parent))
    import bake

    bake.run(sys.modules[__name__], fine="--fine" in sys.argv)
