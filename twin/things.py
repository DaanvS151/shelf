"""What stands, lies and hangs in a room: one function for each shape.

A kind is a name in things.json: a shape from here, its size [wide, high, deep] and its material.
Every thing is made in coordinates of its own, in metres: the origin is where it touches the
floor, the wall or the ceiling, its front looks along -y, z is up. A room only says which kind
stands where (rooms/*.json).

What a function returns is known about the kind, in the app's axes: ``bulb``, where its light comes
from, and ``blocks``: a few boxes [x0, y0, z0, x1, y1, z1] that are roughly its shape, for the soft
shadow on what is near it. Without them the app takes the box round the whole.
"""

import json
import math
from pathlib import Path

import bmesh
import numpy as np
from mathutils import Matrix, Vector

from shapes import ball, block, finish, lathe, new_object, rod, sheet

# These the app draws itself, because they move (app/src/twin/decor); here they are for the pictures.
ALIVE = {"ball", "clock", "chess"}

KINDS = json.loads((Path(__file__).parent / "things.json").read_text())
SHAPES = {}


def shape(make):
    SHAPES[make.__name__.rstrip("_").replace("_", "-")] = make
    return make


def face(points, mat, uv=True):
    return sheet(points, mat, "thing", uv=uv)


def cloth(rows, mat):
    """A net of points as cloth, round where its first and last column meet."""
    bm = bmesh.new()
    net = [[bm.verts.new(p) for p in row] for row in rows]
    for a, b in zip(net, net[1:], strict=False):
        for i in range(len(a) - 1):
            bm.faces.new((a[i], a[i + 1], b[i + 1], b[i]))
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
    return finish(new_object(mat, bm), mat, "thing", (0, 0, 1), smooth=True)


@shape
def rug(size, of="rug", edge="linen"):
    """A rug with a little thickness, bound along its edges in yarn of the colour ``edge``."""
    x, z, y = size[0] / 2, size[1], size[2] / 2
    block(-x, x, -y, y, 0.001, z, edge, "thing", bevel=z * 0.4)
    e = 0.003
    face([(-x + e, -y + e, z + 0.0004), (x - e, -y + e, z + 0.0004), (x - e, y - e, z + 0.0004), (-x + e, y - e, z + 0.0004)], of)


@shape
def light_switch(size, of="white", holes=0):
    """A plate on the wall with a lever, or with ``holes`` for so many plugs."""
    x, z = size[0] / 2, size[1] / 2
    block(-x, x, -0.011, 0, -z, z, of, "thing", bevel=0.003)
    if not holes:
        block(-0.01, 0.01, -0.017, -0.009, -0.015, 0.015, of, "thing", bevel=0.002)
    for i in range(holes):
        for a, b, r in ((0, 0.012, 0.004), (-0.011, -0.007, 0.003), (0.011, -0.007, 0.003)):
            c = (i - (holes - 1) / 2) * 0.042 + a
            face([(c - r, -0.0113, b - r), (c + r, -0.0113, b - r), (c + r, -0.0113, b + r), (c - r, -0.0113, b + r)], "gap")


@shape
def wall_lamp(size, of="brass"):
    """An upright bowl of opal glass before a brass plate; the origin is on the wall, behind its middle."""
    wide, high, deep = size
    block(-0.028, 0.028, -0.016, 0, -high * 0.24, high * 0.24, of, "thing", bevel=0.005)
    rod((0, 0, 0), (0, -deep * 0.55, 0), 0.007, of, "thing", sides=10)
    ball((0, -deep * 0.98, 0), 0.008, of, "thing", fine=2)
    # a shallow dish, seen from the side of its rim: open towards the wall
    rings = []
    for t in np.linspace(0, 1, 9):
        a = t * math.pi / 2
        rings.append([(wide / 2 * math.sin(a) * math.cos(q), -deep * (0.36 + 0.60 * math.cos(a)), high / 2 * math.sin(a) * math.sin(q)) for q in np.linspace(0, 2 * math.pi, 49)])
    cloth(rings, "opal")
    return {"bulb": [0, 0, deep * 0.5], "radius": 0.05}


@shape
def table_lamp(size, of="clay"):
    """A linen shade on a turned foot."""
    wide, tall, _ = size
    f = tall * 0.52
    lathe([(f * 0.30, 0), (f * 0.31, f * 0.05), (f * 0.22, f * 0.09), (f * 0.33, f * 0.24), (f * 0.37, f * 0.40), (f * 0.30, f * 0.62), (f * 0.14, f * 0.82), (f * 0.10, f)], (0, 0, 0), of, "thing", sides=36)
    rod((0, 0, f), (0, 0, tall * 0.8), 0.005, "brass", "thing", sides=8)
    turn = np.linspace(0, 2 * math.pi, 49)
    cloth([[(r * math.cos(a), r * math.sin(a), h) for a in turn] for r, h in ((wide / 2, tall * 0.50), (wide * 0.47, tall * 0.62), (wide * 0.40, tall * 0.82), (wide * 0.35, tall))], "linen")
    return {"bulb": [0, tall * 0.72, 0], "radius": 0.02}


@shape
def ceiling_lamp(size, of="opal"):
    r, drop = size[0] / 2, size[1]
    lathe([(0.0, -drop), (r * 0.5, -drop * 0.88), (r * 0.86, -drop * 0.53), (r, 0.0)], (0, 0, 0), of, "thing", sides=32)
    return {"bulb": [0, -drop - 0.03, 0], "radius": 0.05}


@shape
def stool(size, of="table-dark"):
    """Three legs and a round top."""
    r, tall = size[0] / 2, size[1]
    lathe([(r * 0.96, 0), (r, 0.006), (r, 0.022), (r * 0.97, 0.028)], (0, 0, tall - 0.028), of, "thing", sides=40)
    for i in range(3):
        a = i * 2.094 + 0.4
        out, up = Vector((math.cos(a), math.sin(a), 0)), Vector((0, 0, 1))
        rod(out * r * 0.88 + up * 0.002, out * r * 0.52 + up * (tall - 0.027), 0.011, of, "thing", sides=10)
    k = r * 0.7
    legs = [[x * k - 0.012, 0, z * k - 0.012, x * k + 0.012, tall - 0.03, z * k + 0.012] for x, z in ((math.cos(i * 2.094 + 0.4), -math.sin(i * 2.094 + 0.4)) for i in range(3))]
    return {"blocks": [[-r * 0.88, tall - 0.028, -r * 0.88, r * 0.88, tall, r * 0.88], *legs]}


@shape
def book(size, of="cloth-red"):
    """A closed book that lies: two boards, a round back, pages between."""
    x, z, y = size[0] / 2, size[1], size[2] / 2
    for low in (0.0, z - 0.003):
        block(-x, x, -y, y, low, low + 0.003, of, "thing", bevel=0.001)
    block(-x + 0.003, x - 0.004, -y + 0.004, y - 0.004, 0.003, z - 0.003, "paper", "thing")
    rows = [[(-x - 0.004 * math.sin(a), sy, z / 2 - z / 2 * math.cos(a)) for sy in (-y, y)] for a in np.linspace(0, math.pi, 7)]
    cloth(rows, of)


@shape
def picture(size, of="painting"):
    """In a frame, on a wall."""
    x, z, w = size[0] / 2, size[1] / 2, 0.045
    for x0, x1, z0, z1 in ((-x, x, -z, -z + w), (-x, x, z - w, z), (-x, -x + w, -z + w, z - w), (x - w, x, -z + w, z - w)):
        block(x0, x1, -size[2], 0, z0, z1, "table-dark", "thing", bevel=0.004)
    y, x, z = -size[2] * 0.6, x - w, z - w
    face([(-x, y, -z), (x, y, -z), (x, y, z), (-x, y, z)], of)


@shape
def chess_table(size, of="table-dark"):
    """Square, on four tapering legs, with the board let into its top."""
    h, tall = size[0] / 2, size[1]
    block(-h, h, -h, h, tall - 0.028, tall, of, "thing", bevel=0.004)
    b = h * 0.74
    face([(-b, -b, tall + 0.0006), (b, -b, tall + 0.0006), (b, b, tall + 0.0006), (-b, b, tall + 0.0006)], "chessboard")
    for sx in (-1, 1):
        for sy in (-1, 1):
            foot = Vector((sx * (h - 0.049), sy * (h - 0.049), 0))
            lathe([(0.022, 0.0), (0.030, 0.012), (0.026, 0.02), (0.036, tall - 0.12), (0.042, tall - 0.10), (0.042, tall - 0.028)], foot, of, "thing", sides=4, turn=math.pi / 4)
    for turn in range(4):
        spin = Matrix.Rotation(turn * math.pi / 2, 3, "Z")
        c = spin @ Vector((0, -(h - 0.044), 0))
        lx, ly = (h - 0.07, 0.009) if turn % 2 == 0 else (0.009, h - 0.07)
        block(c.x - lx, c.x + lx, c.y - ly, c.y + ly, tall - 0.105, tall - 0.028, of, "thing")
    q = h - 0.049
    legs = [[x - 0.025, 0, z - 0.025, x + 0.025, tall - 0.1, z + 0.025] for x in (-q, q) for z in (-q, q)]
    return {"blocks": [[-h, tall - 0.028, -h, h, tall, h], [-h + 0.03, tall - 0.105, -h + 0.03, h - 0.03, tall - 0.028, h - 0.03], *legs]}


@shape
def stand_in(size, of="white", hangs=False, on_wall=False, body=None):
    """A plain block of the right size, for a kind that nobody has made yet. What `hangs` has its origin on the
    ceiling and a `body` that high at the end of its flex; what is `on_wall` has it on the wall, behind its middle."""
    (x, y), high = (size[0] / 2, size[2] / 2), size[1]
    if hangs:
        rod((0, 0, 0), (0, 0, body - high), 0.003, "iron", "thing", sides=6)
        lathe([(x * 0.3, body - high), (x, 0.35 * body - high), (x * 0.8, -high)][::-1], (0, 0, 0), of, "thing", sides=10)
        return {"bulb": [0, body * 0.4 - high, 0], "radius": 0.03, "blocks": []}
    if on_wall:
        block(-x, x, -size[2], 0, -high / 2, high / 2, of, "thing", bevel=0.01)
    else:
        block(-x, x, -y, y, 0.001, high, of, "thing", bevel=0.01)


# More shapes, each kind of work in a file of its own; they add themselves to SHAPES.
import drapery  # noqa: E402, F401
import fittings  # noqa: E402, F401
import plants  # noqa: E402, F401
import seating  # noqa: E402, F401

PIECES = {  # outlines of turned chessmen: (radius, height) as parts of the height of a king
    "pawn": (0.52, [(0.20, 0), (0.20, 0.10), (0.13, 0.18), (0.08, 0.52), (0.13, 0.60), (0.07, 0.64), (0.13, 0.80), (0.09, 0.95), (0.02, 1)]),
    "rook": (0.60, [(0.21, 0), (0.21, 0.10), (0.14, 0.18), (0.11, 0.66), (0.17, 0.74), (0.17, 1.0), (0.12, 1.0), (0.12, 0.9)]),
    "knight": (0.70, [(0.19, 0), (0.19, 0.09), (0.12, 0.2), (0.10, 0.4), (0.15, 0.62), (0.13, 0.85), (0.05, 1)]),
    "bishop": (0.80, [(0.18, 0), (0.18, 0.08), (0.11, 0.16), (0.06, 0.58), (0.11, 0.64), (0.06, 0.68), (0.10, 0.82), (0.05, 0.95), (0.02, 1)]),
    "queen": (0.92, [(0.17, 0), (0.17, 0.07), (0.11, 0.15), (0.055, 0.66), (0.10, 0.71), (0.06, 0.75), (0.105, 0.93), (0.05, 0.97), (0.02, 1)]),
    "king": (1.0, [(0.16, 0), (0.16, 0.07), (0.11, 0.15), (0.055, 0.66), (0.10, 0.71), (0.06, 0.75), (0.10, 0.90), (0.03, 0.93), (0.03, 1)]),
}
ROW = ["rook", "knight", "bishop", "queen", "king", "bishop", "knight", "rook"]


def man(name, tall, at, mat):
    lathe([(r * tall, z * tall) for r, z in PIECES[name][1]], at, mat, "thing", sides=16)


@shape
def chess(size):
    """The men at the start of a game; the origin is the middle of the board."""
    step, king = 0.051, 0.085  # as the app sets them out
    for col, name in enumerate(ROW):
        for row, what, mat in ((0, name, "man-light"), (1, "pawn", "man-light"), (6, "pawn", "man-dark"), (7, name, "man-dark")):
            man(what, king * PIECES[what][0], ((3.5 - col) * step, (row - 3.5) * step, 0.0006), mat)


ORNAMENTS = [  # what the library calls them; the first that fits
    ("flowers", "flower"), ("sphere", "tin with flowers"), ("freshener", "air freshener"), ("figure", "buddha"), ("figure", "owl"),
    ("tin", "green tin"), ("box", "wooden box"), ("men", "chess pieces"), *((name, f"chess {name}") for name in PIECES), ("pawn", "chess piece"),
]  # fmt: skip


def ornament(called: str) -> str | None:
    """What kind of ornament goes by this name."""
    return next((name for name, words in ORNAMENTS if words in called.lower()), None)


def on_a_shelf(what: str, wide: float, tall: float):
    """The ornaments of the library, simply: the app draws better ones, that can be played with."""
    if what == "flowers":
        r = wide * 0.36
        lathe([(r * 0.62, 0), (r * 0.9, tall * 0.22), (r, tall * 0.45), (r * 0.98, tall * 0.68), (r * 1.04, tall * 0.72), (r * 0.9, tall * 0.72), (r * 0.86, tall * 0.6)], (0, 0, 0), "terracotta", "thing")
        for i in range(60):
            a, q = i * 2.4, r * 0.95 * math.sqrt((i + 0.5) / 60)
            ball((q * math.cos(a), q * math.sin(a), tall * (0.80 + 0.09 * math.cos(q / r * 2.2))), r * 0.17, "petals", "thing", fine=1, squash=0.7)
    elif what == "sphere":
        ball((0, 0, tall / 2), tall / 2, "tin", "thing", fine=4)
    elif what == "freshener":
        block(-0.042, 0.042, -0.04, 0.04, 0, tall, "white", "thing", bevel=0.018)
    elif what == "figure":
        r = wide * 0.42
        lathe([(r, 0), (r * 1.05, tall * 0.12), (r * 0.8, tall * 0.34), (r * 0.68, tall * 0.56), (r * 0.42, tall * 0.66), (r * 0.46, tall * 0.80), (r * 0.34, tall * 0.93), (r * 0.12, tall)], (0, 0, 0), "stone", "thing")
    elif what == "tin":
        block(-wide / 2, wide / 2, -0.02, 0.02, 0, tall, "tin-green", "thing", bevel=0.006)
    elif what == "box":
        block(-wide / 2, wide / 2, 0, 0.16, 0, tall, "table-dark", "thing", bevel=0.004)
    elif what == "men":
        for i in range(15):
            man("pawn" if i % 2 else ROW[i // 2], tall * (0.75 if i % 2 else 0.95), ((i / 14 - 0.5) * wide * 0.94, 0.012 * (i % 2), 0), "man-dark")
    elif what in PIECES:
        man(what, tall, (0, 0, 0), "man-light")
