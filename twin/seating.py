"""What makes a corner to read in: a soft winged chair, a lamp that bends over it, a tray on legs, a round rug,
a table for a game, a glass dish of light and a framed print on the wall, something small and green."""

import math

import bpy  # first: it brings bmesh and mathutils along
import bmesh  # isort: skip
import numpy as np
from mathutils import Matrix, Vector

from shapes import curve, lathe, net, parts, rod, sheet, slab, soft_box, tube
from things import shape


def soft(a, b, v):
    t = np.clip((np.asarray(v, float) - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def welded(objects):
    """Several pieces of one soft surface as one, smooth over where they meet."""
    bm = bmesh.new()
    for ob in objects:
        bm.from_mesh(ob.data)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=2e-5)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(objects[0].data)
    bm.free()
    for ob in objects[1:]:
        parts.remove(ob)
        bpy.data.objects.remove(ob)
    return objects[0]


def normals(p):
    """Which way a net of points looks, at every point."""
    n = np.cross(np.gradient(p, axis=1), np.gradient(p, axis=0))
    return n / np.maximum(np.linalg.norm(n, axis=-1, keepdims=True), 1e-9)


@shape
def winged_chair(size, of="velvet-blue", back=(), arm=(), foot=(), seat=(), seams=(), uprights=(), corner=0.07, thick=(0.046, 0.036), puff=0.02, legs="lamp-dark", stance=(0.15, 0.25, 0.013), tile=0.7):
    """A chair whose back and arms are one padded shell in one sweep, with a loose round seat; it looks along -y.
    ``back``: lines across it from the seat up, [how high, how wide to one side, its middle, its sides], the last two from
    front to back; at the first line above ``arm``'s first point the wings are free. ``corner``: how round they are.
    ``arm``: its upper edge from the back to the seat, [aside, back, up], ``foot``: where it comes out of the seat, as many
    points. ``seams``: how high the back is sewn across; ``uprights``: [aside, from, to] of the short seams between those.
    ``seat``: [half as wide, front, back, underside, top]. ``stance``: legs at the top, on the floor, how thick.
    ``thick``: the padding at the edge of an arm and of the back."""
    lines = np.array(back)
    floor, elbow, roof = lines[0, 0], arm[0][2], lines[-1, 0]
    # rows lie close together where it is sewn
    marks = [floor, *[z for z in seams if z > floor + 0.02], roof]
    up = {round(elbow, 5)}
    for a, b in zip(marks, marks[1:], strict=False):
        ends = min(0.3, 0.011 / (b - a))
        up |= {round(a + (b - a) * f, 5) for f in (0, ends * 0.4, ends, 0.35, 0.65, 1 - ends, 1 - ends * 0.4, 1)}
    up |= {round(roof - corner * (1 - math.cos(t)), 5) for t in np.linspace(0, math.pi / 2, 6)}
    up = np.array(sorted(up))
    up = up[np.append(True, (np.diff(up) > 0.0025) | np.isin(up[1:], [round(z, 5) for z in (elbow, *seams, roof)]))]
    at_elbow = int(np.argmin(np.abs(up - elbow)))
    tall = np.array(curve(lines, 60))
    width, middle, side = (np.interp(up, tall[:, 0], tall[:, i]) for i in (1, 2, 3))
    straight = width
    over = np.clip(up - (roof - corner), 0, corner)
    width = width - corner + np.sqrt(np.maximum(corner**2 - over**2, 0))
    s = np.linspace(-1, 1, 43)
    s = np.sign(s) * (1 - (1 - np.abs(s)) ** 1.15)
    x = width[:, None] * s
    full = width.max()
    y = middle[:, None] - (middle - side)[:, None] * np.abs(x / straight[:, None]) ** 2.6
    z = np.broadcast_to(up[:, None], x.shape)
    plain = np.stack([x, y, z], -1)
    face = normals(plain)
    face *= -np.sign(face[len(up) // 2, 21, 1])
    # it swells between the seams, and the thread pulls small folds into the cloth
    far = np.min([np.abs(z - q) for q in seams], axis=0)
    pull = 0.72 + 0.28 * np.sin(x * 2 * math.pi / 0.034 + 2 * np.sin(x * 19 + z * 40)) * np.exp(-far / 0.02)
    sewn = np.exp(-far / 0.007) * pull
    for a, low, high in uprights:
        sewn = np.maximum(sewn, 0.9 * np.exp(-np.abs(x - a) / 0.008) * soft(low - 0.006, low + 0.006, z) * (1 - soft(high - 0.03, high, z)))
    sewn = np.maximum(sewn, np.exp(-(width[:, None] - np.abs(x)) / 0.008) * (z < elbow + 0.02))
    firm = np.minimum(soft(0, 0.02, roof - z), np.where(z > elbow, soft(0, 0.014, width[:, None] - np.abs(x)), 1))
    firm = 0.6 + 0.4 * firm
    slack = lambda a, b: 0.0022 * np.sin(a * 37 + 9 * b) * np.sin(b * 29 + a * 13)  # cloth is never quite tight
    lie = plain + face * (((puff * (1 - sewn) - 0.4 * puff) + slack(x, z)) * firm)[..., None]
    pieces = [net(lie, of, uv=(np.stack([x, z], -1) / tile).tolist())]

    # an arm, on the same rows up to the elbow
    share = (up[: at_elbow + 1] - floor) / (elbow - floor)
    n = 24
    top, low = curve(arm, n), curve(foot, n)
    edges, inside = {}, {}
    for sx in (-1, 1):
        j = 0 if sx < 0 else -1
        hull = low + (top - low) * share[:, None, None]
        hull[..., 0] -= 0.012 * np.sin(math.pi * share)[:, None] * soft(0, 0.12, np.arange(n + 1) / n) * (1 - soft(0.45, 0.85, np.arange(n + 1) / n))
        run = np.append(0, np.cumsum(np.linalg.norm(np.diff(top, axis=0), axis=1)))
        n_arm = normals(hull)
        n_arm *= -np.sign(n_arm[len(share) // 2, n // 2, 0])
        fill = (puff * 0.75 * (1 - np.exp(-run / 0.012)) + slack(run, share[:, None])) * 0.8 * (1 - soft(0.45, 0.85, np.arange(n + 1) / n))
        hull = hull + n_arm * fill[..., None]
        hull, n_arm = hull * [sx, 1, 1], n_arm * [sx, 1, 1]
        meet = lie[: at_elbow + 1, j]  # it is sewn to the back
        fade = np.exp(-run / 0.03)
        hull = hull + (meet - hull[:, 0])[:, None] * fade[None, :, None]
        pieces.append(net(hull, of, uv=np.stack(np.broadcast_arrays(full + run[None], hull[..., 2]), -1).__truediv__(tile).tolist()))
        edges[sx], inside[sx] = (hull[-1], n_arm[-1]), hull[-3]
    # the edge of it all, from the front of one arm over the back to the front of the other
    wing = slice(at_elbow + 1, len(up))
    line = [edges[-1][0][::-1], lie[wing, 0], lie[-1, 1:-1], lie[wing, -1][::-1], edges[1][0]]
    look = [edges[-1][1][::-1], face[wing, 0], face[-1, 1:-1], face[wing, -1][::-1], edges[1][1]]
    line, look = np.vstack(line), np.vstack(look)
    smooth = lambda v, k: v if k == 0 else smooth(np.vstack([v[:1], (v[:-2] + 2 * v[1:-1] + v[2:]) / 4, v[-1:]]), k - 1)
    look = smooth(look, 9)
    look /= np.linalg.norm(look, axis=1, keepdims=True)
    along = np.gradient(line, axis=0)
    away = smooth(np.cross(look, along), 3)
    away -= look * (away * look).sum(1, keepdims=True)
    away /= np.maximum(np.linalg.norm(away, axis=1, keepdims=True), 1e-9)
    if away[len(away) // 2, 2] < 0:
        away = -away
    path = np.append(0, np.cumsum(np.linalg.norm(np.diff(line, axis=0), axis=1)))
    near = np.minimum(path, path[-1] - path)
    half = (thick[0] + (thick[1] - thick[0]) * soft(elbow, elbow + 0.08, line[:, 2])) / 2 * (0.4 + 0.6 * soft(0, 0.16, near))
    half = half[:, None]
    rows = [line] + [line - look * half * (1 - math.cos(a)) + away * half * 0.9 * math.sin(a) for a in np.linspace(0, math.pi, 8)[1:]]
    welt = line - look * half * 1.95 + away * half * 0.35
    # down the outside and under the seat
    w, front, rear, under, high = seat
    last = rows[-1]
    q = np.clip((last[:, 1] - front) / (rear + 0.05 - front), 0, 1)
    base = np.stack([np.clip(last[:, 0] / full, -1, 1) * w * 1.04, front + 0.05 + q * (rear + 0.02 - front - 0.05), 0 * q + under + 0.012], 1)
    base[:, :2] *= (1 / np.maximum(1, np.hypot(base[:, 0] / (w * 1.02), np.maximum(base[:, 1], 0) / (rear * 1.03))))[:, None]
    for f in (0.14, 0.36, 0.6, 0.83, 1.0):
        belly = math.sin(math.pi * f) * 0.028
        p = last + (base - last) * [f**1.5, f**1.5, f]
        rows.append(p - look * [1, 1, 0] * belly)
    rows.append(base * [0.93, 0.93, 1] - [0, 0, 0.016])
    rows.append(base * [0.8, 0.8, 1] - [0, 0, 0.024])
    rows = np.array(rows)
    shut = lambda j: np.broadcast_to(rows[:, j].mean(axis=0), (len(rows), 1, 3))
    rows, path = np.concatenate([shut(0), rows, shut(-1)], axis=1), np.array([path[0] - 0.02, *path, path[-1] + 0.02])
    deep = np.vstack([0 * path, np.cumsum(np.linalg.norm(np.diff(rows, axis=0), axis=2), axis=0)])
    pieces.append(net(rows, of, uv=(np.stack([np.broadcast_to(path, deep.shape), deep], -1) / tile).tolist()))
    welded(pieces)
    tube(welt, 0.003, of, sides=4)  # where the outside is sewn on

    # the seat: round at the back, soft over its front edge
    w, front, rear, under, high = seat
    q = np.linspace(0, 2 * math.pi, 48, endpoint=False)
    c, s = np.cos(q), np.sin(q)
    square = np.where(s < 0, 3.6, 2.5)  # nearly square before, round behind
    k = (np.abs(c) ** square + np.abs(s) ** square) ** (-1 / square)
    x, y = c * k * w, (front + rear) / 2 + s * k * (rear - front) / 2
    mid = np.array([0, (front + rear) / 2 + 0.02, 0])
    ring = np.stack([x, y, 0 * x], 1)
    fall = high - under
    rows = []
    for f, z in ((0.0, 0.0), (0.80, 0.0), (0.93, 0.004), (0.985, 0.022), (1.0, 0.05), (1.0, 0.45 * fall), (0.992, 0.66 * fall), (0.965, 0.83 * fall), (0.915, 0.935 * fall), (0.83, 0.99 * fall), (0.68, fall + 0.008), (0.48, fall + 0.015), (0.25, fall + 0.018), (0.0, fall + 0.019)):
        rows.append(mid + (ring - mid) * f + [0, 0, under + z])
    rows = np.array(rows)
    rows[:, :, 2] += 0.0018 * np.sin(rows[:, :, 0] * 40 + 2) * np.sin(rows[:, :, 1] * 33) * np.linspace(0, 1, len(rows))[:, None]
    reach = np.append(0, np.cumsum(np.linalg.norm(np.diff(rows, axis=0), axis=2).mean(axis=1)))
    spread = np.linalg.norm(rows[5] - mid * [1, 1, 0], axis=1)
    uv = [[(c[i % 48] * (reach[-1] - r) / tile, s[i % 48] * (reach[-1] - r) / tile) for i in range(48)] for r in reach]
    net(rows, of, uv=uv, ring=True)
    tube(np.vstack([rows[3], rows[3][:1]]), 0.003, of, sides=4)
    t0, t1, r = stance
    for sx in (-1, 1):
        for sy in (-1, 1):
            tube([(sx * t0, sy * t0, under + 0.03), (sx * (t0 * 0.3 + t1 * 0.7), sy * (t0 * 0.3 + t1 * 0.7), under * 0.3), (sx * t1, sy * t1, 0.001)], [r, r * 0.78, r * 0.62], legs, sides=10, caps=True)
    r3 = lambda *v: [round(float(a), 3) for a in v]
    x, m, g = np.array(arm)[:, 0].mean(), (t0 + t1) / 2, thick[0] / 2
    sides = [r3(a, under, -arm[0][1], b, elbow - 0.01, -np.array(arm)[:-1, 1].min()) for a, b in ((-x - g, g - x), (x - g, x + g))]
    behind = r3(-full * 0.95, high, -middle.max() - g, full * 0.95, roof, -side[0])
    on = [r3(a - r, 0, b - r, a + r, under, b + r) for a in (-m, m) for b in (-m, m)]
    return {"blocks": [r3(-w, under, -rear, w, high, -front), behind, *sides, *on]}


@shape
def cup_lamp(size, of="lamp-dark", stem=(), shade=(), foot=0.1, thick=0.017, cup="shade-dark", inside="shade-inside"):
    """A floor lamp with a bent stem and a cup that looks forward and down; the origin is the middle of its foot.
    ``stem``: [forward, up] from the floor to the cup. ``shade``: the same for its back and its mouth, then their radii.
    ``face``: how large the round glass in its mouth is, that shines; ``aim``: where it looks."""
    lathe([(foot, 0), (foot, 0.009), (foot * 0.985, 0.0125), (foot * 0.95, 0.014), (0.022, 0.016), (0.016, 0.02), (0.012, 0.045), (0.0, 0.046)], (0, 0, 0), of, "thing", sides=36)
    bend = np.array([(0, -f, z) for f, z in stem], float)
    way = np.append(0, np.cumsum(np.linalg.norm(np.diff(bend, axis=0), axis=1)))
    steps = np.concatenate([np.linspace(0, way[-1] * 0.7, 6)[:-1], np.linspace(way[-1] * 0.7, way[-1], 20)])
    line = np.stack([np.interp(steps, way, bend[:, i]) for i in range(3)], 1)
    for _ in range(3):  # no corner in a bent pipe
        line[6:-1] = (line[5:-2] + 2 * line[6:-1] + line[7:]) / 4
    tube(line, thick / 2, of, sides=8, caps=True)
    (bf, bz), (mf, mz), back, mouth = shade
    a, b = Vector((0, -bf, bz)), Vector((0, -mf, mz))
    long, to = (b - a).length, (b - a).normalized()
    place = Matrix.Translation(a) @ Vector((0, 0, 1)).rotation_difference(to).to_matrix().to_4x4()
    t = np.linspace(0, math.pi / 2, 7)
    dome = [(back * math.sin(k), back * 0.62 * (1 - math.cos(k))) for k in t]
    outer = lathe([*dome, (mouth, long - 0.001), (mouth - 0.0007, long), (mouth - 0.002, long - 0.0005)], (0, 0, 0), cup, "thing", sides=36)
    within = lathe([(mouth - 0.002, long - 0.0005), (mouth - 0.0035, long - 0.03), (back * 0.8, back * 0.6), (0.0, back * 0.5)], (0, 0, 0), inside, "thing", sides=28)
    for ob in (outer, within):  # the mouth is open
        bm = bmesh.new()
        bm.from_mesh(ob.data)
        bm.faces.ensure_lookup_table()
        bmesh.ops.delete(bm, geom=[f for f in bm.faces if len(f.verts) > 4 and f.calc_center_median().z > long * 0.9], context="FACES_ONLY")
        bm.to_mesh(ob.data)
        bm.free()
        ob.data.transform(place)
    # a knuckle where the stem holds the cup
    end = Vector(line[-1])
    rod(end - to * 0.017, end + to * 0.017, thick * 0.62, of, "thing", sides=12)
    bulb = b - to * 0.012
    k = lambda v: [round(v.x, 4), round(v.z, 4), round(-v.y, 4)]
    return {"bulb": k(bulb), "radius": round(mouth * 0.6, 3), "aim": k(to), "face": round(mouth - 0.004, 4), "blocks": [
        [-foot, 0, -foot, foot, 0.016, foot],
        [-thick / 2, 0.016, -thick / 2, thick / 2, stem[len(stem) // 2][1], thick / 2],
        [round(v, 3) for v in (-back, mz, bf - back, back, bz, mf + mouth)],
    ], "rods": [[*k(p), *k(q), r] for p, q, r in (
        *((Vector(line[i]), Vector(line[j]), round(thick * 0.8, 4)) for i, j in ((0, 5), (5, 10), (10, 15), (15, 20), (20, 24))), (a, b, back))
    ]}  # fmt: skip


@shape
def tray_table(size, of="tray-gold", lip=0.03, legs="lamp-dark", spread=(0.125, 0.165), thick=0.007, turn=23):
    """A round tray with a low lip on three thin legs. ``spread``: how far out they are above and below."""
    r, tall = size[0] / 2, size[1]
    z = tall - lip
    lathe([(0.0, 0.0), (r * 0.80, 0.0), (r * 0.88, 0.0015), (r * 0.95, lip * 0.42), (r * 0.992, lip - 0.0025), (r, lip - 0.0008), (r * 0.996, lip), (r * 0.985, lip - 0.0012), (r * 0.94, lip * 0.5), (r * 0.875, 0.0048), (r * 0.79, 0.0022), (0.0, 0.0018)], (0, 0, z), of, "thing", sides=48)
    turns = [math.radians(turn + 120 * i) for i in range(3)]
    spots = [[(d * math.cos(a), d * math.sin(a)) for a in turns] for d in spread]
    for (x0, y0), (x1, y1) in zip(*spots, strict=True):
        tube([(x0, y0, z), (x1, y1, 0.0)], thick, legs, sides=8, caps=True)
    m = spread[0] + (spread[1] - spread[0]) * 0.55
    ring = [(m * math.cos(a), m * math.sin(a), z * 0.45) for a in np.linspace(0, 2 * math.pi, 37)]
    tube(ring, thick * 0.6, legs, sides=6)
    n = round(r * 0.72, 3)
    d = sum(spread) / 2
    return {"blocks": [[-r, z, -n, r, tall, n], [-n, z, -r, n, tall, r], *([round(v, 3) for v in (d * math.cos(a) - thick, 0, -d * math.sin(a) - thick, d * math.cos(a) + thick, z, -d * math.sin(a) + thick)] for a in turns)]}


@shape
def round_rug(size, of="round-rug", yarn="yarn-cream", fringe=0.04, threads=300):
    """A round woven rug: its picture, a hem, and a fringe of short threads that lie on the floor, no two alike."""
    r, z = size[0] / 2, size[1]
    k = r - fringe
    turn = np.linspace(0, 2 * math.pi, 97)[:-1]
    rows = [[(k * f * math.cos(a), k * f * math.sin(a), h) for a in turn] for f, h in ((1.0, z * 0.86), (0.985, z), (0.0, z))]
    net(rows, of, ring=True, uv=[[(0.5 + f / 2 * math.cos(a), 0.5 + f / 2 * math.sin(a)) for a in turn] for f in (0.999, 0.984, 0.0)])
    net([[(d * math.cos(a), d * math.sin(a), h) for a in turn] for d, h in ((k + fringe * 0.86, 0.0008), (k + fringe * 0.4, z * 0.42), (k, z * 0.86), (k - 0.001, z * 0.8))], yarn, ring=True)
    dice = np.random.default_rng(7)
    for i in range(threads):
        a = 2 * math.pi * (i + dice.uniform(-0.3, 0.3)) / threads
        reach, lean, w = k + fringe * dice.uniform(0.84, 1.03), dice.normal(0, 0.007), math.pi * r / threads * dice.uniform(0.9, 1.15)
        spot = lambda d, side, h, b: (d * math.cos(b) - side * math.sin(b), d * math.sin(b) + side * math.cos(b), h)
        thread = [[spot(d, s * w * m, h + up, a + lean * f) for s in (-1, 1)] for d, m, h, up, f in ((k - 0.001, 1, z * 0.86, 0.0012, 0), (k + fringe * 0.45, 1, z * 0.42, 0.0024, 0.4), (reach, 0.7, 0.0006, 0.002, 1))]
        net(thread, yarn, turned=True)


@shape
def game_table(size, of="table-dark", board="chessboard", line=None, part=0.74, top=0.026, leg=(0.017, 0.027), apron=0.075, shoulder=0.05):
    """A square table with a board let into its top, a line round it if you name one, on four square legs that taper.
    ``part``: how much of the top the board takes. ``leg``: half its width on the floor and at the top; it steps out
    a little that far below the apron, at its ``shoulder``."""
    h, tall = size[0] / 2, size[1]
    slab([(-h, -h), (h, -h), (h, h), (-h, h)], tall - top, tall, 0.008, of, "thing")
    b = h * part
    for d, up, mat in ((b + 0.0035, 0.0003, line), (b, 0.0006, board)):
        if mat:
            sheet([(-d, -d, tall + up), (d, -d, tall + up), (d, d, tall + up), (-d, d, tall + up)], mat, "thing", uv=mat == board)
    under = tall - top + 0.001
    at = h - 0.042
    thin, broad = leg
    for sx in (-1, 1):
        for sy in (-1, 1):
            rows = []
            for d, z in ((thin - 0.0015, 0.0), (thin, 0.003), (broad + 0.003, under - apron - shoulder - 0.004), (broad + 0.002, under - apron - shoulder), (broad - 0.004, under - apron - shoulder + 0.001), (broad + 0.001, under - apron), (broad + 0.001, under)):
                e = d * 0.88
                rows.append([(sx * at + x, sy * at + y, z) for x, y in ((d, -e), (d, e), (e, d), (-e, d), (-d, e), (-d, -e), (-e, -d), (e, -d))])
            net(rows, of, ring=True, turned=True, smooth=False)
    for s in (-1, 1):
        for x0, x1, y0, y1 in ((-at + broad, at - broad, s * at - 0.009, s * at + 0.009), (s * at - 0.009, s * at + 0.009, -at + broad, at - broad)):
            soft_box(x0, x1, y0, y1, under - apron, under, of, 0.002)
    r3 = lambda *v: [round(a, 3) for a in v]
    legs = [r3(x - broad, 0, z - broad, x + broad, under - apron, z + broad) for x in (-at, at) for z in (-at, at)]
    return {"blocks": [r3(-h, tall - top, -h, h, tall, h), r3(-at, under - apron, -at, at, tall - top, at), *legs]}


@shape
def dish_lamp(size, of="brass", glass="opal", clips=3):
    """A dish of opal glass before the wall, held by its edge; the origin is on the wall, behind its middle."""
    r, deep = size[0] / 2, size[2]
    turn = np.linspace(0, 2 * math.pi, 48, endpoint=False)
    side = [(math.sin(a), 0.30 + 0.70 * math.cos(a)) for a in np.linspace(math.pi / 2, 0, 9)]
    line = [(0.90, 0.20), (0.975, 0.23), (0.997, 0.255), (1.0, 0.285), *side[1:]]
    net([[(r * f * math.cos(a), -deep * d, r * f * math.sin(a)) for a in turn] for f, d in line], glass, ring=True)
    lathe([(r * 0.42, 0), (r * 0.42, 0.008), (r * 0.39, 0.013), (0.0, 0.014)], (0, 0, 0), of, "thing", sides=32).data.transform(Matrix.Rotation(math.pi / 2, 4, "X"))
    for i in range(clips):
        a = math.radians(180 + 360 / clips * i)
        spot = lambda f, d: Vector((r * f * math.cos(a), -deep * d, r * f * math.sin(a)))
        tube([spot(0.38, 0.08), spot(0.9, 0.12), spot(1.02, 0.2), spot(1.025, 0.36), spot(0.985, 0.42)], [0.004, 0.004, 0.0045, 0.0045, 0.0035], of, sides=6, caps=True, flat=1.7)
    return {"bulb": [0, 0, round(deep * 0.5, 4)], "radius": 0.05, "blocks": []}


@shape
def framed_print(size, of="table-dark", inside="painting", slip="gold-dull", wide=0.05):
    """A print under glass in a moulded frame, with a thin gilt slip inside it; the origin is on the wall, behind its middle."""
    x, z, y = size[0] / 2, size[1] / 2, size[2]
    ring = lambda d, out: [(x0 * (x - d), -out, z0 * (z - d)) for x0, z0 in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
    sides = [(0, 0), (0, y * 0.72), (0.004, y * 0.86), (0.011, y), (0.019, y), (0.027, y * 0.84), (wide - 0.013, y * 0.66), (wide - 0.008, y * 0.70), (wide - 0.005, y * 0.6)]
    for a, b in zip(sides, sides[1:], strict=False):  # every side of the moulding by itself: its edges stay sharp, its grain runs along
        one, two = ring(*a), ring(*b)
        for i in range(4):
            j = (i + 1) % 4
            sheet([one[i], one[j], two[j], two[i]], of, "thing", grain=Vector(one[j]) - Vector(one[i]))
    net([ring(wide - 0.005, y * 0.6), ring(wide - 0.002, y * 0.62), ring(wide + 0.002, y * 0.45)], slip, ring=True, smooth=False)
    sheet(ring(wide + 0.002, y * 0.45), inside, "thing", uv=True)
    return {"blocks": [[-x, -z, 0, x, z, y]]}


@shape
def rosettes(size, of="succulent", plants=(), pot="pot-dark", soil="soil"):
    """A low dish with fleshy little plants. Each of ``plants``: [aside, forward, radius, how many leaves]."""
    x, tall, y = size[0] / 2, size[1], size[2] / 2
    turn = np.linspace(0, 2 * math.pi, 28, endpoint=False)
    dish = [(0.86, 0.0), (0.9, 0.002), (1.0, tall - 0.004), (0.995, tall), (0.93, tall), (0.92, tall - 0.008)]
    net([[(x * f * math.cos(a), y * f * math.sin(a), h) for a in turn] for f, h in dish], pot, ring=True)
    net([[(x * f * math.cos(a), y * f * math.sin(a), h) for a in turn] for f, h in ((0.92, tall - 0.007), (0.0, tall - 0.003))], soil, ring=True, turned=True)
    high = tall
    for px, py, r, n in plants:
        for i in range(n):
            old = 1 - i / n  # the oldest leaves are the lowest and the longest
            a, long = i * 2.39996 + px * 50, r * (0.30 + 0.72 * old)
            rise = math.radians(78 - 62 * old)
            way = Matrix.Rotation(a, 3, "Z") @ Matrix.Rotation(-rise, 3, "Y")
            root = Vector((px, -py, tall - 0.004 + r * 0.42 * (1 - old)))
            rows = []
            for t, w in ((0.0, 0.16), (0.36, 0.28), (0.72, 0.36), (1.0, 0.02)):
                cup = 0.18 * t * t
                rows.append([root + way @ Vector((long * t, long * w * side, long * (cup + h * w))) for side, h in ((-1, 0.10), (0, -0.05), (1, 0.10), (0, -0.42))])
            net(rows, of, ring=True)
            high = max(high, max(p.z for row in rows for p in row))
    return {"blocks": [[-x, 0, -y, x, round(high, 3), y, 0.8]]}
