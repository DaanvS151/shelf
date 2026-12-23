"""The rooms round the bookcases, built and lit in Blender, for the 3D view in the app.

    python rooms.py SNAPSHOT.json TEXTURES WORK_DIR still ROOM ...       a picture (see still.py)
    python rooms.py SNAPSHOT.json TEXTURES WORK_DIR bake  ROOM [--fine]  the shell and its light (see bake.py)
    python rooms.py SNAPSHOT.json TEXTURES WORK_DIR things ROOM          a file for each kind of thing (see export.py)

ROOM is a description: rooms/ROOM.json, checked against rooms/schema.json. Everything in it is in
metres and in the app's axes: x to the right, y up, z towards you, the front of the bookcase at z = 0.
The bookcase itself comes from the library, every compartment where it was measured.

A room is a shell and things. The shell is what is nailed down, with an empty bookcase; only that is
baked. Things can be moved, so nothing of them is ever in the shell or in its light.
"""

import json
import math
import sys
from pathlib import Path

import bpy
import bmesh  # isort: skip
import jsonschema
import numpy as np
from mathutils import Matrix, Vector
from shapely.affinity import translate
from shapely.geometry import Point, Polygon, box
from shapely.ops import unary_union

import shapes
import things as kinds
from shapes import MATERIALS, PLAIN, THIN, bar, block, board, dome, finish, flat, material, moulding, net, new_object, parts, scene, sheet, slab, trellis  # noqa: F401

SNAPSHOT, TEXTURES, WORK = Path(sys.argv[1]), Path(sys.argv[2]), Path(sys.argv[3])
TASK, SCENE = sys.argv[4], sys.argv[5]
WORK.mkdir(parents=True, exist_ok=True)
shapes.textures = TEXTURES
DATA = json.loads(SNAPSHOT.read_text())
ROOM = json.loads((Path(__file__).parent / "rooms" / f"{SCENE}.json").read_text())
jsonschema.validate(ROOM, json.loads((Path(__file__).parent / "room.schema.json").read_text()))
UNIT = next(u for u in DATA["units"] if u["label"] == ROOM["unit"])
MM = 0.001
W, H, D = UNIT["width"] * MM, UNIT["height"] * MM, UNIT.get("depth", 280) * MM
LEFT, RIGHT, FRONT, TOP, SLOPE = (ROOM["box"][k] for k in ("left", "right", "back", "ceiling", "slope"))
WALL = D + 0.006  # where the wall behind the bookcase is
NEAR = 2  # a beam that hangs before the bookcase steps aside when you come close
FAR = 2.6  # what is behind you is a surface of its own, with coarser light


def at(x, y, z) -> Vector:
    """From the app's axes to Blender's."""
    return Vector((x, -z, y))


MIDDLE = at((LEFT + RIGHT) / 2, 1.2, 1.5)
top = lambda x: TOP - SLOPE * (x - LEFT)  # height of the ceiling


# --------------------------------------------------------------------------------- the shell

# Every side of a room has two coordinates of its own: along (x, or z on a wall beside you) and up (y, or z on a floor).
PLACE = {
    "floor": lambda a, b: at(a, 0, b), "ceiling": lambda a, b: at(a, top(a), b),
    "left": lambda a, b: at(LEFT, b, a), "right": lambda a, b: at(RIGHT, b, a),
    "back": lambda a, b: at(a, b, -WALL), "behind": lambda a, b: at(a, b, FRONT),
}  # fmt: skip
SHAPE = {
    "floor": box(LEFT, -WALL, RIGHT, FRONT), "ceiling": box(LEFT, -WALL, RIGHT, FRONT),
    "left": box(-WALL, 0, FRONT, top(LEFT)), "right": box(-WALL, 0, FRONT, top(RIGHT)),
    "back": Polygon([(LEFT, 0), (RIGHT, 0), (RIGHT, top(RIGHT)), (LEFT, top(LEFT))]),
}  # fmt: skip
SHAPE["behind"] = SHAPE["back"]
GRAIN = {"floor": (0, 1, 0)}
PROFILES = {
    "skirting": (0, [(0, 0.095), (0.008, 0.095), (0.010, 0.093), (0.010, 0)]),
    "cove": (1, [(0, -0.085), (0.012, -0.085), (0.020, -0.052), (0.040, -0.024), (0.066, -0.012), (0.08, -0.010), (0.08, 0)]),
}

SKIES: list = []  # openings that the sky shines in through, and how much of it they see


def hole(o: dict) -> Polygon:
    return box(o["along"][0], o["up"][0], o["along"][1], o["up"][1])


def shell():
    for side, mat in ROOM["sides"].items():
        if not mat:
            continue
        shape = SHAPE[side].difference(unary_union([hole(o) for o in ROOM["openings"] if o["in"] == side]))
        halves = [shape]
        if side in ("floor", "ceiling"):
            halves = [shape.intersection(box(-9, -9, 9, FAR)), shape.intersection(box(-9, FAR, 9, 9))]
        elif side in ("left", "right"):
            halves = [shape.intersection(box(-9, -9, FAR, 9)), shape.intersection(box(FAR, -9, 9, 9))]
        for half in halves:
            flat(half, PLACE[side], mat, MIDDLE, grain=GRAIN.get(side))
    for strip in ROOM.get("strips", []):
        high, profile = PROFILES[strip["shape"]]
        for side in strip["along"]:
            a0, b0, a1, b1 = SHAPE[side].bounds
            # at the floor it stops for a door
            gaps = [o["along"] for o in ROOM["openings"] if o["in"] == side and not high and o["up"][0] <= 0]
            runs = box(a0, 0, a1, 1).difference(unary_union([box(g[0], -1, g[1], 2) for g in gaps]))
            for run in getattr(runs, "geoms", [runs]):
                p, q = (PLACE[side](a, b1 if high else 0) for a in run.bounds[::2])
                away = MIDDLE - (p + q) / 2
                out = Vector((math.copysign(1, away.x), 0, 0)) if side in ("left", "right") else Vector((0, math.copysign(1, away.y), 0))
                moulding(profile, p, q, out, strip["of"])
    for o in ROOM["openings"]:
        opening(o, PLACE[o["in"]], MIDDLE)
    if boards := ROOM.get("boards"):
        flat(SHAPE["floor"], lambda a, b: at(a, -0.012, b), "gap", MIDDLE)
        wide = (RIGHT - LEFT) / boards["count"]
        for i in range(boards["count"]):
            x = LEFT + i * wide
            block(x + 0.0015, x + wide - 0.0015, -FRONT, WALL, -0.03, 0, boards["of"], bevel=0.0018, grain=(0, 1, 0))
    if beams := ROOM.get("beams"):
        a, b = (Vector((x, 0, top(x))) for x in (LEFT - 0.02, RIGHT + 0.1))
        for beam in (*({"at": z} for z in beams["at"]), *beams.get("others", [])):
            z = beam["at"]
            shift = Vector((0, -z, 0))
            name = beams["of"] + ("@front" if z < NEAR else "")
            bar(a + shift, b + shift, (0, 1, 0), beam.get("wide", beams["wide"]), beam.get("deep", beams["deep"]), name, bevel=0.006)
        for t in beams.get("seams", []):  # where the boards of the ceiling meet
            x = LEFT + (RIGHT - LEFT) * t
            bar((x, WALL, top(x)), (x, -FRONT, top(x)), (1, 0, -SLOPE), *beams.get("batten", (0.008, 0.006)), ROOM["sides"]["ceiling"], bevel=0)
    for block_ in ROOM.get("solids", []):
        solid(block_)
    for other in ROOM.get("beyond", []):
        beyond(other)


def lay(mat: str, about: dict):
    """The joints of the tiles where they are in the house: a corner where they cross, their size and turn come from the description."""
    turn, (x, y, z) = math.radians(about.get("turn", 0)), about["at"]
    wide, high = np.array(about["tile"]) * MATERIALS[mat]["tiles"]  # so much of the room is in one picture
    for ob in (p for p in parts if p["mat"] == mat):
        layer = ob.data.uv_layers["tile"]
        for face in ob.data.polygons:
            n = face.normal
            for i in face.loop_indices:
                p = ob.matrix_world @ ob.data.vertices[ob.data.loops[i].vertex_index].co - at(x, y, z)
                a, b = (p.x, p.y) if abs(n.z) > 0.7 else (p.x if abs(n.y) > 0.7 else p.y, p.z)
                if abs(n.z) > 0.7:
                    a, b = a * math.cos(turn) + b * math.sin(turn), b * math.cos(turn) - a * math.sin(turn)
                layer.data[i].uv = (a / wide, b / high)


def solid(o: dict):
    """A piece of wall that stands free, a half wall, a counter: a block with a material for every face."""
    (x0, x1), (y0, y1), (z0, z1) = o["x"], o["y"], o["z"]
    middle = at((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2)
    ground = box(x0, z0, x1, z1)
    r, k = o.get("round", 0), o.get("round-back", 0)  # its left corners, at the front and at the back
    curves = []
    for radius, z, way in ((r, z1, 1), (k, z0, -1)):
        if radius:
            low, high = sorted((z - way * radius, z))
            ground = ground.difference(box(x0, low, x0 + radius, high)).union(ground.intersection(Point(x0 + radius, z - way * radius).buffer(radius)))
            curves.append([(x0 + radius - radius * math.cos(a), z - way * radius + way * radius * math.sin(a)) for a in np.linspace(0, math.pi / 2, 9)])
    if edge := o.get("edge"):  # a worktop: round all along
        corner = [(x0 + r - r * math.cos(a), z1 - r + r * math.sin(a)) for a in np.linspace(0, math.pi / 2, 9)] if r else [(x0, z1)]
        slab([(x, -z) for x, z in [(x0, z0), *corner, (x1, z1), (x1, z0)]], y0, y1, edge, o["of"])
        return
    faces = {
        "left": (box(z0 + k, y0, z1 - r, min(y1, top(x0))), lambda a, b: at(x0, b, a), (-1, 0, 0)), "right": (box(z0, y0, z1, min(y1, top(x1))), lambda a, b: at(x1, b, a), (1, 0, 0)),
        "front": (box(x0 + r, y0, x1, y1).intersection(SHAPE["behind"]), lambda a, b: at(a, b, z1), (0, -1, 0)), "back": (box(x0 + k, y0, x1, y1).intersection(SHAPE["behind"]), lambda a, b: at(a, b, z0), (0, 1, 0)),
        "top": (ground, lambda a, b: at(a, y1, b), (0, 0, 1)), "under": (ground, lambda a, b: at(a, y0, b), (0, 0, -1)),
    }  # fmt: skip
    for name, (shape, place, out) in faces.items():
        if x1 >= RIGHT and name == "right" or (name == "top" and y1 >= TOP) or (name == "under" and y0 <= 0):
            continue  # against the ceiling, on the floor
        mat = o.get("sides", {}).get(name, o["of"])
        flat(shape, place, mat, middle + Vector(out) * 9)
        if name in o.get("skirting", []):
            a0, b0, a1, _ = shape.bounds
            thick = PROFILES["skirting"][1][-1][0]  # so far it goes on, to meet the next one at the corner
            moulding(PROFILES["skirting"][1], place(a0 - thick, b0), place(a1 + thick, b0), Vector(out), next(s["of"] for s in ROOM["strips"] if s["shape"] == "skirting"))
    for turn in curves:  # in one piece: strips of their own would be too narrow for a picture of light
        rows = [[at(a, y0, b) for a, b in turn], [at(a, min(y1, top(a)), b) for a, b in turn]]
        net(rows, o["of"], "room", turned=(rows[0][1] - rows[0][0]).cross(rows[1][0] - rows[0][0]).dot(rows[0][0] - middle) < 0)


def gate(o: dict, corner, across, up, out):
    """A sliding burglar gate in the front of an opening."""
    g, ((a0, a1), (b0, b1)) = o["gate"], (o["along"], o["up"])
    spot = lambda a, b, deep=0.0: corner + across * (a - a0) + up * (b - b0) + out * deep
    edge = 0.002 if "in" in o else 0  # round the corner, in the room beyond, nobody comes near enough to see it
    piece = lambda p, q, side, wide, deep: bar(p, q, side, wide, deep, g["of"], bevel=edge, segments=1)
    f, s, w = g["frame"], g["stile"], g["upright"]
    for a in (a0 + f / 2, a1 - f / 2, g["meets"] - s / 2, g["meets"] + s / 2):
        piece(spot(a, b0), spot(a, b1), across, f if a in (a0 + f / 2, a1 - f / 2) else s * 0.96, 0.045)
    for b in (b0 + f / 4, b1 - f / 2):
        piece(spot(a0, b), spot(a1, b), up, f / 2 if b < b1 - f else f, 0.05)
    uprights: list = []
    for low, high in ((a0 + f, g["meets"] - s), (g["meets"] + s, a1 - f)):
        n = max(1, round((high - low) / g["pitch"]))
        bars = np.linspace(low, high, n + 1)
        uprights += list(bars)
        for a in bars[1:-1]:
            piece(spot(a, b0 + 0.02), spot(a, b1 - f), across, w, 0.02)
        for a, c in zip(bars, bars[1:], strict=False):
            for b in g["rows"]:
                for lean in (-1, 1):  # one lies before the other
                    p, q = spot(a, b - lean * g["cross"] / 2, 0.02 + 0.002 * lean), spot(c, b + lean * g["cross"] / 2, 0.02 + 0.002 * lean)
                    bar(p, q, (q - p).cross(out).normalized(), 0.014, 0.004, g["of"], bevel=0)
    front = -0.001 if across.cross(up).dot(out) > 0 else -0.046  # the side that you see
    studs = [(a, b + h * g["cross"] / 2) for a in uprights for b in g["rows"] for h in (-1, 1)] if "rivets" in g else []
    for a, b in studs:
        flat(Point(a, b).buffer(0.005, 2), lambda u, v: spot(u, v, front + (0.025 if front < -0.04 else 0)), g["rivets"], corner - out)
    for b in g.get("locks", []):
        plate, a = g.get("rivets", g["of"]), g["meets"] - s / 2
        flat(box(a - 0.004, b - 0.018, a + 0.004, b + 0.018).buffer(0.009, 4), lambda u, v: spot(u, v, front - 0.002), plate, corner - out)
        flat(box(a - 0.001, b - 0.008, a + 0.001, b + 0.008).buffer(0.003, 2), lambda u, v: spot(u, v, front - 0.003), "gap", corner - out)


def opening(o: dict, place, inside):
    """A hole in a side: its reveal, and for a window its frame, its bars, the sky and what you see."""
    (a0, a1), (b0, b1) = o["along"], o["up"]
    rim = [place(a, b) for a, b in ((a0, b0), (a1, b0), (a1, b1), (a0, b1))]
    middle = sum(rim, Vector()) / 4
    across, up = (rim[1] - rim[0]).normalized(), (rim[3] - rim[0]).normalized()
    out = across.cross(up)
    if out.dot(inside - middle) > 0:
        out = -out
    deep = out * o["deep"]
    for i, (p, q) in enumerate(zip(rim, rim[1:] + rim[:1], strict=True)):
        if i == 0 and b0 <= 0 and "sky" not in o:
            continue  # you walk through it
        if i == 2 and b1 >= TOP and "sky" not in o:
            continue  # the ceiling of what is beyond goes on to here
        of = o.get("sill", o["reveal"]) if i == 0 else o["reveal"]
        bm = bmesh.new()
        f = bm.faces.new([bm.verts.new(v) for v in (p, q, q + deep, p + deep)])
        f.normal_update()
        if f.normal.dot(middle - f.calc_center_median()) < 0:
            f.normal_flip()
        finish(new_object(of, bm), of, "room")
    if "frame" in o:
        n, m, wood = o["panes"]
        thick, back = 0.055, out * (o["deep"] * 0.75)

        def rail(p, q, side):
            """Wood from p to q, of which ``side`` is the way to its other edge."""
            bar(p + side * wood / 2 + back, q + side * wood / 2 + back, side if side.cross(q - p).dot(out) > 0 else -side, wood, thick, o["frame"], bevel=0.004, segments=1 if "gate" in o else 2)  # a gate stands before it

        wide, high = (rim[1] - rim[0]).length, (rim[3] - rim[0]).length
        rail(rim[0], rim[1], up)
        rail(rim[3], rim[2], -up)
        for i in range(n + 1):
            x = i * wide / n
            shift = 0 if i == 0 else -wood if i == n else -wood / 2
            rail(rim[0] + across * (x + shift), rim[3] + across * (x + shift), across)
        for j in range(1, m):
            rail(rim[0] + up * (j * high / m - wood / 2), rim[1] + up * (j * high / m - wood / 2), up)
        if "gate" in o:
            gate(o, rim[0], across, up, out)
        elif "bars" in o:
            trellis(rim[0] + out * 0.03, rim[1] - rim[0], high, o["bars"][0])
    if "sky" in o:
        SKIES.append(([p + out * (o["deep"] + 0.01) for p in rim], o["sky"], -out))
        ob = dome(middle, out, up if abs(up.z) > 0.7 else Vector((0, 1, 0)), 4, o["shows"])
        beyond_ = [ob]
        for screen in o.get("outside", []):  # a fence, a wall, the ground: flat, and as far away as it is
            far, (z0, z1), (y0, y1) = screen["far"], screen["along"], screen["up"]
            near = screen.get("near", far)  # what lies on the ground runs from there
            spot = lambda a, b, f: rim[0] + across * (a - a0) + up * (b - b0) + out * f
            turn = across.cross(up).dot(out) > 0
            corners = [spot(z0, y0, near), spot(z1, y0, near), spot(z1, y1, far), spot(z0, y1, far)]
            beyond_.append(ob := sheet(corners[::-1] if turn else corners, screen["of"], "outside", uv=True))
            if tile := screen.get("tile"):
                for loop, (u, v) in zip(ob.data.uv_layers["tile"].data, ((0, 0), (1, 0), (1, 1), (0, 1))[:: -1 if turn else 1], strict=True):
                    loop.uv = (u * (z1 - z0) / tile[0], v * (y1 - y0) / tile[1])
        for ob in beyond_:
            for ray in ("diffuse", "shadow", "transmission", "volume_scatter"):  # a picture lights nothing
                setattr(ob, f"visible_{ray}", False)


def beyond(o: dict):
    """What you see through a passage: a second small room."""
    (x0, x1), (z0, z1), high, of = o["x"], o["z"], o["high"], o["of"]
    inside = at((x0 + x1) / 2, high / 2, (z0 + z1) / 2)
    window = o.get("window")
    far = box(x0, 0, x1, high).difference(hole(window)) if window else box(x0, 0, x1, high)
    # Through the passage as well, and a hair over the edge, behind what is there: where they only touch, specks show between them.
    until, hair = -WALL + 0.001, 0.0005
    flat(box(x0, z0, x1, until), lambda a, b: at(a, -hair, b), of["floor"], inside, grain=(0, 1, 0))
    flat(box(x0, z0, x1, until), lambda a, b: at(a, high + hair, b), of["ceiling"], inside)
    flat(box(z0, 0, z1, high), lambda a, b: at(x0, b, a), of["left"], inside)
    flat(box(z0, 0, z1, high), lambda a, b: at(x1, b, a), of["right"], inside)
    flat(far, lambda a, b: at(a, b, z0), of["far"], inside)
    if window:
        opening(window, lambda a, b: at(a, b, z0), inside)


# ------------------------------------------------------------------------------ the bookcase


def up(points) -> list[tuple[float, float]]:
    """Millimetres from the top left -> metres from the floor."""
    return [(x * MM, H - y * MM) for x, y in points]


def carcass():
    about = ROOM["bookcase"]
    outline = Polygon(up(UNIT["outline"]))
    if 0 < (gap := -ROOM["box"]["left"]) < 0.01:  # no slit of light between it and the wall
        outline = outline.union(translate(outline, -gap - 0.001))
    holes = unary_union([Polygon(up(c["polygon"])) for c in UNIT["compartments"]])
    frame = outline.difference(holes)
    k = W / MM / about["of"]  # what follows was read off a survey with this width
    posts = unary_union([box(a * k * MM, -1, b * k * MM, H + 1) for a, b in about["posts"]])
    if lid := about.get("lid"):
        # a wide board lies along the slope, on top of what was measured
        edge = up(UNIT["outline"][1:4])
        steep = (edge[0][1] - edge[2][1]) / (edge[2][0] - edge[0][0])
        a, b = edge[0][1] + steep * (edge[0][0] + 0.004), edge[0][1] - steep * (W + 0.004 - edge[0][0])
        slope = Polygon([(-0.004, a - 0.012), (W + 0.004, b - 0.012), (W + 0.004, b + lid), (-0.004, a + lid)])
        plank = slope.difference(holes).difference(posts.intersection(box(-1, -1, 3, b + lid)))
        board(plank, about["paint"], -0.004, D, "case", (1, 0, -steep))
        frame = frame.difference(plank)
    whole = lambda s: s.buffer(-0.003, join_style="mitre").buffer(0.003, join_style="mitre")  # no slivers where saw cuts just miss each other
    board(whole(frame.intersection(posts)), about["paint"], -0.002, D, "case", (0, 0, 1))
    board(whole(frame.difference(posts)), about["paint"], 0.001, D, "case", (1, 0, 0))
    front = Vector((W / 2, -3, H / 2))
    flat(outline.buffer(-0.001), lambda x, z: Vector((x, D - 0.006, z)), about["back"], front, "case", (1, 0, 0))
    for patch in about.get("patches", []):
        flat(Polygon(up([(x * k, y * k) for x, y in patch["outline"]])), lambda x, z: Vector((x, D - 0.008, z)), patch["of"], front, "case", (1, 0, 0))


# -------------------------------------------------------------------------------- the things


def place_of(thing: dict) -> Matrix:
    """Where a thing stands, or where it stands on another."""
    here = Matrix.Translation(at(*thing["at"])) @ Matrix.Rotation(math.radians(thing.get("turn", 0)), 4, "Z")
    here = here @ Matrix.Scale(thing.get("scale", 1), 4)
    return place_of(next(t for t in ROOM["things"] if t["id"] == thing["on"])) @ here if "on" in thing else here


def make(kind: str, size=None) -> list:
    """The pieces of a kind of thing, in its own coordinates; what is known about it goes in KNOWN."""
    shell_ = parts[:]
    parts.clear()
    about = kinds.KINDS.get(kind) or {"shape": kind}
    known = kinds.SHAPES[about["shape"]](about.get("size", size), **{k: v for k, v in about.items() if k not in ("shape", "size", "blocks")})
    KNOWN[kind] = {"size": about.get("size", size), **(known or {}), **{k: v for k, v in about.items() if k == "blocks"}}
    pieces = parts[:]
    parts[:] = shell_
    for piece in pieces:
        piece.hide_render = True  # they wait at the origin; the bake is of the empty room, and a still puts copies in their places
    bpy.context.view_layer.update()
    corners = np.array([p.matrix_world @ Vector(c) for p in pieces for c in p.bound_box])[:, [0, 2, 1]] * [1, 1, -1]
    shades[kind] = KNOWN[kind]["blocks"] if "blocks" in KNOWN[kind] else [[*corners.min(axis=0).round(3).tolist(), *corners.max(axis=0).round(3).tolist()]]
    return pieces


KNOWN: dict[str, dict] = {}  # by kind: its size and where its bulb is
shades: dict[str, list] = {}  # by kind: boxes that are roughly its shape, for the shade it throws near it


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


def sun_way(hour: float) -> Vector:
    """Which way the sunlight goes at this hour: from the middle of the window to where it lands."""
    lands = ROOM["sun"]["lands"]
    window = ROOM["window"]
    middle = np.add(window["at"], np.add(window["across"], window["up"]) / 2)
    land = [np.interp(hour, [k[0] for k in lands], [k[i] for k in lands]) for i in (1, 2, 3)]
    return at(*np.subtract(land, middle)).normalized()


SKY = 70  # watts for each square metre of open sky


def light(source: str):
    """One source alone; light adds up, so the app mixes them by the hour (app/src/twin/hours.ts).
    "sky": through every opening. "lamp-cage": the thing of that name. "sun-17": the sun of that hour, white
    and so strong that a white wall which faces it gives back one. "none"."""
    for ob in [o for o in scene.objects if o.type == "LIGHT"]:
        bpy.data.objects.remove(ob)
    name, _, which = source.partition("-")
    if name == "sky":
        for (a, b, _, d), share, inwards in SKIES:
            wide, high = (b - a).length, (d - a).length
            ob = lamp("AREA", "sky", (b + d) / 2, SKY * share * wide * high, ROOM.get("skylight", (0.88, 0.95, 1.0)), wide, size_y=high)
            x = (b - a).normalized()
            ob.rotation_euler = Matrix((x, (-inwards).cross(x), -inwards)).transposed().to_euler()
            ob.visible_camera = ob.visible_glossy = False  # what mirrors a window shows what is outside
    elif name == "sun":
        lamp("SUN", "sun", (0, 0, 5), math.pi * ROOM["window"]["clear"], (1, 1, 1), math.radians(0.9)).rotation_euler = sun_way(float(which)).to_track_quat("-Z", "Y").to_euler()
    elif name == "lamp":
        thing = next(t for t in ROOM["things"] if t["id"] == which)
        given = thing["light"]
        ob = lamp("POINT", "lamp", place_of(thing) @ at(*given["at"]), given["watts"], given["colour"], given["radius"])
        if "aim" in given:
            shaded(ob, place_of(thing).to_3x3() @ at(*given["aim"]), given.get("narrow", 1), given.get("soft", 0))


def shaded(ob, aim: Vector, narrow: float, soft: float):
    """Out of a cup the light falls off as the cosine to a power, and nothing goes backwards; `soft` is what still spills over its rim."""
    data = ob.data
    data.use_nodes = True
    nodes, links = data.node_tree.nodes, data.node_tree.links
    way, dot, spill, only, power = nodes.new("ShaderNodeNewGeometry"), nodes.new("ShaderNodeVectorMath"), nodes.new("ShaderNodeMath"), nodes.new("ShaderNodeMath"), nodes.new("ShaderNodeMath")
    dot.operation, spill.operation, only.operation, power.operation = "DOT_PRODUCT", "MULTIPLY_ADD", "MAXIMUM", "POWER"
    spill.inputs[1].default_value, spill.inputs[2].default_value = 1 / (1 + soft), soft / (1 + soft)
    dot.inputs[1].default_value = aim.normalized()  # `Incoming` of a lamp is the way from it to what it lights
    only.inputs[1].default_value, power.inputs[1].default_value = 0, narrow
    links.new(way.outputs["Incoming"], dot.inputs[0])
    links.new(dot.outputs["Value"], spill.inputs[0])
    links.new(spill.outputs[0], only.inputs[0])
    links.new(only.outputs[0], power.inputs[0])
    shine = next(n for n in nodes if n.type == "EMISSION")
    links.new(power.outputs[0], shine.inputs["Strength"])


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
    scene.view_settings.view_transform = "Raw"


def complete():
    """What follows from the description, for the app and the bake: the window that the sun comes through,
    and where the bulb is in every lamp."""
    o = next(o for o in ROOM["openings"] if o["id"] == ROOM["sun"]["through"])
    back = lambda v: [round(v.x, 4), round(v.z, 4), round(-v.y, 4)]
    p, q, r = (PLACE[o["in"]](a, b) for a, b in ((o["along"][0], o["up"][0]), (o["along"][1], o["up"][0]), (o["along"][0], o["up"][1])))
    if (q - p).cross(r - p).dot(MIDDLE - p) < 0:  # across x up points into the room
        p, q, r = q, p, q + r - p
    ROOM["window"] = {"at": back(p), "across": back(q - p), "up": back(r - p), "panes": o["panes"], "bars": o.get("bars", [0, 0]), "deep": o["deep"], "lands": ROOM["sun"]["lands"], "sky": round(SKY * o["sky"] * (q - p).length * (r - p).length, 1)}
    ROOM["window"]["clear"] = ROOM["sun"].get("clear", 1)
    ROOM["window"]["dusk"] = ROOM["sun"].get("dusk", 1)
    if g := o.get("gate"):  # where its bars are, along the window: first and how far apart, on both sides of where it meets
        a0, a1 = o["along"]
        turned = abs(back(p)[2 if o["in"] in ("left", "right") else 0] - a0) > 0.001  # it is counted from the other end
        sides = []
        for low, high in ((a0 + g["frame"], g["meets"] - g["stile"]), (g["meets"] + g["stile"], a1 - g["frame"])):
            step = (high - low) / max(1, round((high - low) / g["pitch"]))
            sides.append([round(a1 - high if turned else low - a0, 4), round(step, 4)])
        meets = a1 - g["meets"] if turned else g["meets"] - a0
        ROOM["window"]["gate"] = {"sides": sides[::-1] if turned else sides, "meets": round(meets, 4), "upright": g["upright"], "stile": g["stile"], "frame": g["frame"]}
    for thing in ROOM["things"]:
        if "light" in thing:
            known = KNOWN[thing["kind"]]
            glass = {"bulb": known["glass"]} if "glass" in known else {}  # a bulb that you see; the app draws it, because it shines
            shade = {k: known[k] for k in ("aim", "face") if k in known}  # which way it looks, and how large the round is that shines
            thing["light"] = {"at": known["bulb"], "radius": known["radius"], **glass, **shade, **thing["light"]}


# The living ones the app draws itself; only a still needs a likeness of them.
things = {k: make(k, size) for k, size in {t["kind"]: t.get("size") for t in ROOM["things"]}.items() if TASK == "still" or k not in kinds.ALIVE}
complete()
carcass()
shell()
for tiles in ROOM.get("laid", {}).items():
    lay(*tiles)
(WORK / SCENE).mkdir(exist_ok=True)
(WORK / SCENE / "room.json").write_text(json.dumps(ROOM, separators=(",", ":")))
print("shell", len(parts), "faces", sum(len(p.data.polygons) for p in parts), "kinds of things", len(things), flush=True)

if __name__ == "__main__":
    import importlib

    me = sys.modules[__name__]
    if TASK == "still":
        importlib.import_module("still").run(me, sys.argv[6:])
    elif TASK == "things":
        importlib.import_module("bake").things(me)
    else:
        importlib.import_module("bake").run(me, fine="--fine" in sys.argv)
