"""Old classics: a library two storeys high in a country house, on a wet afternoon in autumn. The only room of the five by daylight.

It ends in half an octagon. Straight on an arched window up to the ceiling, with rain on the glass and an avenue of beeches in the mist behind it; on the
left the owner's books in a walnut case with a ladder, on the right a marble mantel with a fire and a gilt mirror; a gallery with more books all round.
Prussian blue velvet, old gold, ivory, walnut; silver light from the window, gold from the lamps.

    python classic.py view 40       paints what is outside (art/beeches-rain.webp), once"""

import os
import sys

import papers
from afrikaans import on, r_far, tim, way_of
from house import *  # noqa: F403
from kit import *  # noqa: F403

H, X, Y1, C, YC, XC = 5.6, 3.3, 6.3, 1.0, 5.15, 2.6  # ceiling; side walls; far wall, half its width; where the slanting walls end
FLOOR2, WALK = 2.98, 0.80  # the gallery: its floor, how deep it is
VIEW, VIEW_SHAPE, YARD = (0, 9, 40), (1000, 1400), -0.7
SLANT = math.degrees(math.atan2(Y1 - YC, XC - C))


def drawn(name, how, *a, **k):
    path = library.GR / "tmp" / "drawn" / f"cls-{name}.png"
    if not path.exists():
        path.parent.mkdir(parents=True, exist_ok=True)
        how(path, *a, **k)
    return path


# ------------------------------------------------------------------ outside: an avenue of beeches in the rain


def beech(salt, high=15.0, leaves=70000):
    """A beech in October: a grey stem, limbs that go up and out, a cloud of leaves in tiers. Gives (wood mesh, leaf mesh)."""
    ran = np.random.default_rng(salt)
    bark = plain("beech-bark", (0.115, 0.108, 0.095), 0.7, vary=0.2, bump=0.6, grain=6)
    tips, parts = [], []

    def limb(p, way, long, thick, depth):
        pts, q, d = [p], p, way
        for _ in range(5):
            d = (d + ran.normal(0, 0.13, 3) + np.array([0, 0, 0.05])) / 1.0
            d /= np.linalg.norm(d)
            q = q + d * long / 5
            pts.append(q)
        parts.append(tube([Vector(k) for k in pts], [thick, thick * 0.86, thick * 0.74, thick * 0.62, thick * 0.5, thick * 0.38], bark, sides=7 if depth < 2 else 4, straight=True))
        if depth >= 2:
            tips.extend(pts[2:])
        if depth < 3:
            for k in range(6 if depth == 0 else 4):
                at = 0.30 + 0.70 * (k + ran.random()) / (6 if depth == 0 else 4)
                j = min(int(at * 5), 4)
                b = np.array(pts[j]) + (np.array(pts[j + 1]) - pts[j]) * (at * 5 - j)
                a = ran.uniform(0, 6.29)
                out = np.array([math.cos(a), math.sin(a), ran.uniform(0.05, 0.75)])
                w = d * 0.35 + out
                limb(b, w / np.linalg.norm(w), long * ran.uniform(0.45, 0.68), thick * 0.45, depth + 1)

    limb(np.zeros(3), np.array([0, 0, 1.0]), high * 0.62, high * 0.024, 0)
    tips = np.array(tips)
    c = tips[ran.integers(len(tips), size=leaves)] + ran.normal(0, 1, (leaves, 3)) * [0.55, 0.55, 0.30]
    a, b = ran.normal(0, 1, (leaves, 3)), ran.normal(0, 1, (leaves, 3)) * [1, 1, 0.5]
    a /= np.linalg.norm(a, axis=1, keepdims=True)
    b = np.cross(a, b)
    b /= np.linalg.norm(b, axis=1, keepdims=True)
    s = ran.uniform(0.030, 0.062, (leaves, 1))
    v = np.stack([c - a * s, c - b * s * 0.6, c + a * s, c + b * s * 0.6], 1).reshape(-1, 3)
    m, n, shader = blank("beech-leaf")
    where = n.add("TexCoord").outputs["Object"]
    own = n.add("ObjectInfo").outputs["Random"]
    one = n.add("NewGeometry").outputs["Random Per Island"]
    tone = n.maths("ADD", n.maths("MULTIPLY", n.noise(where, 0.35, 3), 0.75), n.maths("ADD", n.maths("MULTIPLY", own, 0.35), n.maths("MULTIPLY", one, 0.25)))
    col = n.mixed(n.between(tone, 0.35, 0.62), (0.16, 0.15, 0.025), n.mixed(n.between(tone, 0.55, 0.95), (0.62, 0.30, 0.035), (0.38, 0.105, 0.016)))
    n.put(m.node_tree.nodes["Material Output"].inputs[0], n.add("MixShader", {0: 0.5, 1: n.add("BsdfDiffuse", {"Color": col}), 2: n.add("BsdfTranslucent", {"Color": col})}))
    leaf = new("leaves", v, np.arange(leaves * 4).reshape(-1, 4), misty(m), smooth=False)
    misty(bark)
    return [*parts, leaf]


_mist = set()


def misty(m, far=125.0, haze=(0.80, 0.73, 0.60)):
    """Rain and mist between us and what is far away."""
    if m.name in _mist:
        return m
    _mist.add(m.name)
    n = Nodes(m.node_tree)
    out = m.node_tree.nodes["Material Output"]
    was = out.inputs[0].links[0].from_socket
    z = n.add("CameraData").outputs["View Distance"]
    share = n.maths("SUBTRACT", 1.0, n.maths("POWER", 2.718, n.maths("DIVIDE", n.maths("MULTIPLY", n.maths("MAXIMUM", n.maths("SUBTRACT", z, 10.0), 0.0), -1.0), far)))
    n.put(out.inputs[0], n.add("MixShader", {0: share, 1: was, 2: n.add("Emission", {"Color": haze, "Strength": 1.0})}))
    return m


def park():
    """The garden seen from the library: a terrace with a balustrade, wet gravel, an avenue of old beeches that fades into the mist."""
    ran = np.random.default_rng(4)
    w = bpy.data.worlds.new("rain")
    bpy.context.scene.world = w
    w.use_nodes = True
    n = Nodes(w.node_tree)
    way = n.add("TexCoord").outputs["Generated"]
    up = n.add("SeparateXYZ", {0: way}).outputs[2]
    cloud = n.noise(n.add("Mapping", {"Vector": way, "Scale": (1.6, 1.6, 6.0)}), 1.8, 6)
    low = n.mixed(n.between(up, 0.0, 0.30), (1.25, 1.06, 0.78), (0.70, 0.77, 0.84))
    n.put(w.node_tree.nodes["Background"].inputs[0], n.mixed(n.between(cloud, 0.36, 0.66), low, n.mixed(0.5, low, (0.34, 0.39, 0.45))))
    layer = bpy.context.view_layer
    if "window" not in [g.name for g in layer.lightgroups]:
        layer.lightgroups.add(name="window")
    w.lightgroup = "window"
    # the ground: lawn, and a drive of wet gravel in the middle
    g, n, shader = blank("wet-ground")
    where = n.add("TexCoord").outputs["Object"]
    x = n.maths("ABSOLUTE", n.maths("ADD", n.add("SeparateXYZ", {0: where}).outputs[0], n.maths("MULTIPLY", n.noise(where, 0.6, 3), 0.8)))
    path_ = n.between(x, 2.7, 2.3)
    grit, wet, big = n.noise(where, 9.0, 5, 0.7), n.noise(where, 0.55, 4), n.noise(where, 0.25, 4)
    grass = n.mixed(n.between(grit, 0.35, 0.65), (0.045, 0.062, 0.016), n.mixed(big, (0.10, 0.115, 0.028), (0.13, 0.10, 0.03)))
    n.put(shader.inputs["Base Color"], n.mixed(path_, grass, n.mixed(n.between(wet, 0.45, 0.60), (0.24, 0.20, 0.15), (0.09, 0.078, 0.062))))
    n.put(shader.inputs["Roughness"], n.maths("SUBTRACT", 0.95, n.maths("MULTIPLY", path_, n.between(wet, 0.44, 0.60, 0.15, 0.90))))
    n.put(shader.inputs["Normal"], n.add("Bump", {"Strength": n.between(n.maths("MULTIPLY", path_, wet), 0.3, 0.55, 0.8, 0.06), "Distance": 0.03, "Height": grit}))
    misty(g)
    a, d = np.radians(np.linspace(-60, 60, 120)), np.geomspace(4, 900, 150)
    A, D = np.meshgrid(a, d)
    p = np.stack([np.sin(A) * D, np.cos(A) * D, np.zeros_like(A)], -1).reshape(-1, 3)
    p[:, 2] = YARD + noise3(p, 0.05, 3) * 0.10 * np.clip(np.abs(p[:, 0]) - 3, 0, 1)
    new("ground", p, grid_faces(len(d), len(a)), g)
    trees = [beech(k + 3, high) for k, high in enumerate((15, 17, 14))]
    for t in trees:
        for ob in t:
            ob.location = (0, -300, 0)
    spots = [(e * (6.6 + ran.normal(0, 0.3)), 17 + k * 9.5 + ran.normal(0, 0.6), 1.0) for k in range(14) for e in (-1, 1)]
    spots += [(e * ran.uniform(16, 70), ran.uniform(38, 150), ran.uniform(0.8, 1.3)) for _ in range(38) for e in (-1, 1)]
    for x, y, s in spots:
        m = Matrix.Translation((x, y, YARD - 0.05)) @ Matrix.Rotation(ran.uniform(0, 6.29), 4, "Z") @ Matrix.Scale(s * ran.uniform(0.9, 1.1), 4)
        for ob in trees[ran.integers(3)]:
            o = bpy.data.objects.new("tree", ob.data)
            bpy.context.scene.collection.objects.link(o)
            o.matrix_world = m
    # what has fallen: thick under the trees, some on the drive
    k = 60000
    y = 10.5 + 110 * ran.random(k) ** 1.7
    x = np.where(ran.random(k) < 0.72, ran.choice((-1, 1), k) * 6.6 + ran.normal(0, 2.6, k), ran.uniform(-12, 12, k))
    c = np.stack([x, y, np.full(k, YARD + 0.03)], 1) + ran.normal(0, 1, (k, 3)) * [0, 0, 0.012]
    t = ran.uniform(0, 6.29, k)
    s = ran.uniform(0.035, 0.065, (k, 1)) * (1 + y[:, None] / 90)
    a = np.stack([np.cos(t), np.sin(t), ran.normal(0, 0.3, k)], 1) * s
    b = np.stack([-np.sin(t), np.cos(t), ran.normal(0, 0.3, k)], 1) * s * 0.65
    new("fallen", np.stack([c - a, c - b, c + a, c + b], 1).reshape(-1, 3), np.arange(k * 4).reshape(-1, 4), bpy.data.materials["beech-leaf"], smooth=False)
    # the balustrade of the terrace, with a gap for the steps and two urns
    stone = misty(plain("garden-stone", (0.36, 0.34, 0.29), 0.75, vary=0.3, bump=0.8, grain=12, spots=0.4, dirt=1.0))
    for e in (-1, 1):
        x0, x1, y = e * 1.35, e * 9.0, 10.2
        block((7.65, 0.30, 0.14), stone, ((x0 + x1) / 2, y, YARD + 0.86), round_=0.03, step=0.05)
        block((7.65, 0.30, 0.16), stone, ((x0 + x1) / 2, y, YARD + 0.08), round_=0.03, step=0.05)
        for k in range(26):
            lathe([(0.07, 0), (0.07, 0.05), (0.045, 0.07), (0.085, 0.20), (0.080, 0.28), (0.038, 0.46), (0.05, 0.54), (0.07, 0.56), (0.07, 0.62)], stone, (x0 + e * (0.42 + k * 0.28), y, YARD + 0.17), sides=14)
        block((0.46, 0.46, 1.02), stone, (x0, y, YARD + 0.51), round_=0.03, step=0.05)
        lathe([(0.10, 0), (0.15, 0.02), (0.06, 0.10), (0.06, 0.16), (0.20, 0.28), (0.25, 0.46), (0.24, 0.52), (0.31, 0.58), (0.29, 0.62), (0.22, 0.60), (0.0005, 0.56)], stone, (x0, y, YARD + 1.02), sides=30)
    s = lamp((0, 0, 30), 2.6, (1.0, 0.72, 0.40), 0, "window", "SUN", Vector((0, 0, 30)) - way_of(-32, 17))  # a gap in the clouds, behind the trees
    s.data.angle = math.radians(4)
    for ob in bpy.data.objects:  # the mist is light too, and must be counted
        if ob.type == "MESH":
            ob.lightgroup = "window"


def paint_view(samples=40):
    import cv2
    import develop
    import make

    bpy.ops.wm.read_factory_settings(use_empty=True)
    stuff.forget()
    r = Room("classic")
    park()
    os.nice(10)
    make.prepare(samples, *VIEW_SHAPE)
    make.eye(r, VIEW)
    part = library.GR / "tmp" / "cls-view"
    part.mkdir(parents=True, exist_ok=True)
    make.shoot(part / "raw.exr", "view")
    light = sum(develop.kept(part, "raw").values())
    np.save(part / "light.npy", light.astype(np.float16))
    grade(light)


def rained(light):
    """Fine drops and a few thin runs on the panes: each shows a small piece of the garden upside down. Painted here, so that no bar gets wet."""
    import cv2

    ran = np.random.default_rng(9)
    h, w = light.shape[:2]
    shift, shade = np.zeros((h, w, 2), np.float32), np.zeros((h, w), np.float32)

    def drop(x, y, rad, tall=1.0):
        k = int(rad * tall + 2)
        x0, x1, y0, y1 = max(int(x) - k, 0), min(int(x) + k + 1, w), max(int(y) - k, 0), min(int(y) + k + 1, h)
        if x1 <= x0 or y1 <= y0:
            return
        v, u = np.mgrid[y0:y1, x0:x1].astype(np.float32)
        a, b = (u - x) / rad, (v - y) / (rad * tall)
        far = np.sqrt(a * a + b * b)
        on_ = np.clip((1.1 - far) * rad, 0, 1)
        shift[y0:y1, x0:x1] = np.where(on_[..., None] > 0, np.stack([-a, -b], -1) * rad * 7, shift[y0:y1, x0:x1])
        shade[y0:y1, x0:x1] = np.where(on_ > 0, on_ * (0.16 * b - 0.05), shade[y0:y1, x0:x1])

    for _ in range(9000):
        drop(ran.uniform(0, w), ran.uniform(0, h), 0.8 + 1.7 * ran.random() ** 3)
    for _ in range(90):
        x, y = ran.uniform(0, w), ran.uniform(0, h)
        for k in range(int(ran.uniform(15, 70))):
            x += ran.normal(0, 0.25)
            drop(x, y - k * 1.8, 0.9)
        drop(x, y, 2.3, 1.3)
    v, u = np.mgrid[0:h, 0:w].astype(np.float32)
    out = cv2.remap(light, u + shift[..., 0], v + shift[..., 1], cv2.INTER_LINEAR, borderMode=cv2.BORDER_REFLECT)
    wet = (np.abs(shift).sum(axis=2) > 0)[..., None] * 0.7
    return np.clip(light * (1 - wet) + out * wet, 0, None) * (1 + shade[..., None])


def grade(light):
    """More depth and gold than the mist leaves: the picture is seen through a window, from a room with lamps."""
    import cv2
    import develop

    lum = (light @ np.array([0.2126, 0.7152, 0.0722], np.float32))[..., None]
    light = np.clip(lum + (light - lum) * 2.4, 0.002, None)
    light = light * (np.clip(lum, 0.01, None) / 0.45) ** 0.45 * np.array([1.06, 1.0, 0.90])
    print("view", np.percentile(light, (5, 50, 95, 99.5)))
    light = rained(light.astype(np.float32))
    seen = np.clip(light / 1.6, 0, 1) ** (1 / 2.2)
    cv2.imwrite(str(ART / "beeches-rain.webp"), (seen[..., ::-1] * 255).round().astype(np.uint8), [cv2.IMWRITE_WEBP_QUALITY, 93])
    develop.save(develop.picture(light, {**develop.SETTINGS, "exposure": 0.0}), library.GR / "shots" / "cls-view.jpg", 90)


# ------------------------------------------------------------------ what this room is made of


class Stuffs:
    def __init__(self):
        self.wood = material("walnut_veneer", size=1.5, across=True, tint=(1.0, 0.82, 0.60), value=0.74, colourful=0.88, rough=0.80, coat=0.18, worn=0.7, dirt=0.7, vary=0.14)
        self.deep = material("walnut_veneer", size=1.7, across=True, tint=(0.95, 0.77, 0.56), value=0.54, colourful=0.85, rough=0.85, coat=0.15, worn=0.6, dirt=0.7, vary=0.12)
        self.floor = material("oak_veneer_01", size=1.2, across=True, tint=(0.90, 0.67, 0.47), value=0.40, colourful=0.95, rough=0.75, coat=0.22, worn=0.5, dirt=0.6, vary=0.22)
        self.ivory = plain("ivory-paint", (0.66, 0.62, 0.53), 0.55, vary=0.05, bump=0.3, grain=30, worn=0.3, dirt=0.5)
        self.plaster = plain("ivory-plaster", (0.70, 0.66, 0.57), 0.9, vary=0.06, bump=0.3, grain=16)
        self.brass, self.gold = metal("brass", 0.7, 0.35), metal("gold", 0.5, 0.35)
        self.iron = plain("gallery-iron", (0.020, 0.022, 0.026), 0.62, metal=0.3, bump=0.2)
        self.marble = marble()
        self.black = plain("slate-black", (0.018, 0.018, 0.020), 0.25, vary=0.2, bump=0.1)
        self.blue, self.ochre = velvet((0.012, 0.034, 0.105)), velvet((0.36, 0.19, 0.045))
        self.china = plain("china", (0.74, 0.72, 0.66), 0.16, coat=0.7)
        self.cream = plain("cream-linen", (0.40, 0.345, 0.25), 0.95, bump=0.7, grain=380)


def marble():
    """White marble gone ivory, with grey veins that wander."""
    m, n, shader = blank("marble")
    where = n.add("TexCoord").outputs["Object"]
    warp = n.add("VectorMath", {0: where, 1: n.add("VectorMath", {0: n.add("TexNoise", {"Vector": where, "Scale": 2.2, "Detail": 5.0}).outputs[1], "Scale": 0.55}, operation="SCALE").outputs[0]}, operation="ADD").outputs[0]
    vein = n.maths("ABSOLUTE", n.maths("SUBTRACT", n.noise(warp, 2.6, 5), 0.5))
    fine = n.maths("ABSOLUTE", n.maths("SUBTRACT", n.noise(warp, 7.0, 4), 0.5))
    base = n.mixed(n.noise(where, 1.2, 3), (0.72, 0.69, 0.62), (0.60, 0.575, 0.52))
    n.put(shader.inputs["Base Color"], n.mixed(n.between(fine, 0.0, 0.018, 0.35, 0.0), n.mixed(n.between(vein, 0.0, 0.035, 0.75, 0.0), base, (0.22, 0.215, 0.21)), (0.40, 0.36, 0.30)))
    shader.inputs["Roughness"].default_value = 0.22
    return m


def garden_carpet(path, w=1300, h=1700):
    """A Persian carpet, old and faded: a medallion in a field of vines and rosettes, a broad border; the same in all four quarters."""
    import cv2

    ran = np.random.default_rng(5)
    navy, rust, ivory, gold, sky_, rose = (30, 42, 76), (118, 50, 34), (206, 194, 164), (176, 138, 78), (104, 124, 142), (158, 96, 78)
    W, Hh = w // 2, h // 2
    im = np.zeros((Hh, W, 3), np.uint8)
    im[:] = navy
    y, x = np.mgrid[0:Hh, 0:W].astype(np.float32)
    dx, dy = (W - x) / 100, (Hh - y) / 100  # from the middle of the carpet, in tenths of its width
    edge = np.minimum(x, y)

    def flower(q, rad, c, petals=8):
        for k in range(petals):
            a = 2 * math.pi * k / petals
            cv2.ellipse(im, (int(q[0] + math.cos(a) * rad * 0.62), int(q[1] + math.sin(a) * rad * 0.62)), (max(int(rad * 0.42), 1), max(int(rad * 0.24), 1)), math.degrees(a), 0, 360, c[0], -1, cv2.LINE_AA)
        cv2.circle(im, (int(q[0]), int(q[1])), max(int(rad * 0.36), 1), c[1], -1, cv2.LINE_AA)
        cv2.circle(im, (int(q[0]), int(q[1])), max(int(rad * 0.15), 1), c[2], -1, cv2.LINE_AA)

    def vine(q, a, turn, n, c, leaf, step=8.0):
        for k in range(n):
            t = np.array([math.cos(a), math.sin(a)])
            e = q + t * step
            cv2.line(im, tuple(int(v) for v in q), tuple(int(v) for v in e), c, 3, cv2.LINE_AA)
            if k % 4 == 1:
                side = 1 if k % 8 == 1 else -1
                l = q + np.array([-t[1], t[0]]) * side * 9
                cv2.ellipse(im, (int(l[0]), int(l[1])), (10, 4), math.degrees(a + side * 0.9), 0, 360, leaf, -1, cv2.LINE_AA)
            q, a = e, a + turn * (1 + k / n * 1.5)
        return q

    for q, a, t in (((150, 250), 0.3, 0.05), ((330, 180), 1.6, -0.06), ((560, 230), 2.4, 0.055), ((180, 520), -0.7, 0.05), ((200, 760), -0.3, -0.055), ((420, 420), 2.9, 0.06), ((620, 330), 3.6, -0.05), ((160, 420), 0.9, -0.06), ((330, 640), 2.2, 0.06), ((470, 160), 0.4, 0.06)):
        e = vine(np.array(q, float), a, t, 34, gold, sky_)
        flower(e, 26, (rose, ivory, rust))
        flower(q, 34, (ivory, rust, gold), 10)
    far = np.hypot(dx / 3.3, dy / 4.5)
    scallop = far * (1 + 0.055 * np.cos(np.arctan2(dy / 4.5, dx / 3.3) * 16))
    for lim, c in ((0.98, ivory), (0.955, rust)):
        im[scallop < lim] = c
    for a, t in ((-2.6, 0.05), (-2.1, -0.05), (-1.7, 0.05)):
        e = vine(np.array([W - 25.0, Hh - 60.0]) + 90 * np.array([math.cos(a), math.sin(a)]), a, t, 16, gold, ivory)
        flower(e, 24, (ivory, navy, gold))
    for lim, c in ((0.50, ivory), (0.475, navy)):
        im[scallop < lim] = c
    flower((W - 1, Hh - 1), 120, (rose, ivory, rust), 16)
    flower((W - 1, Hh - 1), 62, (gold, navy, ivory), 12)
    corner = np.hypot((x - 116) / 300, (y - 116) / 340) * (1 + 0.06 * np.cos(np.arctan2(y - 116, x - 116) * 20))
    im[(corner < 1) & (edge > 116)] = ivory
    im[(corner < 0.95) & (edge > 116)] = rust
    for q, rad in (((205, 215), 44), ((310, 175), 24), ((175, 330), 24)):
        flower(q, rad, (ivory, gold, navy), 10)
    for a, b, c in ((0, 116, ivory), (4, 112, rust), (18, 100, gold), (21, 97, navy)):
        im[(edge >= a) & (edge < b)] = c
    for k in range(20):
        for q in ((58 + k * 78, 59), (59, 58 + k * 78)):
            if max(q) < max(W, Hh) and q[0] < W + 30 and q[1] < Hh + 30:
                flower(q, 26 if k % 2 == 0 else 17, (rose, ivory, rust) if k % 2 == 0 else (ivory, gold, rust))
    for q in range(4, max(W, Hh), 14):
        for r_ in (10, 106):
            cv2.circle(im, (q, r_), 3, ivory, -1, cv2.LINE_AA) if q > r_ - 4 else None
            cv2.circle(im, (r_, q), 3, ivory, -1, cv2.LINE_AA) if q > r_ - 4 else None
    im = np.hstack([im, im[:, ::-1]])
    im = np.vstack([im, im[::-1]]).astype(np.float32)
    n = lambda f, k: cv2.resize(ran.normal(0, 1, (f, f)).astype(np.float32), (im.shape[1], im.shape[0]), interpolation=cv2.INTER_CUBIC)
    worn = np.clip(0.16 + 0.10 * n(7, 1), 0, 0.42)[..., None]
    im = im * (1 - worn) + np.array([150, 132, 108]) * worn
    im *= (1 + 0.05 * cv2.resize(ran.normal(0, 1, (im.shape[0] // 3, 6)).astype(np.float32), (im.shape[1], im.shape[0]), interpolation=cv2.INTER_LINEAR) + ran.normal(0, 0.05, im.shape[:2]))[..., None]
    cv2.imwrite(str(path), np.clip(im, 0, 255)[..., ::-1])


# ------------------------------------------------------------------ the house


def herringbone(x0, y0, x1, y1, mat, long=0.525, broad=0.105):
    """Oak blocks in a herringbone, each lying a hair differently, so that the light of the window breaks on them."""
    ran = np.random.default_rng(3)
    v, uv = [], []
    s = math.sqrt(0.5)
    n = round(long / broad)
    reach = int(max(x1 - x0, y1 - y0) / broad) + 12
    mid = np.array([(x0 + x1) / 2, (y0 + y1) / 2])
    for i in range(-reach, reach):
        for j in range(-reach, reach):
            k = (i - j) % (2 * n)
            if k == 0:
                a, w, h = (i, j), long, broad  # lies along the first way
            elif k == 2 * n - 1:
                a, w, h = (i, j), broad, long
            else:
                continue
            q = np.array([(a[0] * broad, a[1] * broad), (a[0] * broad + w, a[1] * broad), (a[0] * broad + w, a[1] * broad + h), (a[0] * broad, a[1] * broad + h)])
            c = q.mean(axis=0)
            r_ = mid + np.array([c[0] * s - c[1] * s, c[0] * s + c[1] * s])
            if not (x0 - 0.4 < r_[0] < x1 + 0.4 and y0 - 0.4 < r_[1] < y1 + 0.4):
                continue
            q = c + (q - c) * (1 - 0.0022 / np.array([w, h]))
            p = mid + np.stack([q[:, 0] * s - q[:, 1] * s, q[:, 0] * s + q[:, 1] * s], 1)
            tilt = ran.normal(0, 0.0011, 2)
            v.append(np.column_stack([p, 0.0 + (q - c) @ tilt * 3 + ran.normal(0, 0.0004)]))
            o = ran.uniform(0, 5, 2)
            e = np.array([(0, 0), (long, 0), (long, broad), (0, broad)]) if w > h else np.array([(0, broad), (0, 0), (long, 0), (long, broad)])
            uv.append(e[:, ::-1] + o)
    v = np.vstack(v)
    sheet([(x0, y0, -0.010), (x1, y0, -0.010), (x1, y1, -0.010), (x0, y1, -0.010)], plain("joint", (0.015, 0.01, 0.007), 1), step=0.5)
    return new("parquet", v, np.arange(len(v)).reshape(-1, 4), mat, np.vstack(uv), smooth=False)


def fields(m, x0, x1, z0, z1, cols, rows, mat, y=0.0, rim=0.085, heavy=0.034):
    """Panelling: raised fields in mouldings. m: a matrix on the wall, x along it, y into it."""
    f = m.to_3x3() @ Vector((0, -1, 0))
    p = lambda x, z, d=0.0: m @ Vector((x, y - d, z))
    zs = np.append(0, np.cumsum(rows)) / sum(rows) * (z1 - z0) + z0
    for i in range(cols):
        a, b = x0 + (x1 - x0) * i / cols + rim / 2, x0 + (x1 - x0) * (i + 1) / cols - rim / 2
        for c, d in zip(zs[:-1] + rim / 2, zs[1:] - rim / 2, strict=True):
            moulding([p(a, c, 0.008), p(a, d, 0.008), p(b, d, 0.008), p(b, c, 0.008)], heavy, 0.026, mat, f, closed=True, name="field")
            if b - a > 0.16:
                block((b - a - 0.10, 0.018, d - c - 0.10), mat, m @ Matrix.Translation(((a + b) / 2, y - 0.006, (c + d) / 2)), round_=0.008, rough=0.0008, step=0.05)


def rail_iron(points, s, high=0.92, gap=0.105):
    """The rail of the gallery: slim iron bars with a brass ring between every other pair, a walnut hand rail."""
    p = [Vector(q) for q in points]
    for a, b in zip(p[:-1], p[1:], strict=True):
        way = (b - a).normalized()
        timber(a + Vector((0, 0, high)), b + Vector((0, 0, high)), 0.065, 0.045, s.wood, round_=0.018, worn=1.0)
        for z in (0.07, high - 0.16):
            tube([a + Vector((0, 0, z)), b + Vector((0, 0, z))], 0.0085, s.iron, sides=8, straight=True)
        n = max(2, round((b - a).length / gap))
        for k in range(n + 1):
            q = a.lerp(b, k / n)
            tube([q, q + Vector((0, 0, high))], 0.0075 if k not in (0, n) else 0.018, s.iron, sides=8, straight=True)
            if k < n:
                c = a.lerp(b, (k + 0.5) / n) + Vector((0, 0, high - 0.09))
                t = np.linspace(0, 2 * math.pi, 18)
                tube([c + way * math.cos(u) * 0.042 + Vector((0, 0, math.sin(u) * 0.042)) for u in t], 0.0055, s.brass, sides=6, straight=True)


def gallery(s, e):
    """The gallery on one side (e: -1 left, 1 right): its floor, its edge, two columns, the rail."""
    q = lambda x, y, z: Vector((e * x, y, z))
    a, b, c = q(XC - 0.2, -1.6, 0), q(XC - 0.2, 4.31, 0), q(0.79, 5.46, 0)
    lo, hi = FLOOR2 - 0.17, FLOOR2
    for quad in ((q(X, -1.6, 0), a, b, q(X, YC, 0)), (b, c, q(1.24, Y1 - 0.16, 0), q(X, YC + 0.3, 0))):
        v = [k + Vector((0, 0, z)) for z in (lo + 0.02, hi) for k in quad]
        new("gallery", v, [(0, 1, 2, 3), (7, 6, 5, 4), (0, 4, 5, 1), (1, 5, 6, 2), (2, 6, 7, 3), (3, 7, 4, 0)], s.deep, smooth=False)
    end = q(1.24, Y1 - 0.16, 0)
    for u, v in ((a, b), (b, c), (c, end)):
        up = Vector((0, 0, 1))
        timber(u + up * (hi - 0.085), v + up * (hi - 0.085), 0.05, 0.19, s.wood, round_=0.006, name="edge")
        timber(u + up * (hi + 0.005), v + up * (hi + 0.005), 0.10, 0.032, s.wood, round_=0.012, name="edge")
        timber(u + up * (lo + 0.005), v + up * (lo + 0.005), 0.085, 0.028, s.wood, round_=0.010, name="edge")
        tube([u + up * (hi - 0.045) + (u - v).normalized() * 0, v + up * (hi - 0.045)], 0.006, s.gold, sides=6, straight=True)
    inside = lambda k: k + (q(1.9, 3.5, 0) - k).normalized() * -0.05
    rail_iron([inside(k) + Vector((0, 0, hi + 0.02)) for k in (a, b, c)], s)
    for y in (4.31, 1.3):
        foot = q(XC - 0.2, y, 0)
        lathe([(0.095, 0), (0.095, 0.07), (0.075, 0.09), (0.080, 0.115), (0.052, 0.14), (0.054, 0.80), (0.066, 0.84), (0.050, 0.89), (0.047, 2.44), (0.062, 2.47), (0.048, 2.50), (0.054, 2.57), (0.095, 2.68), (0.10, 2.70), (0.10, lo + 0.01)], s.iron, foot, sides=36, name="column")
        for z in (0.115, 0.84, 2.47):
            ring((0, 0), 0.081 if z < 0.2 else 0.066, 0.010, 0.012, s.gold, Matrix.Translation(foot + Vector((0, 0, z))) @ Matrix.Rotation(math.radians(90), 4, "X"), round_=0.004)


def ceiling(s):
    """Coffers: walnut ribs, ivory plaster between them, a thin gold line in each."""
    xs, ys = np.linspace(-X, X, 6), np.linspace(-1.6, Y1 + 0.1, 7)
    sheet([(X + 0.1, -1.7, H + 0.16), (-X - 0.1, -1.7, H + 0.16), (-X - 0.1, Y1 + 0.3, H + 0.16), (X + 0.1, Y1 + 0.3, H + 0.16)], s.plaster, step=0.2)
    for x in xs:
        timber((x, -1.7, H + 0.06), (x, Y1 + 0.2, H + 0.06), 0.17, 0.22, s.wood, round_=0.014, name="rib")
    for y in ys:
        timber((-X, y, H + 0.065), (X, y, H + 0.065), 0.17, 0.21, s.wood, round_=0.014, name="rib")
    for a, b in zip(xs[:-1], xs[1:], strict=True):
        for c, d in zip(ys[:-1], ys[1:], strict=True):
            g = 0.105
            box = lambda k, z: [(a + k, c + k, z), (b - k, c + k, z), (b - k, d - k, z), (a + k, d - k, z)]
            moulding(box(g, H + 0.12), 0.06, 0.05, s.wood, (0, 0, -1), closed=True)
            moulding(box(g + 0.055, H + 0.145), 0.014, 0.012, s.gold, (0, 0, -1), closed=True)
            lathe([(0.0005, -0.03), (0.03, -0.028), (0.055, -0.012), (0.10, -0.008), (0.11, 0)], s.gold, ((a + b) / 2, (c + d) / 2, H + 0.158), sides=24)


def arched_window(r, w, hole, s, cols=3, deep=0.30):
    """A window up to the ceiling: ivory bars, a fan in its round head, rain on the panes."""
    at, before = w.at(hole.s), set(bpy.data.objects)
    half, y = hole.wide / 2, deep
    f = at.to_3x3() @ Vector((0, -1, 0))
    p = lambda x, z, d=0.0: at @ Vector((x, y - d, z))
    line = hole.outline(70)
    fine = curve_straight(np.stack([line[:, 0] - hole.s, line[:, 1]], 1), 0.04)
    c = np.array([0, hole.z + hole.spring])
    arc = lambda q, k: np.where(q[:, 1:] > c[1], c + (q - c) * (1 - k / half), np.column_stack([np.sign(q[:, 0]) * (np.abs(q[:, 0]) - k), q[:, 1]]))
    for k, wide, d, mat in ((0.035, 0.07, 0.10, s.ivory), (-0.055, 0.12, None, s.ivory), (-0.125, 0.026, None, s.gold)):
        q = arc(fine, k)
        moulding([p(a, b) if d else at @ Vector((a, -0.02 if mat is s.ivory else -0.028, b)) for a, b in q], wide, d or 0.055, mat, f, name="frame")
    spring = hole.z + hole.spring
    bar = lambda a, b, t=0.026: tube([a, b], t / 2, s.ivory, sides=8, straight=True)
    for k in range(1, cols):
        x = -half + 2 * half * k / cols
        bar(p(x, hole.z), p(x, spring))
    rows = round(hole.spring / 0.56)
    for k in range(rows + 1):
        z = hole.z + hole.spring * k / rows
        timber(p(-half, z), p(half, z), 0.05 if k in (0, rows, rows // 2) else 0.026, 0.055 if k in (0, rows, rows // 2) else 0.026, s.ivory, round_=0.004)
    if hole.kind == "arch":
        for k in range(1, 6):
            a = math.pi * k / 6
            bar(p(0.24 * math.cos(a), spring + 0.24 * math.sin(a)), p(half * math.cos(a), spring + half * hole.flat * math.sin(a)))
        for q in (0.24, half * 0.66):
            t = np.linspace(0, math.pi, 30)
            tube([p(q * math.cos(a), spring + q * math.sin(a)) for a in t], 0.013, s.ivory, sides=8, straight=True)
    top = hole.z + hole.high
    q = [(-half, hole.z), (half, hole.z), (half, top), (-half, top)]
    pane = air(new("pane", [p(a, b, -0.004) for a, b in q], [(0, 1, 2, 3)], glass(tint=(0.98, 0.99, 1.0), dirty=0.0), np.array([(a, b) for a, b in q])))
    pane.hide_render = True  # a real pane only veils the garden; the drops are painted into it
    return at, [ob for ob in bpy.data.objects if ob not in before]  # these the lamp behind the window must leave alone


def mantel(r, at, s, wide=1.02, high=0.86, over=1.78):
    """The chimney-piece: ivory marble, two pilasters with rosettes, a deep shelf; black slips, an iron grate, a brass fender. at: on the wall, x along, y in."""
    b = lambda sx, sy, sz, x, y, z, mat=s.marble, **k: block((sx, sy, sz), mat, at @ Matrix.Translation((x, y, z)), **{"round_": 0.007, "rough": 0.0006, "step": 0.03, **k})
    h = wide / 2
    b(wide + 0.85, 0.52, 0.05, 0, -0.27, 0.02, s.black)
    for e in (-1, 1):
        b(0.10, 0.05, high + 0.06, e * (h - 0.03), 0.0, high / 2 + 0.05, s.black)
        x = e * (h + 0.13)
        b(0.25, 0.13, 0.13, x, -0.055, 0.105)
        b(0.22, 0.10, high - 0.02, x, -0.045, 0.16 + (high - 0.02) / 2)
        for k in range(4):  # flutes, as fillets between them
            b(0.020, 0.016, high - 0.18, x + (k - 1.5) * 0.046, -0.098, 0.16 + (high - 0.02) / 2, round_=0.006)
        b(0.25, 0.13, 0.21, x, -0.055, high + 0.235)
        lathe([(0.0005, 0.030), (0.016, 0.028), (0.022, 0.018), (0.034, 0.024), (0.052, 0.016), (0.060, 0.022), (0.068, 0.012), (0.070, 0)], s.marble, at @ Matrix.Translation((x, -0.120, high + 0.235)) @ Matrix.Rotation(math.radians(90), 4, "X"), sides=40)
    b(wide + 0.02, 0.09, 0.19, 0, -0.035, high + 0.225)
    b(wide - 0.30, 0.02, 0.10, 0, -0.085, high + 0.225, round_=0.009)
    b(wide, 0.05, 0.05, 0, 0.0, high + 0.105, s.black)
    b(wide + 0.60, 0.17, 0.035, 0, -0.075, high + 0.355)
    b(over + 0.02, 0.27, 0.045, 0, -0.115, high + 0.395, round_=0.014)
    # the grate: bars before the fire, two balls on its horns
    for z in (0.17, 0.215, 0.26):
        tube([at @ Vector((-0.30, 0.04, z)), at @ Vector((0, 0.005, z)), at @ Vector((0.30, 0.04, z))], 0.008, s.iron, sides=8)
    for e in (-1, 1):
        tube([at @ Vector((e * 0.31, 0.04, 0.05)), at @ Vector((e * 0.31, 0.04, 0.40))], 0.013, s.iron, sides=10, straight=True)
        lathe([(0.0005, 0), (0.024, 0.012), (0.034, 0.034), (0.024, 0.056), (0.008, 0.070), (0.0005, 0.075)], s.brass, at @ Vector((e * 0.31, 0.04, 0.39)), sides=24)
    fire(r, at @ Vector((0, 0.17, 0.10)), wide * 0.56, high * 0.66, 60)
    fender = [(-0.60, -0.12), (-0.60, -0.44), (0.60, -0.44), (0.60, -0.12)]
    for z in (0.075, 0.20):
        tube([at @ Vector((x, y, z)) for x, y in fender], 0.011, s.brass, sides=10, straight=True)
    for u, v in zip(fender[:-1], fender[1:], strict=True):
        n = round(math.dist(u, v) / 0.055)
        for k in range(n + 1):
            x, y = u[0] + (v[0] - u[0]) * k / n, u[1] + (v[1] - u[1]) * k / n
            tube([at @ Vector((x, y, 0.045)), at @ Vector((x, y, 0.20))], 0.0045, s.brass, sides=6, straight=True)
    return high + 0.418


def picture_light(at, s, watts=5, wide=0.42, out=0.26):
    """A brass picture light on its arm. at: matrix, y into the case, its origin where the arm starts."""
    p = lambda x, y, z: at @ Vector((x, y, z))
    tube([p(0, 0, 0), p(0, -0.10, 0.075), p(0, -out + 0.03, 0.07), p(0, -out, 0.03)], 0.008, s.brass, sides=8)
    t = np.linspace(-0.1, math.pi + 0.1, 14)
    v = [p(x, -out + 0.036 * math.cos(a), 0.0 + 0.036 * math.sin(a)) for x in (-wide / 2, wide / 2) for a in t]
    ob = new("shade", v, [(k, k + 1, 15 + k, 14 + k) for k in range(13)], s.brass)
    g = ob.modifiers.new("thick", "SOLIDIFY")
    g.thickness = 0.002
    for x in (-wide / 2, wide / 2):
        lathe([(0.0005, 0), (0.037, 0), (0.037, 0.004), (0.0005, 0.005)], s.brass, at @ Matrix.Translation((x, -out, 0)) @ Matrix.Rotation(math.radians(90), 4, "Y"), sides=24)
    group(tube([p(-wide / 2 + 0.02, -out, 0.012), p(wide / 2 - 0.02, -out, 0.012)], 0.009, light_stuff((1.0, 0.60, 0.26), 4, "tube"), sides=8, straight=True), "lamp")
    lamp(p(0, -out, -0.012), watts, warm(2600), None, "lamp", "AREA", p(0, -0.02, -1.0), (wide * 0.9, 0.03), spread=150)


def desk(r, s, x=0.08, y=1.33, wide=1.12, deep=0.64, z=0.70):
    """The writing table before you: walnut, a sheet of blue leather with a gold line let into it, two rests, a lamp, a letter, a cup of tea."""
    block((wide, deep, 0.042), s.wood, (x, y, z - 0.021), round_=0.012, rough=0.0008, step=0.02, worn=1.0)
    skin = plain("desk-leather", (0.014, 0.034, 0.072), 0.62, vary=0.2, bump=0.5, grain=260, worn=0.5, spots=0.2)
    block((wide - 0.18, deep - 0.16, 0.003), skin, (x, y, z + 0.0005), round_=0.001, rough=0.0002, step=0.03)
    for k, t in ((0.018, 0.0035), (0.030, 0.0014)):
        a, b = wide / 2 - 0.09 - k, deep / 2 - 0.08 - k
        moulding([(x - a, y - b, z + 0.0022), (x + a, y - b, z + 0.0022), (x + a, y + b, z + 0.0022), (x - a, y + b, z + 0.0022)], t, 0.0008, s.gold, (0, 0, 1), closed=True, round_=0.0002, rough=0)
    block((wide - 0.10, deep - 0.10, 0.11), s.wood, (x, y, z - 0.097), round_=0.006, rough=0.0008, step=0.04)
    for e in (-1, 1):
        fields(on(x + e * wide / 4, y - deep / 2 + 0.05), -wide / 4 + 0.05, wide / 4 - 0.05, z - 0.15, z - 0.045, 1, [1], s.wood, rim=0.02, heavy=0.012)
        lathe([(0.006, 0), (0.006, 0.012), (0.014, 0.016), (0.012, 0.024), (0.0005, 0.027)], s.brass, on(x + e * wide / 4, y - deep / 2 + 0.045, 0, z - 0.097) @ Matrix.Rotation(math.radians(90), 4, "X"), sides=20)
        for f in (-1, 1):
            lathe([(0.012, 0), (0.017, 0.02), (0.015, 0.10), (0.024, 0.40), (0.030, z - 0.24), (0.022, z - 0.22), (0.030, z - 0.19), (0.030, z - 0.15)], s.wood, (x + e * (wide / 2 - 0.10), y + f * (deep / 2 - 0.10), 0), sides=24)
    p = lambda dx, dy, h=0.0: (x + dx, y + dy, z + h)
    for dx, t in ((-0.212, 3), (0.205, -3)):
        book_rest(r, p(dx, -0.06), 0.385, s.deep, t, high=0.225, tall=0.232)
        rest_edge(p(dx, -0.06), 0.385, 0.232, t, s)
    lamp_ = model("table_lamp_old", p(0.47, 0.17), -14, size=0.40)
    lamp(lamp_.on(0.80), 3.2, warm(2500), 0.03, "lamp")
    cup(p(-0.455, 0.02), s, 25)
    paper(drawn("letter", papers.letter, seed=6, w=700, h=960, lines=19, tone=(226, 214, 184)), Vector(p(-0.02, -0.235, 0.004)), 0.15, 0.20, 78, lying=True)
    model("inkwell", p(-0.42, 0.20), 20, size=0.13)
    quill(p(0.36, -0.215, 0.006), 62, 0.26)
    model("pocket_watch", p(-0.36, -0.215, 0.012), 24, size=0.085, lean=-88)
    return z


def rest_edge(at, wide, tall, turn, s, lean=38.0):
    """A pale moulded edge round a book rest and a ledge with a brass line under the covers, so that it is seen to be a stand."""
    m, t = place(at, turn), math.radians(lean)
    up, out = Vector((0, math.sin(t), math.cos(t))), Vector((0, -math.cos(t), math.sin(t)))
    foot = Vector((0, -0.02, 0.022))
    pale = material("oak_veneer_01", size=0.9, across=True, tint=(1.0, 0.74, 0.46), value=0.85, coat=0.2, vary=0.05)
    h = wide / 2 + 0.004
    line = [foot + Vector((x, 0, 0)) + up * k + out * 0.002 for x, k in ((-h, 0.0), (-h, tall), (h, tall), (h, 0.0))]
    moulding([m @ q for q in line], 0.017, 0.022, pale, m.to_3x3() @ out, name="edge", round_=0.004)
    a = foot + out * 0.040 + Vector((0, 0, 0.002))
    timber(m @ (a - Vector((h + 0.012, 0, 0))), m @ (a + Vector((h + 0.012, 0, 0))), 0.016, 0.030, pale, round_=0.006, rough=0.0006, worn=1.0, name="ledge")
    q = a + Vector((0, -0.0085, 0.002))
    tube([m @ (q - Vector((h, 0, 0))), m @ (q + Vector((h, 0, 0)))], 0.0022, s.brass, sides=8, straight=True)


def cup(at, s, turn=0, tea=True):
    """A thin china cup on its saucer, with a blue line."""
    m = place(at, turn)
    lathe([(0.0005, 0.003), (0.034, 0), (0.040, 0.004), (0.074, 0.016), (0.076, 0.018), (0.070, 0.018), (0.036, 0.008), (0.0005, 0.008)], s.china, m, sides=56, smooth=50)
    u = m @ Matrix.Translation((0, 0, 0.008))
    lathe([(0.0005, 0), (0.022, 0), (0.023, 0.006), (0.032, 0.016), (0.041, 0.036), (0.045, 0.056), (0.0435, 0.057), (0.039, 0.036), (0.030, 0.018), (0.0005, 0.010)], s.china, u, sides=56, smooth=50)
    ring((0, 0), 0.0443, 0.004, 0.0022, s.blue, u @ Matrix.Translation((0, 0, 0.049)) @ Matrix.Rotation(math.radians(90), 4, "X"), round_=0.0008)
    tube([u @ Vector((0.041, 0, 0.047)), u @ Vector((0.062, 0, 0.049)), u @ Vector((0.064, 0, 0.030)), u @ Vector((0.036, 0, 0.018))], 0.0032, s.china, sides=10)
    if tea:
        disc(u @ Matrix.Translation((0, 0, 0.047)) @ Matrix.Rotation(math.radians(90), 4, "X"), 0.0412, plain("tea", (0.16, 0.045, 0.008), 0.05, coat=1.0))
        steam(u @ Vector((0, 0, 0.055)), 0.06, 0.16, 0.035)


def case(r, m, wide, base, boards, top, s, ranks=None, part=None, salt=0, deep=0.30):
    """A walnut case with old books on every board that is not for the owner's. m: matrix, its origin at the left end of its front."""
    at = m @ Matrix.Translation((0, 0, base))
    bookcase(r, at, wide, boards, deep, s.wood, back=s.deep, top=top, ranks=ranks or [None] * len(boards), part=part or [(0, 1)] * len(boards), thick=0.034)
    p = lambda x, z: at @ Vector((x, 0.012, z))
    for k, z in enumerate(boards):
        free = (boards[k + 1] if k + 1 < len(boards) else top - 0.02) - z - 0.045
        if free < 0.12:
            continue
        lo, hi = (part[k] if part else (0, 1)) if ranks and ranks[k] else (1, 1)
        for a, b, q in ((0, lo, 0), (hi if lo < 1 else 1, 1, 50)):
            if b - a > 0.1:
                tomes(p(0.03 + (wide - 0.06) * a, z), p(0.03 + (wide - 0.06) * b - 0.004, z), deep - 0.02, free, salt + k + q)
    for x in (0.0, wide):  # thin half columns on the ends
        tim(at, Vector((x, -0.008, 0.10)), Vector((x, -0.008, top - 0.05)), 0.052, 0.018, s.wood, round_=0.006)


# ------------------------------------------------------------------ the room


def build(r):
    r.look, r.air = (0, -1), "dust"
    s = Stuffs()
    room(r, s)
    seats(r, s)
    desk(r, s)
    r.how.update(exposure=1.95, bloom=0.03, white=(0.94, 1.0, 1.10), weights={"lamp": (0.93, 0.98, 1.06), "day": 1.15, "view": (0.48, 0.49, 0.52)})


def room(r, s):
    herringbone(-X, -1.7, X, Y1 + 0.2, s.floor)
    ceiling(s)
    high = H + 0.2
    # straight on: the window
    big = Hole("arch", 0.1 + C, 0.66, 1.52, 4.18, flat=1.0)
    w = wall([(-C - 0.1, Y1), (C + 0.1, Y1)], high, s.wood, None, 0, [big], step=0.03, uneven=0.001)
    reveal(w, big, 0.42, s.ivory, uneven=0.001)
    m, pane = arched_window(r, w, big, s)
    r.pane([m @ Vector((x, 0.30, z)) for x, z in ((-0.74, 4.7), (0.74, 4.7), (0.74, 0.70), (-0.74, 0.70))], "none")  # its drops are painted into the garden
    far = 20.0
    wide = 2 * far * math.tan(math.radians(VIEW[2] / 2))
    view_ = lambda lon, q=1.0: view_behind(ART / "beeches-rain.webp", Vector((0, 0, r.eye)) + way_of(lon, VIEW[1]) * far, wide * q, wide * q * VIEW_SHAPE[1] / VIEW_SHAPE[0], 1.0, turn=-lon, bright=1.0, group_="view")
    for ob in (view_(0),):
        ob.visible_diffuse = ob.visible_shadow = False
    day = (0.80, 0.90, 1.0)
    unlit(lamp(m @ Vector((0, 0.55, 2.75)), 260, day, None, "day", "AREA", m @ Vector((0.0, -3, 0.9)), (1.5, 3.9), spread=140), pane)
    # the slanting walls
    a, b = Vector((-XC, YC, 0)), Vector((-C, Y1, 0))
    long = (b - a).length
    left = wall([(-XC, YC), (-C, Y1)], high, s.wood, None, 0, [], step=0.06, uneven=0.001)
    boards = [0.12, 0.47, 0.82, 1.17, 1.52, 1.87, 2.22, 2.53]
    lm = left.at(0.10, 0, 0.335)
    ranks = [None, None, 4, 2, 1, 3, 5, None]  # not the lowest: the sofa stands before it
    case(r, lm, long - 0.20, 0, boards, 2.77, s, ranks, [(0, 1)] * 6 + [(0, 0.50), (0, 1)], salt=20)
    case(r, lm, long - 0.34, FLOOR2, [0.10, 0.44, 0.78, 1.12, 1.46, 1.78], 2.16, s, salt=60)
    fire_in = Hole("box", long / 2, 0.05, 1.02, 0.90)
    right = wall([(C, Y1), (XC, YC)], high, s.wood, None, 0, [fire_in], step=0.03, uneven=0.001)
    rm = right.at(long / 2)
    soot = stuff.brick(tint=(0.10, 0.085, 0.08), value=0.7, dirt=0.9)
    reveal(right, fire_in, 0.40, soot, uneven=0.004, dirt=0.6)
    sheet([rm @ Vector(q) for q in ((-0.6, 0.38, 0), (0.6, 0.38, 0), (0.6, 0.38, 1.1), (-0.6, 0.38, 1.1))], soot, "medieval_red_brick", 0.02, step=0.012, dirt=1.4)
    shelf_ = mantel(r, rm, s)
    fields(rm, -0.86, 0.86, 1.42, 2.76, 3, [1], s.wood)
    model("ornate_mirror_01", rm @ Vector((0, -0.035, shelf_ + 0.004)), -SLANT, size=1.24)
    for x in (-0.76, 0.70):
        lathe([(0.0005, 0), (0.048, 0), (0.050, 0.008), (0.030, 0.020), (0.012, 0.034), (0.018, 0.060), (0.010, 0.085), (0.012, 0.130), (0.024, 0.150), (0.026, 0.158), (0.013, 0.160), (0.0005, 0.150)], s.brass, rm @ Vector((x, -0.12, shelf_)), sides=36)
        candle(r, rm @ Vector((x, -0.12, shelf_ + 0.152)), 0.15, 0.0115)
    r.stand(rm @ Vector((-0.53, -0.13, shelf_)), -SLANT, 14, 0.23)
    case(r, right.at(0.24, 0, 0.335), long - 0.34, FLOOR2, [0.10, 0.44, 0.78, 1.12, 1.46, 1.78], 2.16, s, salt=80)
    for e in (-1, 1):
        gallery(s, e)
        # the short piece between the slanting wall and the side wall
        q = sorted((e * (XC - 0.02), e * (X + 0.1)))
        v = wall([(q[0], YC), (q[1], YC)], high, s.wood, None, 0, [], step=0.1, uneven=0.001)
        fields(v.at((q[1] - q[0]) / 2), -0.33, 0.33, 0.12, 2.74, 1, [1, 2.4], s.wood)
    # left: books from end to end, below and above
    wall([(-X, -1.7), (-X, YC + 0.1)], high, s.wood, None, 0, [], step=0.1, uneven=0.001)
    for y0 in (2.80, 0.75, -1.3):
        case(r, on(-X + 0.335, y0, 90), 2.02, 0, boards, 2.77, s, salt=int(100 + y0 * 40))
        case(r, on(-X + 0.335, y0, 90), 2.02, FLOOR2, [0.10, 0.44, 0.78, 1.12, 1.46, 1.78], 2.16, s, salt=int(300 + y0 * 40))
    # right: a case, a second window with a writing chair, a case
    low = Hole("box", 5.25 - 2.35, 0.62, 1.30, 2.02)
    v = wall([(X, YC + 0.1), (X, -1.7)], high, s.wood, None, 0, [low], step=0.04, uneven=0.001)
    reveal(v, low, 0.42, s.ivory, uneven=0.001)
    k, pane2 = arched_window(r, v, low, s)
    unlit(lamp(k @ Vector((0, 0.55, 1.7)), 90, day, None, "day", "AREA", k @ Vector((0.3, -3, 0.2)), (1.3, 2.0), spread=140), pane2)
    ob = view_(54, 1.9)
    ob.visible_diffuse = ob.visible_shadow = False
    case(r, on(X - 0.335, YC - 0.04, -90), 1.86, 0, boards, 2.77, s, salt=400)
    case(r, on(X - 0.335, 1.45, -90), 2.0, 0, boards, 2.77, s, salt=430)
    for y0 in (YC - 0.04, 3.0, 0.9):
        case(r, on(X - 0.335, y0, -90), 2.02, FLOOR2, [0.10, 0.44, 0.78, 1.12, 1.46, 1.78], 2.16, s, salt=int(500 + y0 * 40))
    # the ladder on its brass rail, before the owner's books
    rail_ = [lm @ Vector((x, -0.06, 2.60)) for x in (0.0, long - 0.2)]
    tube(rail_, 0.013, s.brass, sides=12, straight=True)
    ladder(lm @ Vector((1.38, -0.62, 0.0)), lm @ Vector((1.38, -0.075, 2.66)), 0.40, s.wood, rungs=9)
    # lights over the books and on the gallery
    for mm, x in ((lm, (long - 0.20) / 2), (right.at(0, 0, 0.0), long / 2)):
        picture_light(mm @ Matrix.Translation((x, 0.0 if mm is lm else -0.02, 2.66 if mm is lm else 2.62)), s, 7)
    for mm in (lm, right.at(0.24, 0, 0.335)):
        picture_light(mm @ Matrix.Translation(((long - 0.34) / 2, 0, FLOOR2 + 2.10)), s, 5, out=0.30)
    for y in (3.81, 1.76):  # on the long walls too
        picture_light(on(-X + 0.335, y, 90, 2.66), s, 6)
        picture_light(on(-X + 0.335, y, 90, FLOOR2 + 2.10), s, 4, out=0.30)
    picture_light(on(X - 0.335, 4.2, -90, 2.66), s, 6)
    picture_light(on(X - 0.335, 4.1, -90, FLOOR2 + 2.10), s, 4, out=0.30)
    # curtains of old gold on both sides of the big window
    pole = [m @ Vector((x, -0.16, 4.98)) for x in (-1.02, 1.02)]
    tube(pole, 0.020, s.brass, sides=14, straight=True)
    for e in (-1, 1):
        x = sorted((e * 0.70, e * 1.0))
        curtain(m @ Vector((x[0], -0.15, 4.95)), m @ Vector((x[1], -0.15, 4.95)), 4.90, s.ochre, folds=5, deep=0.05, gather=(0.62, 0.45, e * 0.9), thick=0.004)
        tube([m @ Vector((e * 0.80, -0.225, 1.93)), m @ Vector((e * 0.90, -0.24, 1.90)), m @ Vector((e * 1.0, -0.14, 1.98))], 0.013, s.gold, sides=8)
    # the seat in the window
    y = Y1 - 0.30
    block((1.62, 0.56, 0.44), s.wood, (0, y, 0.22), round_=0.008, rough=0.001, step=0.04)
    fields(on(0, y - 0.28), -0.78, 0.78, 0.06, 0.42, 3, [1], s.wood)
    block((1.58, 0.54, 0.12), s.blue, (0, y - 0.01, 0.50), round_=0.045, rough=0.006, step=0.02)
    for x, t, mat in ((-0.56, 14, s.ochre), (0.55, -12, s.cream)):
        cushion(on(x, y + 0.13, t, 0.76) @ Matrix.Rotation(math.radians(70), 4, "X"), 0.42, stuff_=mat, cord=s.gold)
    r.stand((-0.30, y - 0.02, 0.565), 0, 18, 0.24)


def seats(r, s):
    rug((-0.10, 3.55, 0), 2.7, 3.5, picture=drawn("carpet", garden_carpet), turn=2)
    sofa = model("sofa_02", (-1.50, 3.50, 0.012), 70, cover=(0.012, 0.026, 0.070), velvet_=0.8, rough=1.5)
    q = sofa.root.matrix_world
    for x, t, mat in ((-0.55, 10, s.ochre), (0.52, -9, s.cream)):
        cushion(q @ Matrix.Translation((x, 0.08, 0.60)) @ Matrix.Rotation(math.radians(66), 4, "X") @ Matrix.Rotation(math.radians(t), 4, "Z"), 0.42, stuff_=mat, cord=s.gold)
    for at, t in (((0.24, 4.78, 0.012), 34), ((2.12, 2.75, 0.012), -62)):  # one before the window, turned to the fire; one by the second window
        model("ArmChair_01", at, t, cover=(0.46, 0.25, 0.06), light=0.22, velvet_=0.5)
    open_book(q @ Vector((-0.05, -0.12, 0.425)), 40, cloth=(0.10, 0.03, 0.02))
    model("globe_floor", (-0.80, 5.22, 0), 20, size=1.05)
    stool = model("Ottoman_01", (-0.28, 3.28, 0.014), 8, size=0.74, cover=(0.17, 0.065, 0.026))
    model("cat_sleeping", stool.on(0.985, -0.10), 24, size=0.44, value=0.66)
    table_ = model("round_wooden_table_01", (1.05, 4.02, 0.012), 15, size=0.74)
    top = table_.size[2]
    model("chess_set", table_.on(1.0, -0.03, 0.04), 32, size=0.38)
    r.stand((1.21, 3.92, top + 0.012), -14, 14, 0.22)
    for x, y, t in ((1.50, 2.12, -34), (-2.18, 1.98, 46)):  # a small table by each of the outer seats
        small = model("WoodenTable_02", (x, y, 0.0), t, size=0.55)
        r.stand(small.on(1.0, -0.02), t, 14, 0.24)
    pillar = model("side_table_tall_01", (2.66, 3.16, 0), 20, size=0.95)
    model("marble_bust_01", pillar.on(1.0), -34, size=0.50)
    lamp((0, -0.9, 3.4), 40, warm(3600), 0.6, "fill", "SPOT", (0, 3.4, 0.8), spread=120)
    light = model("Chandelier_01", (0.0, 3.55, 3.62), 12, size=1.02)
    chain((0, 3.55, 3.6 + light.size[2]), (0, 3.55, H), s.brass, link=0.05, wire=0.004)
    for k in range(6):
        a = 2 * math.pi * k / 6 + 0.2
        lamp((0.34 * math.cos(a), 3.55 + 0.34 * math.sin(a), 3.62 + light.size[2] * 0.42), 3.2, warm(2500), 0.04, "lamp")


if __name__ == "__main__" and sys.argv[1:2] == ["view"]:
    paint_view(int(sys.argv[2]) if len(sys.argv) > 2 else 40)
