"""Shapes, all in metres. x to the right, y away from the eye, z up (Blender's own axes; make.py turns them for the app).

Nothing here is quite straight, and no edge is sharp: `rough` and `crooked` say how far it may be off, in metres.
Every shape gets its picture layout "uv" in metres with the grain along u, and the attributes that stuff.py knows.
"""

import math

import bpy
import numpy as np
from mathutils import Matrix, Vector

_seed = [1]


def seed(n):
    """The same number gives the same room again."""
    _seed[0] = n


def rng():
    _seed[0] += 1
    return np.random.default_rng(_seed[0])


# ------------------------------------------------------------------ helpers


def noise3(p, scale=1.0, salt=0, octaves=3):
    """Smooth noise (-1..1) at points (n,3)."""
    p = np.asarray(p, float)
    total, size, whole = 0, 1.0, 0
    for o in range(octaves):
        q = p * scale * 2**o + salt * 13.7 + o * 5.1
        i = np.floor(q).astype(np.int64)
        f = q - i
        f = f * f * (3 - 2 * f)
        v = 0
        for c in range(8):
            d = np.array([(c >> k) & 1 for k in range(3)])
            h = (i + d) @ np.array([374761393, 668265263, 2147483647])
            h = (h ^ (h >> 13)) * 1274126177
            r = ((h ^ (h >> 16)) & 0xFFFF) / 32767.5 - 1
            v = v + r * np.prod(np.where(d, f, 1 - f), axis=-1)
        total = total + v * size
        whole += size
        size *= 0.5
    return total / whole


def place(at=(0, 0, 0), turn=0.0, lean=0.0, roll=0.0):
    """Where a thing stands: turned round the upright (degrees, anticlockwise seen from above), then leaned back, then rolled."""
    if isinstance(at, Matrix):
        return at
    return Matrix.Translation(at) @ Matrix.Rotation(math.radians(turn), 4, "Z") @ Matrix.Rotation(math.radians(lean), 4, "X") @ Matrix.Rotation(math.radians(roll), 4, "Y")


def new(name, verts, faces, mat, uv=None, at=None, smooth=True, marks=None, slots=None):
    """A mesh object. ``uv``: per corner of each face, flat (n,2); ``marks``: {"worn": per vertex}."""
    me = bpy.data.meshes.new(name)
    me.from_pydata(np.asarray(verts, float).tolist(), [], [list(map(int, f)) for f in faces])
    if uv is not None:
        layer = me.uv_layers.new(name="uv")
        layer.data.foreach_set("uv", np.asarray(uv, np.float32).ravel())
    for key, value in (marks or {}).items():
        a = me.attributes.new(key, "FLOAT", "POINT")
        a.data.foreach_set("value", np.broadcast_to(np.asarray(value, np.float32), len(me.vertices)).copy())
    mats = mat if isinstance(mat, (list, tuple)) else [mat]
    for m in mats:
        me.materials.append(m)
    if slots is not None:
        me.polygons.foreach_set("material_index", np.asarray(slots, np.int32))
    me.polygons.foreach_set("use_smooth", np.full(len(me.polygons), smooth))
    me.update()
    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
    if at is not None:
        ob.matrix_world = place(at) if not isinstance(at, Matrix) else at
    return ob


def grid_faces(n, m, ring=False):
    """Quads between n rows of m points; ``ring``: the last point of a row joins the first."""
    i = np.arange(n - 1)[:, None] * m
    j = np.arange(m if ring else m - 1)[None]
    k = (j + 1) % m
    return np.stack([i + j, i + k, i + m + k, i + m + j], axis=-1).reshape(-1, 4)


def curve(points, n):
    """A smooth line through points (Catmull-Rom), n points at equal distances."""
    p = np.asarray(points, float)
    if len(p) == 2:
        return p[0] + (p[1] - p[0]) * np.linspace(0, 1, n)[:, None]
    q = np.vstack([2 * p[0] - p[1], p, 2 * p[-1] - p[-2]])
    fine = []
    for i in range(1, len(q) - 2):
        t = np.linspace(0, 1, 24, endpoint=False)[:, None]
        a, b, c, d = q[i - 1 : i + 3]
        fine.append(0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t**2 + (3 * b - a - 3 * c + d) * t**3))
    fine = np.vstack([*fine, p[-1:]])
    far = np.append(0, np.cumsum(np.linalg.norm(np.diff(fine, axis=0), axis=1)))
    want = np.linspace(0, far[-1], n)
    return np.stack([np.interp(want, far, fine[:, k]) for k in range(p.shape[1])], axis=1)


# ------------------------------------------------------------------ wood


def timber(a, b, wide, thick, mat, end=None, rough=0.003, crooked=0.004, sag=0.0, round_=0.006, twist=0.0, waney=0.0, worn=0.6, dirt=0.0, chips=0.3, name="timber", facing=None):
    """A plank, a board or a beam from a to b: a and b are the middle of its two ends; ``thick`` is its height, ``wide`` its depth.
    facing: the direction of its depth; needed for upright planks, which cannot know it.
    Sagging in the middle, a front edge that follows the tree (``waney``), rounded and rubbed edges with small chips."""
    r = rng()
    a, b = Vector(a), Vector(b)
    long = (b - a).length
    n = max(8, round(long / 0.02))
    round_ = min(round_, thick * 0.45, wide * 0.45)
    ring, edge = [], []
    side = lambda p, q: max(2, round(math.dist(p, q) / 0.018))
    c = [(-wide / 2, -thick / 2), (wide / 2, -thick / 2), (wide / 2, thick / 2), (-wide / 2, thick / 2)]
    for k in range(4):  # y is depth, z height
        p, q = c[k], c[(k + 1) % 4]
        d = np.array([q[0] - p[0], q[1] - p[1]])
        unit = d / np.linalg.norm(d)
        s, e = np.array(p) + unit * round_, np.array(q) - unit * round_
        for t in np.linspace(0, 1, side(s, e) + 1):
            ring.append(s + (e - s) * t)
            edge.append(1.0 if t in (0, 1) else 0.0)
        middle = np.array(q) - unit * round_ + np.array([-unit[1], unit[0]]) * round_
        for t in (0.5,):  # one point more on the round
            w = math.pi / 2 * t
            ring.append(middle + round_ * (np.array([unit[1], -unit[0]]) * math.cos(w) + unit * math.sin(w)))
            edge.append(1.0)
    ring, edge = np.array(ring), np.array(edge)
    m = len(ring)
    along = np.concatenate([[0, 0.25 * round_, round_], np.linspace(0, long, n)[1:-1], [long - round_, long - 0.25 * round_, long]])
    shrink = np.concatenate([[round_, round_ * 0.35, 0], np.zeros(n - 2), [0, round_ * 0.35, round_]])
    t = along / long
    y = ring[None, :, 0] * np.where(True, 1 - 2 * shrink[:, None] / wide, 1)
    z = ring[None, :, 1] * (1 - 2 * shrink[:, None] / thick)
    x = np.repeat(along[:, None], m, axis=1)
    salt = r.integers(1000)
    if waney:  # only the front side follows the tree
        wave = noise3(np.stack([along * 2.2, along * 0, along * 0], 1), 1, salt) * waney + noise3(np.stack([along * 9, along * 0, along * 0], 1), 1, salt + 3) * waney * 0.25
        y = y + np.where(y < 0, wave[:, None] * (-y / (wide / 2)), 0)
    p = np.stack([x, y, z], axis=2).reshape(-1, 3)
    out = np.stack([np.zeros_like(p[:, 0]), p[:, 1] / wide, p[:, 2] / thick], 1)
    out /= np.maximum(np.linalg.norm(out, axis=1, keepdims=True), 1e-6)
    stretch = np.array([3.0, 14.0, 14.0])  # marks of plane and adze lie along the grain
    p += out * (noise3(p * stretch, 1, salt + 1) * rough)[:, None]
    rubbed = np.tile(edge, len(along)) * np.clip(0.55 + noise3(p, 6, salt + 2) * 0.9, 0, 1)
    rubbed = np.where(np.repeat(shrink, m) > 0, np.maximum(rubbed, 0.8), rubbed)
    if chips:
        bite = np.clip(noise3(p * [2, 1, 1], 11, salt + 5) - 0.42, 0, 1) * np.tile(edge, len(along)) * chips * 0.02
        p -= out * bite[:, None]
        rubbed = np.clip(rubbed + bite * 80, 0, 1)
    bow = lambda k: noise3(np.stack([p[:, 0] * 0.8, p[:, 0] * 0 + k, p[:, 0] * 0], 1), 1, salt + 7) * crooked
    turn = math.radians(twist) * (p[:, 0] / long - 0.5) * 2
    p[:, 1], p[:, 2] = p[:, 1] * np.cos(turn) - p[:, 2] * np.sin(turn), p[:, 1] * np.sin(turn) + p[:, 2] * np.cos(turn)
    p[:, 1] += bow(0)
    p[:, 2] += bow(9) - sag * 4 * (p[:, 0] / long) * (1 - p[:, 0] / long)
    girth = np.append(0, np.cumsum(np.linalg.norm(np.diff(np.vstack([ring, ring[:1]]), axis=0), axis=1)))
    faces = grid_faces(len(along), m, ring=True)
    row, col = np.divmod(np.arange(len(along) - 1)[:, None] * m + np.arange(m)[None], m)
    off = r.uniform(0, 5, 2)
    corner = np.stack([np.stack([along[row], girth[col]], -1), np.stack([along[row], girth[col + 1]], -1), np.stack([along[row + 1], girth[col + 1]], -1), np.stack([along[row + 1], girth[col]], -1)], axis=2).reshape(-1, 2) + off
    faces = [f[::-1] for f in faces]
    corner = corner.reshape(-1, 4, 2)[:, ::-1].reshape(-1, 2)
    slots = [0] * len(faces)
    caps, cap_uv = [], []
    for start, order in ((0, 1), ((len(along) - 1) * m, -1)):
        ids = [start + k for k in range(m)][::order]
        caps.append(ids)
        cap_uv += [(p[i, 1] * 0.35 + off[0], p[i, 2] * 3 + off[1]) for i in ids]
        slots.append(1 if end else 0)
    # the length of the timber as its own x axis
    way = (b - a).normalized()
    up = Vector((0, 0, 1)) if abs(way.z) < 0.9 else Vector((0, -1, 0))
    back = up.cross(way).normalized()
    if facing is not None:
        facing = Vector(facing)
        back = (facing - way * facing.dot(way)).normalized()
    up = way.cross(back)
    turn_ = Matrix((way, back, up)).transposed().to_4x4()
    ob = new(name, p, [*faces, *caps], [mat, end] if end else mat, np.vstack([corner, np.array(cap_uv)]), marks={"worn": rubbed * worn / 0.6, "dirt": np.full(len(p), dirt)}, slots=slots)
    ob.matrix_world = Matrix.Translation(a) @ turn_
    return ob


# ------------------------------------------------------------------ stone and blocks


def block(size, mat, at=None, round_=0.012, rough=0.004, step=0.02, shape=None, dirt=0.0, worn=1.0, name="block", grain=7.0, whole=False):
    """A block with rounded, uneven sides, its middle at the origin. ``shape``: a function that bends points (n,3) into another form."""
    r = rng()
    size = np.asarray(size, float)
    half = size / 2
    round_ = min(round_, half.min() * 0.8)
    verts, faces, uvs = [], [], []
    count = 0
    for axis in range(3):
        u, v = [k for k in range(3) if k != axis]
        for sign in (-1, 1):
            cut = lambda k: np.unique(np.concatenate([np.linspace(-half[k], half[k], max(2, round(size[k] / step)) + 1), [-half[k] + round_ * 0.3, -half[k] + round_, half[k] - round_, half[k] - round_ * 0.3]]))
            a, b = cut(u), cut(v)
            A, B = np.meshgrid(a, b)
            p = np.zeros((A.size, 3))
            p[:, u], p[:, v], p[:, axis] = A.ravel(), B.ravel(), sign * half[axis]
            f = grid_faces(len(b), len(a)) + count
            if (sign > 0) != (axis != 1):
                f = f[:, ::-1]
            verts.append(p)
            faces.append(f)
            count += len(p)
            long, short = (u, v) if size[u] >= size[v] else (v, u)
            uvs.append(p[f.ravel() - count + len(p)][:, [long, short]])
    p = np.vstack(verts)
    inner = np.clip(p, -half + round_, half - round_)
    d = p - inner
    far = np.linalg.norm(d, axis=1, keepdims=True)
    out = d / np.maximum(far, 1e-9)
    p = inner + out * round_
    edge = (np.sort(np.abs(d), axis=1)[:, 1] > round_ * 0.2).astype(float)
    salt = r.integers(1000)
    p += out * (noise3(p, grain, salt) * rough + noise3(p, grain * 5, salt + 1, 2) * rough * 0.3)[:, None]
    p -= out * (np.clip(noise3(p, 16, salt + 2) - 0.3, 0, 1) * edge * rough * 3)[:, None]
    uv = np.vstack(uvs)
    if shape:
        p = shape(p)
        if whole:  # the grain of the finished form, not of the block it was made from
            f = np.vstack(faces)
            up = np.abs(np.cross(p[f[:, 1]] - p[f[:, 0]], p[f[:, 3]] - p[f[:, 0]]))
            flat = np.repeat(up[:, 2] > up[:, :2].max(axis=1), 4)
            uv[flat] = p[f.ravel()][flat][:, :2]
    worn_ = edge * np.clip(0.5 + noise3(p, 9, salt + 3), 0, 1) * worn
    ob = new(name, p, np.vstack(faces), mat, uv + r.uniform(0, 4, 2), marks={"worn": worn_, "dirt": np.full(len(p), dirt)})
    weld(ob)
    if at is not None:
        ob.matrix_world = place(at)
    return ob


def weld(ob, far=0.0002):
    import bmesh

    bm = bmesh.new()
    bm.from_mesh(ob.data)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=far)
    bm.to_mesh(ob.data)
    bm.free()


def quad_stone(quad, front, back, mat, at, joint=0.005, **how):
    """A dressed stone: ``quad`` four corners (x,z) anticlockwise in the face of a wall; from y=front to y=back. ``at``: matrix of that wall."""
    q = np.asarray(quad, float)
    mid = q.mean(axis=0)
    q = mid + (q - mid) * np.maximum(1 - joint / np.maximum(np.abs(q - mid).max(axis=0), 1e-6), 0.5)
    w = (np.linalg.norm(q[1] - q[0]) + np.linalg.norm(q[2] - q[3])) / 2
    h = (np.linalg.norm(q[3] - q[0]) + np.linalg.norm(q[2] - q[1])) / 2

    def bend(p):
        u, v = p[:, 0] / w + 0.5, p[:, 2] / h + 0.5
        xz = q[0] * ((1 - u) * (1 - v))[:, None] + q[1] * (u * (1 - v))[:, None] + q[2] * (u * v)[:, None] + q[3] * ((1 - u) * v)[:, None]
        return np.stack([xz[:, 0], p[:, 1] + (front + back) / 2, xz[:, 1]], axis=1)

    ob = block((w, abs(back - front), h), mat, shape=bend, **{"round_": 0.014, "rough": 0.005, "name": "stone", **how})
    ob.matrix_world = place(at) if not isinstance(at, Matrix) else at
    return ob


def arch_stones(at, wide, spring, mat, foot=0.0, broad=0.16, front=-0.022, back=0.25, count=None, jambs=True, key=0.03, flat=1.0, **how):
    """The stones round an opening: two jambs of quoins and an arch of wedges. ``at``: matrix with x along the wall, y into it, z up,
    its origin on the floor below the middle of the opening. ``spring``: where the arch begins; ``flat``: 1 a half circle, 0.5 lower."""
    r = rng()
    half = wide / 2
    stones = []
    n = count or max(5, round(math.pi * (half + broad / 2) / 0.17) | 1)
    cuts = np.linspace(math.pi, 0, n + 1)
    cuts[1:-1] += r.normal(0, 0.012, n - 1)
    pt = lambda rad, w: (rad * math.cos(w), spring + rad * math.sin(w) * flat)
    for k in range(n):
        a, b = cuts[k], cuts[k + 1]
        top = half + broad * r.uniform(0.9, 1.12) + (key if k == n // 2 else 0)
        out = front - (0.02 if k == n // 2 else r.uniform(0, 0.012))
        stones.append(quad_stone([pt(half, a), pt(half, b), pt(top, b), pt(top, a)], out, back, mat, at, **how))
    if jambs:
        for side in (-1, 1):
            z = foot
            wide_one = r.random() < 0.5
            while z < spring - 0.02:
                h = min(r.uniform(0.17, 0.27), spring - z)
                if spring - z - h < 0.1:
                    h = spring - z
                w = broad * (r.uniform(1.25, 1.6) if wide_one else r.uniform(0.85, 1.05))
                a, b = sorted((side * half, side * (half + w)))
                stones.append(quad_stone([(a, z), (b, z), (b, z + h), (a, z + h)], front - r.uniform(-0.004, 0.01), back, mat, at, **how))
                z += h
                wide_one = not wide_one
    return stones


def surround(w, hole, mat, broad=0.14, front=-0.02, back=0.12, long=0.24, sill=False, **how):
    """Dressed stones (or wedges of wood) round any opening of a wall `w`, whatever its form, long and short in turn at its sides."""
    line = hole.outline(120)
    fine = curve_straight(line, 0.01)
    far = np.append(0, np.cumsum(np.linalg.norm(np.diff(fine, axis=0), axis=1)))
    r = rng()
    n = max(3, round(far[-1] / long))
    cuts = np.linspace(0, far[-1], n + 1)
    cuts[1:-1] += r.normal(0, long * 0.05, n - 1)
    pt = np.stack([np.interp(cuts, far, fine[:, k]) for k in (0, 1)], 1)
    way = np.stack([np.interp(np.minimum(cuts + 0.02, far[-1]), far, fine[:, k]) - np.interp(np.maximum(cuts - 0.02, 0), far, fine[:, k]) for k in (0, 1)], 1)
    way /= np.linalg.norm(way, axis=1, keepdims=True)
    out = np.stack([-way[:, 1], way[:, 0]], 1)  # the outline runs up on the left: outside is on its left
    at = w.at(hole.s)
    for k in range(n):
        upright = abs(way[k] @ way[k + 1]) > 0.999 and abs(way[k][1]) > 0.99
        b = broad * ((1.3 if k % 2 else 0.95) if upright else r.uniform(0.94, 1.08))
        q = [pt[k], pt[k + 1], pt[k + 1] + out[k + 1] * b, pt[k] + out[k] * b]
        quad_stone([(x - hole.s, z) for x, z in (q[0], q[3], q[2], q[1])], front - r.uniform(0, 0.008), back, mat, at, **how)


def curve_straight(line, step):
    """Points at equal distances on a line of straight pieces."""
    p = np.asarray(line, float)
    far = np.append(0, np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1)))
    want = np.linspace(0, far[-1], max(2, round(far[-1] / step) + 1))
    return np.stack([np.interp(want, far, p[:, k]) for k in range(p.shape[1])], 1)


def moulding(points, wide, deep, mat, face, closed=False, name="moulding", rough=0.001, round_=0.006):
    """A square bar bent along points (3D) that lie in one plane; ``face``: the way out of that plane (towards you). Frames, tracery, rails."""
    p, f = np.asarray(points, float), np.asarray(face, float)
    n = len(p)
    way = (np.roll(p, -1, 0) - np.roll(p, 1, 0)) if closed else np.gradient(p, axis=0)
    way /= np.maximum(np.linalg.norm(way, axis=1, keepdims=True), 1e-9)
    side = np.cross(way, f)
    side /= np.maximum(np.linalg.norm(side, axis=1, keepdims=True), 1e-9)
    h, d = wide / 2, deep / 2
    c = [(-h, d - round_), (-h + round_, d), (h - round_, d), (h, d - round_), (h, -d), (-h, -d)]
    m = len(c)
    v = (p[:, None] + side[:, None] * np.array([a for a, _ in c])[None, :, None] + f[None, None] * np.array([b for _, b in c])[None, :, None]).reshape(-1, 3)
    v += np.stack([noise3(v, 20, k + 40, 2) for k in range(3)], 1) * rough
    arc = np.append(0, np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1)))
    girth = np.append(0, np.cumsum([math.dist(c[k], c[(k + 1) % m]) for k in range(m)]))
    faces, uv = [], []
    for i in range(n if closed else n - 1):
        i2 = (i + 1) % n
        end = arc[i] + math.dist(p[i], p[i2])
        for j in range(m):
            faces.append((i * m + j, i * m + (j + 1) % m, i2 * m + (j + 1) % m, i2 * m + j))
            uv += [(arc[i], girth[j]), (arc[i], girth[j + 1]), (end, girth[j + 1]), (end, girth[j])]
    if not closed:
        faces += [list(range(m)), list(range(len(v) - m, len(v)))[::-1]]
        uv += [(0, 0)] * (2 * m)
    ob = new(name, v, faces, mat, uv, marks={"worn": np.tile([0.6, 1, 1, 0.6, 0, 0], n)}, smooth=False)
    ob.data.shade_smooth()
    ob.data.set_sharp_from_angle(angle=math.radians(35))
    return ob


# ------------------------------------------------------------------ walls


class Hole:
    """An opening in a wall. s: along the wall from its left end, z: height."""

    def __init__(self, kind, s, z, wide, high, flat=1.0):
        """kind: "box", "arch" (round top; flat < 1: lower), "gothic" (pointed; flat 1 as usual, 1.5 a lancet, 0.7 blunt), "round" (z is its middle)."""
        self.kind, self.s, self.z, self.wide, self.high, self.flat = kind, s, z, wide, high, flat
        self.rad = max(wide * flat, wide / 2)  # of the two arcs of a pointed arch
        self.spring = high - (math.sqrt(self.rad**2 - (self.rad - wide / 2) ** 2) if kind == "gothic" else wide / 2 * flat)

    def far(self, s, z):
        """How far outside the opening (negative: inside)."""
        x, y = np.abs(s - self.s), z - self.z
        if self.kind == "round":  # z is the middle
            return np.hypot(x, y) - self.wide / 2
        if self.kind == "box":  # z is the lower edge
            return np.maximum(x - self.wide / 2, np.maximum(-y, y - self.high))
        if self.kind == "gothic":
            top = np.hypot(x + self.rad - self.wide / 2, y - self.spring) - self.rad
            return np.where(y > self.spring, top, np.maximum(x - self.wide / 2, -y))
        spring = self.spring  # "arch": a box with a half circle on it; high is the whole
        top = np.hypot(x, (y - spring) / self.flat) - self.wide / 2
        return np.where(y > spring, top, np.maximum(x - self.wide / 2, -y))

    def outline(self, n=64):
        """Points (s, z) from the lower left corner, round over the top, to the lower right one."""
        w = self.wide / 2
        if self.kind == "round":
            t = np.linspace(-math.pi / 2, -math.pi / 2 - 2 * math.pi, n)
            return np.stack([self.s + w * np.cos(t), self.z + w * np.sin(t)], 1)
        if self.kind == "box":
            pts = [(-w, 0), (-w, self.high), (w, self.high), (w, 0)]
            return np.array([(self.s + x, self.z + y) for x, y in pts])
        spring = self.spring
        if self.kind == "gothic":
            t = np.linspace(0, math.acos((self.rad - w) / self.rad), n // 2)
            x, y = w - self.rad + self.rad * np.cos(t), self.z + spring + self.rad * np.sin(t)
            return np.vstack([[self.s - w, self.z], np.stack([self.s - x, y], 1), np.stack([self.s + x, y], 1)[::-1][1:], [self.s + w, self.z]])
        t = np.linspace(math.pi, 0, n)
        return np.vstack([[self.s - w, self.z], np.stack([self.s + w * np.cos(t), self.z + spring + w * self.flat * np.sin(t)], 1), [self.s + w, self.z]])


class Wall:
    """What `wall` gives back: its frame, so that things can be hung on it: w.at(s, z, out) is a matrix with x along the wall, y into it."""

    def __init__(self, line):
        self.line = np.asarray(line, float)
        self.far = np.append(0, np.cumsum(np.linalg.norm(np.diff(self.line, axis=0), axis=1)))
        self.long = self.far[-1]

    def spot(self, s):
        s = np.asarray(s, float)
        p = np.stack([np.interp(s, self.far, self.line[:, k]) for k in (0, 1)], -1)
        e = 0.01
        q = np.stack([np.interp(np.minimum(s + e, self.long), self.far, self.line[:, k]) - np.interp(np.maximum(s - e, 0), self.far, self.line[:, k]) for k in (0, 1)], -1)
        q /= np.linalg.norm(q, axis=-1, keepdims=True)
        return p, q  # the point and the way along

    def at(self, s, z=0.0, out=0.0, turn=0.0):
        p, q = self.spot(s)
        turn_ = math.atan2(q[1], q[0])
        return Matrix.Translation((p[0] + q[1] * out, p[1] - q[0] * out, z)) @ Matrix.Rotation(turn_ + math.radians(turn), 4, "Z")


def heights(path, uv, size, across=False):
    """The photo's own relief (-0.5..0.5) at places uv in metres."""
    from PIL import Image

    a = np.asarray(Image.open(path).convert("F"), float)
    if a.max() > 300:
        a = a / 257
    a = a / 255
    a = (a - a.mean()) / max(np.percentile(a, 98) - np.percentile(a, 2), 1e-3)
    u, v = uv[..., 0] / size, uv[..., 1] / size
    if across:
        u, v = -v, u
    h, w = a.shape
    x, y = u % 1 * w - 0.5, (1 - v % 1) * h - 0.5
    x0, y0 = np.floor(x).astype(int), np.floor(y).astype(int)
    fx, fy = x - x0, y - y0
    g = lambda i, j: a[j % h, i % w]
    return np.clip((g(x0, y0) * (1 - fx) + g(x0 + 1, y0) * fx) * (1 - fy) + (g(x0, y0 + 1) * (1 - fx) + g(x0 + 1, y0 + 1) * fx) * fy, -0.6, 0.6)


def wall(line, high, mat, photo=None, relief=0.03, holes=(), step=0.012, foot=0.0, uneven=0.012, dirt=0.25, soot=(), offset=(0, 0), name="wall"):
    """A wall along ``line`` (points (x,y) from left to right as you look at it), from ``foot`` to ``high``.
    ``photo``: the material's name; then its relief really stands out, ``relief`` metres. ``uneven``: slow waves, as an old wall has.
    ``holes``: [Hole(...)]. ``soot``: [(s, z, radius, strength)] dark places. Dirt gathers along the floor."""
    import library

    w = Wall(line)
    n, m = round(w.long / step) + 1, round((high - foot) / step) + 1
    s, z = np.meshgrid(np.linspace(0, w.long, n), np.linspace(foot, high, m))
    s, z = s.ravel(), z.ravel()
    keep = np.ones(len(s), bool)
    for hole in holes:
        far = hole.far(s, z)
        keep &= far > -step * 0.99
        near = np.abs(far) < step * 0.99  # what is beside the edge goes onto it
        e = 1e-4
        gs, gz = (hole.far(s + e, z) - far) / e, (hole.far(s, z + e) - far) / e
        s, z = np.where(near, s - gs * far, s), np.where(near, z - gz * far, z)
    p, q = w.spot(s)
    for _ in range(2):  # the ways along turn slowly round a corner
        pass
    out = np.stack([q[:, 1], -q[:, 0], np.zeros(len(s))], 1)
    v = np.stack([p[:, 0], p[:, 1], z], 1)
    salt = rng().integers(1000)
    lift = noise3(v, 1.6, salt, 2) * uneven + noise3(v, 7, salt + 1, 2) * uneven * 0.2
    uv = np.stack([s + offset[0], z + offset[1]], 1)
    if photo:
        files = library.texture(photo)
        if "high" in files:
            lift = lift + heights(files["high"], uv, mat["wide"] if "wide" in mat else 1.5) * relief
    v += out * lift[:, None]
    faces = grid_faces(m, n)
    faces = faces[keep[faces].all(axis=1)]
    foul = np.clip(1 - (z - foot) / 0.35, 0, 1) ** 1.5 * np.clip(0.6 + noise3(v, 3, salt + 2), 0, 1) * dirt * 2
    for s0, z0, rad, strong in soot:
        foul = np.maximum(foul, np.clip(1.2 - np.hypot(s - s0, (z - z0) * np.where(z > z0, 0.6, 1.3)) / rad + noise3(v, 5, salt + 4) * 0.25, 0, 1) * strong)
    used = np.unique(faces)
    back = np.zeros(len(s), int)
    back[used] = np.arange(len(used))
    f = back[faces]
    w.ob = new(name, v[used], f, mat, uv[faces.ravel()], marks={"worn": np.zeros(len(used)), "dirt": foul[used]})
    return w


def reveal(w, hole, deep, mat, out=0.0, name="reveal", uneven=0.004, dirt=0.1):
    """The inside of an opening: the sides of a niche, from the face of the wall into its depth."""
    line = hole.outline(72)
    if hole.kind != "round":
        line = np.vstack([curve(line[k : k + 2], max(2, round(math.dist(line[k], line[k + 1]) / 0.03) + 1))[:-1] for k in range(len(line) - 1)] + [line[-1:]])
    n = max(3, round(deep / 0.03))
    p, q = w.spot(line[:, 0])
    arc = np.append(0, np.cumsum(np.linalg.norm(np.diff(line, axis=0), axis=1)))
    rows, uvs = [], []
    for k in range(n + 1):
        d = -out + (deep + out) * k / n
        rows.append(np.stack([p[:, 0] - q[:, 1] * d, p[:, 1] + q[:, 0] * d, line[:, 1]], 1))
        uvs.append(np.stack([arc, np.full(len(arc), d)], 1))
    v = np.vstack(rows)
    v += np.stack([noise3(v, 5, 3 + k, 2) for k in range(3)], 1) * uneven
    f = grid_faces(n + 1, len(line))
    return new(name, v, f, mat, np.vstack(uvs)[f.ravel()], marks={"worn": np.zeros(len(v)), "dirt": np.full(len(v), dirt)})


def sheet(corners, mat, photo=None, relief=0.0, step=0.02, uneven=0.004, offset=(0, 0), dirt=0.0, outline=None, name="sheet", turn=0.0):
    """A flat piece between four corners (lower left, lower right, upper right, upper left as seen): a floor, a ceiling, the back of a niche."""
    import library

    a, b, c, d = (np.asarray(k, float) for k in corners)
    wide, high = max(math.dist(a, b), math.dist(d, c)), max(math.dist(a, d), math.dist(b, c))
    n, m = max(2, round(wide / step) + 1), max(2, round(high / step) + 1)
    u, v = np.meshgrid(np.linspace(0, 1, n), np.linspace(0, 1, m))
    u, v = u.ravel()[:, None], v.ravel()[:, None]
    p = (a * (1 - u) + b * u) * (1 - v) + (d * (1 - u) + c * u) * v
    out = np.cross(b - a, d - a)
    out /= np.linalg.norm(out)
    uv = np.hstack([u * wide, v * high])
    if turn:
        t = math.radians(turn)
        uv = uv @ np.array([[math.cos(t), math.sin(t)], [-math.sin(t), math.cos(t)]])
    uv = uv + offset
    salt = rng().integers(1000)
    lift = noise3(p, 1.5, salt, 3) * uneven
    if photo and relief:
        files = library.texture(photo)
        if "high" in files:
            lift = lift + heights(files["high"], uv, mat["wide"] if "wide" in mat else 1.5) * relief
    f = grid_faces(m, n)
    foul = np.clip(noise3(p, 1.2, salt + 1) + 0.2, 0, 1) * dirt
    return new(name, p + out * lift[:, None], f, mat, uv[f.ravel()], marks={"worn": np.zeros(len(p)), "dirt": foul})


# ------------------------------------------------------------------ round and long things


def lathe(profile, mat, at=None, sides=48, uneven=0.0, name="turned", smooth=30, marks=None):
    """Turned: profile [(radius, height)] from the foot up; go down again on the inside for a bowl or a glass."""
    p = np.asarray(profile, float)
    w = np.linspace(0, 2 * math.pi, sides, endpoint=False)
    v = np.stack([p[:, None, 0] * np.cos(w), p[:, None, 0] * np.sin(w), np.repeat(p[:, 1, None], sides, 1)], axis=2).reshape(-1, 3)
    if uneven:
        v[:, :2] *= 1 + noise3(v, 8 / max(p[:, 0].max(), 0.02) * 0.1, rng().integers(1000), 2)[:, None] * uneven / max(p[:, 0].max(), 1e-3)
    f = grid_faces(len(p), sides, ring=True)
    arc = np.append(0, np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1)))
    row, col = np.divmod(np.arange((len(p) - 1) * sides), sides)
    r = p[:, 0].max()
    uv = np.stack([np.stack([w[1] * r * (col + dx), arc[row + dy]], 1) for dx, dy in ((0, 0), (1, 0), (1, 1), (0, 1))], 1).reshape(-1, 2)
    ob = new(name, v, f, mat, uv, marks=marks(v) if callable(marks) else marks)
    weld(ob, 1e-5)
    if smooth:
        ob.data.shade_smooth()
        ob.data.set_sharp_from_angle(angle=math.radians(smooth + 20))
    if at is not None:
        ob.matrix_world = place(at)
    return ob


def tube(points, radius, mat, sides=10, n=None, name="tube", at=None, straight=False, closed_ends=True, marks=None):
    """A bent rod: a pipe, a hook, a stalk, a cable. ``radius`` one number, or one for each point."""
    p = np.asarray(points, float)
    if not straight:
        n = n or max(6, round(np.linalg.norm(np.diff(p, axis=0), axis=1).sum() / 0.015))
        rad = np.interp(np.linspace(0, 1, n), np.linspace(0, 1, len(np.atleast_1d(radius))), np.atleast_1d(radius))
        p = curve(p, n)
    else:
        rad = np.interp(np.linspace(0, 1, len(p)), np.linspace(0, 1, len(np.atleast_1d(radius))), np.atleast_1d(radius))
    way = np.gradient(p, axis=0)
    way /= np.maximum(np.linalg.norm(way, axis=1, keepdims=True), 1e-9)
    side = np.cross(way[0], [0.31, 0.2, 1.0])
    rows = []
    for k in range(len(p)):  # carry the frame along, so that nothing twists
        side = side - way[k] * (side @ way[k])
        side /= max(np.linalg.norm(side), 1e-9)
        other = np.cross(way[k], side)
        w = np.linspace(0, 2 * math.pi, sides, endpoint=False)[:, None]
        rows.append(p[k] + rad[k] * (side * np.cos(w) + other * np.sin(w)))
    v = np.vstack(rows)
    f = list(grid_faces(len(p), sides, ring=True))
    arc = np.append(0, np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1)))
    row, col = np.divmod(np.arange((len(p) - 1) * sides), sides)
    girth = 2 * math.pi * rad.max() / sides
    uv = np.stack([np.stack([arc[row + dy], girth * (col + dx)], 1) for dx, dy in ((0, 0), (1, 0), (1, 1), (0, 1))], 1).reshape(-1, 2)
    if closed_ends:
        f += [list(range(sides))[::-1], list(range(len(v) - sides, len(v)))]
        uv = np.vstack([uv, np.zeros((2 * sides, 2))])
    ob = new(name, v, f, mat, uv, at=at, marks=marks)
    return ob


def rope(points, radius, mat, strands=3, turns=None, name="rope"):
    """Laid rope: strands that wind round each other."""
    p = curve(points, max(12, round(np.linalg.norm(np.diff(np.asarray(points, float), axis=0), axis=1).sum() / (radius * 0.8))))
    long = np.linalg.norm(np.diff(p, axis=0), axis=1).sum()
    way = np.gradient(p, axis=0)
    way /= np.linalg.norm(way, axis=1, keepdims=True)
    side = np.cross(way, [0.21, 0.13, 1.0])
    side /= np.maximum(np.linalg.norm(side, axis=1, keepdims=True), 1e-9)
    other = np.cross(way, side)
    w0 = np.linspace(0, 2 * math.pi * (turns or long / (radius * 7)), len(p))[:, None]
    obs = []
    for k in range(strands):
        w = w0 + 2 * math.pi * k / strands
        obs.append(tube(p + (side * np.cos(w) + other * np.sin(w)) * radius * 0.52, radius * 0.56, mat, sides=7, straight=True, name=name))
    return obs


def ring(mid, radius, wide, deep, mat, at, sides=72, round_=0.006, name="ring", rough=0.0015):
    """A round frame lying in the face of a wall (x along, z up): from ``radius`` outwards ``wide``, ``deep`` thick (y from -deep/2 to deep/2)."""
    c = np.array([(0, -deep / 2 + round_), (round_, -deep / 2), (wide - round_, -deep / 2), (wide, -deep / 2 + round_), (wide, deep / 2), (0, deep / 2)])
    m = len(c)
    w = np.linspace(0, 2 * math.pi, sides, endpoint=False)
    v = np.stack([np.stack([mid[0] + (radius + c[:, 0]) * math.cos(a), c[:, 1], mid[1] + (radius + c[:, 0]) * math.sin(a)], 1) for a in w]).reshape(-1, 3)
    v += np.stack([noise3(v, 30, k, 2) for k in range(3)], 1) * rough
    f, uv = [], []
    girth = np.append(0, np.cumsum([math.dist(c[k], c[(k + 1) % m]) for k in range(m)]))
    for i in range(sides):
        for j in range(m):
            i2, j2 = (i + 1) % sides, (j + 1) % m
            f.append((i * m + j, i2 * m + j, i2 * m + j2, i * m + j2))
            step = 2 * math.pi * radius / sides
            uv += [(i * step, girth[j]), ((i + 1) * step, girth[j]), ((i + 1) * step, girth[j + 1]), (i * step, girth[j + 1])]
    return new(name, v, f, mat, uv, at=at, marks={"worn": np.tile([1, 1, 1, 1, 0, 0], sides) * 0.7})


def card(corners, mat, name="card", rows=1, cols=1, bend=None):
    """A flat picture between four corners (lower left, lower right, upper right, upper left), layout 0..1; ``bend``: function (u, v) -> how far out."""
    a, b, c, d = (np.asarray(k, float) for k in corners)
    u, v = np.meshgrid(np.linspace(0, 1, cols + 1), np.linspace(0, 1, rows + 1))
    u, v = u.ravel()[:, None], v.ravel()[:, None]
    p = (a * (1 - u) + b * u) * (1 - v) + (d * (1 - u) + c * u) * v
    if bend:
        out = np.cross(b - a, d - a)
        p = p + out / np.linalg.norm(out) * np.asarray(bend(u, v))
    f = grid_faces(rows + 1, cols + 1)
    return new(name, p, f, mat, np.hstack([u, v])[f.ravel()])
