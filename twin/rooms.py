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

LID = 0.125  # height of the sloping board, measured upright

# How large one repeat of a texture is, in metres. None: the object has its own 0..1 mapping.
TILE = {
    "paint-black": 0.7, "pine": 0.9, "beam": 1.1, "board-dark": 0.8, "window-wood": 0.5,
    "wall-blue": 1.3, "wall-teal": 1.3, "plaster": 1.3, "ceiling": 1.3, "floor": 4 * 0.3394,
    "kitchen": 0.6, "linen": 0.3, "drape": 0.3, "voile": 0.3, "wall-grey": 1.3, "velvet": 0.7,
}  # fmt: skip
PLAIN = {  # colour (linear), roughness, metallic
    "wire": ((0.78, 0.76, 0.72), 0.4, 0.0), "gate": ((0.070, 0.045, 0.033), 0.45, 0.0),
    "rail": ((0.55, 0.49, 0.41), 0.3, 1.0), "carved": ((0.075, 0.04, 0.03), 0.4, 0.0),
    "yarn-blue": ((0.108, 0.125, 0.15), 0.9, 0.0), "white": ((0.78, 0.76, 0.72), 0.5, 0.0),
    "iron": ((0.03, 0.03, 0.035), 0.5, 0.3), "brass": ((0.62, 0.42, 0.18), 0.35, 1.0),
    "terracotta": ((0.55, 0.50, 0.44), 0.9, 0.0), "petals": ((0.42, 0.015, 0.02), 0.7, 0.0),
    "stone": ((0.15, 0.10, 0.07), 0.8, 0.0), "table-dark": ((0.035, 0.018, 0.012), 0.35, 0.0),
    "toy-green": ((0.12, 0.45, 0.10), 0.4, 0.0),
    "tin": ((0.35, 0.10, 0.12), 0.35, 0.3), "lamp-dark": ((0.030, 0.018, 0.011), 0.42, 0.0),
    "shade-dark": ((0.10, 0.08, 0.068), 0.5, 0.0), "shade-inside": ((0.80, 0.74, 0.64), 0.6, 0.0),
    "tray-gold": ((0.50, 0.37, 0.19), 0.5, 0.0), "yarn-cream": ((0.55, 0.50, 0.41), 0.9, 0.0),
    "leaf": ((0.02, 0.10, 0.07), 0.6, 0.0),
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


def curtain(x, y0, y1, z0, z1, folds, depth, mat="drape", tied=None):
    """Cloth in soft folds, hanging along y. ``tied``: the height, middle (x, y) and width where it is held together."""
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
            px, py, pz = x + depth * (0.55 + 0.45 * t) * wave + depth * 0.5 * sway, y0 + (y1 - y0) * s, z1 + (z0 - z1) * t
            if tied:
                height, tx, ty, wide = tied
                k = math.exp(-(((pz - height) / (0.70 if pz > height else 0.30)) ** 2))
                hang = 1.0 if pz < height else k  # below the tie it hangs from there, and opens again
                px += (tx + (px - x) * 0.8 - px) * hang
                py += (ty + (s - 0.5) * (wide + (y1 - y0) * 1.15 * (1 - k)) - py) * hang
            row.append(bm.verts.new((px, py, pz)))
        rows.append(row)
    for a, b in zip(rows, rows[1:], strict=False):
        for i in range(n):
            bm.faces.new((a[i], b[i], b[i + 1], a[i + 1]))  # the side of the room is the one that gets its light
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
        wide, high, roll = x1 - x0, y1 - y0, 0.0
        lean = item.get("lean") or 0
        if item.get("size") and abs(lean) > (12 if item.get("flat") else 0):  # as the app does (twin/arrange.ts)
            thick, long = (mm * MM for mm in item["size"])
            wide, high = (long, thick) if item.get("flat") else (thick, long)
            roll = math.radians(lean)
        tall = max(wide, high)
        deep = min(D - 0.045, max(0.1, tall * 0.66))
        # A millimetre clear of the boards: where two surfaces coincide, the bake can't tell them apart.
        bmesh.ops.scale(bm, vec=(max(0.004, wide) - 0.002, deep, max(0.004, high) - 0.002), verts=bm.verts)
        if roll:  # seen from the front, to the right is clockwise
            bmesh.ops.rotate(bm, cent=(0, 0, 0), matrix=Matrix.Rotation(roll, 3, "Y"), verts=bm.verts)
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


# The tiles of the floor: how large, where four of them meet, and how far they are turned.
LAID = {
    "blue-room": {"tile": 0.3394, "at": (0.563, -0.296), "turn": math.radians(0.8)},
    "loft": {"tile": 0.3421, "at": (0.196, -0.149), "turn": math.radians(0.7)},
}[SCENE]
TILE["floor"] = 4 * LAID["tile"]


def tiled(left, right, front, back):
    """The floor, with the joints where they really lie."""
    turn = LAID["turn"]
    ob = sheet([(left, front, 0), (right, front, 0), (right, back, 0), (left, back, 0)], "floor", grain=(math.cos(turn), math.sin(turn), 0))
    ax, ay = LAID["at"]
    du, dv = (ax * math.cos(turn) + ay * math.sin(turn)) / TILE["floor"], (ay * math.cos(turn) - ax * math.sin(turn)) / TILE["floor"]
    for corner in ob.data.uv_layers["tile"].data:
        corner.uv = (corner.uv[0] - du, corner.uv[1] - dv)


def skirting(a, b, out, tall=0.095, thick=0.01):
    """A row of the same tiles along the foot of a wall, their joints above those of the floor. a, b: from the
    left to the right as you look at it."""
    a, b, out = Vector((*a, 0)), Vector((*b, 0)), Vector((*out, 0)) * thick
    way = (b - a).normalized()
    at = Vector((*LAID["at"], 0)).dot(way)
    u0, u1 = ((p.dot(way) - at) / TILE["floor"] for p in (a, b))
    top = Vector((0, 0, tall))
    for corners, v0, v1 in (((a + out, b + out, b + out + top, a + out + top), 0, 0.99), ((a + out + top, b + out + top, b + top, a + top), 0.97, 0.99)):
        ob = sheet(corners, "skirting", uv=True)
        for corner in ob.data.uv_layers["tile"].data:
            corner.uv = (u0 + (u1 - u0) * corner.uv[0], v0 + (v1 - v0) * corner.uv[1])


def gate(x, y0, y1, z0, z1, meet, rows, step=0.106):
    """A sliding burglar gate: upright bars with rows of small crosses, in two leaves that meet in two heavy uprights."""
    f = 0.06
    for a, b, c, d in ((y0, y1, z0, z0 + f), (y0, y1, z1 - f, z1), (y0, y0 + f / 2, z0 + f, z1 - f), (y1 - f / 2, y1, z0 + f, z1 - f), (meet - 0.065, meet - 0.002, z0 + f, z1 - f), (meet + 0.002, meet + 0.065, z0 + f, z1 - f)):
        block(x - 0.025, x + 0.02, a, b, c, d, "gate", bevel=0.003)
    for low, high in ((y0 + f / 2, meet - 0.065), (meet + 0.065, y1 - f / 2)):
        n = round((high - low) / step)
        wide = (high - low) / n
        for i in range(n):
            y = low + i * wide
            if i:
                block(x - 0.008, x + 0.008, y - 0.009, y + 0.009, z0 + f, z1 - f, "gate")
            for z in rows:
                for way in (-0.08, 0.08):
                    rod((x + way * 0.05, y, z - way), (x + way * 0.05, y + wide, z + way), 0.006, "gate", sides=4)


def wire_lamp(x, y, ceiling):
    """The flat lamp of white wire: three rings with ten corners, wires between them, a small ring on top."""
    n = 10
    flex, rose, holder = 0.0028, 0.03, 0.105
    rod((x, y, ceiling), (x, y, 2.08 + holder), flex, "iron", sides=6)
    lathe([(0.045, 0), (0.05, 0.004), (0.05, 0.02), (0.012, rose)], (x, y, ceiling - rose), "wire")
    lathe([(0.020, 0), (0.024, 0.01), (0.024, 0.07), (0.012, 0.085), (0.008, holder)], (x, y, 2.045), "iron", sides=14)

    def ring(z, r, half):
        return [Vector((x + r * math.cos((i + half) * 2 * math.pi / n), y + r * math.sin((i + half) * 2 * math.pi / n), z)) for i in range(n)]

    low, middle, high = ring(1.93, 0.175, 0.5), ring(1.983, 0.21, 0), ring(2.067, 0.132, 0)
    for i in range(n):
        j = (i + 1) % n
        for a, b in ((low[i], low[j]), (middle[i], middle[j]), (high[i], high[j]), (middle[i], high[i]), (middle[j], high[i]), (low[i], middle[i]), (low[i], middle[j])):
            rod(a, b, 0.0022, "wire", sides=5)
    small = ring(2.08, 0.045, 0)
    for i in range(n):
        rod(small[i], small[(i + 1) % n], 0.0022, "wire", sides=5)
    for i in (0, 3, 5, 8):
        rod(small[i], high[i], 0.0022, "wire", sides=5)
        rod(small[i], (x, y, 2.085), 0.0022, "wire", sides=5)


def blue_room():
    left, right, front, ceiling = -0.055, 3.32, -4.7, 2.63
    back = D + 0.006
    # the shell, seen from inside
    tiled(left, right, front, 2.9)
    sheet([(left, 2.9, ceiling), (right, 2.9, ceiling), (right, front, ceiling), (left, front, ceiling)], "ceiling")
    door0 = 2.51  # beside the bookcase the wall stops; from there it is open to the kitchen, up to the ceiling
    sheet([(left, back, 0), (door0, back, 0), (door0, back, ceiling), (left, back, ceiling)], "wall-blue")
    sheet([(right, front, 0), (right, 2.9, 0), (right, 2.9, ceiling), (right, front, ceiling)][::-1], "wall-teal")
    sheet([(right, front, 0), (left, front, 0), (left, front, ceiling), (right, front, ceiling)], "wall-blue")
    block(door0 - 0.01, door0, back + 0.001, back + 0.12, 0, ceiling, "wall-blue")
    sheet([(door0, back + 0.12, 0), (door0, 2.9, 0), (door0, 2.9, ceiling), (door0, back + 0.12, ceiling)], "kitchen")
    sheet([(door0, 2.9, 0), (right, 2.9, 0), (right, 2.9, ceiling), (door0, 2.9, ceiling)], "kitchen")
    # left wall round the window
    wy0, wy1, wz0, wz1 = -2.59, -0.92, 0.665, 2.115
    for y0, y1, z0, z1 in ((front, wy0, 0, ceiling), (wy1, back, 0, ceiling), (wy0, wy1, 0, wz0), (wy0, wy1, wz1, ceiling)):
        sheet([(left, y1, z0), (left, y0, z0), (left, y0, z1), (left, y1, z1)][::-1], "wall-blue")
    deep = left - 0.16
    block(deep, left, wy0, wy1, wz0 - 0.03, wz0 + 0.001, "window-wood", grain=(0, 1, 0))
    block(deep, left, wy0, wy1, wz1 - 0.031, wz1, "wall-blue")
    for y in (wy0, wy1):
        block(deep, left, y - 0.02, y + 0.001, wz0, wz1, "wall-blue")
    # the wooden window: three lights, each five panes high
    w, x0, x1 = 0.055, left - 0.17, left - 0.125
    for z in (wz0, wz1 - w):
        block(x0, x1, wy0, wy1, z, z + w, "window-wood", bevel=0.004, grain=(0, 1, 0))
    for y in (wy0, -1.96 - w / 2, -1.38 - w / 2, wy1 - w):
        block(x0, x1, y, y + w, wz0, wz1, "window-wood", bevel=0.004, grain=(0, 0, 1))
    for i in range(1, 5):
        z = wz0 + (wz1 - wz0) * i / 5
        block(x0 + 0.01, x1 - 0.005, wy0 + w, wy1 - w, z - 0.013, z + 0.013, "window-wood", grain=(0, 1, 0))
    gate(left - 0.03, wy0, wy1, wz0, wz1, -1.735, (1.01, 1.425, 1.78))
    outside = sheet([(left - 1.5, -5.2, -0.8), (left - 1.5, 4.4, -0.8), (left - 1.5, 4.4, 3.6), (left - 1.5, -5.2, 3.6)], "garden", "outside", uv=True)
    for ray in ("diffuse", "shadow", "transmission", "volume_scatter"):
        setattr(outside, f"visible_{ray}", False)
    skirting((left, front), (left, back), (1, 0))
    skirting((left, back), (door0, back), (0, -1))
    skirting((right, 2.9), (right, front), (-1, 0))
    # the curtains step aside when you come to the shelves
    global standing_before
    standing_before = True
    rail = left + 0.125
    rod((rail, -2.94, 2.235), (rail, -0.35, 2.235), 0.017, "rail")
    for y in (-2.9, -0.39):
        block(left, rail, y - 0.008, y + 0.008, 2.222, 2.248, "rail")
    curtain(rail, -0.87, -0.37, 0.012, 2.225, 5, 0.045)
    curtain(rail, -2.91, -2.45, 0.012, 2.225, 5, 0.045)
    curtain(rail + 0.01, -1.07, -0.84, 0.012, 2.225, 4, 0.035, "voile", tied=(1.0, rail + 0.045, -0.975, 0.13))
    # its tie: a strap from the wall round the cloth, and a carved piece that holds it
    way = [(left, -1.045, 1.03), (left + 0.10, -1.078, 1.015), (left + 0.17, -1.07, 1.005), (left + 0.20, -1.02, 0.995), (left + 0.195, -0.96, 0.985)]
    for a, b in zip(way, way[1:], strict=False):
        rod(a, b, 0.009, "carved", sides=8)
    for y, z, r in ((-1.00, 1.015, 0.030), (-0.965, 0.985, 0.034), (-0.93, 0.955, 0.026), (-0.905, 0.925, 0.021)):
        ball((left + 0.20, y, z), r, "carved", fine=2, squash=0.8)
    standing_before = False
    # the rug
    rug, turn = (1.196, -1.853, 1.575, 2.376), math.radians(-0.15)
    block(rug[0] - rug[2] / 2, rug[0] + rug[2] / 2, rug[1] - rug[3] / 2, rug[1] + rug[3] / 2, 0.001, 0.011, "yarn-blue", bevel=0.004, turn=turn)
    spin = Matrix.Translation((rug[0], rug[1], 0.0114)) @ Matrix.Rotation(turn, 4, "Z")
    sheet([spin @ Vector((x * (rug[2] / 2 - 0.003), y * (rug[3] / 2 - 0.003), 0)) for x, y in ((-1, -1), (1, -1), (1, 1), (-1, 1))], "persian-rug", uv=True)
    # the clock and the light switch on the right wall
    cx, cy, cz, cw, ch = right, -1.05, 1.78, 0.62, 0.93
    block(cx - 0.065, cx, cy - cw / 2, cy + cw / 2, cz - ch / 2, cz + ch / 2, "white", bevel=0.004)
    f = cx - 0.0665
    sheet([(f, cy + cw / 2, cz - ch / 2), (f, cy - cw / 2, cz - ch / 2), (f, cy - cw / 2, cz + ch / 2), (f, cy + cw / 2, cz + ch / 2)], "clock", uv=True)
    block(right - 0.011, right, -0.42, -0.34, 1.12, 1.24, "white", bevel=0.003)
    block(right - 0.017, right - 0.01, -0.39, -0.37, 1.165, 1.195, "white", bevel=0.002)
    lx, ly = 1.12, -1.975
    wire_lamp(lx, ly, ceiling)
    things_on_shelves()
    return {
        "eye": (W / 2, -3.7, 1.32), "look": (W / 2, 0, 1.18), "lamps": [[lx, 1.99, -ly, 0.034]],
        "window": [left - 0.2, wy0, wy1, wz0, wz1],
    }  # fmt: skip


# ----------------------------------------------------------------------------------- the loft


def smooth(a, b, v):
    t = np.clip((v - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def cloth(points, mat, closed=False):
    """A grid of points as one soft surface; its texture follows the grid in real size."""
    rows, columns = points.shape[:2]
    bm = bmesh.new()
    v = [[bm.verts.new(p) for p in row] for row in points]
    for i in range(rows - 1):
        for j in range(columns - (0 if closed else 1)):
            k = (j + 1) % columns
            corners = [v[i][j], v[i][k], v[i + 1][k], v[i + 1][j]]
            if (corners[0].co - corners[1].co).length + (corners[2].co - corners[3].co).length > 1e-5:
                bm.faces.new(corners)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    ob = new_object(mat, bm)
    return finish(ob, mat, "room", (0, 0, 1), smooth=True)


def armchair(x, y, turn):
    """A winged chair of velvet: back and arms are one shell, stitched in wide bands, with a loose seat.
    ``turn``: which way it faces, from "towards you" to the right."""
    place = Matrix.Translation((x, y, 0)) @ Matrix.Rotation(turn, 4, "Z")
    put = lambda p: np.array([place @ Vector(q) for q in p.reshape(-1, 3)]).reshape(p.shape)  # noqa: E731
    # Seen from above the shell is a U: along one arm, round the back, along the other. It faces -y.
    n, m = 105, 53
    s = np.linspace(-1, 1, n)
    a = np.abs(s)
    half, deep, corner = 0.275, 0.30, 0.13
    straight = deep * 2 - corner  # length of an arm
    round_, across = corner * math.pi / 2, half - corner
    way = a * (across + round_ + straight)
    px, py, nx, ny = np.empty(n), np.empty(n), np.empty(n), np.empty(n)
    for i, w in enumerate(way):
        if w < across:
            px[i], py[i], nx[i], ny[i] = w, deep, 0, 1
        elif w < across + round_:
            t = (w - across) / corner
            px[i], py[i], nx[i], ny[i] = across + corner * math.sin(t), deep - corner + corner * math.cos(t), math.sin(t), math.cos(t)
        else:
            px[i], py[i], nx[i], ny[i] = half, deep - corner - (w - across - round_), 1, 0
    side = np.sign(s) + (s == 0)
    px, nx = px * side, nx * side
    # 1: the back, 0: an arm; a straight drop between them, with a round shoulder and an elbow
    drop = np.clip((way - across - round_ * 0.35) / (round_ * 0.65 + 0.13), 0, 1)
    back = 1 - (0.75 * drop + 0.25 * drop * drop * (3 - 2 * drop))
    tip = smooth(across + round_ + straight * 0.62, across + round_ + straight, way)
    top = 0.60 + 0.39 * back - 0.085 * tip**1.5 - 0.035 * smooth(across * 0.6, across + round_ * 0.5, way) * back
    low = 0.30
    rows = []
    thick = 0.040 + 0.012 * back
    inside = np.concatenate([np.linspace(0, 1, m) ** 0.96])
    for side_of, steps in ((-1, inside), (0, np.linspace(0, math.pi, 9)[1:-1]), (1, np.linspace(1, 0, 11))):
        for t in steps:
            if side_of == 0:
                h = top + np.sin(t) * thick * 0.9
                off = -np.cos(t) * thick
            else:
                h = low + (top - low) * t
                off = side_of * thick * np.ones(n)
            if side_of < 0:
                # bands that swell between the seams; on the back also two upright seams
                band = 0.128
                f = ((h - 0.455 + 0.03 * s) / band) % 1
                swell = np.where(h > 0.455, 1 - np.exp(-np.minimum(f, 1 - f) * band / 0.011), 0.9)
                upright = 1 - 0.8 * np.exp(-np.abs(a - 0.13) / 0.012) * smooth(0.69, 0.71, h)
                off = off - 0.024 * (swell * upright - 0.5) * smooth(0.02, 0.5, back) + 0.002
            lift = np.maximum(h - 0.42, 0)
            lean = (0.30 * back + 0.02) * lift
            flare = 1 + 0.34 * lift * (0.35 + 0.65 * back)
            belly = -0.05 * smooth(0.42, 0.28, h) if side_of >= 0 else 0
            gx = px * flare + nx * (off + belly)
            gy = py + ny * (off + belly) + lean + np.where(ny == 0, 0, 0)
            rows.append(np.stack([gx, gy, h], -1))
    shell = np.array(rows)
    # the front ends of the arms are rounded shut
    ends = []
    for e, step in ((0, -1), (-1, 1)):
        rim = shell[:, e]
        middle = (rim[:, :] + rim[::-1, :]) / 2
        for t in (0.35, 0.7, 0.93, 1.0):
            r = math.sqrt(max(1 - t * t, 0))
            ring = middle + (rim - middle) * r
            ring[:, 1] -= 0.036 * t
            ends.append((e, ring))
    left_ends = [r for e, r in ends if e == 0][::-1]
    right_ends = [r for e, r in ends if e == -1]
    shell = np.concatenate([np.stack(left_ends, 1), shell, np.stack(right_ends, 1)], 1)
    cloth(put(shell), "velvet")
    # the seat: a soft cushion with a round front, and the bowl under it
    for z0, z1, w, d0, d1, puff, power in ((0.285, 0.445, 0.262, -0.345, 0.27, 0.035, 5.0), (0.245, 0.335, 0.285, -0.325, 0.30, 0.0, 4.0)):
        rows = []
        for t in np.linspace(-math.pi / 2, math.pi / 2, 19):
            r, up_ = np.abs(math.cos(t)) ** (2 / 4.5), np.sign(math.sin(t)) * abs(math.sin(t)) ** (2 / 4.5)
            q = np.linspace(0, 2 * math.pi, 49)[:-1]
            cx, cy = np.cos(q), np.sin(q)
            k = (np.abs(cx) ** power + np.abs(cy) ** power) ** (-1 / power)
            gx, gy = cx * k * r, cy * k * r
            z = (z0 + z1) / 2 + up_ * (z1 - z0) / 2 + (puff * (1 - gx**2) * (1 - gy**2) if up_ > 0 else 0)
            rows.append(np.stack([gx * w, (d0 + d1) / 2 + gy * (d1 - d0) / 2, z * np.ones_like(gx)], -1))
        cloth(put(np.array(rows)), "velvet", closed=True)
    for sx in (-1, 1):
        for sy in (-1, 1):
            a_, b_ = place @ Vector((sx * 0.17, sy * 0.17, 0.27)), place @ Vector((sx * 0.265, sy * 0.265, 0))
            rod(a_, b_, 0.013, "lamp-dark", sides=10)


def cup_lamp(x, y, turn):
    """The floor lamp: a dark stem that bends at the top, and a cup that points down at the corner.
    Gives back the middle of its mouth and a point on its axis."""
    ahead = Vector((math.sin(turn), -math.cos(turn), 0))
    at = lambda f, h: Vector((x, y, h)) + ahead * f  # noqa: E731
    lathe([(0.105, 0), (0.105, 0.012), (0.098, 0.018), (0.012, 0.022), (0.009, 0.04)], (x, y, 0.001), "lamp-dark", sides=36)
    stem = [(0, 0.02), (0, 1.34), (0.007, 1.385), (0.015, 1.415), (0.027, 1.44), (0.044, 1.465), (0.059, 1.489), (0.092, 1.531), (0.13, 1.575), (0.165, 1.617)]
    points = [at(*p) for p in stem]
    aside, rows = ahead.cross(Vector((0, 0, 1))), []
    for i, p in enumerate(points):
        up_ = (points[min(i + 1, len(points) - 1)] - points[max(i - 1, 0)]).normalized()
        over = up_.cross(aside)
        rows.append([p + (aside * math.cos(q) + over * math.sin(q)) * 0.0085 for q in np.linspace(0, 2 * math.pi, 13)[:-1]])
    cloth(np.array(rows), "lamp-dark", closed=True)
    end, mouth = at(0.144, 1.739), at(0.283, 1.595)
    way = (mouth - end).normalized()
    u = way.cross(Vector((0, 0, 1))).normalized()
    v = way.cross(u)
    long = (mouth - end).length
    for profile, mat in (
        ([(0.0, 0.0), (0.034, 0.001), (0.056, 0.008), (0.066, 0.024), (0.0675, 0.05), (0.0635, long), (0.0605, long)], "shade-dark"),
        ([(0.0605, long), (0.062, 0.05), (0.05, 0.035), (0.0, 0.03)], "shade-inside"),
    ):
        rows = [[end + way * h + (u * math.cos(q) + v * math.sin(q)) * r for q in np.linspace(0, 2 * math.pi, 41)[:-1]] for r, h in profile]
        cloth(np.array(rows), mat, closed=True)
    return mouth - way * 0.055, mouth + way


def side_table(x, y):
    """A round tray with a low rim on three thin legs."""
    r, tall = 0.2, 0.47
    lathe([(0.0, 0.0), (r - 0.012, 0.0), (r, 0.008), (r + 0.003, 0.03), (r - 0.002, 0.031), (r - 0.006, 0.012), (r - 0.02, 0.006), (0.0, 0.006)], (x, y, tall), "tray-gold", sides=48)
    for i in range(3):
        a = i * 2 * math.pi / 3 + 0.4
        rod((x + 0.13 * math.cos(a), y + 0.13 * math.sin(a), tall), (x + 0.165 * math.cos(a), y + 0.165 * math.sin(a), 0), 0.007, "lamp-dark", sides=8)


def loft():
    """The small reading room under the roof, measured from the photos of the house."""
    (x0, y0), (x1, y1) = UNIT["outline"][1], UNIT["outline"][3]
    slope = (y1 - y0) / (x1 - x0)
    left, right, front, back = -0.012, W + 0.016, -4.4, D + 0.006
    over = H - (y0 - x0 * slope) * MM + LID + 0.012  # height at the left wall

    def under(x):  # the underside of the ceiling boards
        return over - (x - left) * slope

    tiled(left, right, front, back)
    sheet([(left, front, 0), (left, back, 0), (left, back, over), (left, front, over)], "wall-grey")
    sheet([(left, back, over), (right, back, under(right)), (right, front, under(right)), (left, front, over)], "ceiling", cuts=2)
    for y, way in ((back, 1), (front, -1)):
        bm = bmesh.new()
        bm.faces.new([bm.verts.new(p) for p in [(left, y, 0), (right, y, 0), (right, y, under(right)), (left, y, over)][::way]])
        finish(new_object("wall-grey", bm), "wall-grey", "room")
    # the right wall, with a low hole beside the bookcase: a dark box with a sill of pine and something green
    n0, n1, z0, z1, deep = -0.50, -0.005, 0.955, 1.222, 0.145
    for a, b, c, d in ((n1, back, 0, under(right)), (front, n0, 0, under(right)), (n0, n1, 0, z0), (n0, n1, z1, under(right))):
        sheet([(right, b, c), (right, a, c), (right, a, d), (right, b, d)], "wall-grey")
    block(right - 0.004, right + deep, n0, n1, z0 - 0.02, z0, "pine", grain=(0, 1, 0), bevel=0.002)
    block(right + 0.001, right + deep, n0, n1, z1, z1 + 0.02, "beam", grain=(0, 1, 0))
    for y in (n0 - 0.02, n1):
        block(right + 0.001, right + deep, y, y + 0.02, z0, z1, "beam", grain=(0, 0, 1))
    outside = sheet([(right + deep, n1, z0), (right + deep, n0, z0), (right + deep, n0, z1), (right + deep, n1, z1)], "garden", "outside", uv=True)
    for ray in ("diffuse", "shadow", "transmission", "volume_scatter"):
        setattr(outside, f"visible_{ray}", False)
    for i in range(9):
        ball((right + 0.105 + 0.012 * math.sin(i * 2.1), -0.10 - 0.02 * i * 0.9, z0 + 0.022 + 0.02 * (i * 5 % 3)), 0.02, "leaf", fine=2, squash=0.7)
    skirting((right, back), (right, front), (-1, 0))
    skirting((right, front), (left, front), (0, 1))
    skirting((left, front), (left, 0), (1, 0))
    # beams run down the slope and die into the wall, with a joint in the ceiling between them
    along = Vector((1, 0, -slope)).normalized()
    normal = Vector((-along.z, 0, along.x))
    a, b = Vector((left, 0, over)), Vector((right, 0, under(right)))
    global standing_before
    for middle in (-0.38, -1.185, -1.99, -2.795, -3.6):
        standing_before = middle > -2
        bm = bmesh.new()
        corners = [bm.verts.new(end + normal * d + Vector((0, y, 0))) for end in (a - along * 0.02, b + along * 0.1) for y in (middle - 0.021, middle + 0.021) for d in (0.0, -0.15)]
        bmesh.ops.convex_hull(bm, input=corners)
        bmesh.ops.dissolve_limit(bm, angle_limit=0.02, verts=bm.verts, edges=bm.edges)
        bmesh.ops.bevel(bm, geom=bm.edges[:], offset=0.004, segments=2, affect="EDGES", profile=0.6)
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        finish(new_object("beam", bm), "beam", "room", along)
    standing_before = False
    for t in (0.468, 0.963):
        p = a.lerp(b, t) + normal * -0.002
        rod(p + Vector((0, front, 0)), p + Vector((0, back, 0)), 0.004, "ceiling", sides=6)
    # the bowl lamp on its bracket and the framed print, on the left wall
    lx, ly, lz = left, -0.87, 2.035
    lathe([(0.02, 0), (0.055, 0.006), (0.055, 0.02), (0.02, 0.028)], (lx + 0.02, ly, lz - 0.014), "brass")
    block(lx, lx + 0.018, ly - 0.05, ly + 0.05, lz - 0.09, lz + 0.09, "brass", bevel=0.006)
    py, pz, pw, ph, f = -0.80, 1.445, 0.90, 0.51, left + 0.018
    for y0, y1, z0, z1 in ((py - pw / 2 - 0.05, py + pw / 2 + 0.05, pz - ph / 2 - 0.05, pz - ph / 2), (py - pw / 2 - 0.05, py + pw / 2 + 0.05, pz + ph / 2, pz + ph / 2 + 0.05), (py - pw / 2 - 0.05, py - pw / 2, pz - ph / 2, pz + ph / 2), (py + pw / 2, py + pw / 2 + 0.05, pz - ph / 2, pz + ph / 2)):
        block(left, left + 0.030, y0, y1, z0, z1, "table-dark", bevel=0.004)
    sheet([(f, py - pw / 2, pz - ph / 2), (f, py + pw / 2, pz - ph / 2), (f, py + pw / 2, pz + ph / 2), (f, py - pw / 2, pz + ph / 2)], "painting", uv=True)
    # the round rug: its picture is a square, of which the circle is used
    cx, cy, r = 1.11, -0.857, 0.47
    lathe([(r + 0.002, 0.0), (r, 0.009)], (cx, cy, 0.001), "yarn-cream", sides=72)
    bm = bmesh.new()
    centre = bm.verts.new((cx, cy, 0.0105))
    rim = [bm.verts.new((cx + r * math.cos(q), cy + r * math.sin(q), 0.0100)) for q in np.linspace(0, 2 * math.pi, 73)[:-1]]
    for i, v in enumerate(rim):
        bm.faces.new([centre, v, rim[(i + 1) % 72]])
    ob = new_object("round-rug", bm)
    layer = ob.data.uv_layers.new(name="tile")
    for loop in ob.data.loops:
        p = ob.data.vertices[loop.vertex_index].co
        layer.data[loop.index].uv = (0.5 + (p.x - cx) / r * 0.499, 0.5 + (p.y - cy) / r * 0.499)
    finish(ob, "round-rug", "room", keep_uv=True)
    cup = cup_lamp(1.883, -1.482, math.radians(-125.6))
    # what stands before the shelves and steps aside when you come close
    standing_before = True
    armchair(1.47, -1.195, math.radians(-125))
    side_table(1.775, -0.67)
    # the chess table stands before the chair, turned towards it: sit down and play
    size, tall = 0.58, 0.54
    tx, ty, turn = 0.775, -0.708, math.radians(55)
    block(tx - size / 2, tx + size / 2, ty - size / 2, ty + size / 2, tall - 0.028, tall, "table-dark", bevel=0.004, turn=turn)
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
    standing_before = False
    things_on_shelves()
    bulb = cup[0]
    return {
        "eye": (W / 2 + 0.05, -3.25, 1.6), "look": (W / 2 + 0.05, 0, 1.5),
        "lamps": [[lx + 0.115, lz, -ly, 0.0], [round(bulb.x, 4), round(bulb.z, 4), round(-bulb.y, 4), 0.03]],
        "cup": cup, "window": None,
    }  # fmt: skip


# ----------------------------------------------------------------------- things among the books

def things_on_shelves():
    """Ornaments from the scan, modelled by hand where they are worth it. The chess pieces are left
    out: they fly to their table in the app, and a baked shadow would stay behind."""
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
        shader.inputs["Emission Strength"].default_value = 5.0 if day else 0.12 if SCENE == "blue-room" else 0.015
    if SCENE == "blue-room":
        left, y0, y1, z0, z1 = info["window"]
        mid = (left - 0.05, (y0 + y1) / 2, (z0 + z1) / 2)
        lx, lz, ly, _ = info["lamps"][0]
        if day:
            world((0.62, 0.78, 1.0), 0.0)
            lamp("AREA", "sky", mid, 120, (0.86, 0.94, 1.0), y1 - y0, (2.0, -0.6, 0.9), z1 - z0)
            lamp("SUN", "sun", (-3, -4, 3), 34.0, (1.0, 0.80, 0.56), math.radians(0.9), None)
            scene.objects["sun"].rotation_euler = Vector((1.12, 1.55, -0.62)).to_track_quat("-Z", "Y").to_euler()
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
        mouth, aim = info["cup"]
        if day:
            world((0.7, 0.8, 1.0), 0.0)
            lamp("AREA", "behind", (1.0, -3.3, 1.35), 62, (0.97, 0.97, 1.0), 1.7, (0.9, 0, 1.1), 1.5)
            lamp("AREA", "niche", (W + 0.13, -0.25, 1.09), 5, (0.90, 1.0, 0.95), 0.4, (0.6, -0.6, 0.6), 0.22)
            lamp("POINT", "wall lamp", (x + 0.02, -y, z), 9, (1.0, 0.72, 0.42), 0.06)
        else:
            # one warm lamp makes the evening; the bowl on the wall only keeps it company
            world((0.10, 0.16, 0.34), 0.0)
            cup = lamp("SPOT", "cup", mouth, 95, (1.0, 0.63, 0.33), 0.05, aim)
            cup.data.spot_size, cup.data.spot_blend = math.radians(165), 1.0
            lamp("POINT", "wall lamp", (x + 0.03, -y, z), 13, (1.0, 0.62, 0.31), 0.07)
            lamp("AREA", "behind", (0.9, -3.2, 1.2), 7, (1.0, 0.70, 0.45), 1.6, (0.95, 0, 0.8), 1.2)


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
