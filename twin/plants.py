"""Plants with real leaves."""

import math

import numpy as np
from mathutils import Matrix, Vector
from shapely import delaunay_triangles
from shapely.geometry import LineString, MultiPoint, Point, Polygon
from shapely.ops import unary_union

import bmesh  # isort: skip
from shapes import curve, finish, lathe, new_object, tube
from things import shape

# Half the outline of a leaf as long as 1, from where its stalk comes in to its tip.
HEART = [(0.0, 0.0), (0.03, -0.11), (0.11, -0.175), (0.25, -0.20), (0.39, -0.13), (0.48, 0.03), (0.50, 0.24), (0.44, 0.47), (0.31, 0.69), (0.155, 0.86), (0.045, 0.955), (0.0, 1.0)]


def leaf(at, tip, face, splits=0, young=0.0, curl=0.3, wide=0.86, seed=0, of="leaf"):
    """One leaf: from ``at``, where the stalk holds it, to ``tip``; its upper side looks to ``face``.
    ``splits`` run in from its edge between the veins, ``curl``: how far its sides and its tip bend down,
    ``wide``: how wide it is for its length."""
    rng = np.random.default_rng(seed)
    half = curve(HEART, 26)[:, :2] * [wide, 1]
    outline = Polygon(np.vstack([half, half[-2:0:-1] * [-1, 1]]))
    cuts = []
    for i in range(splits):  # first the middle ones, right and left in turn
        side, v = 1 if i % 2 else -1, 0.30 + 0.17 * (i // 2) - 0.05 * (i % 2)
        inner, outer = np.array([0.10 * side, v + 0.03]), np.array([0.60 * side, v + 0.36])
        thin = np.array([0.012, -0.020])
        cuts.append(unary_union([Point(inner).buffer(0.018, 4), Polygon([inner + thin * 0.8 * [side, 1], outer + thin * 1.7 * [side, 1], outer - thin * 1.7 * [side, 1], inner - thin * 0.8 * [side, 1]])]))
    outline = outline.difference(unary_union(cuts)).buffer(0)
    edge = outline.exterior.segmentize(0.075).coords[:-1]
    inside = outline.buffer(-0.035)
    grid = [(0.0, v) for v in np.linspace(0.05, 0.93, 9)] + [(u * s * wide, v + 0.045 * k) for k, u in enumerate((0.055, 0.17, 0.29, 0.40)) for s in (-1, 1) for v in np.linspace(-0.13, 0.86, 9)]
    points = [*edge, *(p for p in grid if inside.contains(Point(p)))]
    phase = rng.uniform(0, 6.3, 3)

    def bent(u, v):
        """How high the leaf is there: a gutter along its vein, sides and tip that hang, an edge that waves."""
        a = abs(u)
        wave = 0.09 * a * math.sin(9 * v + phase[0] + (3 if u > 0 else 0)) + 0.04 * a * math.sin(17 * v + phase[1])
        return 0.34 * a * math.exp(-a * 4) - curl * (0.75 * a * a + 0.42 * max(v, 0) ** 2.2 + (0.5 * v * v if v < 0 else 0)) + wave

    at, tip = Vector(at), Vector(tip)
    along = tip - at
    size = along.length
    along.normalize()
    out = Vector(face)
    out = (out - along * out.dot(along)).normalized()
    lean = Matrix.Rotation(math.atan(curl * 0.42), 3, along.cross(out))  # so that the tip still comes where it should
    along, out = lean @ along, lean @ out
    across = along.cross(out)
    bm = bmesh.new()
    layer = bm.loops.layers.uv.new("tile")
    known = {}

    def corner(p):
        key = (round(p[0], 6), round(p[1], 6))
        if key not in known:
            known[key] = bm.verts.new(at + (across * p[0] + along * p[1] + out * bent(*p)) * size)
        return known[key]

    middle = 0.25 + 0.5 * (young > 0.5)  # the picture shows an old leaf and a young one beside each other
    for piece in delaunay_triangles(MultiPoint(points)).geoms:
        c = piece.centroid
        if not outline.contains(c):
            continue
        three = list(piece.exterior.coords)[:3]
        if not piece.exterior.is_ccw:
            three = three[::-1]
        f = bm.faces.new([corner(p) for p in three])
        for loop, (u, v) in zip(f.loops, three, strict=True):
            loop[layer].uv = (middle + u * 0.45, 0.2 + v * 0.75)
    return finish(new_object(of, bm), of, "thing", smooth=True, keep_uv=True)


@shape
def potted(size, of="pot-white", pot=(0.17, 0.225, 0.15), leaves=(), stalk="leaf-stalk", soil="soil"):
    """A plant in its pot (width at the foot, at the rim, height). Each of ``leaves``: where its stalk holds it, where
    its tip is and where it looks [x, y, z in the app's axes, from the foot of the pot], how many splits, young or old
    (1 or 0), how much it curls and how wide it is."""
    foot, rim, tall = pot[0] / 2, pot[1] / 2, pot[2]
    lathe([(foot * 0.9, 0), (foot, 0.004), (rim - 0.002, tall - 0.006), (rim, tall - 0.002), (rim - 0.002, tall), (rim - 0.006, tall), (rim - 0.008, tall - 0.003), (rim - 0.010, tall - 0.022)], (0, 0, 0), of, "thing", sides=40)
    lathe([(rim - 0.009, tall - 0.022), (rim * 0.4, tall - 0.014), (0.0, tall - 0.012)], (0, 0, 0), soil, "thing", sides=16)
    mine = lambda p: Vector((p[0], -p[2], p[1]))
    for i, (at, tip, face, *how) in enumerate(leaves):
        at, tip, face = mine(at), mine(tip), mine(face)
        leaf(at, tip, face, *how, seed=i)
        # the stalk comes up steeply from the heart of the plant, leans out and bends into the leaf
        far = Vector((at.x, at.y, 0))
        start = far.normalized() * 0.018 + Vector((0.008 * math.sin(i * 2.4), 0.008 * math.cos(i * 2.4), tall - 0.02))
        rise = max(at.z - start.z, 0.02)
        back = (at - tip).normalized()
        line = curve([start, start.lerp(at, 0.3) + Vector((0, 0, rise * 0.22 + far.length * 0.10)), start.lerp(at, 0.72) + Vector((0, 0, rise * 0.14 + far.length * 0.11)), at + back * 0.004 - face.normalized() * 0.004, at + (tip - at) * 0.04], 10)
        tube(line, np.linspace(0.0036, 0.0016, 11), stalk, sides=5)
    blocks = [[-rim, 0, -rim, rim, tall, rim]]
    if leaves:
        p = np.array([q for at, tip, *_ in leaves for q in (at, tip)])
        (x0, _, z0), (x1, y1, z1) = p.min(axis=0), p.max(axis=0)
        blocks.append([round(float(v), 3) for v in (x0 * 0.6, tall + 0.05, z0 * 0.6, x1 * 0.6, y1 - 0.03, z1 * 0.6)] + [0.45])
    return {"blocks": blocks}
