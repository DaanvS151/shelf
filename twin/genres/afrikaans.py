"""Afrikaans: the voorkamer of a Karoo farm-house, half an hour before the sun goes down.

Thick lime-washed walls, a ceiling of yellowwood on yellowwood beams, slate on the floor. The stable door stands open on the stoep: veld, koppies, a windpomp and
aloes in the last sun, which comes in slantwise and lies on the floor and the books. A muurkas (a cupboard in the wall) and a tall case with books, a riempie
bench, a wakis, a jonkmanskas with proteas and a paraffin lamp just lit; round to the left the hearth with the coal stove and its coffee pot.

    python afrikaans.py painting    paints the koppies for the frame over the mantel (first), once
    python afrikaans.py view        paints what is outside (art/karoo-sunset.webp), once"""

import os
import sys

import papers
from house import *  # noqa: F403
from kit import *  # noqa: F403

H, X0, X1, Y1, DEEP = 3.85, -2.95, 2.12, 5.0, 0.44  # ceiling, left, right and far wall, how thick the walls are
YARD = -0.45  # the ground outside
SUN = (19, 11)  # where the sun stands: lon, lat
TURN = -107  # brings the sun of the photographed sky there
VIEW = (-19, 0, 84)  # what the painted view covers: middle lon, lat, how wide
VIEW_SHAPE = (2100, 880)
SHWESHWE, OCHRE, GREEN = (0.012, 0.028, 0.115), (0.36, 0.13, 0.035), (0.018, 0.050, 0.030)


def on(x, y, deg=0, z=0):
    return Matrix.Translation((x, y, z)) @ Matrix.Rotation(math.radians(deg), 4, "Z")


def drawn(name, how, *a, **k):
    """A picture made once."""
    path = library.GR / "tmp" / "drawn" / f"afr-{name}.png"
    if not path.exists():
        path.parent.mkdir(parents=True, exist_ok=True)
        how(path, *a, **k)
    return path


def tim(m, a, b, wide, thick, mat, **how):
    """timber() in the measures of a piece of furniture (matrix m): upright ones too get their wide side along its x."""
    ob = timber(a, b, wide, thick, mat, **how)
    ob.matrix_world = m @ ob.matrix_world
    return ob


def way_of(lon, lat):
    a, b = math.radians(lon), math.radians(lat)
    return Vector((math.sin(a) * math.cos(b), math.cos(a) * math.cos(b), math.sin(b)))


# ------------------------------------------------------------------ outside: the farm


def leaf_mesh(leaves, name, mat, at=None, n=7):
    """Thick tapering leaves in one mesh. leaves: [(foot, way, up, long, wide, bend)]"""
    v, f = [], []
    t = np.linspace(0, 1, n)
    shape = np.array([(-1, 0.30), (-0.55, -0.12), (0, -0.28), (0.55, -0.12), (1, 0.30), (0, 0.02)])
    for foot, way, up, long, wide, bend in leaves:
        foot, way, up = (np.asarray(k, float) for k in (foot, way, up))
        side = np.cross(way, up)
        side /= max(np.linalg.norm(side), 1e-6)
        up = np.cross(side, way)
        mid = foot + np.outer(t * long, way) + np.outer(bend * long * t**2, up)
        w = wide / 2 * np.clip(1 - t, 0, 1) ** 0.75 * (0.80 + 0.55 * t * (1 - t) * 4) + 0.0006
        k = len(v) * len(shape) * n
        v.append((mid[:, None] + side[None, None] * (shape[None, :, :1] * w[:, None, None]) + up[None, None] * (shape[None, :, 1:] * w[:, None, None])).reshape(-1, 3))
        f.append(grid_faces(n, len(shape), ring=True) + k)
    return new(name, np.vstack(v), np.vstack(f), mat, at=at)


def aloe_ferox(at, high=1.7, salt=0, spikes=7, size=1.0):
    """A bitter aloe: one stem in a skirt of its own dead leaves, a crown of thick leaves that bend in, and a candelabrum of orange-red flowers."""
    ran = np.random.default_rng(salt + 40)
    o = Vector(at)
    green, dead, red = plain("aloe", (0.060, 0.105, 0.060), 0.55, vary=0.2), plain("aloe-dead", (0.17, 0.10, 0.055), 0.95, vary=0.3), plain("aloe-flower", (0.46, 0.10, 0.018), 0.65, vary=0.3)
    tube([o, o + Vector((0.03, 0, high * 0.5)), o + Vector((0.01, 0.02, high))], [0.10 * size, 0.085 * size, 0.08 * size], dead, sides=10)
    make = lambda n, lo, hi, long, wide, bend, z0, z1: [(o + Vector((math.cos(a) * 0.06, math.sin(a) * 0.06, ran.uniform(z0, z1))), (math.cos(a) * math.cos(e), math.sin(a) * math.cos(e), math.sin(e)), (0, 0, 1), long * ran.uniform(0.8, 1.1) * size, wide * size, bend * ran.uniform(0.6, 1.3)) for a, e in ((ran.uniform(0, 6.29), math.radians(ran.uniform(lo, hi))) for _ in range(n))]
    leaf_mesh(make(int(90 * high), -80, -55, 0.55, 0.085, 0.10, 0.25, high * 0.97), "skirt", dead)
    leaf_mesh([*make(20, -12, 18, 0.80, 0.13, 0.10, high - 0.10, high), *make(22, 15, 50, 0.78, 0.13, 0.22, high - 0.02, high + 0.08), *make(14, 50, 82, 0.55, 0.11, 0.12, high + 0.04, high + 0.12)], "crown", green)
    buds = []
    for k in range(spikes):
        a = 2 * math.pi * k / max(spikes - 1, 1) + ran.normal(0, 0.15)
        out = 0.0 if k == spikes - 1 else ran.uniform(0.20, 0.32) * size
        foot = o + Vector((math.cos(a) * out, math.sin(a) * out, high + ran.uniform(0.62, 0.74) * size))
        tube([o + Vector((0, 0, high)), o + Vector((0, 0, high + 0.40 * size)), foot], [0.018, 0.014, 0.011], plain("aloe-stalk", (0.14, 0.085, 0.045), 0.8), sides=6)
        long = ran.uniform(0.42, 0.60) * size
        for j in range(230):
            t = ran.random() ** 0.9
            b = ran.uniform(0, 6.29)
            e = math.radians(-35 + 95 * t)
            buds.append((foot + Vector((0, 0, long * t)), (math.cos(b) * math.cos(e), math.sin(b) * math.cos(e), math.sin(e)), (0, 0, 1), (0.075 - 0.045 * t) * size, 0.024 * size, -0.15))
        tube([foot, foot + Vector((0, 0, long))], [0.020 * size, 0.006], red, sides=7)
    leaf_mesh(buds, "flowers", red, n=4)


def windpomp(at, high=8.2, wheel=1.65, turn=30.0, salt=0):
    """A windpomp as every Karoo farm has one: four angle irons, crosses of rod, a small platform, the wheel of many blades, the tail."""
    steel, o = plain("galvanised", (0.30, 0.30, 0.31), 0.5, metal=0.6, vary=0.2), Vector(at)
    foot, top = 1.05, 0.16
    c = [(-1, -1), (1, -1), (1, 1), (-1, 1)]
    p = lambda k, t: o + Vector((c[k % 4][0] * (foot + (top - foot) * t), c[k % 4][1] * (foot + (top - foot) * t), high * t))
    for k in range(4):
        tube([p(k, 0), p(k, 1)], 0.040, steel, sides=4, straight=True)
        levels = [0, 0.24, 0.44, 0.61, 0.75, 0.86, 0.95]
        for a, b in zip(levels[:-1], levels[1:], strict=True):
            tube([p(k, b), p(k + 1, b)], 0.022, steel, sides=4, straight=True)
            tube([p(k, a), p(k + 1, b)], 0.012, steel, sides=4, straight=True)
            tube([p(k + 1, a), p(k, b)], 0.012, steel, sides=4, straight=True)
    block((1.0, 1.0, 0.05), plain("old-board", (0.15, 0.10, 0.06), 0.9), o + Vector((0, 0, high * 0.86)))
    tube([o, o + Vector((0, 0, high))], 0.02, steel, sides=5, straight=True)
    m = on(o.x, o.y, turn, o.z + high + 0.15)
    v, f = [], []
    for k in range(18):  # blades: bent plates, each turned a little
        a, b = 2 * math.pi * k / 18, 2 * math.pi * (k + 0.80) / 18
        i = len(v)
        for rad, w in ((0.42, 0.55), (1.0, 1.0)):
            for g, y in ((a, -0.13), ((a + b) / 2, -0.02), (b, 0.11)):
                v.append((math.cos(g) * rad * wheel, -0.42 + y * w, math.sin(g) * rad * wheel))
        f += [(i, i + 1, i + 4, i + 3), (i + 1, i + 2, i + 5, i + 4)]
    new("blades", v, f, steel, at=m, smooth=False)
    for rad in (0.55, 0.88):
        t = np.linspace(0, 2 * math.pi, 50)
        tube([m @ Vector((math.cos(k) * rad * wheel, -0.40, math.sin(k) * rad * wheel)) for k in t], 0.016, steel, sides=4, straight=True)
    for k in range(6):
        a = k * math.pi / 3
        tube([m @ Vector((0, -0.40, 0)), m @ Vector((math.cos(a) * wheel * 0.9, -0.40, math.sin(a) * wheel * 0.9))], 0.018, steel, sides=4, straight=True)
    tube([m @ Vector((0, -0.4, 0)), m @ Vector((0, 2.3, 0.05))], 0.03, steel, sides=5, straight=True)
    new("tail", [(0, 1.35, -0.18), (0, 2.65, -0.42), (0, 2.65, 0.52), (0, 1.35, 0.28)], [(0, 1, 2, 3)], steel, at=m, smooth=False)


def veld(sun=SUN, turn=TURN, near=True):
    """The farm as a scene of its own, seen from the same eye, painted once: the room only gets the picture. So it may be rich and costs nothing later."""
    ran = np.random.default_rng(12)
    outside("qwantani_sunset", 1.0, turn=turn, tint=(1.0, 0.84, 0.67), wide="2k")
    haze = (0.66, 0.40, 0.31)

    def misty(m, far):
        """The air of the evening between us and the far hills."""
        n = Nodes(m.node_tree)
        out = m.node_tree.nodes["Material Output"]
        was = out.inputs[0].links[0].from_socket
        z = n.add("CameraData").outputs["View Distance"]
        share = n.maths("SUBTRACT", 1.0, n.maths("POWER", 2.718, n.maths("DIVIDE", n.maths("MULTIPLY", z, -1.0), far)))
        n.put(out.inputs[0], n.add("MixShader", {0: share, 1: was, 2: n.add("Emission", {"Color": haze, "Strength": 1.0})}))
        return m

    earth, n, shader = blank("earth")
    where = n.add("TexCoord").outputs["Object"]
    dust_, grit = n.noise(where, 0.35, 5), n.noise(where, 5.0, 6, 0.7)
    n.put(shader.inputs["Base Color"], n.mixed(n.between(grit, 0.38, 0.66), n.mixed(n.between(dust_, 0.3, 0.7), (0.36, 0.17, 0.075), (0.44, 0.25, 0.12)), (0.17, 0.095, 0.05)))
    shader.inputs["Roughness"].default_value = 1.0
    n.put(shader.inputs["Normal"], n.add("Bump", {"Strength": 0.8, "Distance": 0.05, "Height": grit}))
    misty(earth, 5200)
    a = np.radians(np.linspace(-85, 50, 170))
    d = np.geomspace(4, 9000, 170)
    A, D = np.meshgrid(a, d)
    p = np.stack([np.sin(A) * D, np.cos(A) * D, np.zeros_like(A)], -1).reshape(-1, 3)
    p[:, 2] = YARD + noise3(p, 0.02, 3) * np.clip(p[:, 1] / 60, 0, 1) * np.clip(2 - p[:, 1] / 150, 0, 1) * 0.6 + noise3(p, 0.5, 5) * 0.04 + np.clip(np.hypot(p[:, 0], p[:, 1]) - 250, 0, None) * 0.003
    new("ground", p, grid_faces(len(d), len(a)), earth)
    # koppies: flat caps of dolerite, a cliff under them, a long foot of scree
    rock, n, shader = blank("koppie")
    geo = n.add("NewGeometry")
    steep = n.between(n.add("SeparateXYZ", {0: geo.outputs["Normal"]}).outputs[2], 0.88, 0.55)
    spots = n.noise(n.add("TexCoord").outputs["Object"], 0.06, 7, 0.75)
    n.put(shader.inputs["Base Color"], n.mixed(steep, n.mixed(n.between(spots, 0.42, 0.62), (0.33, 0.18, 0.085), (0.13, 0.095, 0.05)), n.mixed(spots, (0.30, 0.13, 0.065), (0.12, 0.05, 0.03))))
    shader.inputs["Roughness"].default_value = 1.0
    misty(rock, 4200)
    for lon, dist, high, wide, cap, salt in ((-14.2, 1500, 78, 175, 0.34, 1), (-5.2, 1900, 96, 200, 0.05, 2), (-21.5, 2300, 92, 260, 0.30, 3), (-29.0, 1500, 74, 160, 0.30, 4), (3, 2200, 105, 300, 0.32, 5), (-9.6, 3300, 120, 420, 0.42, 9), (-15.5, 7000, 300, 1500, 0.6, 6), (-3, 7600, 330, 1300, 0.5, 7), (-33, 7300, 330, 1700, 0.65, 8)):
        c = r_far(lon, dist)
        g = np.linspace(-1.6, 1.6, 200)
        U, V = np.meshgrid(g, g)
        q = np.stack([U.ravel(), V.ravel(), np.zeros(U.size)], 1)
        far = np.hypot(q[:, 0] * (1 + 0.25 * noise3(q, 1.1, salt)), q[:, 1] * 1.15) * (1 + 0.28 * noise3(q, 2.0, salt + 20) + 0.13 * noise3(q, 7, salt + 30))
        t = np.clip((1.45 - far) / (1.45 - cap), 0, 1)
        z = np.where(t < 1, 0.86 * t**1.45 + 0.14 * np.clip((t - 0.86) / 0.09, 0, 1), 1.0) + noise3(q, 9, salt + 9) * 0.022 * np.clip(t * 3, 0, 1) + np.where(t >= 1, noise3(q, 3, salt) * 0.05, 0)
        gully = np.abs(noise3(q, 5, salt + 50, 2)) * 0.10 * np.clip(t * 4, 0, 1) * (t < 0.95)
        q[:, 0], q[:, 1], q[:, 2] = c[0] + U.ravel() * wide, c[1] + V.ravel() * wide, YARD + dist * 0.003 - 6 + (z - gully) * high
        new("koppie", q, grid_faces(200, 200), rock)
    # karoo bushes: grey-green cushions of twigs, and tufts of pale grass
    kinds = []
    for k, (colour, blades, wide, high) in enumerate((((0.095, 0.105, 0.060), 520, 0.36, 0.30), ((0.13, 0.115, 0.065), 480, 0.30, 0.24), ((0.075, 0.085, 0.045), 560, 0.44, 0.40), ((0.46, 0.32, 0.14), 170, 0.12, 0.42), ((0.40, 0.27, 0.11), 150, 0.10, 0.34))):
        ls = []
        for _ in range(blades):
            b, e = ran.uniform(0, 6.29), math.radians(ran.uniform(15, 88) if k < 3 else ran.uniform(58, 88))
            w = Vector((math.cos(b) * math.cos(e), math.sin(b) * math.cos(e), math.sin(e)))
            if k < 3:
                s = ran.uniform(0.55, 0.98)
                ls.append((w * wide * s * Vector((1, 1, high / wide))[0], w, (ran.normal(), ran.normal(), 1), ran.uniform(0.05, 0.11), 0.016, ran.normal(0, 0.3)))
            else:
                ls.append((Vector((math.cos(b), math.sin(b), 0)) * wide * 0.3 * ran.random(), w, (0, 0, 1), high * ran.uniform(0.6, 1.1), 0.007, -0.25))
        ob = leaf_mesh(ls, "bush", misty(plain(f"bush{k}", colour, 0.95, vary=0.35), 5200), n=3)
        ob.location = (0, -50, 0)
        kinds.append(ob.data)
    for _ in range(15000):
        lon, dist = ran.uniform(-68, 28), 9.5 + 260 * ran.random() ** 1.9
        x, y = r_far(lon, dist)
        if dist < 26 and noise3(np.array([[x, y, 0]]), 0.16, 9)[0] < 0.02:  # the swept yard
            continue
        ob = bpy.data.objects.new("bush", kinds[ran.choice(5, p=(0.28, 0.22, 0.16, 0.2, 0.14))])
        s = ran.uniform(0.6, 1.5) * (1 + dist / 260)
        ob.matrix_world = Matrix.Translation((x, y, YARD - 0.02)) @ Matrix.Rotation(ran.uniform(0, 6.29), 4, "Z") @ Matrix.Diagonal((s, s, s * ran.uniform(0.7, 1.1), 1))
        bpy.context.scene.collection.objects.link(ob)
    x, y = r_far(-8.2, 60)
    windpomp((x, y, YARD), 7.6, 1.9, turn=-22)
    x, y = r_far(-4.6, 62)  # the dam it fills
    lathe([(3.4, 0), (3.4, 1.15), (3.28, 1.18), (3.2, 1.12), (3.2, 0.9), (0.001, 0.9)], plain("cement", (0.42, 0.37, 0.31), 0.9, vary=0.2), (x, y, YARD), sides=70)
    for lon, dist, high, s in ((-3.3, 13.5, 1.05, 0.85), (-11.6, 14.5, 1.55, 1.0), (-13.4, 20.0, 1.1, 0.9), (-26.5, 11.5, 1.2, 1.0), (-29.6, 16, 1.9, 1.05), (-23.8, 24, 1.6, 1.0), (3, 21, 1.5, 1.0), (-40, 12, 1.4, 1), (-50, 14, 1.8, 1)):
        x, y = r_far(lon, dist)
        aloe_ferox((x, y, YARD), high, int(dist * 10), spikes=6 + int(dist) % 3, size=s) if near else None
    # a fence of iron droppers and four wires, a stone post at the gate
    iron = plain("fence", (0.07, 0.045, 0.035), 0.8)
    line = [r_far(lon, 30 / math.cos(math.radians(lon + 14))) for lon in np.arange(-46, 16, 2.6)]
    for x, y in line:
        tube([(x, y, YARD), (x + ran.normal(0, 0.03), y, YARD + 1.22)], 0.024, iron, sides=5, straight=True)
    for z in (0.35, 0.62, 0.88, 1.14):
        tube([(x, y, YARD + z + ran.normal(0, 0.012)) for x, y in line], 0.0045, iron, sides=4, straight=True)
    s = lamp((0, 0, 30), 5.0, (1.0, 0.50, 0.17), 0, "window", "SUN", Vector((0, 0, 30)) - way_of(*sun))
    s.data.angle = math.radians(0.6)


def r_far(lon, dist):
    a = math.radians(lon)
    return dist * math.sin(a), dist * math.cos(a)


def paint_view(samples=70, other=False):
    import develop
    import make

    bpy.ops.wm.read_factory_settings(use_empty=True)
    stuff.forget()
    r = Room("afrikaans")
    veld(*(((-118, 16), 116, False) if other else ()))
    os.nice(10)
    make.prepare(samples, *((1000, 700) if other else VIEW_SHAPE))
    make.eye(r, (-7, 1.5, 30) if other else VIEW)
    part = library.GR / "tmp" / ("afr-painting" if other else "afr-view")
    part.mkdir(parents=True, exist_ok=True)
    make.shoot(part / "raw.exr", "view")
    light = sum(develop.kept(part, "raw").values())
    np.save(part / "light.npy", light.astype(np.float16))
    import cv2

    if other:
        return develop.save(develop.picture(light, develop.SETTINGS), library.GR / "tmp" / "afr-painting.png", 95)
    # the photographed sky is pale where the door looks: the peach and the blue of the last half hour are put in here
    lat = np.degrees(np.arctan(np.linspace(1, -1, light.shape[0]) * math.tan(math.radians(VIEW[2] / 2)) * light.shape[0] / light.shape[1]))[:, None, None]
    lum = light @ np.array([0.2126, 0.7152, 0.0722], np.float32)
    sky_ = np.clip((lum - 0.42) / 0.25, 0, 1)[..., None] * (lat > -0.2)
    keys = (-1, 1.5, 3.4, 5.4, 7.4, 13)  # gold low down, peach, a breath of rose, then soft blue
    dye = np.stack([np.interp(lat[..., 0], keys, v) for v in ((2.60, 2.50, 2.05, 1.25, 0.62, 0.34), (1.00, 0.96, 0.80, 0.62, 0.52, 0.46), (0.07, 0.08, 0.16, 0.36, 0.64, 0.76))], -1)
    light = light * (1 - sky_) + np.minimum(light, 3.5) ** 0.60 * dye * 0.42 * sky_
    # the last sun along the tops of the koppies and round the aloes
    m = sky_[..., 0].astype(np.float32)
    glow = cv2.GaussianBlur(np.roll(m, (3, -4), (0, 1)), (0, 0), 9)[..., None]
    rim = glow * (1 - m[..., None]) * (lat > 0.25) * np.clip((6 - lat) / 2, 0, 1)
    light = light + rim * np.array([0.46, 0.20, 0.07])
    print("view", np.percentile(light, (5, 50, 95, 99.5)))
    seen = np.clip(light / 2.2, 0, 1) ** (1 / 2.2)
    import cv2

    cv2.imwrite(str(ART / "karoo-sunset.webp"), (seen[..., ::-1] * 255).round().astype(np.uint8), [cv2.IMWRITE_WEBP_QUALITY, 93])
    develop.save(develop.picture(light, {**develop.SETTINGS, "exposure": 0.0}), library.GR / "shots" / "afr-view.jpg", 90)


# ------------------------------------------------------------------ what this room is made of


class Stuffs:
    def __init__(self):
        self.wall = material("plastered_wall_04", size=3.1, tint=(1.0, 0.955, 0.86), value=2.35, colourful=0.4, dirt=0.35, vary=0.03, bump=0.8)  # limewash
        self.yellow = material("oak_veneer_01", size=1.5, across=True, tint=(1.08, 0.94, 0.64), value=1.18, colourful=0.80, rough=0.95, coat=0.06, worn=0.4, dirt=0.6, vary=0.12)  # yellowwood
        self.ceiling = material("oak_veneer_01", size=1.9, across=True, tint=(1.0, 0.90, 0.66), value=0.98, colourful=0.66, rough=1.2, worn=0.8, dirt=0.8, vary=0.24)  # the same, eighty years older
        self.beam = material("oak_veneer_01", size=1.7, across=True, tint=(1.06, 0.84, 0.52), value=0.95, colourful=1.0, worn=0.4, dirt=0.5, vary=0.10)
        self.stink = material("walnut_veneer", size=1.2, across=True, tint=(0.80, 0.62, 0.46), value=0.55, coat=0.3, worn=0.8, dirt=0.5)  # stinkwood
        self.slate = material("slate_floor_02", size=2.5, tint=(1.0, 1.0, 1.03), value=0.82, colourful=0.55, rough=1.5, dirt=0.4, bump=0.9)
        self.green = painted_wood(GREEN)
        self.white = painted_wood((0.58, 0.52, 0.42), worn=0.4)
        self.iron, self.brass = metal("iron", 0.35), metal("brass", 0.55, 0.5)
        self.thong = plain("riempie", (0.36, 0.215, 0.10), 0.75, vary=0.2, bump=0.4, grain=120, worn=0.3)
        self.enamel = plain("enamel", (0.62, 0.60, 0.54), 0.18, vary=0.05, bump=0.1, coat=0.6)
        self.blue = plain("enamel-rim", (0.02, 0.05, 0.16), 0.2, vary=0.05, coat=0.6)


# ------------------------------------------------------------------ pictures of our own


def shweshwe(path, kind=0, size=800, ground=(26, 38, 88)):
    """German print, as every Karoo grandmother sewed it: indigo cotton with small white figures."""
    import cv2

    k, n = 4, {0: 14, 1: 18, 2: 10}[kind]
    im = np.full((size * k // 2, size * k // 2, 3), ground, np.uint8)
    s = im.shape[0] / n
    white = (222, 220, 212)
    for i in range(-1, n + 1):
        for j in range(-1, n + 1):
            c = np.array([(i + 0.5 + 0.5 * (j % 2)) * s, (j + 0.5) * s])
            dot = lambda q, rad: cv2.circle(im, tuple(int(v) for v in q), max(1, int(rad)), white, -1, cv2.LINE_AA)
            if kind == 0:  # a flower of dots in a ring of dots
                dot(c, s * 0.055)
                for a in np.arange(6) * math.pi / 3:
                    dot(c + np.array([math.cos(a), math.sin(a)]) * s * 0.15, s * 0.045)
                for a in np.arange(14) * math.pi / 7:
                    dot(c + np.array([math.cos(a), math.sin(a)]) * s * 0.33, s * 0.022)
            elif kind == 1:  # small diamonds
                for r_ in (0.30, 0.16):
                    cv2.polylines(im, [np.array([c + (0, -r_ * s), c + (r_ * s * 0.7, 0), c + (0, r_ * s), c + (-r_ * s * 0.7, 0)]).astype(int)], True, white, max(1, int(s * 0.03)), cv2.LINE_AA)
                dot(c, s * 0.03)
            else:  # leaves on a stalk
                for a in (0.5, 1.3, 2.1, 2.9, 3.7, 4.5, 5.3):
                    d = np.array([math.cos(a), math.sin(a)])
                    cv2.ellipse(im, tuple((c + d * s * 0.24).astype(int)), (int(s * 0.12), int(s * 0.045)), math.degrees(a), 0, 360, white, -1, cv2.LINE_AA)
                for a in np.arange(20) * math.pi / 10:
                    dot(c + np.array([math.cos(a), math.sin(a)]) * s * 0.45, s * 0.016)
    r = np.random.default_rng(kind)
    im = cv2.resize(im, (size, size), interpolation=cv2.INTER_AREA).astype(np.float32)
    im *= 1 + r.normal(0, 0.05, (size, size, 1))
    cv2.imwrite(str(path), np.clip(im, 0, 255)[..., ::-1])


def hide_picture(path, size=1400):
    """The skin of a Nguni cow: white with brown (bruinbont) that breaks up into spots, darker along the flanks, white over the back."""
    import cv2

    r = np.random.default_rng(6)
    v, u = np.mgrid[0:size, 0:size] / size
    p = np.stack([u.ravel(), v.ravel(), np.zeros(u.size)], 1)
    n = lambda f, s, o=4: noise3(p, f, s, o).reshape(size, size)
    flank = np.clip(np.abs(u - 0.5 + 0.03 * n(3, 1)) * 5.2 - 0.62, -0.7, 1)
    big = n(5, 2) * 1.0 + flank * 0.55
    spots = n(26, 3, 3) + flank * 0.50 - 0.10 - np.clip(0.18 - np.abs(big - 0.10), 0, 1) * 0
    dark = np.maximum(np.clip((big - 0.28) * 22, 0, 1), np.clip((spots - 0.30) * 16, 0, 1) * np.clip((big + 0.12) * 6, 0, 1))
    hair = cv2.GaussianBlur(r.normal(0, 1, (size, size)).astype(np.float32), (0, 0), sigmaX=0.8, sigmaY=5) * 4
    col = np.array([206, 190, 164.0]) * (1 + 0.05 * hair[..., None]) * (1 - dark[..., None]) + np.array([78, 43, 24.0]) * (1 + 0.35 * hair[..., None]) * dark[..., None]
    col *= (1 - 0.10 * np.clip(n(4, 8), 0, 1))[..., None]
    cv2.imwrite(str(path), np.clip(col, 0, 255)[..., ::-1])


def chest_picture(path, w=1400, h=620):
    """The front of the wakis: old blue-green paint, a red line, a jug of tulips and proteas in the middle, sprays in the corners."""
    import cv2

    r = np.random.default_rng(3)
    k = 2
    im = np.full((h * k, w * k, 3), (54, 86, 76), np.uint8)
    red, cream, ochre, leaf = (138, 48, 30), (206, 186, 140), (186, 128, 46), (28, 52, 34)
    q = lambda x, y: (int(x * w * k), int(y * h * k))
    for g, c, t in ((0.045, red, 16), (0.075, cream, 5)):
        cv2.rectangle(im, q(g * h / w, g), q(1 - g * h / w, 1 - g), c, t, cv2.LINE_AA)

    def flower(x, y, s, a, kind):
        d = np.array([math.cos(a), math.sin(a)])
        for e, l in ((-0.55, 1.0), (0.55, 1.0), (-0.25, 1.15), (0.25, 1.15), (0, 1.2)):
            t = np.array([math.cos(a + e), math.sin(a + e)])
            c = np.array([x * w * k, y * h * k]) + t * s * 0.5
            cv2.ellipse(im, tuple(int(v) for v in c), (int(s * 0.5 * l), int(s * 0.17)), math.degrees(a + e), 0, 360, (red, ochre, cream)[kind] if abs(e) != 0.25 else tuple(int(v * 0.8) for v in (red, ochre, cream)[kind]), -1, cv2.LINE_AA)
        del d

    def stalk(x0, y0, x1, y1, bend):
        t = np.linspace(0, 1, 40)
        x, y = x0 + (x1 - x0) * t + bend * np.sin(t * math.pi) * 0.12, y0 + (y1 - y0) * t
        cv2.polylines(im, [np.stack([x * w * k, y * h * k], 1).astype(int)], False, leaf, 9, cv2.LINE_AA)
        for i in (9, 16, 23, 30):
            for s in (-1, 1):
                a = math.atan2((y1 - y0) * h, (x1 - x0) * w) + s * 0.8
                c = (int(x[i] * w * k + math.cos(a) * 34), int(y[i] * h * k + math.sin(a) * 34))
                cv2.ellipse(im, c, (36, 12), math.degrees(a), 0, 360, leaf, -1, cv2.LINE_AA)

    for x0, y0, x1, y1, b, kind, s in ((0.5, 0.72, 0.5, 0.26, 0, 0, 120), (0.5, 0.72, 0.42, 0.36, -0.3, 1, 95), (0.5, 0.72, 0.58, 0.36, 0.3, 1, 95), (0.5, 0.74, 0.36, 0.55, -0.4, 2, 80), (0.5, 0.74, 0.64, 0.55, 0.4, 2, 80), (0.08, 0.86, 0.19, 0.42, -0.3, 0, 90), (0.08, 0.86, 0.25, 0.70, 0.2, 1, 75), (0.92, 0.86, 0.81, 0.42, 0.3, 0, 90), (0.92, 0.86, 0.75, 0.70, -0.2, 1, 75)):
        stalk(x0, y0, x1, y1, b)
        flower(x1, y1, s, math.atan2((y1 - y0) * h, (x1 - x0) * w), kind)
    cv2.fillPoly(im, [np.array([q(0.455, 0.70), q(0.545, 0.70), q(0.53, 0.88), q(0.47, 0.88)])], cream, cv2.LINE_AA)
    im = cv2.resize(im, (w, h), interpolation=cv2.INTER_AREA).astype(np.float32)
    n = lambda f, s, o=5: cv2.resize(sum(cv2.resize(r.normal(0, 1, (max(2, int(f * 2**i * h / w)), int(f * 2**i))).astype(np.float32), (w, h), interpolation=cv2.INTER_CUBIC) * 0.55**i for i in range(o)), (w, h))
    grain = cv2.resize(r.normal(0, 1, (h // 2, 12)).astype(np.float32), (w, h), interpolation=cv2.INTER_CUBIC)
    gone = np.clip((n(9, 0) + 0.5 * grain - 1.15) * 5, 0, 1)[..., None]  # rubbed down to the wood
    im = im * (1 + 0.05 * grain[..., None] + 0.06 * n(6, 1)[..., None]) * (1 - gone) + np.array([120, 82, 46.0]) * (1 + 0.12 * grain[..., None]) * gone
    cv2.imwrite(str(path), np.clip(im, 0, 255)[..., ::-1])


# ------------------------------------------------------------------ furniture


def riempies(m, wide, deep, mat, gap=0.030, sag=0.014, thong=0.0105):
    """A seat of riempies: thongs of hide drawn through holes in the frame, over and under. m: its middle, x along the seat."""
    v, f = [], []

    def strip(p, side):
        k = len(v)
        for q in p:
            for a, b in ((-1, 0.0), (-0.5, 0.0013), (0.5, 0.0013), (1, 0.0)):
                v.append(q + np.asarray(side) * thong / 2 * a + np.array([0, 0, b]))
        n = len(p)
        f.extend(grid_faces(n, 4) + k)

    down = lambda x, y: -sag * (1 - (2 * x / wide) ** 2) * (1 - (2 * y / deep) ** 2)
    nx, ny = max(4, round(wide / gap)), max(4, round(deep / gap))
    X, Y = (np.arange(nx) + 0.5) / nx * wide - wide / 2, (np.arange(ny) + 0.5) / ny * deep - deep / 2
    for i, x in enumerate(X):
        y = np.linspace(-deep / 2, deep / 2, ny * 4 + 1)
        z = down(x, y) + 0.0022 * np.cos(math.pi * ((y + deep / 2) / deep * ny - 0.5 + i))
        strip(np.stack([np.full(len(y), x), y, z], 1), (1, 0, 0))
    for j, y in enumerate(Y):
        x = np.linspace(-wide / 2, wide / 2, nx * 4 + 1)
        z = down(x, y) - 0.0022 * np.cos(math.pi * ((x + wide / 2) / wide * nx - 0.5 + j))
        strip(np.stack([x, np.full(len(x), y), z], 1), (0, 1, 0))
    new("riempies", np.array(v), f, mat, at=m)


def bench(at, wide, s, deep=0.52, arms=True, high=0.94, seat=0.44):
    """A riempie bench (or a chair, when it is narrow): square legs that taper, a seat of thongs, upright slats, a top rail a little bent. Its front looks at -y."""
    ran = rng()
    m, wood = place(at), s.stink
    p = lambda x, y, z: m @ Vector((x, y, z))
    q = lambda x, y, z: Vector((x, y, z))
    h, d = wide / 2, deep / 2
    legs = [-h, h] if wide < 1.3 else [-h, -h / 3, h / 3, h]
    for x in legs:
        tim(m, q(x, -d, 0), q(x, -d, seat + (0.22 if arms and abs(x) == h else -0.005)), 0.046, 0.046, wood, round_=0.006, worn=0.9)
        back = abs(x) == h
        tim(m, q(x, d, 0), q(x, d + 0.01, seat), 0.046, 0.046, wood, round_=0.006, worn=0.7)
        if back:
            tim(m, q(x, d + 0.01, seat - 0.01), q(x, d + 0.10, high), 0.044, 0.046, wood, round_=0.007, worn=0.8)
        tim(m, q(x, -d, 0.16), q(x, d, 0.16), 0.022, 0.034, wood, round_=0.005)
    for y in (-d, d):
        tim(m, q(-h, y, seat - 0.018), q(h, y, seat - 0.018), 0.052, 0.056, wood, round_=0.010, worn=1.0, sag=0.004)
        tim(m, q(-h, y, 0.22 if y < 0 else 0.26), q(h, y, 0.22 if y < 0 else 0.26), 0.022, 0.034, wood, round_=0.005)
    for x in (-h, h):
        tim(m, q(x, -d, seat - 0.018), q(x, d, seat - 0.018), 0.050, 0.054, wood, round_=0.008, worn=0.8)
    riempies(m @ Matrix.Translation((0, 0, seat + 0.004)), wide - 0.052, deep - 0.054, s.thong)
    lean = lambda z: d + 0.01 + 0.09 * (z - seat) / (high - seat)
    line = [p(x, lean(high - 0.04), high - 0.045 + 0.035 * math.cos(x / h * math.pi / 2)) for x in np.linspace(-h, h, 24)]
    moulding(line, 0.085, 0.026, wood, m.to_3x3() @ Vector((0, -1, 0)), round_=0.006, name="top-rail")
    tim(m, q(-h, lean(seat + 0.14), seat + 0.14), q(h, lean(seat + 0.14), seat + 0.14), 0.022, 0.040, wood, round_=0.005)
    n = max(3, round(wide / 0.115))
    for k in range(1, n):
        x = -h + wide * k / n + ran.normal(0, 0.001)
        tim(m, q(x, lean(seat + 0.14), seat + 0.15), q(x, lean(high - 0.06), high - 0.06), 0.013, 0.036, wood, round_=0.004, worn=0.5)
    if arms:
        for x in (-h, h):
            line = [p(x * (1 + 0.02 * math.sin(t * 3)), lean(seat + 0.22) + (-d - 0.03 - lean(seat + 0.22)) * t, seat + 0.235 + 0.012 * math.sin(t * math.pi)) for t in np.linspace(0, 1, 16)]
            moulding(line, 0.055, 0.026, wood, Vector((0, 0, 1)), round_=0.008, name="arm")
    return m


def wakis(at, s, wide=1.12, deep=0.52, high=0.47):
    """A wagon chest: its ends slope outwards, painted by somebody long ago, straps and a lock of iron. It stands on two blocks."""
    m = place(at)
    slope = lambda p, a=0.13: np.stack([p[:, 0] * (1 - a * (0.5 - (p[:, 2] / high))), p[:, 1] * (1 - 0.10 * (0.5 - p[:, 2] / high)), p[:, 2]], 1)
    paint = plain("chest-paint", (0.034, 0.090, 0.070), 0.6, worn=0.9, bump=0.6, grain=30, vary=0.2)
    block((wide, deep, high), paint, m @ Matrix.Translation((0, 0, 0.07 + high / 2)), shape=slope, round_=0.007, rough=0.003, step=0.03, worn=1, dirt=0.2, name="chest")
    for x in (-0.36, 0.36):
        timber(m @ Vector((x * wide, -deep * 0.44, 0.036)), m @ Vector((x * wide, deep * 0.44, 0.036)), 0.07, 0.072, s.stink, round_=0.008)
    block((wide + 0.05, deep + 0.05, 0.034), paint, m @ Matrix.Translation((0, 0, 0.07 + high + 0.019)), round_=0.008, rough=0.003, step=0.03, worn=1.2, dirt=0.1, name="lid")
    y = lambda z: -deep / 2 * (1 - 0.10 * (0.5 - z / high)) - 0.004
    x = lambda z: wide / 2 * (1 - 0.13 * (0.5 - z / high)) - 0.012
    a, b = -high / 2 + 0.012, high / 2 - 0.012
    card([m @ Vector((sx * x(z), y(z), 0.07 + high / 2 + z)) for sx, z in ((-1, a), (1, a), (1, b), (-1, b))], picture_stuff(drawn("chest", chest_picture), 0.62, bump=0.6), name="front")
    for sx in (-0.33, 0.33):  # straps over the lid
        for q0, q1 in (((sx * wide, -deep / 2 - 0.030, 0.07 + high + 0.043), (sx * wide, deep / 2 + 0.02, 0.07 + high + 0.043)), ((sx * wide, -deep / 2 - 0.032, 0.07 + high + 0.045), (sx * wide * 0.99, -deep / 2 - 0.004, 0.07 + high * 0.62))):
            timber(m @ Vector(q0), m @ Vector(q1), 0.034, 0.005, s.iron, round_=0.002, rough=0.001, name="strap")
    block((0.075, 0.008, 0.10), s.iron, m @ Matrix.Translation((0, -deep / 2 - 0.010, 0.07 + high * 0.86)), round_=0.003, rough=0.001, step=0.01)
    for sx in (-1, 1):
        t = np.linspace(-1, 1, 14)
        tube([m @ Vector((sx * (wide / 2 * 0.985 + 0.012 + 0.035 * (1 - q * q)), q * 0.075, 0.07 + high * 0.66 - 0.05 * (1 - q * q))) for q in t], 0.007, s.iron, sides=8, straight=True)
    return 0.07 + high + 0.038


def jonkmanskas(at, s, wide=1.30, high=0.90, deep=0.46):
    """Two drawers over two doors: a frame of stinkwood, panels of yellowwood, brass plates, on turned feet. at: the middle of its front, on the floor."""
    m = place(at)
    b = lambda sx, sy, sz, x, y, z, mat, **k: block((sx, sy, sz), mat, m @ Matrix.Translation((x, y, z)), **{"round_": 0.005, "rough": 0.0015, "step": 0.03, **k})
    for x in (-wide / 2 + 0.05, wide / 2 - 0.05):
        for y in (0.05, deep - 0.05):
            lathe([(0.0005, 0), (0.030, 0.002), (0.046, 0.03), (0.050, 0.055), (0.040, 0.085), (0.026, 0.10), (0.036, 0.115)], s.stink, m @ Vector((x, y, 0)), sides=24)
    b(wide - 0.03, deep - 0.03, high - 0.16, 0, deep / 2 + 0.006, 0.115 + (high - 0.16) / 2, s.stink)
    b(wide + 0.05, deep + 0.05, 0.030, 0, deep / 2, high - 0.015, s.yellow, worn=1, round_=0.010)
    b(wide + 0.015, deep + 0.015, 0.018, 0, deep / 2, high - 0.038, s.stink)
    b(wide + 0.02, deep + 0.015, 0.030, 0, deep / 2, 0.128, s.stink)
    half = wide / 2 - 0.055
    for sx in (-1, 1):
        x = sx * (half / 2 + 0.012)
        b(half - 0.02, 0.022, 0.135, x, 0.006, high - 0.135, s.yellow, worn=0.8)
        low, up = 0.165, high - 0.225
        b(half - 0.02, 0.020, up - low, x, 0.010, (low + up) / 2, s.stink)
        b(half - 0.13, 0.022, up - low - 0.11, x, 0.003, (low + up) / 2, s.yellow, round_=0.009)
        q = m @ Matrix.Translation((x, -0.006, high - 0.135))
        plate(q, s.brass)
        q = m @ Matrix.Translation((sx * 0.055, -0.002, (low + up) / 2 + 0.05))
        block((0.022, 0.004, 0.065), s.brass, q, round_=0.0015, rough=0.0005, step=0.01)
        lathe([(0.004, 0), (0.005, 0.012), (0.010, 0.018), (0.009, 0.026), (0.0005, 0.029)], s.brass, q @ Matrix.Rotation(math.radians(90), 4, "X"), sides=16)
    return high


def plate(q, brass):
    """A pierced plate with a handle that hangs."""
    block((0.085, 0.004, 0.045), brass, q, round_=0.0015, rough=0.0005, step=0.01)
    t = np.linspace(0, math.pi, 14)
    tube([q @ Vector((0.034 * math.cos(k), -0.010 - 0.006 * math.sin(k), 0.006 - 0.026 * math.sin(k))) for k in t], 0.0032, brass, sides=8, straight=True)


def stable_door(w, hole, s, transom=2.14, low=74, high_=103, hinge=1):
    """A stable door in two halves that open inwards, a fanlight over it. hinge: 1 on the right side, -1 on the left."""
    at = w.at(hole.s)
    half, top = hole.wide / 2, hole.z + hole.high
    f = at.to_3x3() @ Vector((0, -1, 0))
    y = 0.05
    moulding([at @ Vector(q) for q in ((-half + 0.035, y, 0), (-half + 0.035, y, top - 0.035), (half - 0.035, y, top - 0.035), (half - 0.035, y, 0))], 0.075, 0.09, s.green, f, name="frame")
    timber(at @ Vector((-half, y, transom + 0.035)), at @ Vector((half, y, transom + 0.035)), 0.09, 0.07, s.green, round_=0.006)
    for x in (-half / 3, half / 3):
        timber(at @ Vector((x, y, transom)), at @ Vector((x, y, top - 0.03)), 0.03, 0.026, s.green, round_=0.004)
    air(card([at @ Vector(q) for q in ((-half, y, transom), (half, y, transom), (half, y, top), (-half, y, top))], glass(tint=(0.97, 0.97, 0.94), dirty=0.10), "pane")).visible_shadow = False
    timber(at @ Vector((-half, 0.10, 0.015)), at @ Vector((half, 0.10, 0.015)), 0.34, 0.05, s.stink, round_=0.012, rough=0.004, worn=1.4, name="sill")
    wide = hole.wide - 0.155
    for z0, z1, open_ in ((0.045, 1.06, low), (1.07, transom - 0.005, high_)):
        leaf = at @ Matrix.Translation((hinge * (half - 0.078), 0.02, 0)) @ Matrix.Rotation(math.radians(open_ * hinge), 4, "Z") @ Matrix.Diagonal((-hinge, 1, 1, 1))
        n = 6
        for k in range(n):
            x = (k + 0.5) / n * wide
            tim(leaf, Vector((x, 0, z0)), Vector((x, 0, z1)), wide / n - 0.003, 0.034, s.green, round_=0.004, rough=0.002, worn=0.8, dirt=0.2 if z0 < 1 else 0, name="leaf")
        for z in (z0 + 0.14, z1 - 0.14):
            tim(leaf, Vector((0.02, -0.028, z)), Vector((wide - 0.02, -0.028, z)), 0.024, 0.10, s.green, round_=0.005, worn=0.9)
            tim(leaf, Vector((-0.01, 0.020, z)), Vector((wide * 0.62, 0.020, z)), 0.007, 0.036, s.iron, round_=0.002, name="hinge")
        tim(leaf, Vector((0.05, -0.027, z0 + 0.20)), Vector((wide - 0.05, -0.027, z1 - 0.20)), 0.022, 0.09, s.green, round_=0.005, worn=0.9)
        if z0 < 1:
            tim(leaf, Vector((-0.01, 0, z1 + 0.010)), Vector((wide + 0.01, 0, z1 + 0.010)), 0.075, 0.022, s.green, round_=0.008, worn=1.5, name="ledge")
            block((0.13, 0.012, 0.04), s.iron, leaf @ Matrix.Translation((wide - 0.09, -0.036, z1 - 0.06)), round_=0.003, rough=0.001, step=0.02)


def sash_window(w, hole, s, panes=(3, 4)):
    """Two sashes, twelve small panes, a deep sill; inside shutters of yellowwood folded back into the splay."""
    at = w.at(hole.s)
    half, y = hole.wide / 2, 0.24
    f = at.to_3x3() @ Vector((0, -1, 0))
    p = lambda x, z, dy=0.0: at @ Vector((x, y + dy, z))
    z0, z1 = hole.z, hole.z + hole.high
    mid = (z0 + z1) / 2
    moulding([p(-half + 0.03, z0 + 0.02), p(-half + 0.03, z1 - 0.03), p(half - 0.03, z1 - 0.03), p(half - 0.03, z0 + 0.02)], 0.06, 0.12, s.white, f, closed=True, name="frame")
    for a, b, dy in ((z0 + 0.05, mid + 0.02, -0.025), (mid - 0.02, z1 - 0.06, 0.02)):
        l, r_ = -half + 0.08, half - 0.08
        moulding([p(l, a + 0.02, dy), p(l, b - 0.02, dy), p(r_, b - 0.02, dy), p(r_, a + 0.02, dy)], 0.045, 0.035, s.white, f, closed=True, name="sash")
        for k in range(1, panes[0]):
            x = l + (r_ - l) * k / panes[0]
            tim(at, Vector((x, y + dy, a)), Vector((x, y + dy, b)), 0.028, 0.020, s.white, round_=0.004)
        for k in range(1, panes[1] // 2):
            z = a + (b - a) * k / (panes[1] // 2)
            tim(at, Vector((l, y + dy, z)), Vector((r_, y + dy, z)), 0.028, 0.020, s.white, round_=0.004)
        air(card([p(l, a, dy), p(r_, a, dy), p(r_, b, dy), p(l, b, dy)], glass(tint=(0.97, 0.97, 0.94), dirty=0.10), "pane")).visible_shadow = False
    timber(at @ Vector((-half - 0.06, 0.09, z0 - 0.015)), at @ Vector((half + 0.06, 0.09, z0 - 0.015)), 0.30, 0.045, s.yellow, round_=0.010, worn=1.2, name="sill")
    for e in (-1, 1):  # shutters
        leaf = at @ Matrix.Translation((e * (half - 0.005), 0.0, 0)) @ Matrix.Rotation(math.radians(-e * 14), 4, "Z")
        wide = 0.46
        x = e * wide / 2
        block((wide, 0.026, z1 - z0 - 0.04), s.green, leaf @ Matrix.Translation((x, -0.03, (z0 + z1) / 2)), round_=0.005, rough=0.0015, step=0.03, worn=0.9)
        for a, b in ((z0 + 0.10, mid - 0.05), (mid + 0.05, z1 - 0.12)):
            block((wide - 0.13, 0.014, b - a), s.green, leaf @ Matrix.Translation((x, -0.046, (a + b) / 2)), round_=0.006, rough=0.0015, step=0.03, worn=0.9)


# ------------------------------------------------------------------ things


def enamel_pot(at, turn, s, high=0.24, mat=None):
    """The coffee pot of white enamel with a blue rim that every farm kitchen has: wide at its foot, a spout, a lid with a knob, chips of black."""
    m, mat = place(at, turn), mat or s.enamel
    k = high / 0.24
    q = lambda *p: [(a * k, b * k) for a, b in p]
    lathe(q((0.0005, 0.002), (0.078, 0), (0.083, 0.005), (0.080, 0.03), (0.062, 0.13), (0.052, 0.185), (0.051, 0.192), (0.046, 0.192), (0.046, 0.17)), mat, m, sides=48, name="pot")
    lathe(q((0.0830, 0.003), (0.0845, 0.006), (0.0830, 0.012)), s.blue, m, sides=48)
    lathe(q((0.0505, 0.186), (0.0545, 0.190), (0.0520, 0.196), (0.0485, 0.195)), s.blue, m, sides=48)
    lathe(q((0.050, 0.193), (0.044, 0.205), (0.022, 0.216), (0.008, 0.218), (0.007, 0.226), (0.013, 0.232), (0.012, 0.241), (0.0005, 0.244)), mat, m, sides=36, name="lid")
    p = lambda x, z: m @ Vector((x * k, 0, z * k))
    tube([p(0.066, 0.075), p(0.095, 0.095), p(0.112, 0.150), p(0.128, 0.182)], [0.019 * k, 0.016 * k, 0.010 * k, 0.0085 * k], mat, sides=16, name="spout")
    tube([p(-0.050, 0.172), p(-0.095, 0.176), p(-0.118, 0.150), p(-0.112, 0.090), p(-0.078, 0.048)], [0.0075 * k, 0.0085 * k, 0.0085 * k, 0.007 * k], s.blue, sides=12, name="handle")


def enamel_mug(at, turn, s, mat=None, high=0.078, radius=0.041):
    m, mat = place(at, turn), mat or s.enamel
    lathe([(0.0005, 0.002), (radius * 0.94, 0), (radius * 0.98, 0.004), (radius, high * 0.96), (radius * 0.98, high * 0.98), (radius * 0.96, high * 0.96), (radius * 0.94, 0.005), (0.0005, 0.004)], mat, m, sides=48, smooth=50, name="mug")
    lathe([(radius * 1.0, high * 0.95), (radius * 1.035, high * 0.975), (radius * 1.0, high), (radius * 0.955, high * 0.99)], s.blue, m, sides=48)
    tube([m @ Vector(q) for q in ((radius * 0.98, 0, high * 0.82), (radius * 1.55, 0, high * 0.80), (radius * 1.66, 0, high * 0.50), (radius * 1.45, 0, high * 0.24), (radius * 0.98, 0, high * 0.20))], 0.0045, mat, sides=10, name="handle")
    lathe([(0.0005, high * 0.80), (radius * 0.95, high * 0.80)], plain("coffee", (0.030, 0.012, 0.005), 0.06, vary=0.1, bump=0.05), m, sides=36)


def rusks(at, s, salt=0):
    """Beskuit on an enamel plate, one already dipped."""
    ran = np.random.default_rng(salt + 7)
    o = Vector(at)
    lathe([(0.0005, 0.004), (0.070, 0.004), (0.088, 0.014), (0.108, 0.020), (0.110, 0.0175), (0.090, 0.010), (0.072, 0), (0.0005, 0)][::-1], s.enamel, o, sides=56, name="plate")
    lathe([(0.107, 0.0205), (0.1105, 0.0195), (0.110, 0.0170)], s.blue, o, sides=56)
    crust = plain("rusk", (0.50, 0.27, 0.095), 0.9, vary=0.25, bump=2.2, grain=150, worn=0.9)
    for k, (x, y, z, t, l, r_) in enumerate(((-0.036, 0.012, 0.022, 20, 4, 0), (0.030, 0.022, 0.022, -35, 0, 3), (0.002, -0.038, 0.022, 78, 0, 0), (-0.012, 0.010, 0.054, -20, 10, 8), (0.036, -0.020, 0.050, 55, -14, 12))):
        block((0.088 + ran.uniform(-0.01, 0.01), 0.036, 0.031), crust, place(o + Vector((x, y, z)), t, l, r_), round_=0.007, rough=0.005, step=0.005, grain=40, name="rusk")


def protea(m, size=0.075, salt=0, open_=1.0):
    """A king protea: rings of pointed bracts, pink with a pale edge, round a silver dome. m: a matrix, z the way it looks."""
    ran = np.random.default_rng(salt + 70)
    pinks = [plain(f"bract{k}", c, 0.7, vary=0.12, bump=0.2, sheen=(0.8, 0.5, 0.5)) for k, c in enumerate(((0.52, 0.12, 0.13), (0.62, 0.21, 0.20), (0.66, 0.33, 0.29), (0.30, 0.16, 0.10)))]
    for ring_, (n, lift, long, wide, z, mat) in enumerate(((13, 30, 1.00, 0.30, 0.00, 0), (14, 44, 1.08, 0.29, 0.04, 1), (13, 56, 1.05, 0.26, 0.10, 0), (11, 67, 0.92, 0.23, 0.14, 2), (15, 12, 0.55, 0.26, -0.10, 3))):
        ls = []
        for k in range(n):
            a = 2 * math.pi * (k + 0.5 * (ring_ % 2)) / n + ran.normal(0, 0.05)
            e = math.radians(lift * (1.15 - 0.15 * open_) + ran.normal(0, 3))
            ls.append((Vector((math.cos(a) * 0.18, math.sin(a) * 0.18, z)) * size, (math.cos(a) * math.cos(e), math.sin(a) * math.cos(e), math.sin(e)), (0, 0, 1), long * size * ran.uniform(0.93, 1.05), wide * size * 1.35, 0.22))
        leaf_mesh(ls, "bracts", pinks[mat], at=m)
    t = np.linspace(0, 1, 12)
    lathe(np.stack([np.maximum(0.40 * size * np.cos(t * math.pi / 2) ** 0.7, 0.0004), size * (0.05 + 0.62 * np.sin(t * math.pi / 2))], 1), plain("dome", (0.66, 0.50, 0.42), 0.95, vary=0.25, bump=3.0, grain=420, sheen=(1, 0.9, 0.85)), m, sides=30, name="dome")


def protea_jug(at, s, salt=0, high=0.22, heads=((-0.055, -0.045, 0.115, 0.078), (0.075, -0.030, 0.095, 0.070), (0.005, 0.035, 0.185, 0.082), (-0.10, 0.05, 0.12, 0.060), (0.105, 0.06, 0.155, 0.058))):
    """A stoneware jug full of proteas with their stiff leaves."""
    ran = np.random.default_rng(salt + 90)
    o = Vector(at)
    clay = plain("jug", (0.42, 0.33, 0.21), 0.35, vary=0.15, bump=0.6, coat=0.4)
    lathe([(0.0005, 0.002), (0.055, 0), (0.062, 0.006), (0.078, high * 0.35), (0.076, high * 0.55), (0.050, high * 0.82), (0.047, high * 0.90), (0.055, high), (0.050, high), (0.043, high * 0.90), (0.045, high * 0.8)], clay, o, sides=48, uneven=0.001, name="jug", smooth=50)
    lathe([(0.0775, high * 0.40), (0.0790, high * 0.44), (0.0775, high * 0.48)], s.blue, o, sides=48)
    tube([o + Vector(q) for q in ((0.046, 0, high * 0.90), (0.095, 0, high * 0.86), (0.108, 0, high * 0.62), (0.076, 0, high * 0.42))], 0.0085, clay, sides=12)
    green, stem = plain("protea-leaf", (0.060, 0.095, 0.045), 0.5, vary=0.25, coat=0.1), plain("protea-stem", (0.16, 0.09, 0.05), 0.8)
    leaves = []
    for k, (x, y, z, size) in enumerate(heads):
        top = o + Vector((x, y, high + z))
        foot = o + Vector((x * 0.2, y * 0.2, high * 0.6))
        way = Vector((x * 5.5, y * 5.5 - 0.55, 1.0)).normalized()
        tube([foot, foot.lerp(top, 0.5) + Vector((0, 0, 0.02)), top], 0.0055, stem, sides=8)
        protea(Matrix.Translation(top) @ way.to_track_quat("Z", "Y").to_matrix().to_4x4() @ Matrix.Rotation(k, 4, "Z"), size, salt + k, ran.uniform(0.5, 1.1))
        for j in range(9):
            t = 0.45 + 0.5 * j / 9
            a = j * 2.4 + k
            e = math.radians(ran.uniform(8, 42))
            leaves.append((foot.lerp(top, t) + Vector((0, 0, 0.012)), (math.cos(a) * math.cos(e), math.sin(a) * math.cos(e), math.sin(e)), (0, 0, 1), ran.uniform(0.09, 0.13), 0.036, 0.12))
    leaf_mesh(leaves, "protea-leaves", green)


def hide(at, size=2.0, turn=0.0):
    """A Nguni hide on the floor: neck, legs and tail to be seen in its outline, its edges a little curled."""
    from build import weld

    n = 170
    g = np.linspace(-0.5, 0.5, n)
    U, V = np.meshgrid(g, g)
    u, v = U.ravel(), V.ravel()
    p = np.stack([u, v, u * 0], 1)
    # half the width of the skin along its length (v from the tail to the neck)
    keys = np.array([(-0.50, 0.00), (-0.475, 0.06), (-0.45, 0.22), (-0.40, 0.40), (-0.33, 0.37), (-0.22, 0.29), (0.0, 0.31), (0.16, 0.30), (0.27, 0.36), (0.335, 0.43), (0.385, 0.33), (0.42, 0.14), (0.47, 0.10), (0.50, 0.0)])
    half = np.interp(v, keys[:, 0], keys[:, 1]) + noise3(p, 6, 2) * 0.012
    inside = np.abs(u + noise3(p * [0, 1, 0], 3, 4) * 0.02) - half
    f = grid_faces(n, n)
    f = f[(inside[f] < 0).all(axis=1)]
    used = np.unique(f)
    back = np.zeros(len(u), int)
    back[used] = np.arange(len(used))
    edge = np.clip(1 + inside / 0.035, 0, 1)
    z = 0.010 + np.clip(noise3(p, 3.5, 7), 0, 1) * 0.020 + edge**2 * np.clip(noise3(p, 5, 9) + 0.1, 0, 1) * 0.035 - edge**3 * 0.004
    q = np.stack([u * size, v * size, z], 1)
    m = picture_stuff(drawn("hide", hide_picture), 0.8, bump=0.8)
    ob = new("hide", q[used], back[f], m, (np.stack([u, v], 1) + 0.5)[f.ravel()], at=place(at, turn))
    t = ob.modifiers.new("thick", "SOLIDIFY")
    t.thickness, t.offset = 0.009, 1
    del weld
    return ob


def lit_lamp(r, at, turn=0, size=0.40, watts=4.0, name="paraffin_lamp"):
    """A paraffin lamp that has just been lit."""
    t = model(name, at, turn, size)
    for part in t.parts:
        for i, m in enumerate(part.data.materials):
            if m and any(k in m.name.lower() for k in ("glass", "chimney")):
                part.data.materials[i] = glass(tint=(1.0, 0.96, 0.88), dirty=0.2)
                air(part)
                part.visible_shadow = False
    flame(r, Vector(at) + Vector((0, 0, t.size[2] * 0.36)), 0.035, watts=watts, strength=22)
    return t


def hang_lamp(r, at, s, hook, watts=26):
    """The big paraffin lamp over the middle of the voorkamer: a shade of milk glass, a brass font, three chains to the beam."""
    o = Vector(at)
    milk, n, shader = blank("milk-glass")
    shader.inputs["Base Color"].default_value, shader.inputs["Roughness"].default_value = (0.80, 0.76, 0.68, 1), 0.2
    z = n.add("SeparateXYZ", {0: n.add("TexCoord").outputs["Object"]}).outputs[2]
    shader.inputs["Emission Color"].default_value = (1.0, 0.56, 0.23, 1)
    n.put(shader.inputs["Emission Strength"], n.between(z, 0.19, 0.0, 0.5, 2.1))
    shade = lathe([(0.205, 0), (0.207, 0.004), (0.196, 0.035), (0.150, 0.095), (0.090, 0.150), (0.062, 0.178), (0.060, 0.19)], milk, o, sides=64, name="shade", smooth=60)
    group(shade, "candle")
    shade.visible_shadow = False
    ring((0, 0), 0.203, 0.012, 0.014, s.brass, Matrix.Translation(o) @ Matrix.Rotation(math.radians(90), 4, "X"), round_=0.004)
    lathe([(0.0005, -0.165), (0.012, -0.160), (0.020, -0.145), (0.012, -0.132), (0.045, -0.118), (0.070, -0.095), (0.074, -0.075), (0.060, -0.055), (0.030, -0.045), (0.026, -0.030), (0.034, -0.022), (0.034, -0.008), (0.0005, -0.006)], s.brass, o, sides=48, name="font", smooth=50)
    g = air(lathe([(0.026, -0.010), (0.036, 0.03), (0.030, 0.07), (0.021, 0.12), (0.020, 0.27), (0.021, 0.275)], glass(tint=(1, 0.98, 0.93), dirty=0.15), o, sides=32, name="chimney"))
    g.visible_shadow = False
    flame(r, o + Vector((0, 0, -0.004)), 0.045, watts=0.5, strength=26)
    for k in range(3):
        a = 2 * math.pi * k / 3 + 0.5
        d = Vector((math.cos(a), math.sin(a), 0))
        tube([o + d * 0.070 + Vector((0, 0, -0.085)), o + d * 0.150 + Vector((0, 0, -0.060)), o + d * 0.206 + Vector((0, 0, 0.0))], 0.005, s.brass, sides=8)
        chain(o + d * 0.208, o + Vector((0, 0, 0.46)) + d * 0.02, s.brass, link=0.034, wire=0.0022)
    lathe([(0.0005, 0), (0.05, 0.004), (0.045, 0.02), (0.012, 0.035), (0.0005, 0.036)], s.brass, o + Vector((0, 0, 0.45)), sides=30)
    chain(o + Vector((0, 0, 0.48)), (o.x, o.y, hook), s.brass, link=0.045, wire=0.0030)
    lamp(o + Vector((0, 0, 0.05)), watts * 0.28, warm(2150), 0.07, "candle")  # what comes through the milk glass
    lamp(o + Vector((0, 0, 0.02)), watts * 1.1, warm(2150), 0.07, "candle", "SPOT", o - Vector((0, 0, 1)), spread=168)


def painting(path):
    """A painting of the farm on canvas: the koppies with the morning sun on them, laid on thick."""
    import cv2

    im = cv2.imread(str(library.GR / "tmp" / "afr-painting.png"))
    im = cv2.stylization(im, sigma_s=30, sigma_r=0.30)
    r = np.random.default_rng(2)
    wet = cv2.GaussianBlur(r.normal(0, 1, im.shape[:2]).astype(np.float32), (0, 0), sigmaX=6, sigmaY=1.2) * 30
    push = [cv2.GaussianBlur(r.normal(0, 1, im.shape[:2]).astype(np.float32), (0, 0), 3) * 26 for _ in range(2)]
    y, x = np.mgrid[0:im.shape[0], 0:im.shape[1]].astype(np.float32)
    im = cv2.remap(im, x + push[0], y + push[1], cv2.INTER_LINEAR, borderMode=cv2.BORDER_REFLECT)  # the edge of a brush is never sharp
    cv2.imwrite(str(path), np.clip(im * np.array([0.90, 0.98, 1.04]) + wet[..., None], 0, 255).astype(np.uint8))


def newspaper(path, w=1000, h=700):
    """The upper half of a folded weekly: grey columns that nobody can read, a rule, one picture of a hill."""
    import cv2

    r = np.random.default_rng(8)
    im = np.full((h, w, 3), (206, 198, 178), np.float32)
    ink = lambda x0, y0, x1, y1, a: im.__setitem__((slice(int(y0), int(y1)), slice(int(x0), int(x1))), im[int(y0):int(y1), int(x0):int(x1)] * (1 - a) + 40 * a)
    x = 150
    while x < 850:  # a head of strokes, no letters
        wide = r.uniform(28, 58)
        ink(x, 48, x + 13, 118, 0.85)
        ink(x, r.choice((48, 78, 106)), x + wide * 0.8, r.choice((58, 88, 118)) + 2, 0.8)
        ink(x + wide * 0.6, 56, x + wide * 0.6 + 12, 118, 0.85) if r.random() < 0.6 else None
        x += wide + 12
    ink(40, 140, 960, 143, 0.8), ink(40, 162, 960, 164, 0.6)
    for c in range(5):
        x0, y = 45 + c * 184, 190
        if c in (1, 2):
            if c == 1:
                ink(x0, 190, x0 + 354, 430, 0.35)
                t = np.arange(354)
                for k in t:
                    ink(x0 + k, 330 - 70 * math.exp(-(((k - 210) / 80) ** 4)) - 8 * math.sin(k / 30), x0 + k + 1, 430, 0.45)
            y = 450
        else:
            for k in range(2):
                ink(x0, y, x0 + r.uniform(110, 168), y + 14, 0.8)
                y += 24
        while y < h - 30:
            q = x0
            while q < x0 + 168:
                l = r.uniform(8, 32)
                ink(q, y, min(q + l, x0 + 168), y + 5, r.uniform(0.40, 0.62))
                q += l + 5
            y += 11.5
    im = cv2.GaussianBlur(im, (0, 0), 0.8) * (1 + r.normal(0, 0.02, (h, w, 1)))
    cv2.imwrite(str(path), np.clip(im, 0, 255)[..., ::-1])


def folded_news(at, turn, wide=0.30, high=0.21):
    m = place(at, turn)
    block((wide, high, 0.011), plain("newsprint", (0.55, 0.50, 0.40), 0.95, bump=0.5), m @ Matrix.Translation((0, 0, 0.0065)), round_=0.004, rough=0.0015, step=0.01)
    paper(drawn("news", newspaper), m @ Matrix.Translation((0, 0, 0.0135)) @ Matrix.Rotation(math.radians(-90), 4, "X"), wide * 0.985, high * 0.98, curl=0.004)


def velskoene(at, turn):
    """A pair of low shoes of raw hide, put off at the door."""
    hide_, sole, lace = plain("velskoen", (0.30, 0.165, 0.075), 0.92, vary=0.2, bump=0.9, grain=140, worn=0.6, dust=0.3), plain("crepe", (0.34, 0.24, 0.13), 0.9), plain("lace", (0.12, 0.07, 0.035), 0.9)
    for k, (dx, dy, t) in enumerate(((-0.075, 0.0, 6), (0.085, 0.045, -16))):
        m = place(at, turn) @ Matrix.Translation((dx, dy, 0)) @ Matrix.Rotation(math.radians(t), 4, "Z")
        # sections from the heel (y 0.14) to the toe (y -0.15): y, half width, height, how round
        sect = np.array([(0.142, 0.020, 0.075), (0.136, 0.031, 0.098), (0.115, 0.037, 0.108), (0.075, 0.037, 0.106), (0.040, 0.037, 0.098), (0.010, 0.040, 0.080), (-0.030, 0.045, 0.066), (-0.075, 0.048, 0.056), (-0.115, 0.043, 0.049), (-0.140, 0.029, 0.040), (-0.150, 0.012, 0.030)])
        fine = curve(sect, 40)
        a = np.linspace(-0.12, 1.12, 26) * math.pi
        v = np.stack([np.stack([fine[:, 1] * np.sign(math.cos(b)) * abs(math.cos(b)) ** 0.75, fine[:, 0], 0.016 + (fine[:, 2] - 0.016) * max(math.sin(b), 0) ** 0.62], 1) for b in a], 1).reshape(-1, 3)
        v += np.stack([noise3(v, 22, j + k) for j in range(3)], 1) * 0.002
        f = grid_faces(len(fine), len(a))
        mid = v[f].mean(axis=1)
        f = f[~((mid[:, 1] > 0.022) & (mid[:, 1] < 0.122) & (np.abs(mid[:, 0]) < 0.024) & (mid[:, 2] > 0.05))]  # where the foot goes in
        ob = new("velskoen", v, f, hide_, at=m)
        g = ob.modifiers.new("thick", "SOLIDIFY")
        g.thickness, g.offset = 0.003, -1
        out = np.vstack([np.stack([fine[:, 1] + 0.004, fine[:, 0]], 1), np.stack([-fine[:, 1] - 0.004, fine[:, 0]], 1)[::-1]])
        n = len(out)
        new("sole", [(*q, z) for z in (0.0, 0.016) for q in out], [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)] + [list(range(n, 2 * n)), list(range(n))[::-1]], sole, at=m, smooth=False)
        for y in (0.012, -0.004, -0.020):
            z = float(np.interp(-y, -fine[:, 0], fine[:, 2]))
            tube([m @ Vector((-0.018, y, z - 0.004)), m @ Vector((0, y + 0.002, z + 0.003)), m @ Vector((0.018, y, z - 0.004))], 0.0018, lace, sides=6)


def tafeltjie(at, turn, s, wide=0.52, deep=0.40, high=0.55):
    """A small yellowwood table beside a chair, on four tapering legs. Gives the height of its top."""
    m = place(at, turn)
    for x in (-1, 1):
        for y in (-1, 1):
            tim(m, Vector((x * (wide / 2 - 0.045), y * (deep / 2 - 0.045), 0)), Vector((x * (wide / 2 - 0.05), y * (deep / 2 - 0.05), high - 0.02)), 0.036, 0.036, s.stink, round_=0.005)
        tim(m, Vector((x * (wide / 2 - 0.05), -deep / 2 + 0.05, high - 0.06)), Vector((x * (wide / 2 - 0.05), deep / 2 - 0.05, high - 0.06)), 0.018, 0.075, s.stink, round_=0.003)
        tim(m, Vector((-wide / 2 + 0.05, x * (deep / 2 - 0.05), high - 0.06)), Vector((wide / 2 - 0.05, x * (deep / 2 - 0.05), high - 0.06)), 0.018, 0.075, s.stink, round_=0.003)
    block((wide, deep, 0.022), s.yellow, m @ Matrix.Translation((0, 0, high - 0.011)), round_=0.006, rough=0.001, step=0.03, worn=1.0)
    return high


def framed(at, wide, high, picture, wood, inner=None):
    """A picture in a flat frame. at: matrix of its middle on the wall, y into it."""
    m = place(at)
    b = 0.055
    for sx, sz, x, z in ((wide + 2 * b, b, 0, high / 2 + b / 2), (wide + 2 * b, b, 0, -high / 2 - b / 2), (b, high, -wide / 2 - b / 2, 0), (b, high, wide / 2 + b / 2, 0)):
        block((sx, 0.032, sz), wood, m @ Matrix.Translation((x, -0.028, z)), round_=0.008, rough=0.001, step=0.03, worn=0.8)
    card([m @ Vector(q) for q in ((-wide / 2, -0.022, -high / 2), (wide / 2, -0.022, -high / 2), (wide / 2, -0.022, high / 2), (-wide / 2, -0.022, high / 2))], picture_stuff(picture, 0.55, bump=0.5), name="picture")


# ------------------------------------------------------------------ the room


def build(r):
    r.look, r.air = (-3, -1), "dust"
    s = Stuffs()
    outdoors(r, s)
    slanting(r, s)
    r.how.update(exposure=2.5, white=(0.92, 1.0, 1.14), weights={"candle": (0.58, 0.71, 1.12), "view": (1.04, 0.88, 0.70), "sun": (1.05, 0.77, 0.25), "window": 0.75, "fire": (1.5, 1.45, 1.0)})


def outdoors(r, s):
    """The view, the sun, the stoep."""
    far, wide = 16.0, 2 * 16.0 * math.tan(math.radians(VIEW[2] / 2))
    mid = Vector((0, 0, r.eye)) + way_of(VIEW[0], VIEW[1]) * far
    ob = view_behind(ART / "karoo-sunset.webp", mid, wide, wide * VIEW_SHAPE[1] / VIEW_SHAPE[0], 1.0, turn=-VIEW[0], bright=1.0, group_="view")
    ob.visible_diffuse = ob.visible_shadow = False
    sun = lamp(way_of(*SUN) * 30, 7.0, (1.0, 0.44, 0.13), 0, "sun", "SUN", (0, 0, 0))
    sun.data.angle = math.radians(1.0)
    y0, y1 = Y1 + DEEP - 0.05, Y1 + DEEP + 2.3
    sheet([(-9, y0, -0.03), (4, y0, -0.03), (4, y1, -0.05), (-9, y1, -0.05)], s.slate, "slate_floor_02", 0.006, step=0.04, uneven=0.01)
    block((13, 0.22, 0.42), s.wall, (-2.5, y1 + 0.05, -0.26), step=0.06)
    # the roof: sheets of iron on thin beams, and the posts that carry it
    tin = plain("stoep-tin", (0.42, 0.40, 0.36), 0.6, vary=0.1)
    x = np.linspace(-9, 4, 13 * 26)
    t = np.linspace(0, 1, 12)
    A, T = np.meshgrid(x, t)
    p = np.stack([A, y0 + (y1 + 0.35 - y0) * T, 3.35 - 0.62 * T**1.5 + 0.012 * np.sin(A * 2 * math.pi / 0.076)], -1).reshape(-1, 3)
    new("tin", p, grid_faces(12, len(x)), tin)
    timber((-9, y1 + 0.05, 2.72), (4, y1 + 0.05, 2.72), 0.07, 0.10, s.green, round_=0.006)
    for px in (-4.35, -2.62, 0.05, 2.7):
        timber((px, y1 + 0.05, -0.05), (px, y1 + 0.05, 2.7), 0.10, 0.10, s.green, round_=0.012, worn=0.8)
        for e in (-1, 1):  # broekielace in the corners
            for k, rad in enumerate((0.085, 0.060, 0.040)):
                c = Vector((px + e * (0.13 + k * 0.125), y1 + 0.05, 2.66 - rad - 0.004 * k))
                a = np.linspace(0, 2 * math.pi, 28)
                tube([c + Vector((math.cos(q) * rad, 0, math.sin(q) * rad)) for q in a], 0.007, s.white, sides=6, straight=True)
            tube([(px + e * 0.05, y1 + 0.05, 2.34), (px + e * 0.16, y1 + 0.05, 2.47), (px + e * 0.48, y1 + 0.05, 2.655)], 0.009, s.white, sides=6)


def shell(r, s, x0, x1, holes):
    sheet([(x0 - 0.5, -2, 0), (x1 + 0.5, -2, 0), (x1 + 0.5, Y1 + 0.10, 0), (x0 - 0.5, Y1 + 0.10, 0)], s.slate, "slate_floor_02", 0.006, step=0.02, uneven=0.010, dirt=0.3)
    planks([(x0 - 0.2, -1.8, H), (x1 + 0.2, -1.8, H), (x1 + 0.2, Y1 + 0.2, H), (x0 - 0.2, Y1 + 0.2, H)], s.ceiling, broad=0.24, thick=0.03, along=False, gap=0.009, crooked=0.004, name="ceiling")
    sheet([(x1 + 0.4, -2, H + 0.05), (x0 - 0.4, -2, H + 0.05), (x0 - 0.4, Y1 + 0.5, H + 0.05), (x1 + 0.4, Y1 + 0.5, H + 0.05)], plain("dark", (0.02, 0.015, 0.01), 1), step=0.5)
    for y in (0.75, 2.15, 3.55):
        timber((x0 - 0.1, y, H - 0.13), (x1 + 0.1, y, H - 0.13), 0.13, 0.22, s.beam, round_=0.012, rough=0.005, crooked=0.012, chips=0.5, name="beam")
    w = wall([(x0 - 0.2, Y1), (x1 + 0.2, Y1)], H + 0.2, s.wall, "plastered_wall_04", 0.004, holes, step=0.02, uneven=0.045, dirt=0.12)
    wall([(x1 + 0.2, -1.6), (x0 - 0.2, -1.6)], H + 0.2, s.wall, step=0.1)
    return w


def daylight(at, wide, high, watts, colour=(1.0, 0.86, 0.72)):
    """The sky through an opening, straight in. at: matrix of the opening (x along the wall, y out)."""
    return lamp(at @ Vector((0, DEEP + 0.1, 0)), watts, colour, None, "window", "AREA", at @ Vector((0.15, -3, -0.35)), (wide, high), spread=150)


def niche(r, w, hole, s, boards, ranks, part=(0.0, 1.0), salt=0):
    """A muurkas without doors: a cupboard let into the thick wall, lined with yellowwood."""
    reveal(w, hole, 0.31, s.yellow, out=0.0, uneven=0.001)
    at = w.at(hole.s)
    half = hole.wide / 2
    p = lambda x, y, z: at @ Vector((x, y, z))
    planks([p(-half - 0.03, 0.305, hole.z - 0.02), p(half + 0.03, 0.305, hole.z - 0.02), p(half + 0.03, 0.305, hole.z + hole.high + 0.03), p(-half - 0.03, 0.305, hole.z + hole.high + 0.03)], s.yellow, broad=0.19, thick=0.014, along=False, name="back")
    sheet([p(-half - 0.1, 0.325, hole.z - 0.1), p(half + 0.1, 0.325, hole.z - 0.1), p(half + 0.1, 0.325, hole.z + hole.high + 0.1), p(-half - 0.1, 0.325, hole.z + hole.high + 0.1)], s.stink, step=0.3)  # no light from outside between them
    line = hole.outline(60)
    fine = curve_straight(np.stack([line[:, 0] - hole.s, line[:, 1]], 1), 0.03)
    c = np.array([0, hole.z + hole.high / 2])
    grow = fine + np.sign(fine - c) * [0.035, 0.0] + np.where(fine[:, 1:] > hole.z + hole.high * 0.75, 1, 0) * [0, 0.035]
    moulding([p(x, -0.022, z) for x, z in grow], 0.085, 0.036, s.stink, at.to_3x3() @ Vector((0, -1, 0)), name="architrave", round_=0.008)
    timber(p(-half - 0.10, -0.015, hole.z - 0.018), p(half + 0.10, -0.015, hole.z - 0.018), 0.09, 0.040, s.stink, round_=0.010, name="sill")
    for k, z in enumerate(boards):
        a, b = p(-half + 0.012, 0.022, z), p(half - 0.012, 0.022, z)
        free = (boards[k + 1] if k + 1 < len(boards) else hole.z + hole.high - 0.03) - z - 0.04
        if k:
            shelf(r, a, b, 0.265, s.yellow, free, 1, 0.030, tell=False, waney=0.0, round_=0.005)
        if ranks[k]:
            lo, hi = part if np.isscalar(part[0]) else part[k]
            r.board(a.lerp(b, lo), a.lerp(b, hi), free, 0.26, ranks[k])
            if lo > 0.12:
                tomes(a, a.lerp(b, lo - 0.02), 0.26, free, salt + k)
            if hi < 0.88:
                tomes(a.lerp(b, hi + 0.02), b, 0.26, free, salt + k + 40)
        else:
            tomes(a, b, 0.26, free, salt + k)


def runner(x, y, z, deep, wide, s):
    """A strip of shweshwe across the table, with a white hem, hanging over its front and its back."""
    a, b = deep / 2 + 0.004, 0.17
    line = [(-a - 0.004, -b), (-a - 0.007, -b * 0.5), (-a - 0.003, -0.012), (-a + 0.008, 0.001), *[(t, 0.0012) for t in np.linspace(-a + 0.03, a - 0.03, 24)], (a - 0.008, 0.001), (a + 0.003, -0.012), (a + 0.006, -b)]
    line = curve_straight(line, 0.008)
    u = np.linspace(-0.5, 0.5, 44)
    U, K = np.meshgrid(u, np.arange(len(line)))
    p = np.stack([x + U.ravel() * wide, y + line[K.ravel(), 0], z + line[K.ravel(), 1]], 1)
    low = np.clip(-line[K.ravel(), 1] / b, 0, 1)
    p[:, 1] -= low * 0.006 * np.sin(U.ravel() * 19) + low * 0.004
    p[:, 2] += np.clip(noise3(p, 7, 3), 0, 1) * 0.0022 * (low == 0)
    f = grid_faces(len(line), len(u))
    long = np.append(0, np.cumsum(np.hypot(*np.diff(line, axis=0).T)))
    uv = np.stack([U.ravel() * wide / 0.42, long[K.ravel()] / 0.42], 1)[f.ravel()]
    m = picture_stuff(drawn("shwe1", shweshwe, 1), 0.9, bump=0.8).copy()
    next(k for k in m.node_tree.nodes if k.type == "TEX_IMAGE").extension = "REPEAT"
    end = long[-1]
    hem = lambda q: (np.abs(U.ravel()[q]) > 0.47).all() or (np.minimum(long[K.ravel()[q]], end - long[K.ravel()[q]]) < 0.018).all()
    ob = new("runner", p, f, [m, plain("hem", (0.56, 0.52, 0.44), 0.9, bump=0.6, grain=400)], uv, slots=[1 if hem(q) else 0 for q in f])
    t = ob.modifiers.new("thick", "SOLIDIFY")
    t.thickness, t.offset = 0.0015, 1


def table(r, s, x=0.10, y=1.33, wide=1.08, deep=0.62, z=0.69):
    """The table before you: a top of three wide boards of yellowwood, legs of stinkwood."""
    top = stained(s.yellow, [(-0.22, -0.14, 0.041, 0.8), (0.10, 0.05, 0.043, 0.6), (0.06, 0.02, 0.043, 0.5), (0.33, -0.12, 0.036, 0.6)])
    n = 3
    for k in range(n):
        yy = y - deep / 2 + (k + 0.5) * deep / n
        timber((x - wide / 2, yy, z - 0.019), (x + wide / 2, yy, z - 0.019), deep / n - 0.002, 0.038, top, round_=0.007, rough=0.002, worn=1.1, name="top")
    for ex in (-1, 1):
        for ey in (-1, 1):
            timber((x + ex * (wide / 2 - 0.09), y + ey * (deep / 2 - 0.08), 0), (x + ex * (wide / 2 - 0.09), y + ey * (deep / 2 - 0.08), z - 0.04), 0.065, 0.065, s.stink, round_=0.008)
    for ey in (-1, 1):
        timber((x - wide / 2 + 0.09, y + ey * (deep / 2 - 0.08), z - 0.09), (x + wide / 2 - 0.09, y + ey * (deep / 2 - 0.08), z - 0.09), 0.024, 0.11, s.stink)
    p = lambda dx, dy, h=0.0: (x + dx, y + dy, z + h)
    runner(x, y, z + 0.002, deep, 0.40, s)
    book_rest(r, p(-0.190, -0.08), 0.325, s.stink, turn=8, lean=42)
    book_rest(r, p(0.180, -0.08), 0.325, s.stink, turn=-8, lean=42)
    folded_news(p(0.395, -0.185), -14)
    enamel_pot(p(-0.44, 0.17), 200, s)
    enamel_mug(p(-0.46, -0.04), 215, s)
    steam(p(-0.46, -0.04, 0.075), 0.08, 0.18, 0.02)
    rusks(p(0.0, 0.20), s)
    lit_lamp(r, p(0.43, 0.16), 20)


def stove(r, at, s):
    """The black coal stove: a cast body on bowed legs, plates on top, a grate with fire behind it, a brass rail, its pipe up into the chimney."""
    m, before = place(at), set(bpy.data.objects)
    cast = plain("cast-iron", (0.022, 0.021, 0.021), 0.42, metal=0.55, vary=0.2, bump=0.7, grain=70, worn=0.5)
    b = lambda sx, sy, sz, x, y, z, mat=cast, **k: block((sx, sy, sz), mat, m @ Matrix.Translation((x, y, z)), **{"round_": 0.008, "rough": 0.0012, "step": 0.03, **k})
    wide, deep, low, top = 0.86, 0.50, 0.17, 0.74
    for x in (-wide / 2 + 0.05, wide / 2 - 0.05):
        for y in (0.05, deep - 0.05):
            e = 1 if x > 0 else -1
            tube([m @ Vector((x, y, low + 0.02)), m @ Vector((x + e * 0.035, y, low * 0.55)), m @ Vector((x + e * 0.02, y, 0.0))], [0.030, 0.018, 0.024], cast, sides=12)
    b(wide, deep, top - low, 0, deep / 2, (low + top) / 2)
    b(wide + 0.07, deep + 0.07, 0.030, 0, deep / 2 - 0.01, top + 0.012, worn=1.2)
    b(wide + 0.03, deep + 0.03, 0.035, 0, deep / 2, low + 0.02)
    for x in (-0.24, 0.05):
        lathe([(0.112, 0), (0.112, 0.006), (0.104, 0.008), (0.100, 0.004), (0.060, 0.004), (0.056, 0.008), (0.0005, 0.008)], cast, m @ Vector((x, deep / 2 - 0.03, top + 0.026)), sides=40)
    # the fire door on the left with bars, the oven door on the right
    glow, n, shader = blank("coals")
    o_ = n.add("NewGeometry").outputs["Position"]
    lump = n.between(n.noise(o_, 26, 3), 0.36, 0.66)
    n.put(glow.node_tree.nodes["Material Output"].inputs[0], n.add("Emission", {"Color": n.mixed(lump, (1.0, 0.07, 0.004), (1.0, 0.33, 0.035)), "Strength": n.maths("ADD", n.maths("MULTIPLY", n.maths("POWER", lump, 1.6), 0.62), 0.07)}))
    c = card([m @ Vector(q) for q in ((-0.375, -0.002, 0.375), (-0.125, -0.002, 0.375), (-0.125, -0.002, 0.565), (-0.375, -0.002, 0.565))], glow)
    group(c, "fire")
    for z in np.linspace(0.385, 0.555, 7):
        b(0.27, 0.016, 0.0135, -0.25, -0.012, z, round_=0.004, step=0.02)
    for x in (-0.385, -0.115):
        b(0.030, 0.024, 0.25, x, -0.012, 0.47, round_=0.005)
    for z in (0.355, 0.585):
        b(0.30, 0.024, 0.030, -0.25, -0.012, z, round_=0.005)
    b(0.25, 0.020, 0.10, -0.25, -0.010, 0.275)
    b(0.42, 0.024, 0.36, 0.175, -0.012, 0.445, round_=0.012)
    b(0.30, 0.012, 0.24, 0.175, -0.026, 0.445, round_=0.006)
    for x in (-0.02, 0.36):
        tube([m @ Vector((x, -0.03, 0.50)), m @ Vector((x, -0.055, 0.50)), m @ Vector((x, -0.055, 0.42))], 0.008, s.brass, sides=10)
    tube([m @ Vector((-wide / 2 - 0.02, -0.075, top - 0.03)), m @ Vector((wide / 2 + 0.02, -0.075, top - 0.03))], 0.009, s.brass, sides=12, straight=True)
    for x in (-wide / 2, 0.0, wide / 2):
        tube([m @ Vector((x, -0.02, top - 0.03)), m @ Vector((x, -0.075, top - 0.03))], 0.006, s.brass, sides=8, straight=True)
    p = m @ Vector((0.27, deep - 0.13, 0))
    tube([p + Vector((0, 0, top)), p + Vector((0, 0, top + 1.2))], 0.065, cast, sides=26, straight=True)
    lathe([(0.066, 0), (0.090, 0.004), (0.090, 0.02), (0.066, 0.03)], cast, p + Vector((0, 0, top + 0.025)), sides=30)
    own = [ob for ob in bpy.data.objects if ob not in before and ob.type == "MESH"]
    front = lamp(m @ Vector((-0.25, -0.10, 0.45)), 20, warm(1750), 0.08, "fire")
    unlit(front, own)  # the bars stay black before the coals
    low_ = lamp(m @ Vector((-0.25, -0.40, 0.22)), 16, warm(1750), 0.10, "fire")
    unlit(low_, own)
    r.flame(m @ Vector((-0.25, 0, 0.47)), 0.20)
    return top + 0.034


def kaggel(r, x, s, wide=1.42, deep=0.42):
    """The chimney breast with the stove in it: limewash, a round-cornered opening, a mantel of yellowwood."""
    face, h = Y1 - deep, wide / 2
    hole = Hole("box", deep + h, 0.0, 1.12, 1.47)
    w = wall([(x - h, Y1), (x - h, face), (x + h, face), (x + h, Y1)], H + 0.2, s.wall, "plastered_wall_04", 0.004, [hole], step=0.02, uneven=0.03, dirt=0.12, soot=[(deep + h, 1.50, 0.20, 0.5)])
    dark = material("plastered_wall_04", size=3.1, tint=(0.9, 0.80, 0.70), value=1.0, dirt=0.8, vary=0.05)
    reveal(w, hole, deep + 0.30, dark, uneven=0.01, dirt=0.4)
    y = Y1 + 0.28
    sheet([(x - h, y, 0), (x + h, y, 0), (x + h, y, 1.7), (x - h, y, 1.7)], dark, step=0.03, dirt=1.2)
    block((wide + 0.05, 0.42, 0.05), s.slate, (x, face - 0.16, 0.02), round_=0.012, rough=0.004)
    top = stove(r, on(x, face + 0.02, 0, 0.0), s)
    timber((x - h - 0.10, face - 0.075, 1.74), (x + h + 0.10, face - 0.075, 1.74), 0.21, 0.055, s.yellow, round_=0.012, rough=0.003, worn=1.0)
    for e in (-1, 1):
        block((0.07, 0.13, 0.16), s.stink, (x + e * (h - 0.16), face - 0.055, 1.635), round_=0.02, rough=0.002)
    return face, top, 1.77


def slanting(r, s):
    """The stove, the open door, the muurkas; the sun comes in through the door from the right and lies on the floor and the bench."""
    o = X0 - 0.2
    door, kas = Hole("box", -0.60 - o, 0.0, 1.22, 2.68), Hole("arch", 0.98 - o, 0.52, 1.36, 2.36, flat=0.24)
    stove_in = Hole("box", -2.02 - o, 0.0, 1.30, 1.65)
    w = shell(r, s, X0, X1, [stove_in, door, Hole("arch", kas.s, kas.z - 0.02, kas.wide + 0.05, kas.high + 0.055, flat=0.24)])
    reveal(w, door, DEEP, s.wall, uneven=0.006)
    own = set(bpy.data.objects)
    stable_door(w, door, s, transom=2.18)
    leaves = [ob for ob in bpy.data.objects if ob not in own and ob.type == "MESH"]
    r.pane([w.at(door.s + x, z).translation for x, z in ((-0.56, 2.6), (0.56, 2.6), (0.56, 0.05), (-0.56, 0.05))], "none")
    unlit(daylight(w.at(door.s, 1.35), 1.2, 2.5, 60), leaves)
    niche(r, w, kas, s, [0.52, 0.85, 1.18, 1.51, 1.84, 2.17, 2.50], [None, None, 3, 1, 2, None, None], part=[(0, 1), (0, 1), (0.70, 1), (0, 1), (0, 1), (0, 1), (0, 1)], salt=10)
    face, plate_, mantel = kaggel(r, -2.02, s)
    enamel_pot((-2.24, face + 0.20, plate_), 160, s, 0.25)
    model("kettle_old", (-1.94, face + 0.22, plate_), 30, size=0.27, stuff_=s.blue)
    model("mantel_clock_01", (-2.02, face - 0.07, mantel), 0, size=0.32)
    for x, t in ((-2.52, 20), (-1.52, -15)):
        lit_lamp(r, (x, face - 0.07, mantel), t, 0.30, watts=2.0)
    framed(on(-2.02, face - 0.012, 0, 2.52), 0.80, 0.56, drawn("painting", painting), s.stink)
    hang_lamp(r, (0.30, 3.30, 2.66), s, H - 0.24)
    # beside the stove and the door: wood in a basket, a hat, a stick
    model("firewood", (-1.52, face - 0.22, 0.02), 25, size=0.44)
    velskoene((-1.10, 4.36, 0.0), 24)
    chair = bench(on(0.56, 4.42, -14), 0.47, s, deep=0.42, arms=False, high=0.92)
    peg(on(1.88, Y1, 0, 1.98), s.stink)
    model("fishermans_hat", (1.88, Y1 - 0.115, 1.93), 0, size=0.34, lean=78)
    # the right wall: the jonkmanskas in the corner, then a tall case, its near end beside you
    wall([(X1, Y1 + 0.2), (X1, -1.6)], H + 0.2, s.wall, "plastered_wall_04", 0.004, step=0.03, uneven=0.045, dirt=0.12)
    top = jonkmanskas(on(X1 - 0.49, 4.28, -90), s, wide=1.10, high=0.88)
    model("radio_vintage", (X1 - 0.25, 4.42, top), -84, size=0.42)
    lit_lamp(r, (X1 - 0.25, 3.96, top), 30, 0.40)
    rows = [0.12, 0.45, 0.78, 1.11, 1.44, 1.77, 2.10]
    for y in (3.60, 1.98):
        bookcase(r, on(X1 - 0.33, y, -90), 1.55, rows, 0.26, s.yellow, top=2.42, ranks=[None] * 7)
        for k, z in enumerate(rows):
            tomes((X1 - 0.322, y - 0.03, z), (X1 - 0.322, y - 1.52, z), 0.25, 0.28, int(y * 10) + k)
    # the left wall: a sash window in the thick wall
    win = Hole("box", 1.6 + 2.20, 0.80, 1.05, 1.78)
    v = wall([(X0, -1.6), (X0, Y1 + 0.2)], H + 0.2, s.wall, "plastered_wall_04", 0.004, [win], step=0.025, uneven=0.045, dirt=0.12)
    reveal(v, win, DEEP, s.wall, uneven=0.006)
    sash_window(v, win, s)
    daylight(v.at(win.s, 1.7), 1.0, 1.7, 40)
    hide((-0.72, 2.72, 0), 2.35, 28)
    high = wakis(on(-0.22, 3.42, -7), s)
    r.stand((-1.78, face - 0.06, mantel), 20, 12, 0.24)
    r.stand((X1 - 0.27, 4.17, top), -30, 14, 0.24)
    for x, y, t in ((1.28, 2.42, -28), (-2.52, 1.90, 52)):
        z = tafeltjie((x, y, 0), t, s)
        r.stand((x - 0.07 * (x < 0), y - 0.09 * (x < 0), z), t, 16, 0.25)
    lit_lamp(r, (-2.42, 2.04, z), 10, 0.34, watts=3.0)
    enamel_mug((1.42, 2.30, 0.55), 40, s)
    r.stand((-0.34, 3.32, high), 4, 16, 0.24)
    protea_jug((0.09, 3.46, high), s)
    b = bench(on(-1.98, 3.02, 78), 1.80, s)
    for x, k, t in ((-0.55, 0, 8), (0.48, 1, -7)):
        cushion(b @ Matrix.Translation((x, 0.10, 0.64)) @ Matrix.Rotation(math.radians(68), 4, "X") @ Matrix.Rotation(math.radians(t), 4, "Z"), 0.42, picture=drawn(f"shwe{k}", shweshwe, k), cord=s.white)
    leather_ = {"size": 1.08, "cover": (0.17, 0.070, 0.028), "rough": 1.2}
    chair = model("chesterfield_chair", (1.08, 3.38, 0), -54, **leather_)
    cushion(chair.root.matrix_world @ Matrix.Translation((0.02, 0.10, 0.55)) @ Matrix.Rotation(math.radians(66), 4, "X") @ Matrix.Rotation(math.radians(9), 4, "Z"), 0.38, picture=drawn("shwe2", shweshwe, 2), cord=s.white)
    model("chesterfield_chair", (-1.36, 1.36, 0), 128, **leather_)
    table(r, s)
    lamp((0.5, -1.1, 2.4), 22, warm(3300), 0.5, "fill", "SPOT", (-0.2, 3.2, 0.6), spread=115)


if __name__ == "__main__" and sys.argv[1:2] in (["view"], ["painting"]):
    paint_view(int(sys.argv[2]) if len(sys.argv) > 2 else 40, sys.argv[1] == "painting")
