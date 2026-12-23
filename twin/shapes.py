"""Materials and simple shapes for the rooms and what stands in them, made with Blender.

Metres; x to the right, y into the wall, z up. A material is a name in materials.json: a plain
colour or a picture (name.webp; `tint` makes it lighter, darker or warmer), and what you see from close by: `fine`-nr.webp, slopes and roughness or tone.
"""

import json
import math
from pathlib import Path

import bpy  # first: it brings bmesh and mathutils along
import bmesh  # isort: skip
import numpy as np
from mathutils import Matrix, Vector
from shapely.geometry import MultiPolygon, Polygon

MATERIALS: dict[str, dict] = json.loads((Path(__file__).parent / "materials.json").read_text())
PLAIN = {n: (m["colour"], m.get("rough", 0.7), m.get("metal", 0.0)) for n, m in MATERIALS.items() if "colour" in m}
THIN = {n: m["through"] for n, m in MATERIALS.items() if "through" in m}  # what light becomes that shines through
OUTSIDE = {n for n, m in MATERIALS.items() if m.get("outside")}  # what a window shows; it shines by itself

textures = Path()  # set by rooms.py
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
materials: dict[str, bpy.types.Material] = {}
parts: list[bpy.types.Object] = []  # everything made since the list was emptied
rng = np.random.default_rng(4)


# ------------------------------------------------------------------------------ materials


def material(name: str) -> bpy.types.Material:
    """``name`` may end in "@front": the same surface, on something that steps aside when you come close."""
    if name in materials:
        return materials[name]
    m = materials[name] = bpy.data.materials.new(name)
    name = name.partition("@")[0]
    about = MATERIALS[name]
    m.use_nodes = True
    nodes, links = m.node_tree.nodes, m.node_tree.links
    shader = nodes["Principled BSDF"]
    shader.inputs["Roughness"].default_value = about.get("rough", 0.7)
    shader.inputs["Metallic"].default_value = about.get("metal", 0.0)
    if "sheen" in about:  # the light that the pile of velvet catches where you look along it
        shader.inputs["Specular IOR Level"].default_value = 0.0
        shader.inputs["Sheen Weight"].default_value = 0.5
        shader.inputs["Sheen Roughness"].default_value = 0.35
        shader.inputs["Sheen Tint"].default_value = (*(min(c * 5, 1) for c in about["sheen"]), 1)
    if name in PLAIN and "fine" not in about and name not in OUTSIDE:
        shader.inputs["Base Color"].default_value = (*about["colour"], 1)
    else:
        uv = nodes.new("ShaderNodeUVMap")
        uv.uv_map = "tile"

        def image(file, data=False):
            node = nodes.new("ShaderNodeTexImage")
            node.image = bpy.data.images.load(str(textures / f"{file}.webp"))
            if data:
                node.image.colorspace_settings.name = "Non-Color"
            if data and "often" in about:  # what you see from close by, over and over in one picture
                more = nodes.new("ShaderNodeVectorMath")
                more.operation = "MULTIPLY"
                links.new(uv.outputs[0], more.inputs[0])
                more.inputs[1].default_value = (*about["often"], 1)
                links.new(more.outputs[0], node.inputs[0])
            else:
                links.new(uv.outputs[0], node.inputs[0])
            return node.outputs[0]

        def sum_of(how, a, b, c):  # a x b + c, each a number, a colour or a link
            node = nodes.new("ShaderNodeVectorMath")
            node.operation = how
            for socket, v in zip(node.inputs, (a, b, c), strict=False):
                if isinstance(v, bpy.types.NodeSocket):
                    links.new(v, socket)
                else:
                    socket.default_value = v if isinstance(v, (list, tuple)) else (v, v, v)
            return node.outputs[0]

        colour = about["colour"] if name in PLAIN else image(about.get("image", name))
        if name in OUTSIDE:
            if name in PLAIN:
                shader.inputs["Emission Color"].default_value = (*colour, 1)
            else:
                links.new(colour, shader.inputs["Emission Color"])
            shader.inputs["Base Color"].default_value = (0, 0, 0, 1)
            shader.inputs["Emission Strength"].default_value = 1
            return m
        fine = about.get("fine", about.get("image", name))
        if "slope" in about:  # red, green: the slope of the surface as a part of the steepest; blue: how rough, or how light
            picture, k = image(f"{fine}-nr", data=True), about["slope"]
            split, bend = nodes.new("ShaderNodeSeparateColor"), nodes.new("ShaderNodeNormalMap")
            links.new(picture, split.inputs[0])
            links.new(sum_of("MULTIPLY_ADD", picture, (k, k, 0), (0.5 - k / 2, 0.5 - k / 2, 1)), bend.inputs["Color"])
            bend.uv_map = "tile"
            links.new(bend.outputs[0], shader.inputs["Normal"])
            if tone := about.get("tone"):
                colour = sum_of("MULTIPLY", colour, sum_of("MULTIPLY_ADD", split.outputs[2], tone[1], tone[0]), 0)
            else:
                links.new(split.outputs[2], shader.inputs["Roughness"])
        if "tint" in about:
            colour = sum_of("MULTIPLY", colour, about["tint"], 0)
        links.new(colour, shader.inputs["Base Color"])
    if name in THIN:
        behind, both = nodes.new("ShaderNodeBsdfTranslucent"), nodes.new("ShaderNodeMixShader")
        behind.inputs[0].default_value = (*THIN[name], 1)
        both.inputs[0].default_value = 0.45
        links.new(shader.outputs[0], both.inputs[1])
        links.new(behind.outputs[0], both.inputs[2])
        links.new(both.outputs[0], nodes["Material Output"].inputs[0])
    return m


# ------------------------------------------------------------------------------- geometry


def finish(ob: bpy.types.Object, mat: str, group: str, grain=None, smooth=False, keep_uv=False):
    """Material, texture coordinates in real size with the grain along ``grain``, and a group:
    'case' and 'room' each get a light map of their own, a 'thing' is a file of its own."""
    ob.data.materials.clear()
    ob.data.materials.append(material(mat))
    ob["group"] = group
    ob["mat"] = mat
    about = MATERIALS[mat.partition("@")[0]]
    mesh = ob.data
    if group == "thing" and "colour" in about and "fine" not in about:
        keep_uv = True  # no picture: then no coordinates either, so that corners can be shared and the file stays small
        if "tile" not in mesh.uv_layers:
            mesh.uv_layers.new(name="tile", do_init=False)
        mesh.uv_layers["tile"].data.foreach_set("uv", np.zeros(len(mesh.loops) * 2, np.float32))
    if not keep_uv:
        layer = mesh.uv_layers.new(name="tile") if "tile" not in mesh.uv_layers else mesh.uv_layers["tile"]
        size, bands = about.get("tile", 1.0), about.get("bands")
        wide, high = size if isinstance(size, list) else (size, size)
        g = Vector(grain or (1, 0, 0)).normalized()
        shift = rng.uniform(0, 1, 2) if about.get("boards") else (0, 0)
        world = ob.matrix_world
        sides: dict[tuple, list] = {}  # what looks the same way is one side of a board
        for face in mesh.polygons:
            n = (world.to_3x3() @ face.normal).normalized()
            sides.setdefault(tuple(round(c, 1) for c in n), []).append((face, n))
        for faces in sides.values():
            n = faces[0][1]
            along = g - n * g.dot(n)
            if along.length < 0.35:  # looking at the end of a board
                along = Vector((0, 0, 1)) - n * n.z if abs(n.z) < 0.9 else Vector((1, 0, 0))
            along.normalize()
            across = n.cross(along)
            corners = [(i, world @ mesh.vertices[mesh.loops[i].vertex_index].co) for face, _ in faces for i in face.loop_indices]
            low = 0.0
            if bands:  # one board of the picture for one board of the room
                spread = [p.dot(across) for _, p in corners]
                need = (max(spread) - min(spread)) / high
                fits = [b for b in bands if b[1] - b[0] >= need] or [max(bands, key=lambda b: b[1] - b[0])]
                fits = sorted(fits, key=lambda b: b[1] - b[0])[:3]
                band = fits[rng.integers(len(fits))]
                low = min(spread) / high - (1 - band[1]) - rng.uniform(0, max(band[1] - band[0] - need, 0))
            else:
                low = -shift[1]
            for i, p in corners:
                layer.data[i].uv = (p.dot(along) / wide + shift[0], p.dot(across) / high - low)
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


def bar(a, b, across, wide, deep, mat, group="room", bevel=0.003, segments=2):
    """A beam from ``a`` to ``b``. It is ``wide`` along ``across`` and lies ``deep`` below the line between them,
    on the side that ``across`` x (b - a) points to."""
    a, b = Vector(a), Vector(b)
    along, across = (b - a).normalized(), Vector(across).normalized()
    out = across.cross(along)
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1)
    bmesh.ops.scale(bm, vec=((b - a).length, wide, deep), verts=bm.verts)
    if bevel:
        bmesh.ops.bevel(bm, geom=bm.edges[:], offset=bevel, segments=segments, affect="EDGES", profile=0.6)
    turn = Matrix((along, across, out)).transposed()
    bmesh.ops.transform(bm, matrix=Matrix.Translation((a + b) / 2 + out * deep / 2) @ turn.to_4x4(), verts=bm.verts)
    if turn.determinant() < 0:
        bmesh.ops.reverse_faces(bm, faces=bm.faces)
    return finish(new_object(mat, bm), mat, group, along)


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


def cushion(at, size, mat, turn=0.0, tilt=0.0, power=5.0, group="room"):
    """Something stuffed: a block whose sides are a little round. ``tilt`` leans it back."""
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=2)
    bmesh.ops.subdivide_edges(bm, edges=bm.edges[:], cuts=7, use_grid_fill=True)
    for v in bm.verts:
        v.co /= sum(abs(c) ** power for c in v.co) ** (1 / power)
        v.co = Vector(c * s / 2 for c, s in zip(v.co, size, strict=True))
    bmesh.ops.rotate(bm, cent=(0, 0, 0), matrix=Matrix.Rotation(turn, 3, "Z") @ Matrix.Rotation(tilt, 3, "X"), verts=bm.verts)
    bmesh.ops.translate(bm, vec=at, verts=bm.verts)
    return finish(new_object(mat, bm), mat, group, smooth=True)


def trellis(at, across, high, step):
    """Security bars before a window, crossing each other."""
    at, across = Vector(at), Vector(across)
    wide, run = across.length, high * 0.72
    n = int(wide / step) + 1
    for i in range(-int(run / step) - 1, n + 1):
        for flip in (False, True):
            x = i * step
            t0, t1 = max(0.0, -x / run), min(1.0, (wide - x) / run)
            if (t1 - t0) * run > 0.03:
                p, q = ((x + run * t, high * t) for t in (t0, t1))
                p, q = ((wide - x if flip else x, z) for x, z in (p, q))
                rod(at + across / wide * p[0] + Vector((0, 0, p[1])), at + across / wide * q[0] + Vector((0, 0, q[1])), 0.0038, "iron", sides=6)


def even(ob):
    """Shades it softly, but lets large faces stay flat: a narrow bevel then catches the light like a round edge."""
    mesh = ob.data
    normals = np.zeros((len(mesh.vertices), 3))
    for face in mesh.polygons:
        face.use_smooth = True
        for v in face.vertices:
            normals[v] += np.array(face.normal) * face.area
    mesh.normals_split_custom_set_from_vertices((normals / np.maximum(np.linalg.norm(normals, axis=1, keepdims=True), 1e-12)).tolist())
    return ob


def soft_box(x0, x1, y0, y1, z0, z1, mat, r=0.003, group="thing", place=None):
    """A box whose edges catch the light, with few faces. ``place``: a matrix that puts it where it belongs."""
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1)
    bmesh.ops.scale(bm, vec=(x1 - x0, y1 - y0, z1 - z0), verts=bm.verts)
    bmesh.ops.bevel(bm, geom=bm.edges[:], offset=r, segments=1, affect="EDGES")
    bmesh.ops.translate(bm, vec=((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2), verts=bm.verts)
    if place is not None:
        bmesh.ops.transform(bm, matrix=place, verts=bm.verts)
    return even(finish(new_object(mat, bm), mat, group))


def net(rows, mat, group="thing", uv=None, ring=False, smooth=True, turned=False):
    """A surface through rows of points; what falls together is welded. ``uv``: a coordinate for every point.
    ``ring``: every row closes on itself. ``turned``: seen from the other side."""
    bm = bmesh.new()
    layer = bm.loops.layers.uv.new("tile")
    grid = [[bm.verts.new(p) for p in row] for row in rows]
    wide = len(rows[0])
    for j in range(len(grid) - 1):
        for i in range(wide - (not ring)):
            spots = [(j, i), (j, (i + 1) % wide), (j + 1, (i + 1) % wide), (j + 1, i)][:: -1 if turned else 1]
            face = bm.faces.new([grid[a][b] for a, b in spots])
            if uv is not None:
                for loop, (a, b) in zip(face.loops, spots, strict=True):
                    loop[layer].uv = uv[a][b]
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-6)
    return finish(new_object(mat, bm), mat, group, smooth=smooth, keep_uv=uv is not None)


def curve(points, n):
    """``n`` steps along a smooth line through every one of ``points``."""
    p = np.asarray(points, float)
    p = np.vstack([2 * p[0] - p[1], p, 2 * p[-1] - p[-2]])
    out = []
    for t in np.linspace(0, len(points) - 1, n + 1):
        i = min(int(t), len(points) - 2)
        a, b, c, d = p[i : i + 4]
        t -= i
        out.append(0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t**3))
    return np.array(out)


def tube(points, radius, mat, group="thing", sides=6, flat=1.0, caps=False):
    """Something round along a line of points: a stem, a wire, a flex. ``radius``: one, or one for every point.
    ``flat``: how thick it is as a part of its width, and then its width stands up."""
    p = np.asarray(points, float)
    radii = np.broadcast_to(radius, len(p))
    along = np.gradient(p, axis=0)
    along /= np.linalg.norm(along, axis=1, keepdims=True)
    side = np.cross(along[0], (0, 0, 1) if abs(along[0][2]) < 0.95 else (1, 0, 0))
    rows = []
    for q, t, r in zip(p, along, radii, strict=True):
        side = side - t * (side @ t)  # it turns with the line, never round it
        side /= np.linalg.norm(side)
        up = np.cross(side, t)
        rows.append([q + r * (side * flat * math.cos(a) + up * math.sin(a)) for a in np.linspace(0, 2 * math.pi, sides, endpoint=False)])
    if caps:
        rows = [[p[0]] * sides, *rows, [p[-1]] * sides]
    return net(rows, mat, group, ring=True, turned=True)


def slab(outline, z0, z1, r, mat, group="room"):
    """A plate of stone with a round edge. ``outline``: its corners seen from above, anticlockwise."""
    p = np.array(outline, float)
    ahead, behind = np.roll(p, -1, axis=0) - p, p - np.roll(p, 1, axis=0)
    unit = lambda v: v / np.linalg.norm(v, axis=1, keepdims=True)
    inward = unit(ahead) @ [[0, 1], [-1, 0]] + unit(behind) @ [[0, 1], [-1, 0]]
    inward *= 2 / (inward**2).sum(axis=1, keepdims=True)  # so that every side moves by one
    turn = np.linspace(0, math.pi / 2, 5)
    edge = [(r + 0.002, z0), *((r - r * math.sin(a), z0 + r - r * math.cos(a)) for a in turn), *((r - r * math.cos(a), z1 - r + r * math.sin(a)) for a in turn), (r + 0.002, z1)]
    net([[(x, y, z) for x, y in p + inward * far] for far, z in edge], mat, group, ring=True)
    face = Polygon(p + inward * (r + 0.002))
    for z, way in ((z0, -9), (z1, 9)):
        flat(face, lambda a, b, z=z: Vector((a, b, z)), mat, (*face.centroid.coords[0], z + way), group)


def moulding(profile, a, b, out, mat, group="room"):
    """A strip along a wall from ``a`` to ``b``: (distance from the wall, height) pairs, ``out`` points into the room."""
    a, b, out = Vector(a), Vector(b), Vector(out)
    bm = bmesh.new()
    ends = [[bm.verts.new(p + out * d + Vector((0, 0, z))) for d, z in profile] for p in (a, b)]
    for i in range(len(profile) - 1):
        bm.faces.new((ends[0][i], ends[1][i], ends[1][i + 1], ends[0][i + 1]))
    bm.normal_update()
    if sum(f.normal.dot(out) for f in bm.faces) < 0:
        bmesh.ops.reverse_faces(bm, faces=bm.faces)
    return finish(new_object(mat, bm), mat, group, b - a, smooth=True)


def dome(centre, out, up, radius, mat, group="outside"):
    """Half a sphere to look out at, with a round picture on it: its middle is straight out, its edge 88 degrees to the side."""
    out, up = Vector(out).normalized(), Vector(up).normalized()
    right = out.cross(up)
    around, rings = 32, 9
    bm = bmesh.new()
    layer = bm.loops.layers.uv.new("tile")
    seen = {}

    def spot(j, i):
        far, turn = j / rings, 2 * math.pi * i / around
        if (key := (j, i % around if j else 0)) not in seen:
            a = far * math.radians(88)
            v = bm.verts.new(Vector(centre) + radius * (out * math.cos(a) + (right * math.cos(turn) + up * math.sin(turn)) * math.sin(a)))
            seen[key] = (v, (0.5 + far * math.cos(turn) / 2, 0.5 + far * math.sin(turn) / 2))
        return seen[key]

    for j in range(rings):
        for i in range(around):
            corners = [spot(j, i), spot(j + 1, i), spot(j + 1, i + 1), spot(j, i + 1)][: None if j else 3]
            f = bm.faces.new([v for v, _ in corners])
            for loop, (_, uv) in zip(f.loops, corners, strict=True):
                loop[layer].uv = uv
    bm.normal_update()
    if bm.faces[:][0].normal.dot(out) > 0:
        bmesh.ops.reverse_faces(bm, faces=bm.faces)
    return finish(new_object(mat, bm), mat, group, smooth=True, keep_uv=True)


def flat(shape: Polygon, place, mat, towards, group="room", grain=None, uv=False):
    """A flat piece of any outline, holes and all. ``place`` puts its two coordinates in the room;
    it is seen from ``towards``."""
    for piece in shape.geoms if isinstance(shape, MultiPolygon) else [shape]:
        if piece.is_empty:
            continue
        bm = bmesh.new()
        for ring in [piece.exterior, *piece.interiors]:
            points = [bm.verts.new((*p, 0)) for p in list(ring.coords)[:-1]]
            for a, b in zip(points, points[1:] + points[:1], strict=True):
                bm.edges.new((a, b))
        bmesh.ops.triangle_fill(bm, use_beauty=True, edges=bm.edges[:], normal=(0, 0, 1))
        layer = bm.loops.layers.uv.new("tile")
        x0, y0, x1, y1 = piece.bounds
        for f in bm.faces:
            for loop in f.loops:
                loop[layer].uv = ((loop.vert.co.x - x0) / (x1 - x0), (loop.vert.co.y - y0) / (y1 - y0))
        for v in bm.verts:
            v.co = place(v.co.x, v.co.y)
        bm.normal_update()
        for f in bm.faces:
            if f.normal.dot(Vector(towards) - f.calc_center_median()) < 0:
                f.normal_flip()
        finish(new_object(mat, bm), mat, group, grain, keep_uv=uv)
