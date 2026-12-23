"""Lamps of wire and glass, frames, stools, dishes and what a kitchen has."""

import math

import numpy as np
from mathutils import Matrix, Vector

from shapes import curve, lathe, net, parts, rod, sheet, soft_box, tube
from things import shape


def around(r, z, corners, turn=0.0):
    angles = np.linspace(0, 360, corners, endpoint=False) if isinstance(corners, int) else corners
    return [Vector((r * math.cos(math.radians(a + turn)), r * math.sin(math.radians(a + turn)), z)) for a in angles]


@shape
def wire_cage(size, of="copper", rings=(), corners=6, turn=0.0, facets=False, wire=0.0016, cap=None, rose=None, holder="iron", bulb=0.06, glass=0.034):
    """A bulb in a cage of straight wires, on its flex; the origin is on the ceiling.
    ``rings``: [height above the lowest, radius] from the bottom up, each with the same ``corners`` (how many, or
    their angles). ``facets``: from the middle of each side of the widest ring wires run to the corners above and
    below. ``cap``: [height, radius, corners] of a small ring that holds it all. ``rose``: what the cup on the ceiling is made of."""
    low = -size[1]
    every = [around(r, low + z, corners, turn) for z, r in rings]
    wires = [(a, b) for ring in every for a, b in zip(ring, ring[1:] + ring[:1], strict=True)]
    wires += [pair for one, two in zip(every, every[1:], strict=False) for pair in zip(one, two, strict=True)]
    if facets:
        widest = max(range(len(rings)), key=lambda k: rings[k][1])
        ring = every[widest]
        for i, (a, b) in enumerate(zip(ring, ring[1:] + ring[:1], strict=True)):
            wires += [((a + b) / 2, every[k][j % len(ring)]) for k in (widest - 1, widest + 1) for j in (i, i + 1)]
    crown = low + rings[-1][0]
    if cap:
        crown = low + cap[0]
        small = around(cap[1], crown, cap[2], turn)
        wires += list(zip(small, small[1:] + small[:1], strict=True))
        wires += [(p, min(every[-1], key=lambda q: (q - p).length)) for p in small]
    for a, b in wires:
        tube([a, b], wire, of, sides=4)
    top = crown + 0.034
    if cap:  # a plate between the wires, and the holder above it
        lathe([(0.019, -0.04), (0.021, -0.036), (0.021, -0.002), (0.036, 0.0), (0.036, 0.003), (0.022, 0.004), (0.021, 0.03), (0.006, 0.034)], (0, 0, crown), holder, "thing", sides=20)
    else:
        lathe([(0.021, -0.055), (0.024, -0.05), (0.024, -0.002), (rings[-1][1], 0.0), (rings[-1][1], 0.003), (0.012, 0.005), (0.004, 0.006)], (0, 0, crown), of, "thing", sides=20)
    top = top - 0.004 if cap else crown + 0.004
    lathe([(0.009, 0.0), (0.0085, 0.012), (0.004, 0.03)], (0, 0, top), "iron", "thing", sides=10)
    tube(curve([(0, 0, top + 0.024), (0.002, 0.001, top * 0.6), (-0.001, 0, top * 0.25), (0, 0, -0.012)], 8), 0.0024, "iron")
    lathe([(0.0, -0.045), (0.004, -0.045), (0.009, -0.03), (0.009, -0.02)], (0, 0, 0), "iron", "thing", sides=10)
    lathe([(0.047, -0.021), (0.05, -0.019), (0.05, 0.0)], (0, 0, 0), rose or "white", "thing", sides=24)
    return {"bulb": [0, round(low + bulb, 4), 0], "radius": 0.028, "glass": glass, "blocks": []}


@shape
def half_bowl(size, of="opal"):
    """Half a bowl against the wall that throws its light up; the origin is on the wall, behind its middle."""
    wide, high, deep = size
    turn = np.linspace(0, math.pi, 37)
    #        how far out, how high: the rim is round, and inside it goes down to the bulb
    side = [(math.sqrt(max(1 - t * t, 0)), -t) for t in np.linspace(1, 0.06, 13)] + [(1.0, 0.0), (0.985, 0.03), (0.955, 0.03), (0.94, 0.0), (0.86, -0.35), (0.55, -0.7)]
    net([[(-wide / 2 * f * math.cos(a), -deep * f * math.sin(a), high * (0.5 + z)) for a in turn] for f, z in side], of)
    rod((0, 0, high * 0.1), (0, -deep * 0.42, high * 0.1), 0.012, "white", "thing", sides=8)
    return {"bulb": [0, round(high * 0.22, 4), round(deep * 0.45, 4)], "radius": 0.11}


def hands(short, long, y, of="iron"):
    """The hands of a clock, both at twelve: a stroke before a face that is ``y`` from the wall. The app turns them (things.ts)."""
    for name, far, wide, up in (("hour", short, 0.0075, 0.002), ("minute", long, 0.0055, 0.0035)):
        net([[(-wide * 0.5, y - up, -far * 0.18), (wide * 0.5, y - up, -far * 0.18)], [(-wide, y - up, far * 0.62), (wide, y - up, far * 0.62)], [(-0.0006, y - up, far), (0.0006, y - up, far)]], f"{of}@{name}")
    lathe([(0.009, 0), (0.009, 0.002), (0.004, 0.004)], (0, 0, 0), of, "thing", sides=14).matrix_world = Matrix.Translation((0, y - 0.0036, 0)) @ Matrix.Rotation(math.pi / 2, 4, "X")


@shape
def round_frame(size, of="champagne", inside="looking-glass", profile=(), tells=None):
    """A round frame on a wall. ``profile``: [radius, distance from the wall] as parts of its size, from the outside in."""
    r, deep = size[0] / 2, size[2]
    turn = np.linspace(0, 2 * math.pi, 48, endpoint=False)
    net([[(r * f * math.cos(a), -deep * d, r * f * math.sin(a)) for a in turn] for f, d in profile], of, ring=True)
    f, d = profile[-1]
    k = r * f * 1.02
    net([[(k * m * math.cos(a), -deep * (d + 0.02), k * m * math.sin(a)) for a in turn[::2]] for m in (1, 0)], inside, ring=True, uv=[[(0.5 + m * math.cos(a) / 2, 0.5 + m * math.sin(a) / 2) for a in turn[::2]] for m in (1, 0)])
    if tells:
        hands(*tells, -deep * (d + 0.02))


@shape
def metal_stool(size, of="iron", feet=0.42, leg=0.07, bars=0.285):
    """A stool pressed from sheet metal: a square seat with round corners, a skirt that runs on into four flared legs,
    each folded round its corner, and flat ``bars`` from leg to leg at that height."""
    top, tall = size[0] / 2, size[1]
    skirt = tall - 0.036

    def corner(half, z, r, n=4):
        """One corner of a rounded square: a line round it, from the middle of one side towards the next."""
        return [(half - r + r * math.cos(a), half - r + r * math.sin(a), z) for a in np.linspace(0, math.pi / 2, n + 1)]

    def whole(half, z, r):
        points = np.array(corner(half, z, r))
        return np.vstack([points @ np.array(Matrix.Rotation(-q * math.pi / 2, 3, "Z")) for q in range(4)])

    # the seat: sunk a little, with a soft edge, and a seam where it lies over the skirt
    rows = [(top - 0.004, skirt - 0.001, 0.05), (top, skirt, 0.052), (top, tall - 0.019, 0.052), (top - 0.004, tall - 0.008, 0.05), (top - 0.013, tall - 0.001, 0.043), (top - 0.026, tall - 0.0005, 0.036), (top - 0.045, tall - 0.004, 0.028), (top - 0.10, tall - 0.007, 0.01)]
    net([whole(*row) for row in rows] + [[(0, 0, tall - 0.0075)] * 20], of, ring=True)
    out = lambda z: feet / 2 + (top - 0.0015 - feet / 2) * z / skirt  # half as wide as it is there
    arch = skirt - 0.052
    for q in range(4):
        spin = np.array(Matrix.Rotation(-q * math.pi / 2, 3, "Z"))
        rows = []
        for z, more in ((0.006, -0.026), (0.1, -0.018), (0.36, -0.006), (arch - 0.035, 0), (arch - 0.012, 0.005), (arch - 0.003, 0.018), (arch + 0.003, 0.045), (arch + 0.006, 1), (skirt, 1)):
            half = out(z)
            wide = min(leg + more, half)
            fold = 0.032 if more < 1 else 0.0
            side = [(half - fold, half - wide), (half - fold * 0.08, half - wide), (half, half - wide + 0.0025)]
            rows.append(np.array([(x, y, z) for x, y in side] + corner(half, z, 0.036) + [(y, x, z) for x, y in side[::-1]]) @ spin)
        net(rows, of)
        net([(row[2:-2] * [0.985, 0.985, 1]) for row in rows], of, turned=True)  # the inside
        half = out(0.004)
        x, y = np.array([half - 0.017, half - 0.017]) @ spin[:2, :2]
        soft_box(x - 0.014, x + 0.014, y - 0.014, y + 0.014, 0, 0.012, "black-plastic", 0.003)
    half = out(bars) - 0.014
    for s in (-1, 1):
        soft_box(-half, half, s * half - 0.002, s * half + 0.002, bars - 0.008, bars + 0.008, of, 0.001)
        soft_box(s * half - 0.002, s * half + 0.002, -half, half, bars - 0.008, bars + 0.008, of, 0.001)
    k = feet / 2 - 0.03
    legs = [[round(v, 3) for v in (x - 0.03, 0, z - 0.03, x + 0.03, skirt, z + 0.03)] for x in (-k, k) for z in (-k, k)]
    return {"blocks": [[-top, skirt - 0.05, -top, top, tall, top], *legs]}


@shape
def footed_dish(size, of="dish-steel"):
    """A wide shallow dish of polished steel on three curled feet."""
    r, high = size[0] / 2, size[1]
    low = high * 0.38
    bowl = [(math.sin(t), 1 - math.cos(t)) for t in np.linspace(0, math.pi / 2 * 0.86, 8)]
    k, h = bowl[-1]
    outside = [(r * 0.985 * a / k, low + (high - low) * b / h) for a, b in bowl]
    under = lambda q: float(np.interp(q * r, *np.array(outside).T))  # how high its underside is, that far out
    rows = [*outside, (r, high + 0.001), (r, high + 0.003), (r * 0.985, high + 0.003), *[(a * 0.98, z + 0.003) for a, z in outside[::-1]]]
    lathe(rows, (0, 0, 0), of, "thing", sides=36)
    for i in range(3):
        a = math.radians(-95 + 120 * i)
        spot = lambda q, z: (q * math.cos(a), q * math.sin(a), z)
        line = curve([spot(r * 0.40, under(0.40) - 0.011), spot(r * 0.52, under(0.52) - 0.014), spot(r * 0.56, low * 0.45), spot(r * 0.55, 0.012), spot(r * 0.64, 0.0055), spot(r * 0.72, 0.009)], 10)
        tube(line, np.interp(np.linspace(0, 1, 11), [0, 0.3, 0.6, 0.85, 1], [0.009, 0.007, 0.0045, 0.0055, 0.004]), of, sides=8, caps=True)
    # round and thin, on three feet: light comes in under it
    w, rim, foot = round(r, 3), round(low + 0.022, 3), round(low, 3)
    plates = [[-w, rim, -0.55 * w, w, high, 0.55 * w, 0.6], [-0.55 * w, rim, -w, 0.55 * w, high, w, 0.6], [-0.6 * w, foot, -0.6 * w, 0.6 * w, rim, 0.6 * w, 0.8]]
    spots = [(round(r * 0.57 * math.cos(math.radians(-95 + 120 * i)), 3), round(-r * 0.57 * math.sin(math.radians(-95 + 120 * i)), 3)) for i in range(3)]
    return {"blocks": [*plates, *([x - 0.008, 0, z - 0.008, x + 0.008, foot, z + 0.008, 0.7] for x, z in spots)]}


def panel(x0, x1, z0, z1, y, of, inset):
    """The front of a cupboard: a flat border that slopes down to a raised middle. ``y`` is its back."""
    rows = []
    for far, out in ((0, 0), (0, 0.016), (0.003, 0.019), (inset - 0.018, 0.019), (inset - 0.012, 0.0165), (inset, 0.013), (inset + 0.0025, 0.0185), (inset + 0.005, 0.019)):
        rows.append([(x0 + far, y - out, z0 + far), (x1 - far, y - out, z0 + far), (x1 - far, y - out, z1 - far), (x0 + far, y - out, z1 - far)])
    net(rows, of, ring=True, smooth=False)
    sheet(rows[-1], of, "thing")


@shape
def cupboards(size, of="white", doors=2, inset=0.066, handles=None, top=None, foot=0.0):
    """A row of cupboards with panelled doors; the origin is below the middle of its back... on the floor or the shelf it stands on.
    ``handles``: [what of, how long, how high up its lower end is], in pairs where two doors meet. ``top``: what the worktop is made of."""
    x, high, y = size[0] / 2, size[1], size[2] / 2
    roof = high - 0.03 if top else high
    front = -y + (0.045 if top else 0.021)
    soft_box(-x, x, front, y, foot, roof, of, 0.0015)
    if foot:
        soft_box(-x + 0.01, x - 0.01, front + 0.05, y, 0, foot, of, 0.001)
    if top:
        soft_box(-x - 0.02, x, -y, y, roof, high, top, 0.007)
    wide = 2 * x / doors
    for i in range(doors):
        a, b = -x + i * wide + 0.0015, -x + (i + 1) * wide - 0.0015
        panel(a, b, foot + 0.002, roof - (0.012 if top else 0.002), front, of, inset)
        if handles:
            mat, long, up = handles
            at = (b if i % 2 == 0 else a) + (-1 if i % 2 == 0 else 1) * inset * 0.55
            face = front - 0.019
            soft_box(at - 0.0048, at + 0.0048, face - 0.032, face - 0.025, up, up + long, mat, 0.0015)
            for z in (up + 0.008, up + long - 0.008):
                soft_box(at - 0.0045, at + 0.0045, face - 0.026, face, z - 0.0045, z + 0.0045, mat, 0.001)


@shape
def coffee_machine(size, of="black-plastic"):
    """A black machine that makes coffee: a glossy front, a spout over a tray, a pipe for steam."""
    x, high, y = size[0] / 2, size[1], size[2] / 2
    soft_box(-x, x, -y + 0.10, y, 0.0, high - 0.03, of, 0.006)
    soft_box(-x + 0.004, x - 0.018, -y + 0.05, y - 0.02, high - 0.03, high, of, 0.008)  # the lid over the beans
    tilt = Matrix.Translation((0, -y + 0.05, 0)) @ Matrix.Rotation(math.radians(-4), 4, "X") @ Matrix.Translation((0, y - 0.05, 0))
    soft_box(-x + 0.002, x - 0.002, -y + 0.035, -y + 0.12, 0.165, high - 0.022, "black-gloss", 0.007, place=tilt)
    for s in (-1, 1):
        soft_box(s * (x - 0.012) - 0.011, s * (x - 0.012) + 0.011, -y + 0.055, -y + 0.12, 0.02, 0.18, of, 0.003)
    soft_box(-x, x, -y, y - 0.05, 0.0, 0.032, of, 0.005)  # the tray, with a bright rim
    soft_box(-x + 0.012, x - 0.012, -y - 0.001, -y + 0.09, 0.031, 0.0355, "dish-steel", 0.001)
    soft_box(-0.024, 0.024, -y + 0.012, -y + 0.05, 0.135, 0.185, "dish-steel", 0.004)
    soft_box(-0.015, 0.015, -y + 0.0105, -y + 0.05, 0.13, 0.178, of, 0.003)
    lathe([(0.0, 0.036), (0.026, 0.036), (0.031, 0.044), (0.034, 0.118), (0.031, 0.118), (0.027, 0.06), (0.0, 0.058)], (0, -y + 0.045, 0), "pot-white", "thing", sides=24)
    for i in range(9):  # what is printed on it
        a, z, k = math.radians(-160 + 140 * (i % 5) / 4), 0.062 + 0.034 * (i // 5) + 0.006 * (i % 2), 0.0345
        lathe([(0.0068, 0), (0.0, 0.0006)], (0, 0, 0), "toy-red", "thing", sides=8).matrix_world = Matrix.Translation((k * math.cos(a), -y + 0.045 + k * math.sin(a), z)) @ Matrix.Rotation(a + math.pi / 2, 4, "Z") @ Matrix.Rotation(math.pi / 2, 4, "X")
    pipe = -x + 0.032
    tube([(pipe, -y + 0.03, 0.285), (pipe, -y + 0.018, 0.27), (pipe, -y + 0.016, 0.19)], 0.0035, "dish-steel")
    lathe([(0.0, 0.085), (0.0065, 0.087), (0.0075, 0.14), (0.006, 0.142), (0.006, 0.19), (0.003, 0.192)], (pipe, -y + 0.016, 0), "dish-steel", "thing", sides=10)
    for i in range(4):
        for z in (0.24, 0.285):
            lathe([(0.0042, 0), (0.0, 0.0008)], (0, 0, 0), "steel-grey", "thing", sides=8).matrix_world = tilt @ Matrix.Translation((-0.035 + 0.027 * i, -y + 0.035, z)) @ Matrix.Rotation(math.pi / 2, 4, "X")


@shape
def clock(size, of="flaked", face="clock", border=0.054):
    """A square clock in a deep frame of worn wood; the origin is on the wall, at the middle of its lower edge.
    Only for the pictures: the app has a living one."""
    before = len(parts)
    x, z, deep = size[0] / 2, size[1] / 2, size[2]
    steps = [(0.0, 0.0), (0.0, deep - 0.005), (0.0025, deep - 0.0015), (0.006, deep), (0.037, deep - 0.0012), (0.0405, deep - 0.0034), (0.0445, deep - 0.0036), (border - 0.0015, deep - 0.011), (border, deep - 0.013)]
    path = np.append(0, np.cumsum(np.linalg.norm(np.diff(np.array(steps), axis=0), axis=1))) / 0.17
    for k in range(4):  # four pieces of wood, sawn at their corners
        spin = Matrix.Rotation(k * math.pi / 2, 3, "Y")
        long, up = (x, z) if k % 2 == 0 else (z, x)
        rows = [[spin @ Vector((s * (long - a), -d, -(up - a))) for s in (-1, 1)] for a, d in steps]
        uv = [[(k * 0.37 + s * (long - a) / 0.96, (1 - v) / 2 + (k % 2) / 2) for s in (-1, 1)] for (a, _), v in zip(steps, path, strict=True)]
        net(rows, of, uv=uv)
    x, z, y = x - border + 0.001, z - border + 0.001, -deep + 0.013
    sheet([(-x, y, -z), (x, y, -z), (x, y, z), (-x, y, z)], face, "thing", uv=True)
    hands(0.15, 0.224, y)
    for ob in parts[before:]:
        ob.matrix_world = Matrix.Translation((0, 0, size[1] / 2)) @ ob.matrix_world


@shape
def fridge(size, of="steel-grey", dark="gap"):
    """A tall fridge: a body, two doors with a dark seal behind them, a long handle on each."""
    x, high, y = size[0] / 2, size[1], size[2] / 2
    front = -y + 0.06
    soft_box(-x, x, front, y, 0.03, high, of, 0.004)
    soft_box(-x + 0.008, x - 0.008, front - 0.008, front + 0.01, 0.05, high - 0.006, dark, 0.002)
    split = high * 0.62
    for z0, z1, h0, h1 in ((0.05, split - 0.003, split - 0.55, split - 0.05), (split + 0.003, high, split + 0.05, split + 0.42)):
        soft_box(-x, x, -y, front - 0.008, z0, z1, of, 0.008)
        at = x - 0.05
        tube([(at, -y - 0.034, h0), (at, -y - 0.034, h1)], 0.008, "dish-steel", sides=8, caps=True)
        for h in (h0 + 0.03, h1 - 0.03):
            tube([(at, -y - 0.034, h), (at, -y + 0.004, h)], 0.006, "dish-steel")


@shape
def microwave(size, of="black-plastic"):
    """A black oven with a glass door and a strip of buttons."""
    x, high, y = size[0] / 2, size[1], size[2] / 2
    soft_box(-x, x, -y + 0.02, y, 0.012, high, of, 0.005)
    part = x - size[0] * 0.24
    soft_box(-x + 0.002, part - 0.002, -y, -y + 0.022, 0.014, high - 0.002, "black-gloss", 0.004)
    soft_box(part + 0.002, x - 0.002, -y, -y + 0.022, 0.014, high - 0.002, of, 0.004)
    soft_box(part - 0.03, part - 0.018, -y - 0.024, -y - 0.012, 0.05, high - 0.04, "steel-grey", 0.003)
    for i in range(4):
        for j in range(3):
            a, z = part + 0.026 + 0.026 * j, 0.06 + 0.03 * i
            sheet([(a - 0.008, -y - 0.0006, z - 0.007), (a + 0.008, -y - 0.0006, z - 0.007), (a + 0.008, -y - 0.0006, z + 0.007), (a - 0.008, -y - 0.0006, z + 0.007)], "steel-grey", "thing")
    for sx in (-1, 1):
        for sy in (-1, 1):
            soft_box(sx * (x - 0.03) - 0.012, sx * (x - 0.03) + 0.012, sy * (y - 0.04) - 0.012, sy * (y - 0.04) + 0.012, 0, 0.013, of, 0.002)


@shape
def dispenser(size, of="white"):
    """A slim white box with a round top that sprays now and then."""
    x, high, y = size[0] / 2, size[1], size[2] / 2
    soft_box(-x, x, -y, y, 0, high, of, 0.014)
    soft_box(-0.012, 0.012, -y - 0.001, -y + 0.01, high - 0.045, high - 0.025, "holder-grey", 0.003)


@shape
def bowls(size, of="dish-steel", count=2):
    """Low steel bowls on the floor, beside each other: for a dog."""
    r, high = size[0] / count / 2 * 0.95, size[1]
    for i in range(count):
        at = ((i - (count - 1) / 2) * size[0] / count, 0.02 * (i % 2), 0)
        lathe([(r, 0.0), (r * 0.98, 0.006), (r * 0.8, high - 0.003), (r * 0.78, high), (r * 0.75, high - 0.003), (r * 0.7, 0.012), (0.0, 0.009)], at, of, "thing", sides=30)


@shape
def cable(size, of="white", line=(), thick=0.003):
    """A loose cable along a wall or a ceiling. ``line``: the points it goes by [x, y, z in the app's axes]."""
    tube(curve([(x, -z, y) for x, y, z in line], 6 * len(line)), thick, of, sides=5)
    return {"blocks": []}


@shape
def knives(size, of="black-plastic", blades=()):
    """Knives on a strip with a magnet; the origin is on the wall, behind the middle of the strip.
    Each of ``blades``: [where along it, how long the blade is, how wide, how long the handle is]."""
    x, z, deep = size[0] / 2, size[1] / 2, size[2]
    soft_box(-x, x, -deep, 0, -z, z, of, 0.003)
    y = -deep - 0.0015
    for at, long, wide, handle in blades:
        low = -0.052
        net([[(at - wide / 2, y, low), (at + wide / 2, y, low)], [(at - wide / 2, y, low + long * 0.72), (at + wide / 2, y, low + long * 0.72)], [(at - wide / 2, y, low + long), (at - wide / 2 + 0.002, y, low + long)]], "dish-steel", smooth=False)
        soft_box(at - wide / 2, at - wide / 2 + max(0.02, wide * 0.72), y - 0.009, y + 0.009, low - handle, low + 0.004, "knife-wood", 0.004)
        soft_box(at - wide / 2 + 0.0005, at - wide / 2 + max(0.02, wide * 0.72) - 0.0005, y - 0.0085, y + 0.0085, low - 0.004, low + 0.022, of, 0.003)
    return {"blocks": [[-x, -0.17, 0, x, 0.17, deep + 0.012, 0.7]]}
