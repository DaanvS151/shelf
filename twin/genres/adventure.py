"""Adventure: the great cabin in the stern of a sailing ship, late in the afternoon, with land in sight.

A row of tall windows curves round the stern, and behind them lies the sea with the sun on it. A cream ceiling between oak beams, sea green panels,
a window seat with cushions, a lantern that swings with the ship, and before you the table with the chart, on which the course has been drawn already."""

import os

import cv2

import papers
from house import *  # noqa: F403
from kit import *  # noqa: F403

L = os.environ.get("LAYOUT", "b")
SUN = (-3.0, 8.5)  # where the sun stands outside: lon, lat
SEA_LON, SEA_LAT = (-80, 80), (-24, 30)  # what the picture of the sea covers


def on(x, y, deg=0, z=0):
    return Matrix.Translation((x, y, z)) @ Matrix.Rotation(math.radians(deg), 4, "Z")


def way_of(lon, lat):
    a, b = math.radians(lon), math.radians(lat)
    return Vector((math.sin(a) * math.cos(b), math.cos(a) * math.cos(b), math.sin(b)))


def drawn(name, how, *a, **k):
    """A picture made once."""
    path = library.GR / "tmp" / "drawn" / f"adventure-{name}.png"
    if not path.exists():
        path.parent.mkdir(parents=True, exist_ok=True)
        how(path, *a, **k)
    return path


def keep(path, a):
    cv2.imwrite(str(path), (np.clip(a[..., ::-1], 0, 1) ** (1 / 2.2) * 255).round().astype(np.uint8))


def spots(r, h, w, n):
    """Soft noise, n spots across, mean 0."""
    g = r.normal(0, 1, (max(2, round(n * h / w)) + 3, n + 3)).astype(np.float32)
    return cv2.resize(g, (w, h), interpolation=cv2.INTER_CUBIC)


def cloudy(r, h, w, n, octaves=5):
    return sum(spots(r, h, w, n * 2**k) * 0.55**k for k in range(octaves)) / 1.6


# ------------------------------------------------------------------ the sea outside: painted once with the same renderer, then a picture


def hazy(m, far=1500.0, haze=(0.98, 0.70, 0.50)):
    """The air between: the farther, the more of the colour of the sky low down."""
    n = Nodes(m.node_tree)
    end = m.node_tree.nodes["Material Output"]
    was = end.inputs[0].links[0].from_socket
    much = n.maths("SUBTRACT", 1.0, n.maths("EXPONENT", n.maths("DIVIDE", n.add("CameraData").outputs["View Distance"], -far)))
    n.put(end.inputs[0], n.add("MixShader", {0: much, 1: was, 2: n.add("Emission", {"Color": haze, "Strength": 1.0})}))
    return m


def sea(high=6.5):
    """Everything outside: the sky, long waves with the sun in them, our own wake, an island with a peak and another ship that follows us."""
    ran = np.random.default_rng(9)
    outside("kloppenheim_06_puresky", 1.0, turn=TURN, wide="2k")
    s = lamp((0, 0, 50), 5.0, (1.0, 0.62, 0.27), 0, "window", "SUN", Vector((0, 0, 50)) - way_of(SUN[0], SUN[1]))
    s.data.angle = math.radians(1.0)
    # the water: a fan of points from the eye, moved by some hundred waves
    a, d = np.radians(np.linspace(-84, 84, 1500)), np.geomspace(9, 9000, 1100)
    A, D = np.meshgrid(a, d)
    x, y = np.sin(A) * D, np.cos(A) * D
    z = np.zeros_like(x)
    for k in range(90):
        long = 1.1 * 1.042 ** k * ran.uniform(0.9, 1.1)
        t = math.radians(ran.normal(205, 34))
        cell = np.maximum(D * 0.0063, D * math.radians(168 / 1500))
        fade = np.clip((long / cell - 2.5) / 4, 0, 1)
        z += np.sin((x * math.cos(t) + y * math.sin(t)) * 2 * math.pi / long + ran.uniform(0, 6.3)) * long * 0.0046 * fade
    z = z + 0.10 * np.abs(z)  # sharper crests
    wake = np.abs(x + 0.5 * np.sin(y / 23)) / (2.2 + y * 0.055)
    z *= 1 - 0.55 * np.exp(-(wake**2)) * np.exp(-y / 220)
    p = np.stack([x, y, z - high], -1).reshape(-1, 3)
    m, n, shader = blank("water")
    where = n.add("TexCoord").outputs["Object"]
    dist = n.add("CameraData").outputs["View Distance"]
    small = n.maths("ADD", n.noise(n.add("Mapping", {"Vector": where, "Scale": (1.0, 1.7, 1.0)}), 1.3, 5, 0.62), n.maths("MULTIPLY", n.noise(where, 0.16, 4), 1.2))
    shader.inputs["Base Color"].default_value = (0.008, 0.095, 0.085, 1)
    shader.inputs["IOR"].default_value = 1.33
    n.put(shader.inputs["Roughness"], n.between(dist, 20, 900, 0.06, 0.20, soft=False))
    n.put(shader.inputs["Normal"], n.add("Bump", {"Strength": 1.0, "Distance": n.between(dist, 15, 1500, 0.22, 1.5, soft=False), "Height": small}))
    foam = n.add("Attribute", attribute_name="foam").outputs["Fac"]
    lace = n.noise(n.add("Mapping", {"Vector": where, "Scale": (1.0, 0.45, 1.0)}), 1.1, 8, 0.72)
    there = n.between(n.maths("ADD", foam, n.maths("MULTIPLY", n.maths("SUBTRACT", lace, 0.5), 1.9)), 0.52, 0.74)
    white = n.add("BsdfDiffuse", {"Color": (0.80, 0.84, 0.82)})
    n.put(m.node_tree.nodes["Material Output"].inputs[0], n.add("MixShader", {0: n.maths("MULTIPLY", there, 0.85), 1: shader, 2: white}))
    hazy(m, 5200)
    edge = np.exp(-(((wake - 1.0) / 0.22) ** 2)) * 0.62 + np.exp(-((wake / 0.75) ** 2)) * 0.50
    caps = np.clip((z / (np.std(z[:700]) + 1e-6) - 2.3) * 0.5, 0, 0.45) * (D < 900)
    new("sea", p, grid_faces(len(d), len(a)), m, marks={"foam": (edge * np.exp(-y / 330) * (y > 0) + caps).ravel()})
    # the island: a peak, a long back, and lower land before it
    rock, n, shader = blank("island")
    where = n.add("TexCoord").outputs["Object"]
    steep = n.add("SeparateXYZ", {0: n.add("NewGeometry").outputs["Normal"]}).outputs[2]
    wood_ = n.mixed(n.noise(where, 0.02, 6), (0.020, 0.050, 0.016), (0.075, 0.105, 0.030))
    n.put(shader.inputs["Base Color"], n.mixed(n.between(steep, 0.50, 0.72), (0.20, 0.13, 0.085), wood_))
    shader.inputs["Roughness"].default_value = 0.95
    hazy(rock, 5600)
    for mid, far, wide, tall, salt, top in ((-21, 3300, 2100, 330, 2, 0.18), (-52, 4600, 2600, 210, 8, -0.35), (47, 5200, 3900, 300, 5, 0.42)):
        u, v = np.meshgrid(np.linspace(-1, 1, 420), np.linspace(-1, 1, 200))
        q = np.stack([u.ravel() * 2.3, v.ravel() * 1.4, u.ravel() * 0], 1)
        body = np.clip(1 - (u**2 + v**2), 0, 1).ravel() ** 0.8
        ridge = 1 - np.abs(noise3(q, 1.7, salt, 6))
        peak = np.exp(-((u.ravel() - top) ** 2 / 0.025 + v.ravel() ** 2 / 0.12))
        h = tall * (body * (0.10 + 0.42 * ridge**3) + 0.62 * peak * (0.6 + 0.4 * ridge)) - 14
        o = way_of(mid, 0) * far
        new("island", np.stack([u.ravel() * wide / 2, v.ravel() * wide * 0.28, h], 1), grid_faces(200, 420), rock, at=Matrix.Translation((o.x, o.y, -high)) @ Matrix.Rotation(math.radians(-mid), 4, "Z"))
    o = way_of(-12.0, 0) * 430
    ship = model("dutch_ship_large_01", (o.x, o.y, -high - 1.4), 52, size=36, value=1.25)
    for part in ship.parts:
        for m_ in part.data.materials:
            hazy(m_, 2600)
    gull = plain("gull", (0.70, 0.70, 0.68), 0.8)
    for lon, lat, far, size, bank in ((6.5, 8.5, 46, 1.25, 20), (9.8, 11.0, 70, 1.25, -15), (-13.5, 9.0, 58, 1.25, 28), (-3.0, 13.2, 95, 1.25, 8), (24, 7.0, 60, 1.25, -20), (-28, 11, 66, 1.25, 14)):
        t = np.linspace(-1, 1, 25)
        w = np.stack([t * size / 2, -0.10 * np.abs(t) ** 1.5, 0.20 * np.sin(np.abs(t) * 2.4) * size / 2], 1)
        chord = 0.15 * (1 - np.abs(t) ** 2.2) + 0.015
        v = np.vstack([w + np.stack([t * 0, chord / 2, t * 0], 1), w - np.stack([t * 0, chord / 2, t * 0], 1)])
        at = Matrix.Translation(way_of(lon, lat) * far) @ Matrix.Rotation(math.radians(bank * 3), 4, "Z") @ Matrix.Rotation(math.radians(bank), 4, "Y") @ Matrix.Rotation(math.radians(-24), 4, "X")
        new("gull", v, grid_faces(2, 25), gull, at=at)
        lathe([(0.0005, -0.24), (0.035, -0.16), (0.055, 0), (0.035, 0.15), (0.0005, 0.26)], gull, at @ Matrix.Rotation(math.radians(90), 4, "X"), sides=10)
    for ob in bpy.data.objects:
        if ob.type == "MESH":
            ob.lightgroup = "window"


TURN = -131.0  # degrees: brings the sun of the photographed sky to where our sun is; found by looking


def paint_sea(wide=3520, samples=48):
    """python -c "import adventure; adventure.paint_sea()" makes art/golden-sea.webp"""
    import develop
    import make

    bpy.ops.wm.read_factory_settings(use_empty=True)
    stuff.forget()
    kit_ = __import__("kit")
    kit_._loaded.clear()
    r = Room("adventure")
    r.eye = 0.0
    sea()
    os.nice(10)
    make.prepare(samples, wide, round(wide * (SEA_LAT[1] - SEA_LAT[0]) / (SEA_LON[1] - SEA_LON[0])))
    cam = make.eye(r)
    d = cam.data
    d.longitude_min, d.longitude_max, d.latitude_min, d.latitude_max = (math.radians(v) for v in (*SEA_LON, *SEA_LAT))
    d.clip_end = 20000
    part = library.GR / "tmp" / "adv-sea"
    part.mkdir(parents=True, exist_ok=True)
    make.shoot(part / "raw.exr", "sea")
    light = sum(develop.kept(part, "raw").values())
    np.save(part / "light.npy", light.astype(np.float16))
    grade_sea(light)


def grade_sea(light):
    """The hour before the sun goes: gold where it is bright, green in the water, and nothing burnt out to white paper."""
    print("sea", np.percentile(light, (5, 50, 95, 99.5)))
    w = np.array([0.2126, 0.7152, 0.0722], np.float32)
    lum = (light @ w)[..., None]
    light = np.clip(lum + (light - lum) * 1.35, 0.002, None)
    bright = np.clip((lum - 0.8) / 2.0, 0, 1)
    light = light * (1 - bright + bright * np.array([1.10, 0.80, 0.42], np.float32))
    light = light / (1 + lum / 4.5) * (np.clip(lum, 0.02, 1.0) ** 0.18)
    seen = np.clip(light / 2.0, 0, 1) ** (1 / 2.2)
    cv2.imwrite(str(ART / "golden-sea.webp"), (seen[..., ::-1] * 255).round().astype(np.uint8), [cv2.IMWRITE_WEBP_QUALITY, 92])


# ------------------------------------------------------------------ what this room is made of

GREEN, CREAM = (0.058, 0.142, 0.118), (0.66, 0.58, 0.44)


def ticking(path, size=512):
    """Cloth for the chairs: cream with stripes of sea green, one broad and two narrow; repeats (one picture is 0.16 m)."""
    r = np.random.default_rng(3)
    x = np.arange(size) / size
    a = np.ones((size, size, 3), np.float32) * np.array((0.52, 0.455, 0.335), np.float32)
    line = (np.abs(x - 0.5) < 0.12) | (np.abs(x - 0.30) < 0.018) | (np.abs(x - 0.70) < 0.018)
    a[:, line] = (0.165, 0.245, 0.215)
    weave = 1 + 0.10 * np.sin(np.arange(size) * math.pi / 2)[:, None] * np.sin(np.arange(size) * math.pi / 2)[None] + 0.05 * r.normal(0, 1, (size, size))
    keep(path, cv2.GaussianBlur(a, (0, 0), 1.2) * weave[..., None])


def compass_rug(path, w=1000, h=1400):
    """The carpet of the cabin: sea green with a cream border like a rope, and a great compass rose in the middle."""
    r = np.random.default_rng(6)
    c = lambda *v: np.array(v, np.float32)
    sea_, deep, cream, gold, red = c(0.050, 0.125, 0.105), c(0.024, 0.062, 0.064), c(0.42, 0.35, 0.23), c(0.42, 0.235, 0.050), c(0.33, 0.058, 0.028)
    a = np.ones((h, w, 3), np.float32) * sea_
    y, x = np.mgrid[0:h, 0:w].astype(np.float32)
    edge = np.minimum(np.minimum(x, w - 1 - x), np.minimum(y, h - 1 - y))
    along = np.where(np.minimum(x, w - 1 - x) < np.minimum(y, h - 1 - y), y, x)
    a[edge < 118] = deep
    a[(edge > 30) & (edge < 40)] = gold
    a[(edge > 108) & (edge < 118)] = gold
    twist = np.sin((along + (edge - 74) * 1.3) * 2 * math.pi / 62)
    a[(np.abs(edge - 74) < 17) & (twist > -0.55)] = cream
    # waves in the ground
    wave = np.sin((y + 9 * np.sin(x * 2 * math.pi / 125)) * 2 * math.pi / 58)
    a[(edge > 118) & (wave > 0.86)] = c(0.075, 0.205, 0.170)
    u, v = x - w / 2, y - h / 2
    d, t = np.hypot(u, v), np.degrees(np.arctan2(v, u))
    a[d < 330] = deep
    a[np.abs(d - 330) < 7] = cream
    a[np.abs(d - 292) < 3] = gold
    a[(np.abs(d - 311) < 13) & ((t % 11.25) < 5.6)] = cream
    for turn, long, colour, dark in ((22.5, 175, gold, gold * 0.45), (67.5, 175, gold, gold * 0.45), (45, 225, sea_ * 1.6, sea_ * 0.7), (0, 285, cream, red)):
        for k in range(4):
            q = np.radians(turn + 90 * k)
            f, s = u * np.cos(q) + v * np.sin(q), -u * np.sin(q) + v * np.cos(q)
            half = np.where(f < long * 0.17, f * 1.0, (long - f) * 0.205)
            on_ = (f > 0) & (np.abs(s) < half)
            a[on_ & (s >= 0)] = colour
            a[on_ & (s < 0)] = dark
    a[d < 24] = gold
    knots = cv2.resize(r.normal(0, 1, (h // 4, w // 4)).astype(np.float32), (w, h), interpolation=cv2.INTER_NEAREST)
    a *= (1 + 0.10 * knots + 0.10 * cloudy(r, h, w, 4))[..., None]
    keep(path, a)


def chart(path, w=1500, h=1000):
    """The chart: an archipelago with depths, a rose with its lines, our course in red from island to island, and a cross."""
    from PIL import Image, ImageDraw, ImageFont

    r = np.random.default_rng(44)
    f = lambda s, kind="Italic": ImageFont.truetype(f"/usr/share/fonts/truetype/liberation/LiberationSerif-{kind}.ttf", s)
    y, x = np.mgrid[0:h, 0:w].astype(np.float32)
    land = -1.1 + cloudy(r, h, w, 9, 6) * 0.42
    isles = ((250, 260, 150, 95, "Saint Orla"), (640, 700, 120, 80, "The Sisters"), (1160, 330, 190, 130, "Isle of Bells"), (980, 780, 80, 60, "Gull Rock"), (430, 560, 60, 45, "Pip"), (1330, 800, 120, 100, "Cape Marrow"), (720, 210, 75, 50, "Little Ann"))
    for a, b, p, q, _ in isles:
        land = np.maximum(land, 1.0 - np.hypot((x - a) / p, (y - b) / q) + cloudy(np.random.default_rng(int(a)), h, w, 14, 5) * 0.30)
    out = np.ones((h, w, 3), np.float32) * c_((226, 205, 160)) + cloudy(r, h, w, 6)[..., None] * 9
    shoal = np.clip((land + 0.55) * 3, 0, 1)[..., None]
    out = out * (1 - 0.42 * shoal) + c_((120, 172, 160)) * 0.42 * shoal
    isle = np.clip(land * 60, 0, 1)[..., None]
    out = out * (1 - isle) + (c_((212, 184, 118)) - np.clip(land, 0, 1)[..., None] * c_((60, 34, 40))) * isle
    grad = np.hypot(*np.gradient(land)) + 1e-5
    for lev, much in ((0.0, 1.0), (-0.12, 0.45), (-0.26, 0.3), (0.3, 0.35), (0.55, 0.35)):
        out -= (np.clip(1.5 - np.abs(land - lev) / grad, 0, 1) * much)[..., None] * c_((130, 120, 105))
    im = Image.fromarray(np.clip(out, 0, 255).astype(np.uint8))
    d = ImageDraw.Draw(im, "RGBA")
    ink = (66, 48, 36, 255)
    cx, cy = 860, 500
    for k in range(32):
        t = math.radians(k * 11.25)
        d.line([(cx + 78 * math.cos(t), cy + 78 * math.sin(t)), (cx + 1500 * math.cos(t), cy + 1500 * math.sin(t))], fill=(120, 60, 40, 95) if k % 4 == 0 else (90, 80, 60, 62), width=2)
    for k in range(16):
        t, big = math.radians(k * 22.5 - 90), 76 if k % 4 == 0 else 56 if k % 2 == 0 else 38
        for e, col in ((-1, (150, 40, 26, 255) if k % 4 == 0 else (30, 92, 84, 255)), (1, (240, 222, 178, 255))):
            d.polygon([(cx, cy), (cx + big * math.cos(t), cy + big * math.sin(t)), (cx + 15 * math.cos(t + e * 0.45), cy + 15 * math.sin(t + e * 0.45))], fill=col, outline=ink)
    d.ellipse([cx - 80, cy - 80, cx + 80, cy + 80], outline=ink, width=3)
    for _ in range(170):  # the depths
        a, b = r.integers(60, w - 60), r.integers(60, h - 60)
        if -0.9 < land[b, a] < -0.10:
            d.text((a, b), str(int(3 - land[b, a] * 34)), fill=(80, 66, 52, 210), font=f(19, "Regular"), anchor="mm")
    for a, b, p, q, name in isles:
        d.text((a, b + q + 28), name, fill=ink, font=f(37), anchor="mm")
    way = curve(np.array([(120, 860), (330, 700), (520, 440), (760, 330), (1000, 560), (1120, 640), (1290, 655)], float), 120)
    for k in range(0, 116, 4):
        d.line([tuple(way[k]), tuple(way[k + 2])], fill=(186, 34, 22, 255), width=8)
    for k in (28, 58, 86):
        a, b = way[k]
        d.ellipse([a - 10, b - 10, a + 10, b + 10], outline=(186, 34, 22, 255), width=5)
    for e in (-1, 1):
        d.line([(1318 - 26, 690 - 26 * e), (1318 + 26, 690 + 26 * e)], fill=(186, 34, 22, 255), width=11)
    for e, t in ((16, 5), (30, 2), (52, 2)):
        d.rectangle([e, e, w - e, h - e], outline=ink, width=t)
    for k in range(0, w - 104, 48):
        if (k // 48) % 2:
            for b in (31, h - 51):
                d.rectangle([52 + k, b, 100 + k, b + 20], fill=ink)
    im.save(path)


def c_(v):
    return np.array(v, np.float32)


def cloth(path, size, rough=0.95):
    """A woven picture that repeats; ``size``: metres of one picture."""
    m, n, shader = blank("cloth")
    where = n.add("UVMap", uv_map="uv").outputs[0]
    t = n.add("TexImage", {"Vector": n.add("Mapping", {"Vector": where, "Scale": (1 / size,) * 3})})
    t.image = image(path, True)
    n.put(shader.inputs["Base Color"], t.outputs[0])
    shader.inputs["Roughness"].default_value, shader.inputs["Sheen Weight"].default_value = rough, 0.25
    n.put(shader.inputs["Normal"], n.add("Bump", {"Strength": 0.5, "Distance": 0.0012, "Height": n.noise(where, 420, 2)}))
    return m


def faded(colour):
    """Cloth that has had years of sun and salt: paler in patches and along what sticks out, thin where it is rubbed."""
    m, n, shader = blank("faded cloth")
    where = n.add("TexCoord").outputs["Object"]
    pale = tuple(0.68 * v + 0.32 * w for v, w in zip(colour, (0.40, 0.33, 0.21), strict=True))
    much = n.between(n.noise(where, 2.2, 7, 0.70), 0.42, 0.90)
    much = n.maths("ADD", much, n.between(n.add("NewGeometry").outputs["Pointiness"], 0.50, 0.56, 0.0, 0.5), clamp=True)
    threads = n.noise(where, 420, 2)
    n.put(shader.inputs["Base Color"], n.mixed(1.0, n.mixed(much, colour, pale), n.add("CombineColor", {k: n.between(threads, 0.3, 0.7, 0.86, 1.10) for k in range(3)}), "MULTIPLY"))
    shader.inputs["Roughness"].default_value, shader.inputs["Sheen Weight"].default_value = 0.95, 0.12
    n.put(shader.inputs["Normal"], n.add("Bump", {"Strength": 0.5, "Distance": 0.0014, "Height": n.maths("ADD", threads, n.maths("MULTIPLY", n.noise(where, 26, 4), 1.6))}))
    return m


class Stuffs:
    def __init__(self):
        warm_ = {"tint": (1.10, 1.04, 0.82), "coat": 0.22, "worn": 0.6, "dirt": 0.5}
        honey = {"tint": (1.06, 0.80, 0.50), "value": 0.80, "coat": 0.22, "worn": 0.7, "dirt": 0.7, "vary": 0.18}
        self.oak = material("oak_veneer_01", size=1.2, across=True, **honey)  # grain along
        self.oak_up = material("oak_veneer_01", size=1.2, across=False, **honey)
        self.dark = material("wood_table_worn", size=1.3, across=True, value=0.72, **{**warm_, "tint": (1.10, 0.96, 0.74)})
        self.beam = material("rough_wood", size=1.4, across=True, tint=(1.10, 0.86, 0.60), value=1.15, worn=0.35)
        self.floor = material("wood_table_worn", size=1.6, across=True, value=1.55, **{**warm_, "coat": 0.35})
        self.green = painted_wood(GREEN, 0.42)
        self.light_green = painted_wood((0.095, 0.205, 0.170), 0.42)
        self.cream = painted_wood(CREAM, 0.5)
        self.seam = plain("seam", (0.10, 0.075, 0.05), 0.9)
        self.white = painted_wood((0.74, 0.69, 0.58), 0.45)
        self.brass, self.old_brass = metal("brass", 0.75, 0.25), metal("brass", 0.5, 0.55)
        self.gold, self.iron = metal("gold", 0.55, 0.35), metal("iron")
        self.rope = plain("hemp", (0.33, 0.225, 0.105), 0.95, vary=0.2, bump=0.6, grain=300)
        self.stripe = cloth(drawn("ticking", ticking), 0.16)
        self.teal, self.madder, self.ochre = faded((0.070, 0.135, 0.112)), faded((0.235, 0.088, 0.050)), faded((0.360, 0.215, 0.070))


# ------------------------------------------------------------------ the ship

if L == "a":
    STERN = dict(mid=(0.0, 0.75), far=5.25, pitch=10.2, bays=(-2, -1, 0, 1, 2))
else:
    STERN = dict(mid=(-0.55, 0.75), far=5.25, pitch=10.2, bays=(-2, -1, 0, 1, 2, 3))
SILL, HEAD, TOP, RAKE = 0.80, 2.66, 3.62, 8.0
EDGE = 3.45  # half the width where you stand


def up(x):
    """How high the deck over you is: it is rounded, as every deck."""
    return 3.42 - 0.030 * x * x


def bay(k):
    q = math.radians(k * STERN["pitch"])
    (a, b), d = STERN["mid"], STERN["far"]
    return on(a + d * math.sin(q), b + d * math.cos(q), -math.degrees(q)) @ Matrix.Rotation(math.radians(-RAKE), 4, "X")


def stern(r, s):
    wide = 2 * STERN["far"] * math.tan(math.radians(STERN["pitch"] / 2))
    bays = STERN["bays"]
    clear = glass(tint=(0.97, 1.0, 0.985), wavy=0.5, dirty=0.10)
    for k in bays:
        m = bay(k)
        p = lambda x, y, z: m @ Vector((x, y, z))
        face = m.to_3x3() @ Vector((0, -1, 0))
        half = wide / 2 - 0.055
        bar = lambda a, b, w, d, mat, y=0.0, **how: moulding([p(a[0], y, a[1]), p(b[0], y, b[1])], w, d, mat, face, **how)
        # under the window and over it
        block((wide + 0.06, 0.05, SILL), s.green, m @ Matrix.Translation((0, 0.03, SILL / 2)), round_=0.004, rough=0.001, step=0.08, name="under")
        block((wide + 0.16, 0.05, TOP - HEAD), s.green, m @ Matrix.Translation((0, 0.03, (TOP + HEAD) / 2)), round_=0.004, rough=0.001, step=0.08, name="over")
        for a, b in (((-half + 0.10, HEAD + 0.16), (half - 0.10, HEAD + 0.16)), ((half - 0.10, HEAD + 0.16), (half - 0.10, HEAD + 0.50)), ((half - 0.10, HEAD + 0.50), (-half + 0.10, HEAD + 0.50)), ((-half + 0.10, HEAD + 0.50), (-half + 0.10, HEAD + 0.16))):
            bar(a, b, 0.016, 0.014, s.gold, -0.002, name="gilt")
        # frame and bars
        low, high, spring = SILL + 0.05, HEAD - 0.04, HEAD - 0.26
        for x in (-half, half):
            bar((x, SILL), (x, HEAD), 0.075, 0.075, s.white, -0.005, name="frame")
        bar((-half, SILL + 0.02), (half, SILL + 0.02), 0.075, 0.09, s.white, -0.01, name="frame")
        t = np.linspace(-1, 1, 25)
        arch = np.stack([t * half, spring + (high - spring) * np.sqrt(np.clip(1 - (t * 0.92) ** 2, 0, 1))], 1)
        moulding([p(x, -0.005, z) for x, z in arch], 0.06, 0.075, s.white, face, name="arch")
        v = [p(x, 0.012, z) for x, z in arch] + [p(x, 0.012, HEAD + 0.02) for x, _ in arch]
        new("spandrel", v, grid_faces(2, 25), s.white)
        cols, rows = 4, 6
        for i in range(1, cols):
            x = -half + 2 * half * i / cols
            bar((x, low), (x, np.interp(x, arch[:, 0], arch[:, 1])), 0.026 if i == 2 else 0.017, 0.040, s.white, 0.004, round_=0.004, name="bar")
        for i in range(1, rows):
            z = low + (spring + 0.02 - low) * i / (rows - 1)
            bar((-half, z), (half, z), 0.017, 0.036, s.white, 0.004, round_=0.004, name="bar")
        ob = air(card([p(-half, 0.012, low), p(half, 0.012, low), p(half, 0.012, high), p(-half, 0.012, high)], clear, "pane"))
        ob.visible_shadow = False
    for k in [bays[0] - 0.5, *[b + 0.5 for b in bays]]:  # carved posts between them, with gold on them
        m = bay(k)
        face = m.to_3x3() @ Vector((0, -1, 0))
        p = lambda x, y, z: m @ Vector((x, y, z))
        moulding([p(0, -0.02, 0), p(0, -0.02, TOP)], 0.125, 0.13, s.oak_up, face, name="post")
        lathe([(0.0005, 0), (0.052, 0), (0.056, 0.03), (0.040, 0.06), (0.036, 0.10), (0.042, 0.85), (0.034, 1.42), (0.050, 1.45), (0.050, 1.48), (0.040, 1.50), (0.062, 1.60), (0.070, 1.62), (0.070, 1.66), (0.0005, 1.66)], s.oak_up, m @ Matrix.Translation((0, -0.085, SILL + 0.10)), sides=24, name="column")
        for z in (SILL + 0.12, SILL + 1.565):
            lathe([(0.050, 0), (0.060, 0.008), (0.060, 0.016), (0.050, 0.024)], s.gold, m @ Matrix.Translation((0, -0.085, z)), sides=24, name="gilt")
        block((0.15, 0.17, 0.12), s.oak, m @ Matrix.Translation((0, -0.055, HEAD - 0.03)), round_=0.012, rough=0.001, name="cap")
        block((0.17, 0.19, 0.02), s.gold, m @ Matrix.Translation((0, -0.055, HEAD + 0.035)), round_=0.006, rough=0.0005, name="cap")
    line = [bay(k) @ Vector((0, -0.05, HEAD + 0.07)) for k in np.linspace(bays[0] - 0.5, bays[-1] + 0.5, 40)]
    moulding(line, 0.07, 0.10, s.oak, (0, 0, 1), name="cornice")
    line = [bay(k) @ Vector((0, -0.05, SILL + 0.0)) for k in np.linspace(bays[0] - 0.5, bays[-1] + 0.5, 40)]
    moulding(line, 0.20, 0.035, s.oak, (0, 0, 1), name="sill")


def seat(r, s, k0, k1):
    """The seat under the windows, round with the stern: lockers with doors, a long cushion, and cushions to lean on."""
    deep, high = 0.62, 0.40
    at = lambda k, y, z: bay(k) @ Matrix.Rotation(math.radians(RAKE), 4, "X") @ Vector((0, y, z))
    ks = np.linspace(k0, k1, 60)
    rows = [np.array([at(k, y, z) for k in ks]) for y, z in ((-deep, 0.0), (-deep, high), (-deep - 0.02, high), (-deep - 0.02, high + 0.035), (0.02, high + 0.035))]
    v, uv = np.vstack(rows), []
    far = np.append(0, np.cumsum(np.linalg.norm(np.diff(rows[0], axis=0), axis=1)))
    for j, up_ in enumerate((0, high, high + 0.02, high + 0.055, high + 0.70)):
        uv.append(np.stack([far, np.full(60, up_)], 1))
    f = grid_faces(5, 60)
    new("locker", v, f, [s.light_green, s.oak], np.vstack(uv)[f.ravel()], smooth=False, slots=np.repeat([0, 1, 1, 1], 59))
    n = max(2, round((k1 - k0) * 1.8))
    for q in range(n):  # doors
        k = k0 + (q + 0.5) * (k1 - k0) / n
        m = bay(k) @ Matrix.Rotation(math.radians(RAKE), 4, "X") @ Matrix.Translation((0, -deep - 0.006, high / 2))
        w = (k1 - k0) / n * STERN["pitch"] * math.pi / 180 * (STERN["far"] - deep) / 2 - 0.035
        for a, b in (((-w, -0.15), (w, -0.15)), ((w, -0.15), (w, 0.15)), ((w, 0.15), (-w, 0.15)), ((-w, 0.15), (-w, -0.15))):
            moulding([m @ Vector((a[0], 0, a[1])), m @ Vector((b[0], 0, b[1]))], 0.030, 0.022, s.light_green, m.to_3x3() @ Vector((0, -1, 0)), name="door")
        ring((0, 0), 0.016, 0.006, 0.008, s.brass, m @ Matrix.Translation((0, -0.014, 0)), sides=20, round_=0.002)
    # the long cushion: its section drawn along the bow, with a seam and a dent here and there
    t = np.linspace(0, 2 * math.pi, 40, endpoint=False)
    sec = np.stack([np.sign(np.cos(t)) * np.abs(np.cos(t)) ** 0.35 * (deep / 2 - 0.02), np.sign(np.sin(t)) * np.abs(np.sin(t)) ** 0.45 * 0.062], 1)
    ks = np.linspace(k0 + 0.02, k1 - 0.02, 160)
    v, uv = [], []
    long = far[-1]
    girth = np.append(0, np.cumsum(np.linalg.norm(np.diff(sec, axis=0), axis=1)))
    for i, k in enumerate(ks):
        cut = min(1, (0.25 + min(i, 159 - i) / 5))
        sag = 0.012 * math.sin(i * 0.31) * math.sin(i * 0.07) - 0.010 * (i % 53 < 2)
        v += [at(k, -deep / 2 + y * cut**0.3, high + 0.10 + (z + sag * (z > 0)) * cut**0.6) for y, z in sec]
        uv.append(np.stack([girth, np.full(40, i / 159 * long)], 1))
    f = grid_faces(160, 40, ring=True)
    new("long cushion", v, f, s.stripe, np.vstack(uv)[f.ravel()])
    return lambda k, y=-0.13, z=0.40: (bay(k) @ Matrix.Rotation(math.radians(RAKE), 4, "X") @ Vector((0, y, high + z)), -k * STERN["pitch"])


def deck(r, s, hole=(0.10, 3.36, 0.66, 0.50)):
    """Over you: cream boards between oak beams, rounded, with a skylight in the middle."""
    hx, hy, hw, hd = hole
    ran = np.random.default_rng(8)
    y1 = 7.2
    xs = np.arange(-3.9, 3.9, 0.155)
    for x in xs:
        z0, z1 = up(x), up(x + 0.151)
        over = x + 0.155 > hx - hw and x < hx + hw
        for a, b in ((-2.4, hy - hd), (hy + hd, y1)) if over else ((-2.4, y1),):
            dz = ran.normal(0, 0.0015)
            v = [(x + 0.002, a, z0 + dz + 0.006), (x + 0.005, a, z0 + dz), (x + 0.149, a, z1 + dz), (x + 0.152, a, z1 + dz + 0.006)]
            v += [(q[0], b, q[2]) for q in v]
            new("board", v, grid_faces(2, 4), s.cream, np.array([(0, a), (0.01, a), (0.15, a), (0.16, a), (0, b), (0.01, b), (0.15, b), (0.16, b)])[grid_faces(2, 4).ravel()], smooth=False)
    sheet([(-3.9, -2.4, 3.44), (3.9, -2.4, 3.44), (3.9, hy - hd, 3.44), (-3.9, hy - hd, 3.44)], s.seam, step=0.4)
    sheet([(-3.9, hy + hd, 3.44), (3.9, hy + hd, 3.44), (3.9, y1, 3.44), (-3.9, y1, 3.44)], s.seam, step=0.4)
    for a, b in ((-3.9, hx - hw), (hx + hw, 3.9)):
        sheet([(a, hy - hd, 3.44), (b, hy - hd, 3.44), (b, hy + hd, 3.44), (a, hy + hd, 3.44)], s.seam, step=0.4)
    ys = [-1.3, -0.35, 0.6, 1.6, hy - hd - 0.09, hy + hd + 0.09, 5.05, 5.95]
    for y in ys:
        x = np.linspace(-3.8, 3.8, 60)
        moulding([(a, y, up(a) - 0.095) for a in x], 0.19, 0.17, s.beam, (0, -1, 0), round_=0.014, rough=0.004, name="beam")
    for e in (-1, 1):  # the coaming of the skylight, its bars and the sky
        x = hx + e * hw
        block((0.07, 2 * hd + 0.1, 0.24), s.oak, (x + e * 0.035, hy, up(x) + 0.02), round_=0.008, rough=0.001, step=0.06, name="coaming")
        block((2 * hw + 0.1, 0.07, 0.24), s.oak, (hx, hy + e * (hd + 0.035), up(0) + 0.02), round_=0.008, rough=0.001, step=0.06, name="coaming")
        block((0.24, 2 * hd + 0.30, 0.022), s.oak, (x + e * 0.12, hy, up(x) - 0.012), round_=0.004, rough=0.001, step=0.05, name="trim")
    for k in range(1, 5):
        x = hx - hw + 2 * hw * k / 5
        moulding([(x, hy - hd, 3.53), (x, hy + hd, 3.53)], 0.026, 0.05, s.white, (0, 0, -1), name="bar")
    moulding([(hx - hw, hy, 3.53), (hx + hw, hy, 3.53)], 0.032, 0.055, s.white, (0, 0, -1), name="bar")
    m, n, shader = blank("sky over us")
    where = n.add("TexCoord").outputs["Object"]
    puff = n.between(n.noise(n.add("Mapping", {"Vector": where, "Scale": (0.10, 0.22, 1)}), 1.0, 6, 0.6), 0.44, 0.68)
    low = n.between(n.add("SeparateXYZ", {0: where}).outputs[1], 6, 34)
    sky_ = n.mixed(puff, n.mixed(low, (0.10, 0.24, 0.50), (0.42, 0.50, 0.58)), n.mixed(low, (0.78, 0.55, 0.36), (1.0, 0.62, 0.30)))
    n.put(m.node_tree.nodes["Material Output"].inputs[0], n.add("Emission", {"Color": sky_, "Strength": 0.9}))
    group(card([(-30, -20, 24), (30, -20, 24), (30, 60, 24), (-30, 60, 24)], m), "sea").visible_diffuse = False
    # what stands on the deck over us: the mast with a yard and a furled sail, shrouds with their steps
    spar, line = plain("spar", (0.62, 0.38, 0.18), 0.6), plain("tarred", (0.030, 0.022, 0.016), 0.8)
    tube([(0.95, 6.6, 3.9), (1.25, 7.6, 22)], 0.17, spar, sides=20, straight=True, name="mast")
    tube([(-3.4, 7.0, 7.4), (4.6, 6.6, 7.1)], 0.085, spar, sides=16, straight=True, name="yard")
    ran_ = np.random.default_rng(2)
    furl = [(x, 7.0 - 0.05 * (x + 3.4), 7.62 - 0.0375 * (x + 3.4) + 0.05 * math.sin(x * 7)) for x in np.linspace(-3.0, 4.2, 40)]
    tube(furl, 0.17, plain("sailcloth", (0.60, 0.50, 0.34), 0.9, bump=2.0, grain=12), sides=16, straight=True, name="sail")
    for k in range(1, 39, 3):
        q = Vector(furl[k])
        tube([q + Vector((0.03, 0.19 * math.cos(a_), 0.19 * math.sin(a_))) for a_ in np.linspace(0, 6.28, 16)], 0.014, line, sides=6, straight=True, closed_ends=False, name="gasket")
    feet = [(-2.1 + 0.42 * k, 5.6, 3.9) for k in range(4)]
    head = Vector((1.18, 7.4, 17.5))
    for q in feet:
        tube([q, head], 0.016, line, sides=8, straight=True, name="shroud")
    for k in range(1, 26):
        u_ = k * 0.030
        tube([Vector(feet[0]).lerp(head, u_), Vector(feet[-1]).lerp(head, u_)], 0.008, line, sides=6, straight=True, name="ratline")
    for q in ((3.2, 5.0, 3.9), (-0.6, 3.0, 3.9)):
        tube([q, (1.2, 7.5, 16)], 0.012, line, sides=8, straight=True, name="stay")
    del ran_
    o = lamp((hx, hy, 3.58), 30, (0.80, 0.90, 1.0), None, "top", "AREA", (hx, hy + 0.05, 0), (2 * hw - 0.1, 2 * hd - 0.1), spread=150)
    o.visible_glossy = False


def sides(r, s):
    """The sides of the ship: green panels below, cream boards above, heavy ribs that bend into the beams, and a window to each side with the sea behind it."""
    k = STERN["bays"]
    walls = []
    for e in (-1, 1):
        q = bay(k[0] - 0.5 if e < 0 else k[-1] + 0.5) @ Vector((0, -0.03, 0))
        line = curve(np.array([(e * EDGE, -2.3), (e * EDGE, 1.2), (e * (EDGE - 0.12), 2.6), (q.x + e * 0.02, q.y + 0.05)]), 120)
        far, long = np.append(0, np.cumsum(np.linalg.norm(np.diff(line, axis=0), axis=1))), 0
        long = far[-1]
        of = (lambda y, a=line[:, 1], b=far: float(np.interp(y, a, b))) if e < 0 else (lambda y, a=line[:, 1], b=far, c=long: c - float(np.interp(y, a, b)))
        y_win = -0.2 if e < 0 else 2.62
        hole = Hole("arch", of(y_win), 1.18, 0.86, 1.12, 0.35)
        w = wall(line if e < 0 else line[::-1], 3.6, s.cream, step=0.02, uneven=0.002, name="side", holes=[hole])
        w.of, w.hole = of, hole
        walls.append(w)
        reveal(w, hole, 0.16, s.white)
        m = w.at(hole.s)
        f = lambda x, z, y=0.12: m @ Vector((x, y, hole.z + z))
        out_ = lambda m_: m_.to_3x3() @ Vector((0, -1, 0))
        moulding([m @ Vector((x - hole.s, -0.012, z)) for x, z in hole.outline(40)], 0.085, 0.05, s.oak, out_(m), name="frame")
        block((1.10, 0.13, 0.04), s.oak, m @ Matrix.Translation((0, -0.05, hole.z - 0.02)), round_=0.01, rough=0.001, name="sill")
        for i in range(1, 4):
            moulding([f(-0.43 + 0.86 * i / 4, 0), f(-0.43 + 0.86 * i / 4, 1.10)], 0.018, 0.035, s.white, out_(m), name="bar")
        for i in range(5):
            moulding([f(-0.43, 0.03 + i * 0.235), f(0.43, 0.03 + i * 0.235)], 0.018, 0.035, s.white, out_(m), name="bar")
        ob = air(card([f(-0.43, 0, 0.13), f(0.43, 0, 0.13), f(0.43, 1.12, 0.13), f(-0.43, 1.12, 0.13)], glass(tint=(0.97, 1.0, 0.985), wavy=0.5, dirty=0.10), "pane"))
        ob.visible_shadow = False
        o = lamp(m @ Vector((0, 0.02, 1.75)), 20, (0.86, 0.93, 1.0), None, "sky", "AREA", m @ Vector((0, -2.0, 0.9)), (0.8, 1.0), spread=160)
        o.visible_glossy = False
        run = np.linspace(0.02, w.long - 0.02, 60)
        spot = lambda q, z, o_: w.at(q, z, o_).translation
        for z, wide, deep, mat in ((0.09, 0.18, 0.05, s.green), (0.96, 0.075, 0.06, s.oak)):
            moulding([spot(q, z, 0.02) for q in run], deep, wide, mat, (0, 0, 1), name="rail")
        v = np.array([spot(q, z, 0.022) for z in (0.0, 0.95) for q in run])
        fc = grid_faces(2, 60)
        new("panels", v, fc, s.green, np.stack([np.tile(run, 2), np.repeat((0, 0.95), 60)], 1)[fc.ravel()])
        for q in np.arange(0.35, w.long - 0.3, 0.62):
            c = [spot(q + dx, z, 0.030) for dx, z in ((-0.23, 0.27), (0.23, 0.27), (0.23, 0.84), (-0.23, 0.84))]
            for p0, p1 in zip(c, c[1:] + c[:1], strict=True):
                moulding([p0, p1], 0.028, 0.022, s.green, out_(w.at(q)), name="panel")
        for z in np.arange(1.15, 3.4, 0.19):  # the seams between the boards
            parts = [run] if not 1.1 < z < 2.36 else [np.linspace(0.02, hole.s - 0.49, 24), np.linspace(hole.s + 0.49, w.long - 0.02, 24)]
            for part in parts:
                tube([spot(q, z, -0.001) for q in part], 0.003, s.dark, sides=5, straight=True, name="seam")
        for y in (-1.3, -0.35, 0.6, 1.6, 3.77, *((5.05,) if e < 0 else ())):  # ribs that become knees under the beams
            if abs(y - y_win) < 0.55:
                continue
            m = w.at(of(y))
            pts = [(0, 0.0), (0, 0.9), (0, 1.8), (0, 2.45), (0.07, 2.80), (0.30, 3.03), (0.66, 3.14)]
            moulding([m @ Vector((0, -0.05 - a, z)) for a, z in curve(np.array(pts), 50)], 0.13, 0.15, s.beam, m.to_3x3() @ Vector((1, 0, 0)), round_=0.014, rough=0.004, name="rib")
    return walls


def outdoors(r):
    """The picture of the sea, on a cylinder round the eye."""
    m, n, shader = blank("sea view")
    t = n.add("TexImage", {"Vector": n.add("UVMap", uv_map="uv").outputs[0]}, extension="EXTEND")
    t.image = image(ART / "golden-sea.webp", True)
    bright = n.between(n.add("SeparateColor", {0: t.outputs[0]}).outputs[0], 0.72, 1.0, 1.0, 1.9)
    n.put(m.node_tree.nodes["Material Output"].inputs[0], n.add("Emission", {"Color": t.outputs[0], "Strength": bright}))
    lon, lat = np.radians(np.linspace(*SEA_LON, 161)), np.radians(np.linspace(*SEA_LAT, 60))
    d = 60.0
    v = np.concatenate([np.stack([d * np.sin(lon), d * np.cos(lon), np.full(161, r.eye + d * math.tan(e))], 1) for e in lat])
    f = grid_faces(60, 161)
    uv = np.stack([np.tile(np.linspace(0, 1, 161), 60), np.repeat(np.linspace(0, 1, 60), 161)], 1)
    ob = air(group(new("sea view", v, f, m, uv[f.ravel()]), "sea"))
    ob.visible_shadow = ob.visible_diffuse = False


def daylight(r):
    sun = lamp((0, 0, 40), 16.0, (1.0, 0.66, 0.32), 0, "sun", "SUN", Vector((0, 0, 40)) - way_of(SUN[0], SUN[1] + 5.0))
    sun.data.angle = math.radians(1.2)
    for k in STERN["bays"]:
        m = bay(k)
        a = lamp(m @ Vector((0, -0.16, 1.75)), 20, (0.86, 0.93, 1.0), None, "sky", "AREA", m @ Vector((0, -3.0, 1.0)), (0.80, 1.7), spread=165)
        a.visible_glossy = False
    a = lamp((0.3, -1.9, 2.5), 60, (1.0, 0.93, 0.84), None, "fill", "AREA", (0, 4.5, 1.2), (4.5, 1.8), spread=170)
    a.visible_glossy = False


# ------------------------------------------------------------------ what stands in it


def bookcase_(r, s, a, b, rows, top, ranks, salt=0, part=None, deep=0.26):
    """A bookcase of the ship from a to b (x, y): sea green outside, oak boards, a brass rail before every board so that nothing falls. Boards without a rank are full of old books."""
    wide, turn = math.dist(a, b), math.degrees(math.atan2(b[1] - a[1], b[0] - a[0]))
    at = on(*a, turn)
    bookcase(r, at, wide, rows, deep, s.oak, back=s.dark, top=top, ranks=ranks, crown=False, thick=0.034, part=part or (0.0, 1.0))
    sheet([at @ Vector(v) for v in ((-0.02, deep + 0.022, 0.0), (wide + 0.02, deep + 0.022, 0.0), (wide + 0.02, deep + 0.022, top), (-0.02, deep + 0.022, top))], s.seam, step=0.3)
    for k, z in enumerate(rows):
        free = (rows[k + 1] if k + 1 < len(rows) else top) - z - 0.045
        if ranks[k] is None:
            tomes(at @ Vector((0.03, 0.028, z)), at @ Vector((wide - 0.03, 0.028, z)), deep - 0.04, free, salt + k, dark=1.25)
            tube([at @ Vector((0.0, 0.0, z + 0.055)), at @ Vector((wide, 0.0, z + 0.055))], 0.0055, s.brass, sides=10, straight=True, name="rail")
            for x in np.linspace(0.02, wide - 0.02, 3):
                tube([at @ Vector((x, 0.004, z - 0.01)), at @ Vector((x, 0.0, z + 0.058))], 0.0045, s.brass, sides=8, straight=True, name="rail post")
        else:
            block((wide - 0.05, 0.004, 0.012), s.brass, at @ Matrix.Translation((wide / 2, 0.003, z - 0.017)), round_=0.0015, rough=0.0002, step=0.05, name="line")
    for x in (0.0, wide):
        block((0.082, 0.05, top), s.green, at @ Matrix.Translation((x, -0.004, top / 2)), round_=0.008, rough=0.0008, step=0.06, name="stile")
        block((0.012, 0.004, top - 0.35), s.gold, at @ Matrix.Translation((x, -0.030, top / 2)), round_=0.001, rough=0.0002, step=0.1, name="gilt")
    block((wide + 0.16, deep + 0.12, 0.07), s.green, at @ Matrix.Translation((wide / 2, deep / 2 - 0.03, top + 0.03)), round_=0.02, rough=0.001, step=0.05, name="crown")
    block((wide + 0.12, deep + 0.09, 0.014), s.gold, at @ Matrix.Translation((wide / 2, deep / 2 - 0.03, top - 0.012)), round_=0.004, rough=0.0004, step=0.05, name="gilt")
    block((wide + 0.06, 0.05, rows[0] - 0.02), s.green, at @ Matrix.Translation((wide / 2, 0.0, rows[0] / 2 - 0.01)), round_=0.01, rough=0.001, step=0.05, name="plinth")
    return at, top + 0.066


def chart_table(r, s, x=0.10, y=1.58, turn=0):
    z, wide, deep = 0.72, 1.24, 0.78
    m = on(x, y, turn)
    p = lambda dx, dy, h=0.0: m @ Vector((dx, dy, z + h))
    top = stained(s.oak, [(-0.46, 0.14, 0.036, 0.35)], 0.3, 0.5)
    block((wide, deep, 0.040), top, m @ Matrix.Translation((0, 0, z - 0.020)), round_=0.012, rough=0.0008, step=0.02, name="top", worn=0.6)
    for a, b in (((-wide / 2, -deep / 2), (-wide / 2, deep / 2)), ((-wide / 2, deep / 2), (wide / 2, deep / 2)), ((wide / 2, deep / 2), (wide / 2, -deep / 2))):  # a low brass rail round it
        tube([p(a[0], a[1], 0.045), p(b[0], b[1], 0.045)], 0.0055, s.brass, sides=10, straight=True, name="rail")
        n = max(2, round(math.dist(a, b) / 0.2))
        for k in range(n + 1):
            q = np.array(a) + (np.array(b) - a) * k / n
            tube([p(*q, -0.002), p(*q, 0.047)], 0.0045, s.brass, sides=8, straight=True, name="post")
    for a in (-1, 1):
        for b in (-1, 1):
            lathe([(0.028, 0), (0.040, 0.03), (0.024, 0.07), (0.036, 0.16), (0.040, 0.30), (0.026, 0.52), (0.042, 0.55), (0.042, 0.68)], s.oak_up, m @ Matrix.Translation((a * (wide / 2 - 0.09), b * (deep / 2 - 0.08), 0)), sides=28, name="leg")
    block((wide - 0.10, deep - 0.10, 0.10), s.green, m @ Matrix.Translation((0, 0, z - 0.09)), round_=0.006, rough=0.001, step=0.05, name="apron")
    book_rest(r, p(-0.205, 0.100), 0.325, s.oak, turn=turn + 8, lean=42)
    book_rest(r, p(0.165, 0.100), 0.325, s.oak, turn=turn - 7, lean=42)
    return m, p


def cabin_chair(at, turn, s, wide=0.80, stuff_=None, pillow=None):
    """A deep chair of our own: an oak frame with arms that sweep down to the front legs, and three fat cushions in ticking. Front to -y."""
    m = on(*at[:2], turn, at[2] if len(at) > 2 else 0)
    p = lambda x, y, z: m @ Vector((x, y, z))
    c = stuff_ or s.stripe
    for e in (-1, 1):
        x = e * (wide / 2 - 0.035)
        arm = curve(np.array([(x, 0.42, 0.98), (x, 0.37, 0.80), (x, 0.24, 0.655), (x, 0.02, 0.625), (x, -0.24, 0.625), (x, -0.37, 0.600), (x, -0.42, 0.54)]), 46)
        moulding([m @ Vector(q) for q in arm], 0.036, 0.075, s.oak, m.to_3x3() @ Vector((e, 0, 0)), round_=0.012, name="arm")
        moulding([m @ Vector(q) for q in curve(np.array([(x, 0.46, 0.0), (x, 0.36, 0.30), (x, 0.37, 0.62), (x, 0.45, 1.02)]), 30)], 0.050, 0.045, s.oak, m.to_3x3() @ Vector((e, 0, 0)), round_=0.010, name="back leg")
        lathe([(0.020, 0), (0.030, 0.02), (0.020, 0.06), (0.032, 0.14), (0.034, 0.24), (0.024, 0.33), (0.034, 0.36), (0.022, 0.42), (0.030, 0.54), (0.022, 0.615)], s.oak_up, p(x, -0.33, 0), sides=26, name="front leg")
        moulding([p(x, -0.33, 0.27), p(x, 0.37, 0.24)], 0.07, 0.034, s.oak, m.to_3x3() @ Vector((e, 0, 0)), name="rail")
        for y in (-0.16, 0.0, 0.16):
            tube([p(x, y, 0.29), p(x, y, 0.615)], 0.010, s.oak_up, sides=10, straight=True, name="spindle")
    moulding([p(-wide / 2 + 0.03, -0.345, 0.27), p(wide / 2 - 0.03, -0.345, 0.27)], 0.075, 0.034, s.oak, m.to_3x3() @ Vector((0, -1, 0)), name="rail")
    t = np.linspace(-1, 1, 17)
    moulding([p(q * (wide / 2 - 0.02), 0.455, 1.00 + 0.05 * (1 - q * q)) for q in t], 0.10, 0.036, s.oak, m.to_3x3() @ Vector((0, -1, 0)), round_=0.012, name="crest")
    inner = wide - 0.115

    def fat(size, salt):
        def shape(q):
            u, v, w = (q[:, k] / (size[k] / 2) for k in range(3))
            q = q.copy()
            q[:, 2] *= 1 + 0.30 * np.clip(1 - u**2, 0, 1) * np.clip(1 - v**2, 0, 1)
            q[:, 0] *= 1 - 0.035 * np.abs(v) ** 3
            q[:, 2] += noise3(q * [1, 1, 0], 3.2, salt) * 0.010 - 0.020 * np.exp(-((u**2 + (v - 0.1) ** 2) / 0.30)) * (w > 0)
            return q
        return shape

    a = (inner, 0.70, 0.165)
    block(a, c, m @ Matrix.Translation((0, -0.015, 0.385)) @ Matrix.Rotation(math.radians(-3), 4, "X"), round_=0.055, rough=0.002, step=0.025, shape=fat(a, 3), name="seat")
    b = (inner, 0.62, 0.17)
    back = m @ Matrix.Translation((0, 0.295, 0.745)) @ Matrix.Rotation(math.radians(76), 4, "X")
    block(b, c, back, round_=0.060, rough=0.002, step=0.025, shape=fat(b, 9), name="back")
    if pillow:
        cushion(m @ Matrix.Translation((0.05, 0.115, 0.640)) @ Matrix.Rotation(math.radians(7), 4, "Y") @ Matrix.Rotation(math.radians(70), 4, "X"), 0.42, pillow, fat=0.15)
    return m


def sea_chest(at, s, wide=0.98, deep=0.50, high=0.40):
    """A sailor's chest, painted, with brass at its corners and handles of rope; its lid a little rounded."""
    block((wide, deep, high), s.madder_paint, at @ Matrix.Translation((0, 0, high / 2 + 0.02)), round_=0.010, rough=0.002, step=0.03, name="chest")
    lid = lambda q: np.stack([q[:, 0], q[:, 1], q[:, 2] + np.where(q[:, 2] > 0, 0.045 * (1 - (q[:, 1] / (deep / 2)) ** 2), 0)], 1)
    block((wide + 0.03, deep + 0.03, 0.055), s.madder_paint, at @ Matrix.Translation((0, 0, high + 0.045)), round_=0.012, rough=0.002, step=0.03, shape=lid, name="lid")
    for x in (-wide / 2 + 0.018, wide / 2 - 0.018, -wide * 0.24, wide * 0.24):
        block((0.040, deep + 0.012, high + 0.004), s.old_brass, at @ Matrix.Translation((x, 0, high / 2 + 0.02)), round_=0.004, rough=0.0006, step=0.05, name="strap")
        block((0.040, deep + 0.040, 0.057), s.old_brass, at @ Matrix.Translation((x, 0, high + 0.0465)), round_=0.006, rough=0.0006, step=0.03, shape=lid, name="strap")
    block((0.085, 0.010, 0.105), s.brass, at @ Matrix.Translation((0, -deep / 2 - 0.006, high - 0.02)), round_=0.004, rough=0.0004, step=0.02, name="lock")
    for e in (-1, 1):
        rope([at @ Vector((e * (wide / 2 + 0.01), -0.13, high * 0.72)), at @ Vector((e * (wide / 2 + 0.045), -0.08, high * 0.56)), at @ Vector((e * (wide / 2 + 0.055), 0, high * 0.50)), at @ Vector((e * (wide / 2 + 0.045), 0.08, high * 0.56)), at @ Vector((e * (wide / 2 + 0.01), 0.13, high * 0.72))], 0.013, s.rope)


def ship_lantern(r, s, hook, long, swing=5.0, size=1.0, watts=9):
    """The lantern of the cabin: six panes in brass with a roof, on a chain; the ship leans over, so it hangs aside."""
    o = Matrix.Translation(hook) @ Matrix.Rotation(math.radians(swing), 4, "Y") @ Matrix.Rotation(math.radians(2), 4, "X")
    z = -long
    k = size
    q = lambda a, rad, h: o @ Vector((rad * k * math.cos(a), rad * k * math.sin(a), z + h * k))
    chain(o @ Vector((0, 0, 0)), o @ Vector((0, 0, z + 0.50 * k)), s.brass, link=0.040, wire=0.0032)
    at = o @ Matrix.Translation((0, 0, z))
    f = lambda prof: [(a * k, b * k) for a, b in prof]
    lathe(f([(0.0005, -0.03), (0.02, -0.025), (0.03, 0.0), (0.105, 0.005), (0.125, 0.012), (0.125, 0.028), (0.105, 0.034), (0.0005, 0.034)]), s.brass, at, sides=6, smooth=0, name="foot")
    lathe(f([(0.120, 0.300), (0.140, 0.305), (0.140, 0.318), (0.075, 0.375), (0.060, 0.380), (0.060, 0.420), (0.074, 0.424), (0.030, 0.455), (0.012, 0.470), (0.0005, 0.478)]), s.brass, at, sides=6, smooth=0, name="roof")
    tube([o @ Vector((0.024 * k * math.sin(a), 0, z + (0.492 - 0.024 * math.cos(a)) * k)) for a in np.linspace(0, 2 * math.pi, 24)], 0.0035, s.brass, sides=8, straight=True, closed_ends=False, name="loop")
    pane = glass(tint=(1.0, 0.93, 0.78), wavy=0.4, dirty=0.25)
    for j in range(6):
        a, b = j * math.pi / 3, (j + 1) * math.pi / 3
        tube([q(a, 0.106, 0.03), q(a, 0.120, 0.305)], 0.0065 * k, s.brass, sides=8, straight=True, name="bar")
        ob = air(card([q(a, 0.100, 0.034), q(b, 0.100, 0.034), q(b, 0.114, 0.300), q(a, 0.114, 0.300)], pane, "pane"))
        ob.visible_shadow = False
        tube([q(a, 0.111, 0.165), q(b, 0.111, 0.165)], 0.0035 * k, s.brass, sides=6, straight=True, name="bar")
    foot = o @ Vector((0, 0, z + 0.034 * k))
    candle(r, foot, 0.13 * k, 0.022 * k, watts=watts, drips=3)
    return at


def globe_picture(path, w=1600, h=800):
    """The world as somebody hoped it was: sea green water, ochre land, lines every fifteen degrees."""
    r = np.random.default_rng(23)
    land = cloudy(r, h, w, 5, 7)
    land = np.clip(land - 0.18, -1, 1)
    edge = np.linspace(-1, 1, w)[None] ** 20  # both ends of the picture meet in the sea
    land = land - edge
    out = np.ones((h, w, 3), np.float32) * c_((0.150, 0.270, 0.225)) * (1 + 0.12 * cloudy(r, h, w, 12))[..., None]
    shoal = np.clip(1 + land * 7, 0, 1)[..., None]
    out = out * (1 - 0.35 * shoal) + c_((0.42, 0.50, 0.38)) * 0.35 * shoal
    m = np.clip(land * 60, 0, 1)[..., None]
    out = out * (1 - m) + (c_((0.50, 0.33, 0.13)) * (1.05 - 0.55 * np.clip(land, 0, 1))[..., None]) * m
    grad = np.hypot(*np.gradient(land)) + 1e-5
    out *= (1 - 0.7 * np.clip(1.6 - np.abs(land) / grad, 0, 1))[..., None]
    for x in range(0, w, w // 24):
        out[:, x : x + 1] *= 0.62
    for y in range(0, h, h // 12):
        out[y : y + 1] *= 0.62
    keep(path, out * c_((1.0, 0.92, 0.76)))


def globe(at, s, radius=0.21, high=0.86):
    """A globe on three legs, with our own seas on it."""
    path = drawn("globe", globe_picture)
    m = picture_stuff(path, 0.35, bump=0.1)
    n = 48
    t, a = np.linspace(-math.pi / 2, math.pi / 2, 33), np.linspace(0, 2 * math.pi, n + 1)
    T, A = np.meshgrid(t, a, indexing="ij")
    v = np.stack([np.cos(T) * np.cos(A), np.cos(T) * np.sin(A), np.sin(T)], -1).reshape(-1, 3) * radius
    f = grid_faces(33, n + 1)
    ball = at @ Matrix.Translation((0, 0, high)) @ Matrix.Rotation(math.radians(23), 4, "Y")
    new("globe", v, f, m, np.stack([A / (2 * math.pi), (T + math.pi / 2) / math.pi], -1).reshape(-1, 2)[f.ravel()], at=ball @ Matrix.Rotation(math.radians(140), 4, "Z"))
    ring((0, 0), radius + 0.012, 0.018, 0.012, s.brass, ball, round_=0.003)
    flat = at @ Matrix.Translation((0, 0, high)) @ Matrix.Rotation(math.radians(90), 4, "X")
    ring((0, 0), radius + 0.034, 0.055, 0.022, s.oak, flat)
    for k in range(3):
        q = math.radians(90 + 120 * k)
        d = Vector((math.cos(q), math.sin(q), 0))
        pts = [at @ (d * a + Vector((0, 0, b))) for a, b in ((radius + 0.06, high - 0.01), (radius + 0.02, high * 0.62), (0.075, high * 0.36), (0.13, 0.12), (0.23, 0.0))]
        moulding(curve(np.array(pts), 40), 0.030, 0.030, s.oak, (at.to_3x3() @ Vector((-d.y, d.x, 0))), round_=0.009, name="leg")
    lathe([(0.0005, 0), (0.05, 0.01), (0.065, 0.03), (0.05, 0.05), (0.0005, 0.06)], s.oak, at @ Matrix.Translation((0, 0, high * 0.36 - 0.03)), sides=28, name="knob")


def table_things(r, s, m, p):
    z = 0.72
    path = drawn("chart", chart)
    ob = card([m @ Vector(v) for v in ((-0.36, -0.375, z + 0.002), (0.30, -0.345, z + 0.002), (0.28, 0.095, z + 0.002), (-0.38, 0.065, z + 0.002))], picture_stuff(path, 0.8, value=0.74), "chart", 24, 30, lambda u, v: 0.022 * np.clip(np.abs(2 * u - 1) - 0.80, 0, 1) ** 2 * 25 * (0.3 + 0.7 * v) * 0.5 + 0.0022 * np.sin(u * 9 + v * 4) ** 2 + 0.001)
    ob.data.shade_smooth()
    model("sextant", p(0.420, -0.205, 0.001), 28, size=0.23, value=1.5)
    model("seadogs_compass", p(-0.31, -0.235, 0.004), 18, size=0.135, value=3.0, tint=(1.0, 0.80, 0.50), rough=0.7)
    # dividers, standing on the course
    a, b, c = p(-0.060, -0.300, 0.003), p(0.020, -0.255, 0.003), p(-0.010, -0.235, 0.105)
    for q in (a, b):
        tube([c, c.lerp(q, 0.55)], 0.0036, s.brass, sides=10, straight=True, name="dividers")
        tube([c.lerp(q, 0.5), q], 0.0022, s.iron, sides=8, straight=True, name="dividers")
    lathe([(0.0005, 0), (0.008, 0.002), (0.009, 0.010), (0.006, 0.020), (0.0005, 0.024)], s.brass, Matrix.Translation(c) @ Matrix.Translation((0, 0, -0.008)), sides=20, name="head")
    mug(p(-0.485, 0.03), 200, s.glaze)
    for h_, w_ in ((0.080, 0.006), (0.068, 0.002)):
        lathe([(0.0428, h_ - w_), (0.0436, h_ - w_), (0.0436, h_ + w_), (0.0428, h_ + w_)], s.green, p(-0.485, 0.03), sides=48, name="band")
    steam(p(-0.485, 0.03, 0.10), 0.07, 0.16)
    model("hourglass_2", p(-0.505, 0.225, 0.001), 20, size=0.21)
    for x, y, t, long, rad in ((0.455, 0.165, 84, 0.36, 0.021), (0.520, 0.150, 91, 0.32, 0.017)):
        d = m @ Matrix.Translation((x, y, z + rad)) @ Matrix.Rotation(math.radians(t), 4, "Z") @ Matrix.Rotation(math.radians(90), 4, "Y")
        lathe([(rad * 0.55, -long / 2), (rad, -long / 2), (rad * 1.02, 0), (rad, long / 2), (rad * 0.55, long / 2), (rad * 0.5, long / 2 - 0.05)], plain("roll", (0.31, 0.24, 0.135), 0.85, bump=0.3, grain=120, vary=0.15), d, sides=28, name="roll")
        lathe([(rad * 1.03, -0.004), (rad * 1.07, 0), (rad * 1.03, 0.004)], s.madder, d, sides=28, name="ribbon")


def deep_chair(at, turn, s, wide=0.94, deep=0.94, c=None, pillow=None):
    """The other chair: low, broad and upholstered all over, fat arms that have been sat on, its cloth gone pale. Front to -y."""
    m = on(*at[:2], turn, at[2] if len(at) > 2 else 0)
    c = c or s.teal
    aw = 0.19
    bow = lambda q: np.stack([q[:, 0], q[:, 1], q[:, 2]], 1)
    block((wide - 0.06, deep - 0.08, 0.22), c, m @ Matrix.Translation((0, 0.0, 0.20)), round_=0.03, rough=0.004, step=0.03, shape=bow, name="body")
    for e in (-1, 1):
        def arm(q, e=e):
            q = q.copy()
            q[:, 0] += e * 0.028 * np.clip(q[:, 2] / 0.2, 0, 1) ** 2  # rolls outwards
            q[:, 2] += np.where(q[:, 2] > 0.1, -0.018 * np.exp(-(((q[:, 1] + 0.12) / 0.20) ** 2)) + 0.05 * np.clip(q[:, 1] / 0.4, 0, 1), 0)
            return q
        block((aw, deep - 0.05, 0.52), c, m @ Matrix.Translation((e * (wide / 2 - aw / 2), -0.01, 0.35)), round_=0.085, rough=0.005, step=0.022, shape=arm, name="arm")
    def back(q):
        q = q.copy()
        q[:, 1] += 0.16 * np.clip((q[:, 2] + 0.35) / 0.7, 0, 1) ** 1.3 - 0.05 * (q[:, 0] / (wide / 2)) ** 2
        q[:, 2] += 0.045 * (1 - (q[:, 0] / (wide / 2)) ** 2) * (q[:, 2] > 0.2)
        return q
    block((wide - 0.04, 0.22, 0.74), c, m @ Matrix.Translation((0, deep / 2 - 0.16, 0.50)), round_=0.095, rough=0.005, step=0.022, shape=back, name="back")
    size = (wide - 2 * aw + 0.03, 0.70, 0.19)
    def soft_(q):
        u, v, w = (q[:, k] / (size[k] / 2) for k in range(3))
        q = q.copy()
        q[:, 2] *= 1 + 0.25 * np.clip(1 - u**2, 0, 1) * np.clip(1 - v**2, 0, 1)
        q[:, 2] += noise3(q * [1, 1, 0], 4, 5) * 0.012 - 0.045 * np.exp(-((u**2 + (v - 0.15) ** 2) / 0.35)) * (w > 0)
        return q
    block(size, c, m @ Matrix.Translation((0, -0.115, 0.375)) @ Matrix.Rotation(math.radians(-3), 4, "X"), round_=0.070, rough=0.003, step=0.022, shape=soft_, name="seat")
    for x in (-1, 1):
        for y in (-1, 1):
            lathe([(0.018, 0), (0.026, 0.03), (0.034, 0.07), (0.030, 0.10)], s.oak_up, m @ Vector((x * (wide / 2 - 0.09), y * (deep / 2 - 0.09), 0)), sides=20, name="foot")
    for e in (-1, 1):  # a cord along the edges, and the front of the arms
        x = e * (wide / 2 - aw / 2)
        ts_ = np.linspace(-0.25 * math.pi, 1.25 * math.pi, 40)
        rim = [(x - 0.072, 0.13)] + [(x + e * 0.012 + 0.083 * math.cos(q), 0.515 + 0.076 * math.sin(q)) for q in ts_[::-1]] + [(x + 0.072, 0.13)]
        tube([m @ Vector((a, -deep / 2 + 0.022, b)) for a, b in rim], 0.0055, s.cord, sides=8, straight=True, name="cord")
    tube([m @ Vector((x, -0.115 - 0.350 + 0.012 * (x / 0.3) ** 2, 0.415 - 0.028 * (x / 0.29) ** 4)) for x in np.linspace(-size[0] / 2 + 0.03, size[0] / 2 - 0.03, 30)], 0.0055, s.cord, sides=8, straight=True, name="cord")
    if pillow:
        cushion(m @ Matrix.Translation((-0.06, 0.10, 0.625)) @ Matrix.Rotation(math.radians(-9), 4, "Y") @ Matrix.Rotation(math.radians(66), 4, "X"), 0.44, pillow, fat=0.16)
    # a blanket of cream wool with stripes, thrown over one arm
    ts = np.linspace(-1, 1, 46)
    prof = []
    for q in ts:  # over the arm: up outside, across, down inside
        a_ = q * 1.0
        prof.append((wide / 2 - aw / 2 + 0.018 + (aw / 2 + 0.022) * np.clip(a_ * 1.9, -1, 1), 0.655 - 0.40 * np.clip(abs(a_) - 0.42, 0, 1) * (1.0 if a_ > 0 else 0.42) - 0.05 * min(1, abs(a_ * 1.9)) ** 4))
    v = np.linspace(0, 1, 30)
    pts = np.array([(x + 0.010 * math.sin(vv * 17 + i * 0.05), -0.36 + 0.40 * vv + 0.015 * math.sin(i * 0.2), z + 0.006 * math.sin(vv * 21)) for vv in v for i, (x, z) in enumerate(prof)])
    f = grid_faces(30, 46)
    ob = new("blanket", pts, f, s.blanket, np.stack([np.tile(np.linspace(0, 1, 46), 30), np.repeat(v, 46)], 1)[f.ravel()], at=m)
    th = ob.modifiers.new("thick", "SOLIDIFY")
    th.thickness = 0.008


def blanket_picture(path, w=900, h=500):
    r = np.random.default_rng(12)
    a = np.ones((h, w, 3), np.float32) * c_((0.60, 0.53, 0.39))
    x = np.arange(w) / w
    for lo, hi, col in ((0.05, 0.10, (0.26, 0.095, 0.065)), (0.12, 0.17, (0.36, 0.235, 0.10)), (0.19, 0.24, (0.095, 0.175, 0.155)), (0.76, 0.81, (0.095, 0.175, 0.155)), (0.83, 0.88, (0.36, 0.235, 0.10)), (0.90, 0.95, (0.26, 0.095, 0.065))):
        a[:, (x > lo) & (x < hi)] = col
    keep(path, a * (1 + 0.10 * r.normal(0, 1, (h, w)) + 0.06 * cloudy(r, h, w, 9))[..., None])


def gimbal(r, w, s, watts=5.0):
    """A small oil lamp in a brass ring on the wall, that stays upright when the ship does not. w: matrix, y into the wall."""
    p = lambda x, y, z: w @ Vector((x, y, z))
    lathe([(0.0005, 0), (0.046, 0), (0.050, 0.006), (0.040, 0.014), (0.012, 0.020), (0.0005, 0.022)], s.brass, w @ Matrix.Rotation(math.radians(90), 4, "X"), sides=32, name="rose")
    tube([p(0, -0.01, 0), p(0, -0.05, -0.035), p(0, -0.085, -0.02)], 0.006, s.brass, sides=10, name="arm")
    o = Matrix.Translation(p(0, -0.135, 0))
    tube([o @ Vector((0.052 * math.cos(a), 0.052 * math.sin(a), -0.018)) for a in np.linspace(0, 2 * math.pi, 32)], 0.0045, s.brass, sides=8, straight=True, closed_ends=False, name="ring")
    lathe([(0.0005, -0.075), (0.020, -0.073), (0.040, -0.055), (0.046, -0.030), (0.042, -0.008), (0.026, 0.006), (0.020, 0.012), (0.027, 0.020), (0.027, 0.034), (0.0005, 0.034)], s.brass, o, sides=36, name="font")
    ob = air(lathe([(0.022, 0.034), (0.030, 0.055), (0.037, 0.080), (0.033, 0.110), (0.021, 0.140), (0.018, 0.200)], glass(tint=(1.0, 0.97, 0.90), wavy=0.1, dirty=0.12), o, sides=32, name="chimney"))
    ob.visible_shadow = False
    flame(r, o @ Vector((0, 0, 0.044)), 0.036, watts=watts)


def berth(r, s, w):
    """The bed of the captain, built into the side: drawers below, a quilt, a pillow, curtains to draw and a board with books over it."""
    y0, y1, deep = 2.30, 4.22, 0.86
    m = w.at(w.of((y0 + y1) / 2))
    long = y1 - y0
    p = lambda x, y, z: m @ Vector((x, y, z))
    out_ = m.to_3x3() @ Vector((0, -1, 0))
    block((long, deep, 0.50), s.green, m @ Matrix.Translation((0, -deep / 2, 0.25)), round_=0.008, rough=0.001, step=0.06, name="berth")
    for i in range(3):
        x = (i - 1) * long / 3
        for z in (0.15, 0.36):
            block((long / 3 - 0.05, 0.02, 0.175), s.light_green, m @ Matrix.Translation((x, -deep - 0.008, z)), round_=0.008, rough=0.001, step=0.04, name="drawer")
            for e in (-0.12, 0.12):
                lathe([(0.0005, 0), (0.012, 0.002), (0.007, 0.010), (0.013, 0.020), (0.0005, 0.026)], s.brass, m @ Matrix.Translation((x + e, -deep - 0.018, z)) @ Matrix.Rotation(math.radians(90), 4, "X"), sides=18, name="knob")
    h_ = long / 2
    moulding([p(-h_, -deep, 0.62), p(-h_ + 0.30, -deep, 0.62), p(-h_ + 0.42, -deep, 0.56), p(h_ - 0.42, -deep, 0.56), p(h_ - 0.30, -deep, 0.62), p(h_, -deep, 0.62)], 0.16, 0.04, s.oak, out_, name="lee board")
    block((0.035, deep - 0.02, 0.98), s.green, m @ Matrix.Translation((-h_, -deep / 2, 0.49)), round_=0.008, rough=0.001, step=0.06, name="foot board")
    block((0.055, deep, 0.045), s.oak, m @ Matrix.Translation((-h_, -deep / 2, 0.99)), round_=0.014, rough=0.001, step=0.04, name="foot board")
    linen_ = material("rough_linen", size=0.35, tint=(1.0, 0.95, 0.86), value=1.3)
    block((long - 0.06, deep - 0.06, 0.20), linen_, m @ Matrix.Translation((0, -deep / 2, 0.58)), round_=0.07, rough=0.006, step=0.03, name="mattress")
    quilt = drawn("quilt", papers.patchwork, seed=4, colours=((70, 112, 104), (212, 196, 162), (146, 80, 62), (62, 84, 98), (188, 150, 92), (212, 196, 162), (108, 142, 126)))
    n, k = 60, 40
    u, v = np.meshgrid(np.linspace(0, 1, n), np.linspace(0, 1, k))
    u, v = u.ravel(), v.ravel()
    y = np.where(v < 0.22, -deep - 0.026, -deep - 0.026 + (v - 0.22) / 0.78 * (deep - 0.03))
    z = np.where(v < 0.22, 0.46 + v / 0.22 * 0.24, 0.705)
    q = np.stack([-h_ + 0.03 + u * (long * 0.70), y, z], 1)
    q[:, 2] += noise3(q, 5, 4) * 0.022 * (v > 0.22) + 0.03 * np.sin(np.clip((v - 0.22) / 0.78, 0, 1) * math.pi)
    q[:, 1] += np.minimum(noise3(q, 7, 6) * 0.012, 0) * (v < 0.25)
    f = grid_faces(k, n)
    new("quilt", q, f, picture_stuff(quilt, 0.95, bump=1.2), np.stack([u, v], 1)[f.ravel()], at=m)
    cushion(m @ Matrix.Translation((h_ - 0.26, -deep / 2, 0.76)) @ Matrix.Rotation(math.radians(-16), 4, "Y"), 0.62, linen_, fat=0.20)
    cushion(m @ Matrix.Translation((h_ - 0.36, -deep * 0.62, 0.90)) @ Matrix.Rotation(math.radians(-52), 4, "Y"), 0.40, s.ochre, fat=0.14)
    for e in (-1, 1):  # posts, a rail and curtains
        lathe([(0.032, 0), (0.032, 0.50), (0.042, 0.54), (0.026, 0.60), (0.036, 0.90), (0.030, 1.50), (0.040, 1.54), (0.026, 1.60), (0.032, 2.30)], s.oak_up, p(e * h_, -deep + 0.01, 0), sides=26, name="post")
    tube([p(-h_, -deep + 0.01, 2.24), p(h_, -deep + 0.01, 2.24)], 0.013, s.brass, sides=12, straight=True, name="rail")
    moulding([p(-h_ - 0.03, -deep, 2.36), p(h_ + 0.03, -deep, 2.36)], 0.13, 0.06, s.green, out_, name="head")
    moulding([p(-h_ - 0.03, -deep - 0.02, 2.43), p(h_ + 0.03, -deep - 0.02, 2.43)], 0.025, 0.09, s.gold, out_, name="head")
    for a, b in ((-h_ + 0.03, -h_ + 0.34), (h_ - 0.34, h_ - 0.03)):
        curtain(p(a, -deep + 0.01, 2.23), p(b, -deep + 0.01, 2.23), 1.62, s.madder, folds=5, deep=0.035)
    timber(p(-h_ + 0.10, -0.12, 1.485), p(h_ - 0.10, -0.12, 1.485), 0.24, 0.03, s.oak, name="board")
    tomes(p(-h_ + 0.12, -0.24, 1.50), p(h_ - 0.12, -0.24, 1.50), 0.22, 0.30, 77, dark=1.25)
    tube([p(-h_ + 0.08, -0.25, 1.56), p(h_ - 0.08, -0.25, 1.56)], 0.0055, s.brass, sides=10, straight=True, name="rail")
    gimbal(r, m @ Matrix.Translation((0.12, -0.02, 1.20)), s, watts=4)


def plan_chest(r, s, w):
    """Under the window on the right: a chest of flat drawers for charts."""
    m = w.at(w.hole.s)
    wide, deep, high = 1.25, 0.58, 0.94
    block((wide, deep, high), s.oak, m @ Matrix.Translation((0, -deep / 2 - 0.04, high / 2)), round_=0.008, rough=0.001, step=0.05, name="plan chest")
    block((wide + 0.05, deep + 0.05, 0.035), s.oak, m @ Matrix.Translation((0, -deep / 2 - 0.04, high + 0.015)), round_=0.010, rough=0.001, step=0.03, name="top")
    for i in range(6):
        z = 0.12 + i * 0.137
        block((wide - 0.08, 0.018, 0.122), s.dark, m @ Matrix.Translation((0, -deep - 0.046, z + 0.02)), round_=0.006, rough=0.0008, step=0.05, name="drawer")
        for e in (-1, 1):
            tube([m @ Vector((e * 0.32 + a, -deep - 0.058 - b, z + 0.012)) for a, b in ((-0.045, 0), (-0.045, 0.018), (0, 0.022), (0.045, 0.018), (0.045, 0))], 0.0042, s.brass, sides=8, name="handle")
        block((0.075, 0.004, 0.032), s.brass, m @ Matrix.Translation((0, -deep - 0.058, z + 0.025)), round_=0.001, rough=0.0002, step=0.02, name="label")
    return m, lambda x, y: m @ Vector((x, y, high + 0.034))


def hat(at, s, size=0.40):
    """A three-cornered hat of black felt with a gold edge."""
    a, d = np.linspace(0, 2 * math.pi, 97), np.concatenate([np.linspace(0, 0.085, 9), np.linspace(0.092, 0.20, 12)])
    D, A = np.meshgrid(d, a, indexing="ij")
    k = np.clip((D - 0.09) / 0.11, 0, 1)
    fold = (0.5 - 0.5 * np.cos(3 * A)) ** 0.8  # 0 at the three corners, 1 between them
    rad = D - k * 0.095 * fold
    z = np.where(D < 0.088, 0.105 - 0.03 * (D / 0.085) ** 4, 0.012 + k * (0.115 * fold + 0.015))
    v = np.stack([rad * np.cos(A), rad * np.sin(A), z], -1).reshape(-1, 3) * size / 0.40
    f = grid_faces(len(d), 97)
    ob = new("hat", v, f, plain("felt", (0.016, 0.017, 0.022), 0.95, bump=0.5, grain=260, sheen=(0.08, 0.08, 0.10)), at=at)
    ob.modifiers.new("thick", "SOLIDIFY").thickness = 0.004
    tube([at @ Vector(q) for q in v[-97:]], 0.0038, s.gold, sides=7, straight=True, closed_ends=False, name="braid")


def coil(at, s, radius=0.15, turns=7, thick=0.0095):
    """A coil of rope on a peg. at: matrix, y into the wall, its peg."""
    ran = rng()
    a = np.linspace(0, 2 * math.pi * turns, turns * 12)
    k = np.interp(a / (2 * math.pi), np.arange(turns + 1), ran.uniform(-1, 1, turns + 1))
    big = radius * (1 + 0.13 * k)
    pts = np.stack([np.sin(a) * big * 0.86 + 0.012 * k, -0.026 - 0.011 * (a / 6.283 * 1.7 % 5), (np.cos(a) - 1) * big * 1.45], 1)
    rope([at @ Vector(q) for q in pts], thick, s.rope)
    tube([at @ Vector((0, 0.02, -0.022)), at @ Vector((0, -0.13, 0.004))], 0.012, s.oak_up, sides=12, straight=True, name="peg")


def rolls(at, s, n=6, salt=1):
    """Charts, rolled up, in a basket of rope."""
    ran = np.random.default_rng(salt)
    for k in range(11):
        rad = 0.135 + 0.022 * math.sin(k / 10 * math.pi)
        rope([at @ Vector((rad * math.cos(a), rad * math.sin(a), 0.016 + k * 0.031)) for a in np.linspace(0, 2 * math.pi, 28)], 0.0165, s.rope)
    sheets = [plain(f"roll{k}", c, 0.85, bump=0.3, grain=120, vary=0.15) for k, c in enumerate(((0.52, 0.42, 0.26), (0.60, 0.52, 0.36), (0.44, 0.35, 0.21)))]
    for k in range(n):
        a = k * 2 * math.pi / n + ran.uniform(-0.3, 0.3)
        foot = at @ Vector((0.05 * math.cos(a), 0.05 * math.sin(a), 0.02))
        head = at @ Vector((0.13 * math.cos(a), 0.13 * math.sin(a), ran.uniform(0.62, 0.92)))
        rad, long = ran.uniform(0.018, 0.030), (head - foot).length
        d = Matrix.Translation(foot) @ (head - foot).to_track_quat("Z", "Y").to_matrix().to_4x4()
        t = np.linspace(0, 2 * math.pi * 2.6, 60)
        sp = np.stack([rad * (0.45 + 0.55 * t / t[-1]) * np.cos(t), rad * (0.45 + 0.55 * t / t[-1]) * np.sin(t)], 1)
        new("roll", np.vstack([np.column_stack([sp, np.full(60, h)]) for h in np.linspace(0, long, 8)]), grid_faces(8, 60), sheets[k % 3], at=d)
        tube([d @ Vector((rad * 1.05 * math.cos(q), rad * 1.05 * math.sin(q), long * 0.72)) for q in np.linspace(0, 2 * math.pi, 20)], 0.0028, s.madder, sides=6, straight=True, closed_ends=False, name="ribbon")


def framed_chart(at, wide, high, path, s):
    paper(path, at @ Matrix.Translation((0, -0.012, 0)), wide, high, curl=0.0)
    c = [at @ Vector((x * (wide / 2 + 0.012), -0.02, z * (high / 2 + 0.012))) for x, z in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
    for p0, p1 in zip(c, c[1:] + c[:1], strict=True):
        moulding([p0, p1], 0.040, 0.032, s.oak, at.to_3x3() @ Vector((0, -1, 0)), name="frame")


def build(r):
    r.look, r.air = ((0, -1) if L == "a" else (4, -1)), "dust"
    s = Stuffs()
    s.madder_paint = painted_wood((0.20, 0.045, 0.025), 0.5)
    planks([(-3.9, -2.4, -0.016), (3.9, -2.4, -0.016), (3.9, 6.3, -0.016), (-3.9, 6.3, -0.016)][1:] + [(-3.9, -2.4, -0.016)], s.floor, broad=0.17, gap=0.005)
    sheet([(-3.9, -2.4, -0.03), (3.9, -2.4, -0.03), (3.9, 6.3, -0.03), (-3.9, 6.3, -0.03)], plain("pitch", (0.012, 0.010, 0.009), 0.6), step=0.4)
    sheet([(3.9, -2.3, 0), (-3.9, -2.3, 0), (-3.9, -2.3, 3.6), (3.9, -2.3, 3.6)], s.oak_up, step=0.4)
    stern(r, s)
    deck(r, s)
    left, right = sides(r, s)
    outdoors(r)
    daylight(r)
    s.glaze = plain("glaze", (0.62, 0.58, 0.48), 0.18, coat=0.5, vary=0.05)
    s.cord = plain("cord", (0.33, 0.28, 0.18), 0.9, bump=0.4, grain=300)
    s.blanket = picture_stuff(drawn("blanket", blanket_picture), 0.95, bump=1.0)
    m, p = chart_table(r, s)
    table_things(r, s, m, p)
    rows = [0.12, 0.44, 0.76, 1.08, 1.40, 1.72, 2.03]
    if L == "a":
        bookcase_(r, s, (-2.62, 4.35), (-1.22, 4.95), rows, 2.36, [None, None, 5, 1, 3, None, None], 10)
        bookcase_(r, s, (1.26, 4.95), (2.66, 4.35), rows, 2.36, [None, None, 6, 2, 4, None, None], 30)
        lean = seat(r, s, -1.45, 1.45)
        cs = ((-1.15, s.madder, 0.46), (-0.72, s.teal, 0.40), (0.80, s.ochre, 0.46), (1.18, s.teal, 0.42))
        rug((0.0, 3.55, 0.0), 2.1, 2.9, picture=drawn("rug", compass_rug))
        cabin_chair((-1.30, 3.05, 0.012), 38, s, pillow=s.madder)
        cabin_chair((1.38, 3.15, 0.012), -40, s, pillow=s.ochre)
        sea_chest(on(0.05, 4.10, -5, 0.012), s)
        globe(on(-0.98, 4.62), s)
        model("telescope_antique", (0.92, 4.70, 0), 160, size=1.45)
        ship_lantern(r, s, (0.32, 3.98 + 0.08, 3.26), 1.12)
    else:
        bookcase_(r, s, (0.72, 4.75), (2.66, 3.877), rows, 2.36, [None, None, None, 3, 1, 2, None], 10)
        lean = seat(r, s, -2.45, 1.3)
        cs = ((-1.9, s.teal, 0.44), (-1.15, s.madder, 0.46), (-0.72, s.ochre, 0.40), (0.35, s.teal, 0.46))
        rug((-0.35, 3.45, 0.0), 2.1, 2.9, turn=8, picture=drawn("rug", compass_rug))
        deep_chair((-1.42, 3.00, 0.012), 40, s, pillow=s.madder)
        cabin_chair((1.10, 3.12, 0.012), -66, s, wide=0.84, pillow=s.ochre)
        sea_chest(on(-0.30, 4.05, 8, 0.012), s)
        globe(on(-1.98, 4.35), s)
        model("telescope_antique", (0.42, 4.72, 0), 170, size=1.45)
        ship_lantern(r, s, (0.05, 4.06, 3.26), 1.12)
    for k, c, big in cs:
        q, t = lean(k)
        cushion(on(q.x, q.y, t + 4 * math.sin(k * 9), q.z - 0.05) @ Matrix.Rotation(math.radians(72), 4, "X"), big, c, fat=0.16)
    berth(r, s, left)
    m, top = plan_chest(r, s, right)
    model("dutch_ship_large_01", top(-0.10, -0.32), math.degrees(m.to_euler().z) - 8, size=0.80, value=1.4)
    # on the bookcase another ship, under sail
    a, b = Vector((0.72, 4.75, 2.426)), Vector((2.72, 3.85, 2.426))
    model("ship_pinnace", a.lerp(b, 0.42) + Vector((0.041, 0.091, 0)), 62, size=0.76, value=1.4)
    rolls(on(0.60, 4.36, 0), s)
    c = on(-0.30, 4.05, 8, 0.012)  # on the chest
    hat(c @ Matrix.Translation((-0.24, 0.0, 0.512)) @ Matrix.Rotation(math.radians(25), 4, "Z"), s)
    open_book(c @ Vector((0.17, -0.02, 0.51)), 24, cloth=(0.03, 0.10, 0.10))
    # rope, a chart and lamps along the ship; the rest of the wall stays free
    coil(left.at(left.of(1.95), 2.05, 0.02), s)
    coil(right.at(right.of(1.98), 2.10, 0.02), s, 0.13, 4)
    framed_chart(right.at(right.of(1.35), 1.85, 0.03), 0.62, 0.44, drawn("wall-chart", papers.old_map, seed=5), s)
    for k in (-1.5, -0.5):
        gimbal(r, bay(k) @ Matrix.Translation((0, -0.150, 1.60)), s, watts=3.5)
    gimbal(r, right.at(right.of(3.36), 1.78, 0.03), s, watts=5)
    gimbal(r, left.at(left.of(1.60), 1.66, 0.15), s, watts=5)
    model("vintage_binocular", top(0.38, -0.36), 30)
    at = on(0.72, 4.75, math.degrees(math.atan2(-0.90, 2.0)))
    lamp(at @ Vector((1.05, -0.85, 2.62)), 14, warm(3000), None, "lamp", "AREA", at @ Vector((1.05, 0.1, 1.35)), (1.9, 0.08), spread=140).visible_glossy = False
    r.how.update(exposure=0.97, white=(0.98, 1.0, 1.06), weights={"sun": (1.40, 1.16, 0.87), "sky": (1.02, 0.97, 0.91), "fill": 0.80, "top": 0.75, "sea": (1.0, 0.97, 0.91), "lamp": 1.2, "candle": 1.3})
