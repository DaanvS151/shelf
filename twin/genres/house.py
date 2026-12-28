"""The large parts of a room: bookcases, a ceiling with beams, tall leaded windows, a gallery, a winding stair, a wheel full of candles,
hangings on the walls, cushions. All take a matrix or a point, and all are a little crooked."""

import math

import bpy
import numpy as np
from mathutils import Matrix, Vector

import stuff
from build import block, card, curve_straight, lathe, moulding, new, noise3, place, ring, rng, timber, tube
from kit import air, candle, group, lamp, rug, shelf, unlit, view_behind, warm  # noqa: F401
from stuff import Nodes, blank, glass, metal, picture_stuff, plain


# ------------------------------------------------------------------ bookcases


def bookcase(r, at, wide, boards, deep=0.24, mat=None, back=None, top=None, ranks=None, high=None, lean=0.0, thick=0.042, crown=True, divide=0, tell=True, part=(0.0, 1.0)):
    """An open bookcase that belongs to the room. at: matrix, its origin on the floor at the left end of its front, x along the front, y into the wall.
    boards    heights of the boards, from the floor up        top    height of its head (else a little over the highest board + 0.3)
    ranks     which board is filled first (1 first), one number a board; None: no books there, put things on it (odds)         divide   uprights between the ends
    part      how much of the length of each board is for the owner's books, (from, to) or one pair a board; what lies outside is for odds, so that a board with few books is not bare
    lean      degrees that the whole of it has sunk to one side (0.5 is much)
    Gives back the matrix and the height of its top, to put things on."""
    ran = rng()
    top = top or boards[-1] + 0.32
    turn = at @ Matrix.Rotation(math.radians(lean), 4, "Y")
    p = lambda x, y, z: turn @ Vector((x, y, z))
    into = turn.to_3x3() @ Vector((0, 1, 0))
    ends = [0.0, *[wide * (k + 1) / (divide + 1) for k in range(divide)], wide]
    for k, x in enumerate(ends):
        side = 0.045 if k in (0, len(ends) - 1) else 0.032
        timber(p(x + ran.normal(0, 0.003), deep / 2, 0), p(x + ran.normal(0, 0.004), deep / 2, top), deep + 0.012, side, mat, round_=0.007, rough=0.003, crooked=0.005, worn=0.7, name="upright", facing=into)
    n = max(2, round(wide / 0.21))
    cuts = np.sort(np.concatenate([[0, wide], (np.arange(1, n) + ran.uniform(-0.18, 0.18, n - 1)) * wide / n]))
    for a, b in zip(cuts[:-1], cuts[1:], strict=True):  # the back: boards side by side, none quite alike
        timber(p((a + b) / 2, deep + 0.006 + ran.uniform(0, 0.004), 0.05), p((a + b) / 2, deep + 0.006, top - 0.02), 0.016, b - a - 0.003, back or mat, round_=0.003, rough=0.002, crooked=0.001, chips=0, worn=0.2, name="back", facing=into)
    for k, z in enumerate(boards):
        above = boards[k + 1] if k + 1 < len(boards) else top - 0.02
        for a, b in zip(ends[:-1], ends[1:], strict=True):
            d = ran.normal(0, 0.003)
            free = above - z - thick - 0.008
            shelf(r, p(a + 0.022, 0.008, z + d), p(b - 0.022, 0.008, z - d), deep - 0.012, mat, free, 1, thick, tell=False, sag=0.0015 + 0.004 * ((b - a) / 1.2) ** 2, waney=0.004)
            if tell and free > 0.2 and (not ranks or ranks[k] is not None):
                s, e = part if np.isscalar(part[0]) else part[k]
                q, w = Vector(p(a + 0.022, 0.008, z + d)), Vector(p(b - 0.022, 0.008, z - d))
                r.board(q.lerp(w, s), q.lerp(w, e), free, deep - 0.012, ranks[k] if ranks else k + 1)
    if crown:
        timber(p(-0.05, deep / 2 - 0.02, top + 0.025), p(wide + 0.05, deep / 2 - 0.02, top + 0.028), deep + 0.09, 0.05, mat, round_=0.014, rough=0.004, crooked=0.006, worn=0.8, name="crown")
        timber(p(-0.025, deep / 2 - 0.01, top - 0.02), p(wide + 0.025, deep / 2 - 0.01, top - 0.02), deep + 0.045, 0.045, mat, round_=0.012, rough=0.003, name="crown")
    timber(p(-0.012, 0.02, 0.05), p(wide + 0.012, 0.02, 0.05), 0.05, 0.10, mat, round_=0.008, rough=0.004, dirt=0.4, name="plinth")
    return turn, top + (0.05 if crown else 0)


def ladder(a, b, wide, mat, rungs=8):
    """A library ladder that leans: a its foot, b its head (middles)."""
    a, b = Vector(a), Vector(b)
    side = (b - a).cross(Vector((0, 0, 1))).normalized() * wide / 2
    for s in (-1, 1):
        timber(a + side * s, b + side * s * 0.9, 0.055, 0.028, mat, round_=0.008, name="ladder")
    for k in range(rungs):
        t = (k + 0.7) / rungs
        m = a.lerp(b, t)
        q = side * (1 - 0.1 * t)
        timber(m - q, m + q, 0.05, 0.024, mat, round_=0.009, worn=1.0, name="rung")


# ------------------------------------------------------------------ ceiling, posts


def beams(spans, size, mat, down=0.0, joists=None, joist_mat=None):
    """Main beams: spans [(a, b), ...] of points; each a little different and hand-hewn. joists: a list of the same for the thinner ones."""
    ran = rng()
    for a, b in spans:
        w = size * ran.uniform(0.92, 1.1)
        timber(Vector(a) - Vector((0, 0, down)), Vector(b) - Vector((0, 0, down + ran.uniform(-0.02, 0.02))), w, w * ran.uniform(1.0, 1.15), mat, round_=0.022, rough=0.011, crooked=0.022, waney=0.025, chips=1.0, name="beam")
    for a, b in joists or ():
        w = size * 0.5 * ran.uniform(0.85, 1.15)
        timber(a, b, w, w * 1.1, joist_mat or mat, round_=0.012, rough=0.007, crooked=0.015, waney=0.012, chips=0.8, name="joist")


def brace(a, b, bend, size, mat):
    """A curved brace between a post and a beam; bend: how far its middle hangs through towards the corner (a vector)."""
    a, b, bend = Vector(a), Vector(b), Vector(bend)
    t = np.linspace(0, 1, 26)
    p = np.array([a.lerp(b, k) + bend * 4 * k * (1 - k) for k in t])
    face = (b - a).cross(bend).normalized()
    return moulding(p, size, size * 0.75, mat, face, name="brace", rough=0.006, round_=0.016)


# ------------------------------------------------------------------ windows


def old_glass(tint=(0.94, 0.97, 1.0)):
    """Small panes, each a little different in colour (attribute "own" 0..1) and never quite flat."""
    key = ("old glass", tuple(tint))
    if key in stuff._made:
        return stuff._made[key]
    m, n, shader = blank("old-glass")
    where = n.add("TexCoord").outputs["Object"]
    own = n.add("Attribute", attribute_name="own").outputs["Fac"]
    ramp = n.add("ValToRGB", {0: own})
    ramp.color_ramp.interpolation = "CONSTANT"
    e = ramp.color_ramp.elements
    e[0].position, e[0].color = 0.0, (*tint, 1)
    e[1].position, e[1].color = 0.985, (0.90, 0.93, 1.0, 1)  # no amber or red panes: with blue night behind them they are only dark spots
    for p, c in ((0.45, (0.86, 0.95, 0.96, 1)), (0.7, (0.97, 0.97, 0.90, 1)), (0.94, (0.80, 0.92, 0.92, 1))):
        e.new(p).color = c
    ripple = n.add("Bump", {"Strength": 0.7, "Distance": 0.004, "Height": n.noise(where, 9, 2)})
    clear = n.add("MixShader", {0: n.maths("MULTIPLY", n.add("Fresnel", {"IOR": 1.5, "Normal": ripple}), 0.12), 1: n.add("BsdfTransparent", {"Color": ramp.outputs[0]}), 2: n.add("BsdfGlossy", {"Roughness": 0.04, "Normal": ripple})})
    n.put(m.node_tree.nodes["Material Output"].inputs[0], clear)
    m.node_tree.nodes.remove(shader)
    stuff._made[key] = m
    return m


def leading(at, hole, mat, cell=(0.105, 0.155), diamond=True, tint=(0.94, 0.97, 1.0), y=0.0, thick=0.0075, salt=0):
    """Old panes in strips of lead over a whole opening: diamonds or upright panes. at: matrix whose x runs along the wall from the middle of the hole."""
    ran = np.random.default_rng(salt + 77)
    w, h = cell
    v, f, own = [], [], []
    inside = lambda x, z: hole.far(np.array([hole.s + x]), np.array([z]))[0] < 0.02
    lines = []
    lo, hi = (hole.z - hole.wide / 2, hole.z + hole.wide / 2) if hole.kind == "round" else (hole.z, hole.z + hole.high)
    nx, nz = math.ceil(hole.wide / 2 / w) + 1, math.ceil((hi - lo) / h) + 1
    if diamond:
        cells = [(i * w + (j % 2) * w / 2, lo + j * h / 2) for i in range(-nx, nx + 1) for j in range(2 * nz)]
        shape = ((0, -h / 2), (w / 2, 0), (0, h / 2), (-w / 2, 0))
        reach = hole.wide / 2 + (hi - lo) * w / h
        for c in np.arange(-math.ceil(reach / w) - 1, math.ceil(reach / w) + 2) * w:
            for s in (-1, 1):
                z = np.linspace(lo, hi, 90)
                lines.append(np.stack([c + s * (z - lo) * w / h, z], 1))
    else:
        cells = [((i + 0.5) * w, lo + (j + 0.5) * h) for i in range(-nx, nx) for j in range(nz)]
        shape = ((-w / 2, -h / 2), (w / 2, -h / 2), (w / 2, h / 2), (-w / 2, h / 2))
        for i in range(-nx, nx + 1):
            lines.append(np.stack([np.full(90, i * w), np.linspace(lo, hi, 90)], 1))
        for j in range(nz + 1):
            lines.append(np.stack([np.linspace(-hole.wide / 2, hole.wide / 2, 60), np.full(60, lo + j * h)], 1))
    for cx, cz in cells:
        if not (inside(cx, cz) or any(inside(cx + a, cz + b) for a, b in shape)):
            continue
        k = len(v)
        ta, tb = ran.normal(0, 0.018, 2)
        v += [(cx + a, y + a * ta + b * tb, cz + b) for a, b in shape]
        f.append((k, k + 1, k + 2, k + 3))
        own += [ran.random()] * 4
    pane = air(new("panes", v, f, old_glass(tint), at=at, marks={"own": own}, smooth=False))
    verts, faces = [], []  # the lead: flat strips with a raised middle
    for l in lines:
        keep = hole.far(hole.s + l[:, 0], l[:, 1]) < 0.01
        idx = np.flatnonzero(keep)
        if len(idx) < 2:
            continue
        a, b = l[idx[0]], l[idx[-1]]
        d = (b - a) / max(math.dist(a, b), 1e-6)
        s = np.array([-d[1], d[0]]) * thick / 2
        for t0 in (a,):
            k = len(verts)
            for e in (a, b):
                verts += [(e[0] - s[0], y - 0.001, e[1] - s[1]), (e[0], y - 0.004, e[1]), (e[0] + s[0], y - 0.001, e[1] + s[1])]
            faces += [(k, k + 3, k + 4, k + 1), (k + 1, k + 4, k + 5, k + 2)]
    new("lead", verts, faces, mat, at=at, smooth=False)
    return pane


def tall_window(r, w, hole, frame, lights=3, lead=None, deep=0.16, cell=(0.105, 0.155), diamond=True, bars=(), weather="snow", salt=0, round_top=True):
    """A tall window with a pointed (or round) head: a frame, posts between its lights, small arches at the head, old glass in lead.
    w: the wall, hole: the opening in it (the reveal and the view behind it are yours to make). bars: heights of cross bars."""
    lead = lead or metal("iron", 0.35, 0.8)
    at = w.at(hole.s, 0, -deep)
    face = at.to_3x3() @ Vector((0, -1, 0))
    line = hole.outline(120)
    pts = lambda q, y=0.0: [at @ Vector((x, y, z)) for x, z in q]
    inner = np.stack([line[:, 0] - hole.s, line[:, 1]], 1)
    moulding(pts(curve_straight(inner, 0.03)), 0.075, 0.07, frame, face, name="frame")
    moulding(pts([(-hole.wide / 2, hole.z + 0.02), (hole.wide / 2, hole.z + 0.02)]), 0.06, 0.075, frame, face, name="sill-bar")
    head = hole.z + hole.spring
    one = hole.wide / lights
    small = one * 0.80 if hole.kind == "gothic" else one / 2
    for k in range(1, lights):
        x = -hole.wide / 2 + k * one
        moulding(pts([(x, hole.z), (x, head + 0.01)]), 0.05, 0.065, frame, face, name="post")
    if round_top:
        t = np.linspace(0, 1, 14)
        for k in range(lights):  # a small pointed arch over every light
            m = -hole.wide / 2 + (k + 0.5) * one
            rad = one * 0.9
            ang = math.acos((rad - one / 2) / rad) * t
            x, z = one / 2 - rad + rad * np.cos(ang), head + rad * np.sin(ang)
            for s in (-1, 1):
                q = [(m + s * a, b) for a, b in zip(x, z, strict=True) if hole.far(np.array([hole.s + m + s * a]), np.array([b]))[0] < 0.03]
                if len(q) > 2:
                    moulding(pts(q), 0.036, 0.055, frame, face, name="tracery")
        free = hole.high - hole.spring - small
        if hole.kind == "gothic" and free > 0.25:
            rad = min(free * 0.30, hole.wide * 0.16)
            c, a = head + one * 0.78 + rad * 0.9, np.linspace(0, 2 * math.pi, 48, endpoint=False)
            moulding(pts([(rad * math.cos(b), c + rad * math.sin(b)) for b in a]), 0.036, 0.055, frame, face, closed=True, name="tracery")
    for z in bars:
        moulding(pts([(-hole.wide / 2, z), (hole.wide / 2, z)]), 0.022, 0.03, lead, face, name="bar")
    leading(at, hole, lead, cell, diamond, y=0.008, salt=salt)
    lo, hi, h = hole.z, hole.z + hole.high, hole.wide / 2
    if hole.kind == "gothic":  # four corners cannot follow a point: keep the snow off the wall beside it
        top, broad = lo + 0.88 * (hi - lo), 0.72 * h
    else:
        top, broad = hi, h
    r.pane([w.at(hole.s + x, z, -deep).translation for x, z in ((-broad, top), (broad, top), (h, lo), (-h, lo))], weather)


# ------------------------------------------------------------------ gallery and stair


def baluster(at, high, mat, fat=0.021):
    p = [(0.8, 0), (0.8, 0.06), (0.55, 0.075), (0.75, 0.10), (0.42, 0.16), (0.60, 0.27), (1.0, 0.42), (0.85, 0.52), (0.42, 0.68), (0.40, 0.80), (0.72, 0.86), (0.55, 0.90), (0.8, 0.93), (0.8, 1.0)]
    return lathe([(a * fat, b * high) for a, b in p], mat, at, sides=14, name="baluster")


def railing(points, high, mat, gap=0.125, posts=True, post_high=0.13):
    """A railing over a line of points (3D, on the floor): posts with knobs, turned balusters, a rubbed hand rail. Also up a stair."""
    ran = rng()
    p = np.asarray(points, float)
    up = Vector((0, 0, high))
    for k, (a, b) in enumerate(zip(p[:-1], p[1:], strict=True)):
        a, b = Vector(a), Vector(b)
        timber(a + up, b + up, 0.062, 0.05, mat, round_=0.018, rough=0.002, worn=1.0, name="rail")
        timber(a + Vector((0, 0, 0.06)), b + Vector((0, 0, 0.06)), 0.05, 0.04, mat, round_=0.008, name="rail")
        n = max(1, round((b - a).length / gap))
        for j in range(1, n):
            q = a.lerp(b, j / n)
            baluster((*(q + Vector((ran.normal(0, 0.002), ran.normal(0, 0.002), 0.075))), ran.uniform(0, 360))[:3], high - 0.095, mat)
    if posts:
        for q in p if posts is True else [p[k] for k in posts]:
            q = Vector(q)
            timber(q, q + Vector((0, 0, high + post_high * 0.55)), 0.085, 0.085, mat, round_=0.012, worn=0.9, name="post")
            lathe([(0.024, 0), (0.05, 0.012), (0.036, 0.024), (0.03, 0.03), (0.05, 0.055), (0.052, 0.075), (0.036, 0.10), (0.0005, 0.112)], mat, q + Vector((0, 0, high + post_high * 0.55)), sides=20, name="knob")


def winding_stair(r, at, radius, steps, rise, start, sweep, mat, inner=0.07, rail=True, post_top=0.9):
    """A stair that winds round a post. at: foot of the post; start: the angle (degrees, 0 = +x, anticlockwise) where the first step begins;
    sweep: how far it turns in all (negative: clockwise). Gives back the place and the angle of the top."""
    ran = rng()
    o = Vector(at)
    top = steps * rise
    lathe([(inner, 0), (inner * 1.02, top * 0.3), (inner * 0.97, top * 0.7), (inner, top + post_top), (inner * 1.4, top + post_top + 0.02), (inner * 1.3, top + post_top + 0.05), (inner * 0.6, top + post_top + 0.12), (0.001, top + post_top + 0.14)], mat, o, sides=28, uneven=0.004, name="newel")
    one = math.radians(sweep) / steps
    hand = []
    for k in range(steps):
        a0, a1 = math.radians(start) + one * k, math.radians(start) + one * (k + 1)
        mid, half = (a0 + a1) / 2, abs(a1 - a0) / 2
        z = o.z + rise * (k + 1)

        def wedge(p, mid=mid, half=half, z=z):  # x of the block runs outwards, y sideways
            d = p[:, 0] + radius / 2
            turn = mid + np.clip(p[:, 1], -0.5, 0.5) * 2 * (half + 0.03 / np.maximum(d, 0.15))
            return np.stack([o.x + d * np.cos(turn), o.y + d * np.sin(turn), z - 0.022 + p[:, 2]], 1)

        ob = block((radius, 1.0, 0.044), mat, shape=wedge, round_=0.012, rough=0.003, step=0.05, name="step", grain=5)
        ob.data.uv_layers[0].data.foreach_set("uv", _polar(ob, o, mid))
        a, b = (Vector((o.x + d * math.cos(a0), o.y + d * math.sin(a0), z - rise / 2 - 0.022)) for d in (inner, radius - 0.03))
        timber(a, b, 0.022, rise - 0.03, mat, round_=0.004, rough=0.002, name="riser")
        hand.append((o.x + (radius - 0.045) * math.cos(mid), o.y + (radius - 0.045) * math.sin(mid), z))
    if rail:
        high = 0.86
        for k, q in enumerate(hand):
            baluster((q[0], q[1], q[2]), high - 0.02, mat, 0.019)
        line = [(x, y, z + high) for x, y, z in hand]
        tube(line, 0.027, mat, sides=12, name="hand-rail", marks=None)
    return o + Vector((0, 0, top)), start + sweep


def _polar(ob, o, mid):
    """Grain that runs along a step, not through it."""
    me = ob.data
    v = np.array([p.co for p in me.vertices])
    d = v[:, :2] - [o.x, o.y]
    u = d @ [math.cos(mid), math.sin(mid)]
    w = d @ [-math.sin(mid), math.cos(mid)] + v[:, 2]
    loop = np.empty(len(me.loops), np.int32)
    me.loops.foreach_get("vertex_index", loop)
    return np.stack([u, w], 1)[loop].astype(np.float32).ravel()


def planks(corners, mat, broad=0.16, thick=0.032, along=True, gap=0.004, crooked=0.002, name="floor"):
    """Boards side by side over a rectangle (lower left, lower right, upper right, upper left, seen from above): a gallery floor, a door, a ceiling."""
    a, b, c, d = (Vector(k) for k in corners)
    if not along:
        a, b, c, d = b, c, d, a
    ran = rng()
    n = max(1, round((d - a).length / broad))
    cuts = np.linspace(0, 1, n + 1)
    cuts[1:-1] += ran.uniform(-0.15, 0.15, n - 1) / n
    for s, t in zip(cuts[:-1], cuts[1:], strict=True):
        m = (s + t) / 2
        timber(a.lerp(d, m), b.lerp(c, m), (t - s) * (d - a).length - gap, thick, mat, round_=0.004, rough=0.0015, crooked=crooked, chips=0.4, name=name)


# ------------------------------------------------------------------ light that hangs


def wheel_light(r, at, radius, candles, mat, iron, hook, second=None, watts=1.2, fill=0.0):
    """A cart wheel hung from a beam, full of candles. at: its middle; hook: height of the beam; second: (radius, candles, up) for a smaller one above.
    fill: watts of one soft lamp in its middle, so that a big room gets its light from there without a hundred lamps."""
    ran = rng()
    o = Vector(at)
    before = set(bpy.data.objects)
    tilt = Matrix.Translation(o) @ Matrix.Rotation(math.radians(ran.normal(0, 1.2)), 4, "X") @ Matrix.Rotation(math.radians(ran.normal(0, 1.2)), 4, "Y")
    for rad, n, up in [(radius, candles, 0.0), *([second] if second else [])]:
        m = tilt @ Matrix.Translation((0, 0, up))
        s = 0.030
        lathe([(rad - s, -s), (rad - s * 0.7, -s * 1.15), (rad + s * 0.7, -s * 1.15), (rad + s, -s), (rad + s, s), (rad + s * 0.7, s * 1.15), (rad - s * 0.7, s * 1.15), (rad - s, s), (rad - s, -s)], mat, m, sides=72, uneven=0.004, name="wheel", smooth=20)
        for k in range(3 if rad == radius else 2):
            a = k * math.pi / (3 if rad == radius else 2) + 0.3
            d = Vector((math.cos(a) * rad, math.sin(a) * rad, 0))
            timber(m @ -d, m @ d, 0.045, 0.034, mat, round_=0.008, name="spoke")
        lathe([(0.0005, -0.05), (0.045, -0.045), (0.055, 0), (0.045, 0.05), (0.0005, 0.055)], mat, m, sides=24, name="hub")
        for k in range(6):
            a = k * math.pi / 3 + 0.05
            b = m @ Vector((math.cos(a) * rad, math.sin(a) * rad, 0))
            block((0.068, 0.028, 0.078), iron, m @ Matrix.Rotation(a, 4, "Z") @ Matrix.Translation((rad, 0, 0)), round_=0.004, rough=0.001, step=0.02, name="band")
            if k % 2 == 0:
                chain(b + Vector((0, 0, 0.03)), o + Vector((0, 0, (hook - o.z) * 0.72)), iron)
        for k in range(n):
            a = 2 * math.pi * (k + 0.5) / n + ran.normal(0, 0.02)
            q = m @ Vector((math.cos(a) * rad, math.sin(a) * rad, 0.035))
            lathe([(0.0005, 0), (0.030, 0.003), (0.036, 0.012), (0.034, 0.013), (0.028, 0.006), (0.0005, 0.005)], iron, q, sides=20, name="dish")
            candle(r, q + Vector((0, 0, 0.005)), ran.uniform(0.07, 0.15), ran.uniform(0.014, 0.019), watts=watts, drips=4, tell=k % 3 == 0)
    chain(o + Vector((0, 0, (hook - o.z) * 0.72)), (o.x, o.y, hook), iron)
    if fill:
        own = [ob for ob in bpy.data.objects if ob not in before and ob.type == "MESH"]
        unlit(lamp(o + Vector((0, 0, -0.12)), fill, warm(2700), None, "lamp", "AREA", o - Vector((0, 0, 1)), (0.7, 0.7)), own)


def chain(a, b, mat, link=0.045, wire=0.0035):
    """A chain between two points, link by link."""
    a, b = Vector(a), Vector(b)
    n = max(1, round((b - a).length / (link * 0.78)))
    turn = (b - a).to_track_quat("Z", "Y").to_matrix().to_4x4()
    t = np.linspace(0, 2 * math.pi, 15)
    for k in range(n):
        m = Matrix.Translation(a.lerp(b, (k + 0.5) / n)) @ turn @ Matrix.Rotation(math.pi / 2 * (k % 2), 4, "Z")
        p = [m @ Vector((math.sin(q) * link * 0.27, 0, math.cos(q) * link * 0.5)) for q in t]
        tube(p, wire, mat, sides=5, straight=True, closed_ends=False, name="link")


def jar_candle(r, at, high=0.13, radius=0.042, tint=(1.0, 0.95, 0.86), watts=1.1):
    """A candle in a glass jar: put them everywhere, at all heights."""
    g = glass(tint=tint, thick=False, dirty=0.35)
    o = Vector(at)
    ob = lathe([(radius * 0.9, 0.001), (radius, 0.006), (radius, high * 0.80), (radius * 0.84, high * 0.88), (radius * 0.86, high), (radius * 0.82, high), (radius * 0.80, high * 0.88), (radius * 0.96, high * 0.79), (radius * 0.96, 0.007), (0.0005, 0.006)], g, o, sides=32, name="jar")
    air(ob)
    ob.visible_shadow = False
    candle(r, o + Vector((0, 0, 0.007)), high * 0.45, radius * 0.62, watts=watts, drips=2)


# ------------------------------------------------------------------ cloth


def woven(picture, size=(0.8, 1.38)):
    """A picture in wool: thick ribs across, every one a little higher or lower, with a dull pile."""
    m = picture_stuff(picture, 0.98, bump=0).copy()
    n = Nodes(m.node_tree)
    shader = next(k for k in m.node_tree.nodes if k.type == "BSDF_PRINCIPLED")
    where = n.add("UVMap", uv_map="uv").outputs[0]
    ribs = n.add("TexWave", {"Vector": where, "Scale": 28.0, "Distortion": 1.2, "Detail": 2.0, "Detail Scale": 3.0}, bands_direction="Y").outputs[1]
    knots = n.noise(n.add("Mapping", {"Vector": where, "Scale": (260, 160, 1)}), 1.0, 2)
    n.put(shader.inputs["Normal"], n.add("Bump", {"Strength": 0.9, "Distance": 0.004, "Height": n.maths("ADD", ribs, n.maths("MULTIPLY", knots, 1.2))}))
    shader.inputs["Sheen Weight"].default_value, shader.inputs["Sheen Roughness"].default_value = 0.35, 0.5
    return m


def hanging(at, wide, high, picture, rod=None, wavy=0.035, tassels=True, thick=0.004, colour=(0.45, 0.30, 0.10), points=0):
    """A woven hanging on a rod. at: matrix or point of the middle of its upper edge, on the wall, x along it, y into it. points: teeth at its lower edge."""
    at = place(at)
    ran = rng()
    n, m = max(12, round(wide / 0.02)), max(12, round(high / 0.025))
    u, v = np.meshgrid(np.linspace(0, 1, n), np.linspace(0, 1, m))
    u, v = u.ravel(), v.ravel()
    ph = ran.uniform(0, 6, 3)
    out = 0.025 + wavy * (1.15 - 0.4 * v) * (0.6 * np.sin(u * 11 + ph[0] + 0.6 * np.sin(v * 3)) + 0.4 * np.sin(u * 23 + ph[1] + v))
    low = np.abs(((u * points) % 1) - 0.5) * 2 if points else np.zeros(len(u))
    p = np.stack([(u - 0.5) * wide * (1 - 0.02 * np.sin(v * 3)), -np.maximum(out, 0.006), -high * (1 - v) * (1 - 0.10 * low)], 1)
    from build import grid_faces

    f = grid_faces(m, n)
    ob = new("hanging", p, f, woven(picture), np.stack([u, v], 1)[f.ravel()], at=at)
    s = ob.modifiers.new("thick", "SOLIDIFY")
    s.thickness = thick
    rod = rod or metal("brass", 0.4, 0.6)
    a, b = at @ Vector((-wide / 2 - 0.05, -0.028, 0.012)), at @ Vector((wide / 2 + 0.05, -0.028, 0.012))
    tube([a, b], 0.010, rod, straight=True, sides=14, name="rod")
    for e, q in ((-1, a), (1, b)):
        lathe([(0.010, 0), (0.017, 0.006), (0.012, 0.014), (0.021, 0.030), (0.014, 0.048), (0.0005, 0.058)], rod, Matrix.Translation(q) @ (at.to_3x3() @ Matrix.Rotation(math.radians(90 * e), 3, "Y")).to_4x4(), sides=16, name="finial")
    if tassels:
        m_ = plain("tassel", colour, 0.9)
        for x in np.linspace(-0.5, 0.5, max(3, round(wide / 0.11)) if not points else points + 1):
            q = at @ Vector((x * wide * 0.98, -0.026, -high + (0 if not points else 0)))
            lathe([(0.002, 0), (0.007, -0.004), (0.006, -0.014), (0.009, -0.022), (0.011, -0.058), (0.0005, -0.060)][::-1], m_, q, sides=10, uneven=0.001, name="tassel")
    return ob


def cushion(at, size=0.45, stuff_=None, turn=0.0, lean=0.0, roll=0.0, fat=0.15, picture=None, cord=None, dent=0.35):
    """A square cushion that has been leaned on: a dent, corners that stick out, a cord round its seam. at: its middle; lean 90: standing up, facing -y."""
    ran = rng()
    n = 26
    u, v = np.meshgrid(np.linspace(-1, 1, n), np.linspace(-1, 1, n))
    u, v = u.ravel(), v.ravel()
    salt = ran.integers(1000)
    pull = 1 - 0.07 * (1 - np.abs(u) ** 2) * np.abs(v) ** 6 - 0.0
    pull2 = 1 - 0.07 * (1 - np.abs(v) ** 2) * np.abs(u) ** 6
    body = ((1 - u**2) * (1 - v**2)) ** 0.42
    q = np.stack([u, v, u * 0], 1)
    wr = noise3(q * [1, 1, 0], 2.6, salt) * 0.16 + noise3(q, 6, salt + 1) * 0.06
    pinch = dent * np.exp(-(((u - 0.1) / 0.35) ** 2)) * np.clip(v + 0.2, 0, 1) ** 2  # the chop in its upper edge
    x, y = u * size / 2 * pull2, v * size / 2 * pull - pinch * 0.10 * size
    z = fat / 2 * body * (1 + wr) * (1 - 0.35 * pinch)
    from build import grid_faces

    f = grid_faces(n, n)
    p = np.vstack([np.stack([x, y, z], 1), np.stack([x, y, -z * 0.9], 1)])
    faces = np.vstack([f, f[:, ::-1] + n * n])
    uv = np.stack([(u + 1) / 2, (v + 1) / 2], 1) if picture else np.stack([x, y], 1)
    ob = new("cushion", p, faces, picture_stuff(picture, 0.95, bump=1.0) if picture else stuff_, np.vstack([uv, uv])[faces.ravel()])
    from build import weld

    weld(ob, 0.0006)
    ob.matrix_world = place(at, turn, lean, roll)
    s = ob.modifiers.new("soft", "SUBSURF")
    s.levels = s.render_levels = 1
    rim = np.concatenate([np.flatnonzero(v == -1), np.flatnonzero(u == 1)[1:], np.flatnonzero(v == 1)[::-1][1:], np.flatnonzero(u == -1)[::-1][1:-1]])
    line = np.stack([x[rim], y[rim], rim * 0], 1)
    c = tube(np.vstack([line, line[:1]]), 0.0045, cord or plain("cord", (0.55, 0.37, 0.13), 0.8), sides=7, straight=True, closed_ends=False, name="cord")
    c.matrix_world = ob.matrix_world
    return ob


# ------------------------------------------------------------------ small things


def mug(at, turn=0.0, mat=None, high=0.105, radius=0.042, drink=(0.10, 0.045, 0.018)):
    """A thick clay mug with something hot in it."""
    mat = mat or plain("glaze", (0.10, 0.19, 0.17), 0.22, vary=0.15, bump=0.4, coat=0.5)
    m = place(at, turn)
    t = 0.0045
    lathe([(0.0005, 0.002), (radius * 0.80, 0), (radius * 0.92, 0.004), (radius * 1.05, high * 0.35), (radius, high * 0.75), (radius * 0.97, high - 0.002), (radius * 0.97 - t / 2, high), (radius * 0.97 - t, high - 0.002), (radius - t, high * 0.75), (radius * 1.05 - t, high * 0.35), (radius * 0.85, 0.009), (0.0005, 0.008)], mat, m, sides=48, uneven=0.0008, name="mug", smooth=50)
    tube([m @ Vector(p) for p in ((radius * 0.95, 0, high * 0.80), (radius * 1.55, 0, high * 0.78), (radius * 1.75, 0, high * 0.48), (radius * 1.45, 0, high * 0.22), (radius * 1.0, 0, high * 0.22))], 0.0062, mat, sides=12, name="handle")
    lathe([(0.0005, high * 0.84), (radius * 0.94, high * 0.84), (radius * 0.965, high * 0.848)], plain("drink", drink, 0.08, vary=0.2, bump=0.05), m, sides=36, name="drink")


def steam(at, wide=0.09, high=0.22, strength=0.05, turn=None):
    """A breath of steam on a card that looks at you."""
    x, y, z = at
    turn = math.degrees(math.atan2(-x, y)) if turn is None else turn
    m, n, shader = blank("steam")
    uv = n.add("UVMap", uv_map="uv").outputs[0]
    s = n.add("SeparateXYZ", {0: uv})
    way = n.add("Mapping", {"Vector": uv, "Scale": (2.2, 1.1, 1)})
    wisps = n.between(n.add("TexNoise", {"Vector": way, "Scale": 1.5, "Detail": 2.0, "Distortion": 0.7}).outputs[0], 0.40, 0.80)
    across = n.maths("POWER", n.maths("MULTIPLY", n.maths("MULTIPLY", s.outputs[0], n.maths("SUBTRACT", 1.0, s.outputs[0])), 4.0), 2.0)
    along = n.maths("MULTIPLY", n.between(s.outputs[1], 0.0, 0.14), n.between(s.outputs[1], 1.0, 0.25))
    dense = n.maths("MULTIPLY", n.maths("MULTIPLY", wisps, across), n.maths("MULTIPLY", along, strength * 8), clamp=True)
    n.put(m.node_tree.nodes["Material Output"].inputs[0], n.add("MixShader", {0: dense, 1: n.add("BsdfTransparent"), 2: n.add("BsdfTranslucent", {"Color": (0.95, 0.95, 0.95)})}))
    m.node_tree.nodes.remove(shader)
    a = Matrix.Translation(at) @ Matrix.Rotation(math.radians(turn), 4, "Z")
    ob = air(card([a @ Vector(v) for v in ((-wide / 2, 0, 0), (wide / 2, 0, 0), (wide / 2, 0, high), (-wide / 2, 0, high))], m, "steam"))
    ob.visible_shadow = False
    return ob


def crystal_ball(at, radius=0.06, foot=None):
    """A ball of clear glass on a brass foot: it holds the whole room upside down."""
    foot = foot or metal("brass", 0.5, 0.5)
    o = Vector(at)
    lathe([(0.0005, 0), (radius * 0.85, 0), (radius * 0.90, 0.006), (radius * 0.72, 0.014), (radius * 0.40, 0.022), (radius * 0.34, 0.032), (radius * 0.62, 0.044), (radius * 0.70, 0.050), (radius * 0.62, 0.052), (0.0005, 0.040)], foot, o, sides=40, name="foot")
    for k in range(3):
        a = k * 2 * math.pi / 3 + 0.4
        d = Vector((math.cos(a), math.sin(a), 0))
        tube([o + d * radius * 0.62 + Vector((0, 0, 0.046)), o + d * radius * 1.06 + Vector((0, 0, 0.050 + radius * 0.55)), o + d * radius * 1.0 + Vector((0, 0, 0.050 + radius * 1.05))], [0.0045, 0.0035, 0.002], foot, sides=8, name="claw")
    t = np.linspace(0, math.pi, 40)
    lathe(np.stack([np.maximum(np.sin(t) * radius, 0.0002), radius - np.cos(t) * radius], 1), glass(tint=(0.96, 0.98, 1.0), thick=True, wavy=0.0), o + Vector((0, 0, 0.050)), sides=72, name="ball", smooth=80)


def tome(at, turn=0.0, size=(0.19, 0.26, 0.05), mat=None, lean=0.0, roll=0.0, standing=False):
    """An old book of the room itself, lying flat: thicker, larger and more worn than any of the owner's. at: the middle of its under side. Gives its height."""
    ran = rng()
    w, l, t = size
    mat = mat or plain(f"calf-{ran.integers(4)}", ((0.13, 0.055, 0.025), (0.085, 0.030, 0.022), (0.17, 0.10, 0.045), (0.045, 0.050, 0.035))[ran.integers(4)], 0.6, worn=0.9, bump=0.5, grain=90, vary=0.2, dust=0.25)
    m = place(at, turn, lean, roll) @ (Matrix.Rotation(math.radians(90), 4, "X") if standing else Matrix.Identity(4))
    for z in (0.0025, t - 0.0025):
        block((w, l, 0.005), mat, m @ Matrix.Translation((0, 0, z)), round_=0.002, rough=0.001, step=0.02, name="cover")
    block((0.012, l, t), mat, m @ Matrix.Translation((-w / 2 + 0.004, 0, t / 2)), round_=0.0055, rough=0.001, step=0.012, name="spine")
    for k in (-0.34, -0.12, 0.12, 0.34):
        block((0.008, 0.007, t * 1.02), mat, m @ Matrix.Translation((-w / 2 - 0.001, k * l, t / 2)), round_=0.0035, rough=0.0005, step=0.01, name="band")
    block((w - 0.014, l - 0.012, t - 0.010), plain("pages", (0.50, 0.41, 0.27), 0.9, bump=0.9, grain=240, vary=0.12), m @ Matrix.Translation((0.001, 0, t / 2)), round_=0.001, rough=0.0012, step=0.012, name="pages")
    return t


def stoneware(at, high=0.18, radius=0.06, colour=(0.26, 0.17, 0.10), kind=0, cork=True):
    """A jar or a bottle of old stoneware."""
    p = (
        [(0.0005, 0), (0.86, 0), (0.95, 0.03), (1.0, 0.25), (1.0, 0.66), (0.86, 0.82), (0.60, 0.88), (0.60, 0.94), (0.68, 0.96), (0.66, 1.0), (0.54, 1.0), (0.52, 0.90)],
        [(0.0005, 0), (0.80, 0), (0.92, 0.04), (1.0, 0.30), (0.92, 0.55), (0.42, 0.74), (0.26, 0.82), (0.26, 0.95), (0.34, 0.96), (0.33, 1.0), (0.2, 1.0), (0.18, 0.9)],
        [(0.0005, 0), (0.62, 0), (0.66, 0.03), (0.95, 0.35), (1.0, 0.58), (0.84, 0.84), (0.78, 0.92), (0.90, 0.985), (0.86, 1.0), (0.74, 0.97), (0.70, 0.90)],
    )[kind % 3]
    m = plain(f"stoneware-{colour}", colour, 0.33, vary=0.25, bump=0.8, grain=30, coat=0.35, dust=0.3)
    lathe([(max(a * radius, 0.0005), b * high) for a, b in p], m, at, sides=40, uneven=0.0012, name="stoneware", smooth=50)
    if cork:
        a = {0: 0.52, 1: 0.18, 2: 0.70}[kind % 3] * radius
        lathe([(0.0005, high * 0.92), (a, high * 0.92), (a * 1.04, high * 1.05), (a * 0.96, high * 1.06), (0.0005, high * 1.06)], plain("cork", (0.36, 0.23, 0.12), 0.95, bump=0.8, grain=120), at, sides=20, name="cork")


def odds(a, b, deep, high, salt=0, kinds=("tomes", "jar", "scrolls", "box", "bottle", "candle"), full=0.8, r=None):
    """Things that have been put on a board (from a to b, its front edge) over the years, loosely, none twice the same way."""
    from kit import model

    ran = np.random.default_rng(salt + 500)
    a, b = Vector(a), Vector(b)
    way = (b - a).normalized()
    back = Vector((-way.y, way.x, 0))
    turn = math.degrees(math.atan2(way.y, way.x))
    x, last = 0.03, None
    while x < (b - a).length * full - 0.05:
        kind = ran.choice([k for k in kinds if k != last] or kinds)
        last = kind
        room = (b - a).length - x
        spot = lambda dx, dy=0.5: a + way * (x + dx) + back * deep * dy + Vector((0, 0, 0.001))
        if kind == "tomes" and room > 0.3:
            z = 0.0
            for _ in range(ran.integers(1, 4)):
                t = ran.uniform(0.03, 0.065)
                if z + t > high - 0.03:
                    break
                tome(spot(0.14) + Vector((0, 0, z)), turn + 90 + ran.normal(0, 7), (ran.uniform(0.16, 0.20), ran.uniform(0.22, 0.27), t))
                z += t + 0.001
            x += 0.31
        elif kind == "scrolls" and room > 0.3:
            for k, (dy, dz) in enumerate(((0.25, 0.0), (0.42, 0.0), (0.59, 0.0), (0.335, 0.043), (0.50, 0.043))[: ran.integers(3, 6)]):
                l, rad = ran.uniform(0.20, 0.29), ran.uniform(0.018, 0.024)
                c = spot(0.15, dy) + Vector((0, 0, dz + rad))
                e = way * l / 2 + back * ran.normal(0, 0.012)
                m = plain("parchment", (0.56, 0.44, 0.27), 0.9, vary=0.2, bump=0.5)
                tube([c - e, c + e], rad, m, sides=22, straight=True, name="scroll")
                if k % 2 == 0:
                    tube([c - way * 0.012, c + way * 0.012], rad * 1.05, plain("ribbon", (0.22, 0.02, 0.02), 0.7), sides=22, straight=True, name="ribbon")
            x += 0.32
        elif kind in ("jar", "bottle"):
            for _ in range(ran.integers(1, 3)):
                rad = ran.uniform(0.035, 0.055)
                stoneware(spot(rad + 0.01, ran.uniform(0.42, 0.62)), min(ran.uniform(0.13, 0.22), high - 0.03), rad, ((0.26, 0.17, 0.10), (0.09, 0.12, 0.10), (0.40, 0.33, 0.24), (0.06, 0.07, 0.12))[ran.integers(4)], int(1 if kind == "bottle" else ran.integers(0, 3)))
                x += rad * 2 + 0.02
        elif kind == "box" and room > 0.25:
            s = (ran.uniform(0.16, 0.23), deep * 0.7, ran.uniform(0.08, 0.13))
            w = plain("old-box", ((0.12, 0.055, 0.025), (0.035, 0.07, 0.05))[ran.integers(2)], 0.5, worn=0.9, bump=0.6, dust=0.3)
            c = Matrix.Translation(spot(s[0] / 2 + 0.01, 0.52)) @ Matrix.Rotation(math.radians(turn + ran.normal(0, 4)), 4, "Z")
            block(s, w, c @ Matrix.Translation((0, 0, s[2] / 2)), round_=0.006, rough=0.002, step=0.03, name="box")
            block((s[0] + 0.012, s[1] + 0.01, 0.022), w, c @ Matrix.Translation((0, 0, s[2] + 0.010)), round_=0.006, rough=0.002, step=0.03, name="lid")
            block((0.022, 0.006, 0.034), metal("brass", 0.4, 0.6), c @ Matrix.Translation((0, -s[1] / 2 - 0.005, s[2] - 0.004)), round_=0.002, rough=0.0005, step=0.01, name="clasp")
            x += s[0] + 0.04
        elif kind == "candle" and r is not None:
            jar_candle(r, spot(0.05, 0.4), 0.11, 0.038, watts=0.9)
            x += 0.12
        elif kind not in ("tomes", "scrolls", "jar", "bottle", "box", "candle"):  # the name of a model
            t = model(kind, spot(0.10, 0.5), turn + ran.uniform(-25, 25))
            x += max(t.size[0], t.size[1]) + 0.03
        else:
            x += 0.05
        x += ran.uniform(0.0, 0.05)


TOMES = ((0.075, 0.034, 0.016), (0.11, 0.052, 0.022), (0.050, 0.022, 0.013), (0.085, 0.012, 0.011), (0.058, 0.010, 0.012), (0.022, 0.036, 0.022), (0.036, 0.050, 0.030), (0.026, 0.036, 0.056), (0.045, 0.054, 0.066), (0.14, 0.088, 0.044), (0.026, 0.017, 0.014), (0.17, 0.125, 0.075))


def tomes(a, b, deep, high, salt=0, dark=1.0, gaps=0.10, full=1.0, lying=0.16):
    """A board (its front edge from a to b) crammed with the old books of the house: leather and cloth without a word on them, tall and small, some fallen
    against each other, some lying. They are part of the picture. Quieter and darker than the owner's, so that nobody takes one for another."""
    from build import grid_faces

    ran = np.random.default_rng(salt + 900)
    a, b = Vector(a), Vector(b)
    way = (b - a).normalized()
    back = Vector((-way.y, way.x, 0))
    frame = Matrix((way, back, Vector((0, 0, 1)))).transposed().to_4x4()
    frame.translation = a
    long, (lv, lf, dye, worn, gilt), (pv, pf) = (b - a).length * full, ([], [], [], [], []), ([], [])
    count = [0, 0]

    def one(m, t, w, h, colour):
        """One book: thickness x, depth y (its back at 0, towards you), height z, by the matrix m."""
        q = np.linspace(-1, 1, 9)
        round_ = min(t * 0.24, 0.009)
        line = np.concatenate([[(-t / 2, w), (-t / 2, round_ + 0.006)], np.stack([q * t / 2, round_ * q**2], 1), [(t / 2, round_ + 0.006), (t / 2, w)]])
        bands = [] if ran.random() < 0.30 else sorted(ran.uniform(-0.01, 0.01) + k for k in ((0.17, 0.36, 0.60, 0.83) if ran.random() < 0.7 else (0.2, 0.8)))
        z = np.unique(np.concatenate([[0, 0.012, 0.5, 0.988, 1.0], *[(k - 0.014, k - 0.007, k + 0.007, k + 0.014) for k in bands]]))
        k = len(line)
        p = np.zeros((len(z), k, 3))
        p[:, :, 0], p[:, :, 1], p[:, :, 2] = line[:, 0], line[:, 1], z[:, None] * h
        on_back = np.zeros(k)
        on_back[2:11] = 1
        for c in bands:  # the cords under the leather
            p[np.abs(z - c) < 0.008, 2:11, 1] -= 0.0022
        cap = (z < 0.005) | (z > 0.995)
        p[cap, 2:11, 1] += 0.0025
        p[:, :, 0] += ran.normal(0, 0.0006, (len(z), 1))
        at = count[0]
        p = p.reshape(-1, 3) @ np.array(m.to_3x3()).T + np.array(m.translation)
        lv.append(p)
        lf.append(grid_faces(len(z), k) + at)
        dye.append(np.tile([*colour, 1.0], (len(p), 1)))
        edge = np.clip(1 - np.minimum(z, 1 - z) / 0.03, 0, 1)[:, None] * 0.9 + 0.15 * on_back
        for c in bands:
            edge[np.abs(z - c) < 0.008] += 0.5
        joint = np.isin(np.arange(k), (2, 10)) * 0.5
        worn.append(np.clip(edge + joint, 0, 1).ravel())
        g = np.zeros((len(z), k))
        if bands and ran.random() < 0.4:
            for c in bands:
                g[(np.abs(np.abs(z - c) - 0.014) < 0.002), 2:11] = 0.8
        gilt.append(g.ravel())
        count[0] += len(p)
        # the paper, a little inside the boards
        x0, x1, y0, y1, z0, z1 = -t / 2 + 0.0028, t / 2 - 0.0028, round_ + 0.004, w - 0.004, 0.004, h - 0.0045
        c = np.array([(x, y, e) for x in (x0, x1) for y in (y0, y1) for e in (z0, z1)]) @ np.array(m.to_3x3()).T + np.array(m.translation)
        pv.append(c)
        pf.extend([[i + count[1] for i in f] for f in ((0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3))])
        count[1] += 8

    tint = lambda: np.array(TOMES[ran.integers(len(TOMES))]) * dark * ran.uniform(0.75, 1.25)
    x = 0.004
    top = min(high - 0.012, 0.268)
    while x < long - 0.02:
        kind = ran.random()
        if kind < lying and long - x > 0.24 and x > 0.05:  # a heap
            z, w = 0.0, 0.0
            for _ in range(ran.integers(2, 5)):
                t, l, d = ran.uniform(0.022, 0.05), ran.uniform(0.17, 0.225), ran.uniform(0.14, 0.18)
                if z + t > top:
                    break
                m = Matrix.Translation((x + 0.006 + l / 2 + ran.normal(0, 0.004), 0.010 + ran.uniform(0, 0.02), z + t / 2)) @ Matrix.Rotation(ran.normal(0, 0.03), 4, "Z") @ Matrix.Rotation(math.radians(90), 4, "Y") @ Matrix.Translation((0, 0, -l / 2))
                one(m, t, min(d, deep - 0.03), l, tint())
                z, w = z + t + 0.0006, max(w, l)
            x += w + 0.016
            continue
        run = min(ran.uniform(0.14, 0.42), long - x)  # some that stand together, often a set
        end, set_ = x + run, ran.random() < 0.30
        colour, size, thick = tint(), ran.uniform(0.62, 0.98) * top, ran.uniform(0.022, 0.042)
        fallen = ran.uniform(6, 15) if ran.random() < 0.34 and end < long - 0.1 else 0.0
        first = True
        while x < end:
            t = thick * ran.uniform(0.97, 1.03) if set_ else ran.uniform(0.014, 0.052)
            h_ = size * ran.uniform(0.995, 1.0) if set_ else min(top, size * ran.uniform(0.84, 1.12))
            if x + t > long:
                break
            d = min(deep - 0.02, h_ * ran.uniform(0.66, 0.76))
            one(Matrix.Translation((x + t / 2, 0.006 + (0.003 if set_ else ran.uniform(0, 0.022)), 0)) @ Matrix.Rotation(math.radians(ran.normal(0, 0.35)), 4, "Y"), t, d, h_, colour * ran.uniform(0.9, 1.1) if set_ else tint())
            x += t + 0.0008
            first = False
        if fallen and not first:  # the last two lean on them
            for _ in range(ran.integers(1, 3)):
                t, h_ = ran.uniform(0.016, 0.034), ran.uniform(0.66, 0.86) * top
                s = math.radians(fallen)
                foot = h_ * math.sin(s)
                if x + foot + t * math.cos(s) > long:
                    break
                one(Matrix.Translation((x + foot, 0.010, 0)) @ Matrix.Rotation(-s, 4, "Y") @ Matrix.Translation((t / 2, 0, 0)), t, h_ * 0.7, h_, tint())
                x += t / math.cos(s) + 0.001
            x += foot if fallen else 0
        if ran.random() < 0.3:
            x += gaps * ran.uniform(0.1, 0.7)
    if not lv:
        return
    ob = new("tomes", np.concatenate(lv), [tuple(int(i) for i in q) for q in np.concatenate(lf)], stuff.old_covers(), at=frame)
    me = ob.data
    me.attributes.new("dye", "FLOAT_COLOR", "POINT").data.foreach_set("color", np.concatenate(dye).astype(np.float32).ravel())
    for name, v in (("worn", worn), ("gilt", gilt)):
        have = me.attributes.get(name) or me.attributes.new(name, "FLOAT", "POINT")
        have.data.foreach_set("value", np.concatenate(v).astype(np.float32))
    new("paper", np.concatenate(pv), pf, plain("old-paper", (0.34, 0.25, 0.14), 0.95, vary=0.15, bump=1.0, grain=300), at=frame, smooth=False)
    return ob


def book_rest(r, at, wide, mat, turn=0.0, lean=38.0, books=2, high=0.23, tall=0.20):
    """A sloping rest with a lip, and stands on it for so many covers: books that can be read by somebody who bends over the table."""
    m = place(at, turn)
    t = math.radians(lean)
    up, out = Vector((0, math.sin(t), math.cos(t))), Vector((0, -math.cos(t), math.sin(t)))
    foot = Vector((0, -0.02, 0.022))
    c = foot + up * tall / 2 - out * 0.008
    board = Matrix((Vector((1, 0, 0)), -out, up)).transposed().to_4x4()
    block((wide, 0.013, tall), mat, m @ Matrix.Translation(c) @ board, round_=0.004, rough=0.0015, step=0.02, name="rest")
    timber(m @ (foot + out * 0.016 + Vector((-wide / 2 - 0.006, 0, -0.006))), m @ (foot + out * 0.016 + Vector((wide / 2 + 0.006, 0, -0.006))), 0.046, 0.016, mat, round_=0.005, rough=0.001, worn=1, name="lip")
    for s in (-1, 1):  # legs behind
        x = s * wide * 0.34
        timber(m @ Vector((x, c.y + up.y * tall * 0.36, c.z + up.z * tall * 0.36)), m @ Vector((x, c.y + up.y * tall * 0.36 + 0.055, 0.004)), 0.018, 0.012, mat, round_=0.004, name="leg")
    for k in range(books):
        p = m @ (foot + out * 0.003 + Vector((((k + 0.5) / books - 0.5) * wide, 0, 0.004)))
        r.stand(p, turn, lean, high)


def odd_game(at, turn=0.0, radius=0.135, salt=3):
    """A game for two that nobody else knows: a round board of three rings, towers, moons and trees of bone against the same of red wood."""
    ran = np.random.default_rng(salt)
    m = place(at, turn)
    dark, pale = plain("game-dark", (0.05, 0.022, 0.012), 0.35, coat=0.3, worn=0.6), plain("game-pale", (0.42, 0.27, 0.13), 0.4, coat=0.3)
    lathe([(0.0005, 0), (radius * 0.97, 0), (radius, 0.004), (radius, 0.012), (radius * 0.97, 0.016), (0.0005, 0.016)], dark, m, sides=72, name="board")
    for j, (a, b) in enumerate(((0.12, 0.36), (0.38, 0.62), (0.64, 0.90))):  # fields let into the board
        n = 6 * (j + 1)
        v, f = [], []
        for k in range(n):
            if k % 2:
                continue
            t0, t1 = (2 * math.pi * (k + e) / n for e in (0.04, 0.96))
            t = np.linspace(t0, t1, 7)
            i = len(v)
            v += [(radius * a * math.cos(q), radius * a * math.sin(q), 0.0163) for q in t] + [(radius * b * math.cos(q), radius * b * math.sin(q), 0.0163) for q in t]
            f += [(i + e, i + 7 + e, i + 8 + e, i + 1 + e) for e in range(6)]
        new("fields", v, f, pale, at=m, smooth=False)
    shapes = (
        [(0.0005, 0), (0.012, 0), (0.012, 0.004), (0.008, 0.007), (0.006, 0.030), (0.010, 0.034), (0.010, 0.042), (0.006, 0.042), (0.0005, 0.038)],
        [(0.0005, 0), (0.011, 0), (0.011, 0.004), (0.004, 0.010), (0.012, 0.014), (0.0085, 0.021), (0.010, 0.022), (0.006, 0.031), (0.007, 0.032), (0.0005, 0.046)],
        [(0.0005, 0), (0.010, 0), (0.010, 0.003), (0.005, 0.007), (0.004, 0.016), (0.008, 0.021), (0.0092, 0.027), (0.007, 0.033), (0.0005, 0.036)],
        [(0.0005, 0), (0.013, 0), (0.013, 0.005), (0.007, 0.010), (0.005, 0.036), (0.009, 0.041), (0.004, 0.045), (0.006, 0.052), (0.0005, 0.060)],
    )
    bone, red = plain("bone", (0.62, 0.53, 0.38), 0.3, vary=0.12, coat=0.4), plain("red-wood", (0.20, 0.020, 0.014), 0.3, vary=0.15, coat=0.4)
    taken = set()
    for k in range(17):
        j = int(ran.integers(0, 3))
        n = 6 * (j + 1)
        i = int(ran.integers(n))
        if (j, i) in taken:
            continue
        taken.add((j, i))
        d, t = radius * (0.24, 0.50, 0.77)[j], 2 * math.pi * (i + 0.5) / n
        side = math.sin(t) > 0
        lathe(shapes[int(ran.integers(4))], bone if side else red, m @ Matrix.Translation((d * math.cos(t), d * math.sin(t), 0.0165)), sides=20, name="piece", smooth=45)
    for k in range(3):  # what has been taken lies beside it
        q = m @ Matrix.Translation((radius * 1.15 + k * 0.024, -0.03 + 0.03 * k, 0.010)) @ Matrix.Rotation(math.radians(90), 4, "X") @ Matrix.Rotation(k, 4, "Y")
        lathe(shapes[k], bone, q, sides=18, name="piece", smooth=45)


def pointed_hat(at, turn=0.0, lean=0.0, roll=0.0, size=0.40, colour=(0.020, 0.026, 0.060), band=(0.30, 0.17, 0.05), bend=0.10):
    """A tall felt hat that has been out in all weathers: its point has fallen over, its brim waves. at: the middle of its brim."""
    ran = rng()
    m = plain("felt", colour, 0.95, vary=0.25, bump=0.8, grain=260, worn=0.5, dust=0.35, sheen=(0.35, 0.38, 0.5))
    rad = 0.105
    t = np.linspace(0, 1, 46)
    prof = [(x, 0.0) for x in np.linspace(0.20, rad + 0.006, 12)] + [((rad * (1 - k) ** 0.92) + 0.0025, 0.006 + k * size) for k in t]
    ob = lathe(prof, m, None, sides=64, name="hat", smooth=0)
    v = np.array([p.co for p in ob.data.vertices])
    a, d = np.arctan2(v[:, 1], v[:, 0]), np.hypot(v[:, 0], v[:, 1])
    brim = np.clip((d - rad) / 0.095, 0, 1) * (v[:, 2] < 0.004)
    v[:, 2] += brim**1.3 * (0.022 * np.sin(2 * a + 0.6) + 0.012 * np.sin(3 * a + 2)) + noise3(v, 14, 3) * 0.003
    h = np.clip(v[:, 2] / size, 0, 1)
    v[:, 0] += bend * np.clip(h - 0.45, 0, 1) ** 1.6 * 3.2
    v[:, 2] -= bend * np.clip(h - 0.62, 0, 1) ** 1.5 * 2.6
    fold = 0.010 * np.sin(h * 34 + 1.5 * np.sin(a)) * np.clip(np.sin(h * math.pi), 0, 1) * np.clip((h - 0.15) * 3, 0, 1)
    v[:, :2] += v[:, :2] / np.maximum(d, 1e-4)[:, None] * (fold * np.where(brim > 0, 0, 1))[:, None]
    v += np.stack([noise3(v, 9, k + 60) for k in range(3)], 1) * 0.005
    ob.data.vertices.foreach_set("co", v.ravel())
    ob.data.update()
    s = ob.modifiers.new("thick", "SOLIDIFY")
    s.thickness = 0.004
    ob.matrix_world = place(at, turn, lean, roll)
    b = lathe([(rad * 0.985, 0.008), (rad * 1.02, 0.010), (rad * 0.955, 0.040), (rad * 0.92, 0.042)], plain("hat-band", band, 0.7, worn=0.4), ob.matrix_world, sides=64, name="band")
    del ran
    return ob, b


def peg(at, mat, long=0.12):
    """A turned peg in the wall. at: matrix, y into the wall."""
    lathe([(0.012, 0), (0.010, long * 0.6), (0.009, long * 0.8), (0.016, long * 0.9), (0.017, long * 0.97), (0.0005, long)], mat, place(at) @ Matrix.Rotation(math.radians(98), 4, "X"), sides=18, name="peg")


def besom(a, b, mat=None, twigs=170, long=0.50, salt=0):
    """A broom of twigs. a: the end of the twigs on the floor, b: the end of the handle."""
    ran = np.random.default_rng(salt + 9)
    a, b = Vector(a), Vector(b)
    way = (b - a).normalized()
    side = way.cross(Vector((0.3, 0.9, 0.1))).normalized()
    other = way.cross(side)
    o = a + way * long
    handle = [o - way * 0.12, o.lerp(b, 0.35) + side * 0.012, o.lerp(b, 0.7) - side * 0.010 + other * 0.008, b]
    tube(handle, [0.015, 0.014, 0.0135, 0.012], mat or oak_twig(), sides=14, name="handle")
    v, f = [], []
    for _ in range(twigs):
        t, d = ran.uniform(0, 2 * math.pi), math.sqrt(ran.uniform(0, 1))
        r0, r1, l = 0.030 * d, 0.030 * d + ran.uniform(0.03, 0.085) * d + 0.01, long * ran.uniform(0.82, 1.03)
        t1 = t + ran.normal(0, 0.25)
        p = curve_straight([o + side * r0 * math.cos(t) + other * r0 * math.sin(t) + way * ran.uniform(0.02, 0.10), o - way * l * 0.3 + side * r0 * 1.25 * math.cos(t) + other * r0 * 1.25 * math.sin(t), o - way * l + side * r1 * math.cos(t1) + other * r1 * math.sin(t1)], 0.05)
        k, w = len(v), ran.uniform(0.0010, 0.0022)
        for q in p:
            v += [q + np.array(side) * w, q - np.array(side) * w * 0.5 + np.array(other) * w * 0.87, q - np.array(side) * w * 0.5 - np.array(other) * w * 0.87]
        f += [(k + 3 * i + j, k + 3 * i + (j + 1) % 3, k + 3 * i + 3 + (j + 1) % 3, k + 3 * i + 3 + j) for i in range(len(p) - 1) for j in range(3)]
    new("twigs", np.array(v), f, plain("twigs", (0.13, 0.075, 0.035), 0.9, vary=0.3), smooth=False)
    for k in (0.03, 0.10):
        w = np.linspace(0, 8 * math.pi, 60)
        c = np.array(o - way * k)
        tube(c + np.outer(np.cos(w), side) * 0.037 + np.outer(np.sin(w), other) * 0.037 + np.outer(np.linspace(-0.008, 0.008, 60), way), 0.0022, plain("twine", (0.45, 0.33, 0.19), 0.9), sides=6, straight=True, name="twine")


def oak_twig():
    return plain("branch", (0.15, 0.085, 0.040), 0.7, vary=0.2, bump=1.2, grain=26, worn=0.4)


def quill(at, turn=0.0, long=0.27, colour=(0.60, 0.55, 0.46), ink=True):
    """A feather that writes, leaning in a small ink pot. at: the foot of the pot."""
    o = Vector(at)
    if ink:
        lathe([(0.0005, 0), (0.024, 0), (0.027, 0.004), (0.027, 0.020), (0.018, 0.030), (0.012, 0.034), (0.012, 0.040), (0.016, 0.042), (0.015, 0.046), (0.009, 0.046), (0.009, 0.030)], plain("ink-pot", (0.02, 0.03, 0.05), 0.15, coat=0.6, bump=0.2), o, sides=32, name="ink")
    a = math.radians(turn)
    d = Vector((math.cos(a), math.sin(a), 0))
    p = curve_straight([o + Vector((0, 0, 0.012)), o + d * 0.055 + Vector((0, 0, long * 0.45)), o + d * 0.125 + Vector((0, 0, long * 0.80)), o + d * 0.205 + Vector((0, 0, long * 0.98))], long / 60)
    tube(p, [0.0021, 0.0017, 0.0010, 0.0004], plain("shaft", (0.62, 0.55, 0.42), 0.4), sides=8, straight=True, name="shaft")
    n = len(p)
    face = Vector((-math.sin(a), math.cos(a), 0)) * 0.55 + Vector((0, 0, 0.0)) + d * 0.25
    v, f = [], []
    ran = np.random.default_rng(4)
    for s, broad in ((-1, 0.017), (1, 0.026)):
        k = len(v)
        for i in range(n):
            t = max(0.0, (i / (n - 1) - 0.30) / 0.70)
            w = broad * math.sin(math.pi * min(t**0.7, 1)) ** 0.7 if t > 0 else 0.0
            w *= 0.55 if ran.random() < 0.06 else ran.uniform(0.94, 1.0)
            q = np.array(p[i])
            nxt = np.array(p[min(i + 3, n - 1)]) - q
            v += [q, q + np.array(face) * s * w + nxt * 0.9]
        f += [(k + 2 * i, k + 2 * i + 1, k + 2 * i + 3, k + 2 * i + 2) for i in range(n - 1)]
    new("feather", np.array(v), f, plain("feather", colour, 0.85, vary=0.2, bump=0.3, grain=300))


def open_book(at, turn=0.0, size=(0.13, 0.20), cloth=(0.10, 0.03, 0.03), roof=17.0):
    """A book that somebody has laid down open on its face. at: the place under its middle."""
    m = place(at, turn)
    mat = plain(f"cloth-{cloth}", cloth, 0.75, worn=0.8, bump=0.4, grain=200)
    w, l = size
    for s in (-1, 1):
        t = m @ Matrix.Translation((0, 0, w * math.sin(math.radians(roof)) + 0.006)) @ Matrix.Rotation(math.radians(s * roof), 4, "Y")
        block((w, l, 0.003), mat, t @ Matrix.Translation((s * w / 2, 0, 0)), round_=0.0014, rough=0.001, step=0.02, name="cover")
        block((w - 0.006, l - 0.008, 0.010), plain("pages", (0.50, 0.41, 0.27), 0.9, bump=0.9, grain=240, vary=0.12), t @ Matrix.Translation((s * (w / 2 - 0.002), 0, -0.007)), round_=0.002, rough=0.001, step=0.02, name="pages")
    tube([m @ Vector((0, y, w * math.sin(math.radians(roof)) + 0.005)) for y in (-l / 2, l / 2)], 0.0055, mat, sides=10, straight=True, name="spine")


# ------------------------------------------------------------------ doors


def round_door(w, s, z, radius, paint, frame, iron, stones=None, plaster_=None, ajar=40.0, hinge=1, deep=0.24, tunnel=3.0, floor_=None):
    """A round door half open on a round passage. s, z: its middle on the wall w (which needs Hole("round", s, z, 2 * radius, 0) in it).
    hinge: 1 on the right side, -1 on the left; ajar: degrees, positive into the passage. Gives the matrix of the opening, to hang a lantern in the passage."""
    from build import Hole, reveal, surround

    hole = Hole("round", s, z, 2 * radius, 0)
    at = w.at(s, z)
    reveal(w, hole, deep, frame)
    if stones:
        surround(w, hole, stones, 0.15, long=0.24)
    ring((0, 0), radius - 0.035, 0.05, 0.09, frame, at @ Matrix.Translation((0, deep - 0.05, 0)), round_=0.010, rough=0.003)
    # the passage: a round tunnel with ribs, its floor a little below the middle
    big = Hole("round", s, z + 0.05, 2 * radius + 0.72, 0)
    tube_ = Wall_shift(w, deep)
    reveal(tube_, big, tunnel, plaster_, uneven=0.02)
    annulus(at @ Matrix.Translation((0, deep, 0)), radius - 0.01, radius + 0.42, plaster_)
    disc(at @ Matrix.Translation((0, deep + tunnel - 0.01, 0.05)), radius + 0.40, plaster_)
    for k in range(4):
        ring((0, 0.05), radius + 0.29, 0.08, 0.10, frame, at @ Matrix.Translation((0, deep + 0.35 + k * 0.75, 0)), round_=0.014, rough=0.006)
    if floor_:
        half = radius * 1.02
        c = [at @ Vector((x, y, -radius * 0.70)) for x, y in ((-half, deep - 0.02), (half, deep - 0.02), (half, deep + tunnel), (-half, deep + tunnel))]
        planks(c, floor_, along=False)
    # the leaf: upright planks sawn round, two straps, a ring to pull
    rad = radius - 0.045
    leaf = at @ Matrix.Translation((hinge * rad, deep - 0.05, 0)) @ Matrix.Rotation(math.radians(-ajar * hinge), 4, "Z") @ Matrix.Translation((-hinge * rad, 0, 0))
    n = max(5, round(2 * rad / 0.16))
    cuts = np.linspace(-rad, rad, n + 1)
    for a, b in zip(cuts[:-1], cuts[1:], strict=True):
        m, wide = (a + b) / 2, b - a - 0.004

        def sawn(p, m=m):
            x = np.clip(p[:, 0] + m, -rad + 0.002, rad - 0.002)
            return np.stack([x, p[:, 1], p[:, 2] * 2 * np.sqrt(np.maximum(rad**2 - x**2, 1e-6))], 1)

        block((wide, 0.05, 1.0), paint, leaf, shape=sawn, round_=0.005, rough=0.0025, step=0.03, worn=1.0, dirt=0.25, name="door")
    ring((0, 0), rad - 0.055, 0.052, 0.020, paint, leaf @ Matrix.Translation((0, -0.032, 0)), round_=0.006)
    for h in (-0.45, 0.45):
        long = rad * 1.25
        x0, x1 = hinge * math.sqrt(1 - h * h) * rad, hinge * (math.sqrt(1 - h * h) * rad - long)
        timber(leaf @ Vector((x0, -0.034, h * rad)), leaf @ Vector((x1, -0.034, h * rad)), 0.010, 0.045, iron, round_=0.003, rough=0.001, name="strap")
        for t in np.linspace(0.08, 0.92, 6):
            lathe([(0.0005, 0.006), (0.006, 0.004), (0.009, 0)][::-1], iron, leaf @ Matrix.Translation((x0 + (x1 - x0) * t, -0.039, h * rad)) @ Matrix.Rotation(math.radians(90), 4, "X"), sides=12, name="nail")
    q = leaf @ Matrix.Translation((-hinge * rad * 0.62, -0.040, 0.0))
    lathe([(0.0005, 0.016), (0.02, 0.012), (0.036, 0.004), (0.038, 0)][::-1], metal("brass", 0.6, 0.4), q @ Matrix.Rotation(math.radians(90), 4, "X"), sides=28, name="plate")
    t = np.linspace(0, 2 * math.pi, 32)
    tube([q @ Vector((0.045 * math.sin(k), -0.020 - 0.006 * math.cos(k), -0.045 + 0.045 * math.cos(k))) for k in t], 0.0052, metal("brass", 0.6, 0.4), sides=10, straight=True, closed_ends=False, name="ring")
    return at


def Wall_shift(w, deep):  # noqa: N802
    """The same wall, so much farther back."""
    from build import Wall

    p, q = w.spot(np.linspace(0, w.long, 80))
    return Wall(p + np.stack([-q[:, 1], q[:, 0]], 1) * deep)


def annulus(at, inner, outer, mat):
    n = 72
    t = np.linspace(0, 2 * math.pi, n, endpoint=False)
    v = [(r_ * math.cos(a), 0, r_ * math.sin(a)) for r_ in (inner, outer) for a in t]
    f = [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)]
    return new("annulus", v, f, mat, np.array([(v[i][0], v[i][2]) for q in f for i in q]), at=at)


def disc(at, radius, mat):
    n = 72
    t = np.linspace(0, 2 * math.pi, n, endpoint=False)
    v = [(radius * math.cos(a), 0, radius * math.sin(a)) for a in t]
    return new("disc", v, [list(range(n))], mat, np.array([(p[0], p[2]) for p in v]), at=at)


# ------------------------------------------------------------------ fireplaces and night windows, ready to use


def hearth(r, at, wide, high, deep, breast, room_high, plaster_, stones, beam, iron, watts=90, turn=None, kettle=True, relief="clay_plaster"):
    """A wide low fireplace in a plaster breast that goes up to the ceiling. at: matrix, its origin on the floor in the middle of the face of the breast,
    which stands `deep` before the wall. Gives the height of the mantel shelf."""
    from build import Hole, reveal, sheet, surround, wall
    from kit import fire, model

    h = breast / 2
    q = lambda x, y, z: at @ Vector((x, y, z))
    p = lambda x, y: tuple(q(x, y, 0)[:2])
    m = Hole("arch", deep + h, 0.14, wide, high, flat=0.32)
    c = wall([p(-h, deep), p(-h, 0), p(h, 0), p(h, deep)], room_high + 0.2, plaster_, relief, 0.02, [m], step=0.02, soot=[(deep + h, 1.16, 0.36, 0.75)])
    soot = stuff.brick(tint=(0.060, 0.056, 0.055), value=0.62, dirt=0.9)
    inner = deep - 0.07  # clear of the wall behind, or its plaster comes through
    reveal(c, m, inner + 0.02, soot, uneven=0.010, dirt=0.7)
    surround(c, Hole("arch", deep + h, 0.14, wide - 0.05, high - 0.03, flat=0.32), stones, 0.20, long=0.22, dirt=0.25)
    sheet([q(-h, inner, 0), q(h, inner, 0), q(h, inner, 1.6), q(-h, inner, 1.6)], soot, "medieval_red_brick", 0.035, step=0.012, dirt=1.6)
    block((breast + 0.08, 0.60 + deep, 0.14), stones, at @ Matrix.Translation((0, (deep - 0.60) / 2 + 0.06, 0.07)), round_=0.02, rough=0.007, step=0.025, dirt=0.35)
    fire(r, q(0, deep * 0.45, 0.14), wide * 0.60, high * 0.74, watts, turn=turn)
    timber(q(-h - 0.13, -0.07, 0.14 + high + 0.30), q(h + 0.12, -0.07, 0.14 + high + 0.315), 0.32, 0.14, beam, round_=0.018, rough=0.009, waney=0.025, chips=1, worn=0.8)
    for s in (-1, 1):
        block((0.13, 0.20, 0.17), stones, at @ Matrix.Translation((s * (h - 0.10), -0.08, 0.14 + high + 0.145)), round_=0.02, rough=0.006)
    if kettle:
        k = q(-wide * 0.10, deep * 0.18, 0.14 + high * 0.40)
        model("kettle_simple", k, 60, size=0.27, cover=(0.42, 0.15, 0.07), rough=0.8)
        chain(k + Vector((0, 0, 0.27)), k + Vector((0, 0, high * 0.75)), iron, link=0.035)
    return 0.14 + high + 0.385


def night_view(r, w, hole, picture, far=3.6, wide=3.6, share=0.57, horizon=2.72, seen=0.62, sky=70, moon=0.0, moon_from=(0.45, 33), kelvin=9500, ratio=1.4):
    """What stands behind a window, and the cold light that comes in. picture: a view of outside.py, hung so that the eye finds the middle of it (share: how far
    from its left side) in the window; sky: watts of the soft light; moon: strength of a sharp beam that throws the leads on the floor;
    moon_from: how far from the side (tangent), how high (degrees)."""
    a = w.at(hole.s)
    x, y = a.translation.x, a.translation.y
    k = (math.hypot(x, y) + far) / math.hypot(x, y)
    turn = math.degrees(math.atan2(-x, y))
    m = Vector((x * k, y * k, horizon)) + Matrix.Rotation(math.radians(turn), 3, "Z") @ Vector(((0.5 - share) * wide, 0, 0))
    ob = view_behind(picture, m, wide, wide * ratio, seen, turn=turn)
    ob.visible_shadow = False
    mid = hole.z + hole.high / 2
    lamp(a @ Vector((0.4, 1.4, mid + 1.4)), sky, warm(kelvin), None, "window", "AREA", a @ Vector((0, -1.6, mid - 1.4)), (hole.wide * 1.1, hole.high * 0.8))
    if moon:
        aim = a @ Vector((0, 0, 0))
        e = math.radians(moon_from[1])
        way = a.to_3x3() @ Vector((moon_from[0], 1.0, 0)).normalized() * math.cos(e) + Vector((0, 0, math.sin(e)))
        s = lamp(aim + way * 6, moon, (0.42, 0.62, 1.0), 0.0, "window", "SUN", aim)
        s.data.angle = math.radians(0.4)  # sharp enough for the leads to be seen on the floor
    return ob


def snow_on(at, wide, deep=0.10, high=0.05, salt=0):
    """Snow that has settled on a ledge. at: matrix, x along the ledge, its origin in the middle at the back."""
    n, m = max(8, round(wide / 0.012)), 14
    u, v = np.meshgrid(np.linspace(-0.5, 0.5, n), np.linspace(0, 1, m))
    u, v = u.ravel() * wide, v.ravel()
    p = np.stack([u, v * deep, np.sqrt(np.clip(1 - (2 * v - 1) ** 2, 0, 1)) * high], 1)
    p[:, 2] *= 0.65 + 0.6 * np.clip(noise3(np.stack([u * 1.0, u * 0, u * 0], 1), 6, salt) + 0.4, 0, 1) + 0.5 * (np.abs(u) / wide * 2) ** 4
    p += np.stack([noise3(p, 22, salt + k) for k in range(3)], 1) * 0.004
    from build import grid_faces

    f = grid_faces(m, n)
    return new("snow", p, f, plain("snow", (0.80, 0.84, 0.90), 0.6, bump=0.8, grain=300, dirt=0), at=place(at))
