"""What is outside a window, made by ourselves: a land of numbers, seen by day or by night, with mist between its hills.

    python outside.py OUT.webp valley-night        (or: valley-snow, veld-sunset, dunes-dusk, sea-gold, ... : PLACES below)

A height map is walked through from far to near, column by column, lit by one sun or moon with real shadows. The picture is
linear light coded with gamma 2.2 and at most 1; kit.view_behind() hangs it behind a window and says how strong it is.
"""

import math
import sys

import cv2
import numpy as np

N = 2048  # of the height map


def cloud(r, size, first, octaves=7, ridge=False, rough=0.5):
    """Noise that repeats at the edges: octaves of soft spots, ``first`` spots across."""
    out, amp = np.zeros((size, size), np.float32), 1.0
    for o in range(octaves):
        n = min(first * 2**o, size)
        g = r.normal(0, 1, (n, n)).astype(np.float32)
        x = (np.arange(size, dtype=np.float32) + 0.5) * n / size - 0.5 + 3
        big = cv2.remap(np.pad(g, 3, mode="wrap"), *np.meshgrid(x, x), cv2.INTER_CUBIC)
        if ridge:
            big = 1 - np.abs(big) * 1.1
            out += big * amp * np.clip(0.4 + out * 0.6, 0, 1.4) if o else big * amp
        else:
            out += big * amp
        amp *= rough
    return out


PLACES = {
    "valley-night": {
        "seed": 11, "wide": 9000, "rise": 1450, "first": 3, "valley": 0.9, "eye": 330, "look": -1.5, "fov": 40, "size": (1100, 1100),
        "sun": (28, 19), "sunlight": (0.62, 0.74, 0.95), "sky": ((0.006, 0.016, 0.050), (0.055, 0.100, 0.190)), "ambient": (0.016, 0.028, 0.058),
        "ground": (0.050, 0.065, 0.060), "rock": (0.24, 0.24, 0.25), "snow": 0.62, "mist": (0.080, 0.125, 0.215), "far": 7000, "low": 1.25,
        "moon": (0.66, 0.80, 0.030), "stars": 260, "clouds": 0.5, "trees": 1.0, "tower": (0.37, 1500, 150), "crag": 210, "river": True,
    },
    "castle-night": {
        "seed": 11, "wide": 9000, "rise": 1500, "first": 3, "valley": 0.9, "eye": 300, "look": 7.0, "fov": 26, "size": (1000, 1400),
        "sun": (32, 24), "sunlight": (0.62, 0.74, 0.98), "sky": ((0.004, 0.013, 0.055), (0.040, 0.092, 0.230)), "ambient": (0.020, 0.040, 0.095),
        "ground": (0.46, 0.51, 0.60), "rock": (0.20, 0.21, 0.24), "snow": 0.30, "mist": (0.055, 0.105, 0.225), "far": 9000, "low": 0.9,
        "moon": (0.74, 0.80, 0.036), "stars": 420, "clouds": 0.35, "trees": 1.0, "tower": (0.40, 2300, 235), "crag": 430, "castle": True, "lake": 0.055,
    },
    "valley-snow": {
        "seed": 5, "wide": 9000, "rise": 1000, "first": 3, "valley": 0.8, "eye": 240, "look": -2, "fov": 50, "size": (1200, 1000),
        "sun": (-50, 16), "sunlight": (0.55, 0.52, 0.48), "sky": ((0.36, 0.42, 0.50), (0.62, 0.64, 0.66)), "ambient": (0.34, 0.38, 0.44),
        "ground": (0.70, 0.73, 0.78), "rock": (0.24, 0.23, 0.22), "snow": 0.2, "mist": (0.60, 0.63, 0.67), "far": 3200, "low": 1.5, "clouds": 0.5, "trees": 1.0,
    },
    "veld-sunset": {
        "seed": 23, "wide": 12000, "rise": 420, "first": 4, "valley": 0.0, "flat": 0.62, "eye": 14, "look": 1.5, "fov": 50, "size": (1200, 1000),
        "sun": (-38, 7), "sunlight": (1.9, 0.92, 0.36), "sky": ((0.17, 0.26, 0.44), (0.98, 0.55, 0.27)), "ambient": (0.13, 0.12, 0.15),
        "ground": (0.34, 0.22, 0.10), "rock": (0.27, 0.13, 0.07), "snow": 9, "mist": (0.80, 0.42, 0.22), "far": 9000, "low": 0.5, "clouds": 0.35, "trees": 0.25,
    },
    "dunes-dusk": {
        "seed": 8, "wide": 4000, "rise": 150, "first": 4, "valley": 0.0, "eye": 60, "look": -2, "fov": 55, "size": (1200, 1000), "smooth": True,
        "sun": (-62, 9), "sunlight": (1.7, 0.75, 0.33), "sky": ((0.10, 0.12, 0.30), (0.85, 0.42, 0.30)), "ambient": (0.12, 0.11, 0.19),
        "ground": (0.60, 0.34, 0.17), "rock": (0.58, 0.32, 0.16), "snow": 9, "mist": (0.60, 0.33, 0.27), "far": 5000, "low": 0.3, "clouds": 0.25, "trees": 0.0,
    },
    "sea-gold": {
        "seed": 3, "wide": 9000, "rise": 0, "first": 3, "valley": 0.0, "eye": 9, "look": 1, "fov": 60, "size": (1400, 900), "sea": True,
        "sun": (6, 6), "sunlight": (2.2, 1.15, 0.45), "sky": ((0.20, 0.30, 0.48), (1.0, 0.62, 0.30)), "ambient": (0.1, 0.1, 0.1),
        "ground": (0, 0, 0), "rock": (0, 0, 0), "snow": 9, "mist": (0.9, 0.55, 0.3), "far": 9000, "low": 0, "clouds": 0.55, "trees": 0,
    },
}  # fmt: skip


def land(p, r):
    base = cloud(r, N, p["first"], 8, ridge=not p.get("smooth"))
    base = (base - base.min()) / (base.max() - base.min())
    base = base**1.5
    if p.get("flat"):  # plains with a few hills that stand alone
        base = np.clip(base - p["flat"], 0, 1) / (1 - p["flat"])
        base = np.minimum(base * 2.2, 0.75 + base * 0.3) + cloud(r, N, 8, 6) * 0.012
    if p.get("smooth"):
        t = base * 7
        base = np.abs((t % 1) ** 1.3 * 0.75 + (1 - t % 1) * 0.1) * 0.35 + base * 0.7
        base = cv2.GaussianBlur(np.tile(base, (1, 1)), (0, 0), 5)
    x = np.linspace(-0.5, 0.5, N)[None]
    y = np.linspace(0, 1, N)[:, None]
    bed = 0.5 * np.sin(y * 7 + 0.6) * 0.10 + 0.02
    side = np.abs(x - bed)
    base = base * (1 - p["valley"] + p["valley"] * np.clip(side * 4.2, 0, 1) ** 1.3)
    return (base * p["rise"]).astype(np.float32), bed, side


def picture(name):
    p = PLACES[name]
    r = np.random.default_rng(p["seed"])
    W, H = (v * 2 for v in p["size"])
    f = W / 2 / math.tan(math.radians(p["fov"]) / 2)
    horizon = H / 2 + math.tan(math.radians(p["look"])) * f
    px, py = np.meshgrid(np.arange(W), np.arange(H))
    lon, up = (px - W / 2) / f, (horizon - py) / f
    c = lambda v: np.array(v, np.float32)
    # the sky
    t = np.clip(up / 0.55, 0, 1)[..., None] ** 0.55
    sky = c(p["sky"][1]) * (1 - t) + c(p["sky"][0]) * t
    s_lon, s_up = math.tan(math.radians(p["sun"][0])), math.tan(math.radians(p["sun"][1]))
    near_sun = np.exp(-np.hypot(lon - s_lon, up - s_up) * 3.0)[..., None]
    sky = sky + c(p["sunlight"]) * near_sun * 0.35 * (0 if p.get("moon") else 1)
    if p.get("stars"):
        dots = np.zeros((H, W), np.float32)
        q = r.integers(0, [W, H], (p["stars"], 2))
        dots[q[:, 1], q[:, 0]] = r.pareto(1.6, len(q)) * 0.5 + 0.3
        dots = cv2.GaussianBlur(np.minimum(dots, 8), (0, 0), 1.25) * 9
        sky += (dots * np.clip(up * 4, 0, 1))[..., None] * c((0.85, 0.92, 1.0)) * 0.35
    puff = cv2.resize(cloud(r, 1024, 3, 7), (W, H), interpolation=cv2.INTER_CUBIC)
    puff = np.clip((cv2.resize(puff[: H // 3], (W, H), interpolation=cv2.INTER_CUBIC) - 0.15) * 0.7, 0, 1) * p["clouds"]
    lit = c(p["sunlight"]) * (0.16 + 0.9 * near_sun) + c(p["ambient"])
    m = p.get("moon")
    if m:
        d = np.hypot(px / W - m[0], (py / H - (1 - m[1])) * H / W)
        halo = np.exp(-d * 9)[..., None] * 0.20 + np.exp(-d * 34)[..., None] * 0.35
        face = np.clip((m[2] - d) * W / 2.5, 0, 1)[..., None]
        seas = cv2.resize(cloud(np.random.default_rng(4), 256, 3, 5), (W, H))
        sky += halo * c((0.62, 0.74, 1.0))
        lit = c(p["ambient"]) + (halo * 1.7 + 0.035) * c((0.75, 0.84, 1.0))
        sky = sky * (1 - face) + face * c((1.0, 0.97, 0.88)) * (3.2 + 0.5 * np.clip(seas, -1.5, 1.5))[..., None]
    sky = sky * (1 - puff[..., None] * 0.85) + lit * puff[..., None]
    out = sky.astype(np.float32)
    if p.get("sea"):
        down = up < 0
        dist = np.where(down, p["eye"] / np.maximum(-up, 1e-4), 1e9)
        wave = cloud(r, 1024, 6, 6, rough=0.62)
        u = lambda k: (lon * dist * k % 1024).astype(int) % 1024
        v = lambda k: (dist * k * 0.35 % 1024).astype(int) % 1024
        tilt = (wave[v(9), u(9)] + 0.7 * wave[v(2.3), u(2.3)] + 0.6 * wave[v(40), u(40)] * np.clip(60 / dist, 0, 1)) * 0.055
        mirror = np.clip(-up * 0.8 + 0.03 + np.abs(tilt) * 3.0, 0, 1)
        glow = np.exp(-((lon - s_lon + tilt * 0.8) ** 2) / 0.012 - np.abs(mirror - s_up) * 6)
        tone = np.clip(mirror / 0.55, 0, 1)[..., None] ** 0.55
        sea = (c(p["sky"][1]) * (1 - tone) + c(p["sky"][0]) * tone) * 0.42 + c(p["sunlight"]) * (glow * np.clip(0.35 + tilt * 9, 0, 2.2))[..., None] * 1.3
        haze = np.exp(-dist / 5000)[..., None]
        out = np.where(down[..., None], sea * haze + out[int(horizon) - 4][None] * (1 - haze), out)
        return finish(out, p)
    # the land
    high, bed, side = land(p, r)
    cell = p["wide"] / N
    if p.get("crag"):  # the tower stands on a rock of its own
        at, d, _ = p["tower"]
        f1 = p["size"][0] / 2 / math.tan(math.radians(p["fov"]) / 2)
        cx, cy = ((at - 0.5) * p["size"][0] / f1 * d / p["wide"] + 0.5 + bed[4, 0]) * N, d / p["wide"] * N
        jj, ii = np.mgrid[0:N, 0:N].astype(np.float32)
        away = np.hypot(ii - cx, (jj - cy)) * cell * (1 + 0.22 * cloud(r, N, 60, 4))
        level = high[int(cy), int(cx)]
        high = np.maximum(high, level + p["crag"] * np.clip(1.12 - (away / 260) ** 0.8, -1, 0.52 if p.get("castle") else 1) + np.where(away < 330, cloud(r, N, 128, 5, ridge=True) * 16 - 16, 0))
    woods = np.clip(cloud(r, N, 12, 5) * 0.7 + 0.6, 0, 1) * p["trees"]
    gy, gx = np.gradient(high, cell)
    steep = np.hypot(gx, gy)
    woods = woods * (steep < 1.05) * (high < p["rise"] * 0.62) * (side > 0.009)
    crowns = np.abs(cloud(r, N, 512, 2)) * 15 * woods
    top = high + crowns
    gy, gx = np.gradient(top, cell)
    az, el = math.radians(p["sun"][0]), math.radians(max(p["sun"][1], 5))
    s = np.array([math.sin(az) * math.cos(el), math.cos(az) * math.cos(el), math.sin(el)])
    s_back = np.array([s[0] or 0.3, -abs(s[1]) * 0.35, s[2]])  # a little from our side, so that slopes have a light and a dark half
    s_back /= np.linalg.norm(s_back)
    size = np.sqrt(gx * gx + gy * gy + 1)
    lamb = np.clip((-gx * s_back[0] - gy * s_back[1] + s_back[2]) / size, 0, 1)
    shade, run = np.ones_like(top), top.copy()  # shadows: the height map pushed along the light
    for k in range(1, 90):
        step = k * 1.6
        dx, dy = s_back[0] / np.hypot(*s_back[:2]) * step, s_back[1] / np.hypot(*s_back[:2]) * step
        moved = np.roll(top, (round(-dy), round(-dx)), (0, 1)) - step * cell * s_back[2] / np.hypot(*s_back[:2])
        run = np.maximum(run, moved)
    shade = np.clip(1 - (run - top) / 25, 0, 1)
    rocky = np.clip((steep - 0.62) * 3, 0, 1)[..., None]
    ground = c(p["ground"]) * (0.75 + 0.5 * np.clip(cloud(r, N, 40, 5) * 0.4 + 0.5, 0, 1))[..., None] * (1 - rocky) + c(p["rock"]) * rocky
    ground = ground * (1 - 0.72 * woods[..., None]) if p["ground"][0] > 0.3 else ground * (1 - 0.35 * woods[..., None])
    white = np.clip((high / max(p["rise"], 1) - p["snow"] + cloud(r, N, 30, 4) * 0.05) * 9, 0, 1) * np.clip(1.5 - steep, 0, 1)
    ground = ground * (1 - white[..., None]) + c((0.75, 0.79, 0.85)) * white[..., None]
    colour = ground * (c(p["sunlight"]) * (lamb * shade)[..., None] * 1.25 + c(p["ambient"]) * (0.65 + 0.35 / size)[..., None])
    if p.get("river"):
        water = np.clip(1.4 - side / 0.0045, 0, 1)
        colour = colour * (1 - water[..., None]) + (c(p["sky"][1]) * 0.9 + c((0.35, 0.42, 0.5)) * np.clip(cloud(r, N, 200, 2) * 0.5 + 0.1, 0, 1)[..., None]) * water[..., None]
    if p.get("lake"):  # still water, dark and with the moon in it
        level = high.min() + p["lake"] * p["rise"]
        wet = np.clip((level - high) / 6, 0, 1) * np.clip(1 - crowns / 3, 0.0, 1)
        wet = np.where(high < level, 1.0, wet * 0)
        ice = np.clip(cloud(r, N, 24, 6) * 0.35 + 0.35, 0, 1)[..., None]
        colour = colour * (1 - wet[..., None]) + (c(p["sky"][1]) * 0.7 * (1 - ice) + c((0.13, 0.19, 0.33)) * ice) * wet[..., None]
        top = np.where(high < level, level, top)
    done = np.full(W, H, np.int32)
    ground_eye = high[4, N // 2 + int(bed[4, 0] * N)] + p["eye"]
    rows = np.arange(H)[:, None]
    far_ = np.geomspace(60, p["wide"] * 0.97, 1500)
    ways = (np.arange(W) - W / 2) / f
    tower = p.get("tower")
    for i, d in enumerate(far_):
        x = (ways * d / p["wide"] + 0.5 + bed[4, 0]) * N % N
        y = min(d / p["wide"] * N, N - 2)
        xi, yi, fx, fy = x.astype(int), int(y), (x % 1).astype(np.float32), np.float32(y % 1)
        x2 = (xi + 1) % N
        g = lambda a, e=None: ((a[yi, xi].T * (1 - fx) + a[yi, x2].T * fx) * (1 - fy) + (a[yi + 1, xi].T * (1 - fx) + a[yi + 1, x2].T * fx) * fy).T
        h = g(top)
        line = np.clip(horizon - (h - ground_eye) / d * f, 0, H).astype(np.int32)
        fog = 1 - math.exp(-((d / p["far"]) ** 1.25))
        deep = np.clip(1 - (h - high.min()) / (p["rise"] * 0.30 + 1), 0, 1) ** 1.6
        mist = np.clip(fog + deep * p["low"] * 0.32 * min(d / 1500, 1), 0, 0.985)[:, None]
        col = g(colour) * (1 - mist) + c(p["mist"]) * (0.75 + 0.25 * mist) * mist
        lo, hi = line.min(), done.max()
        if lo < hi:  # only the rows where something new comes up
            fill = (rows[lo:hi] < done) & (rows[lo:hi] >= line)
            j, k = np.nonzero(fill)
            out[lo + j, k] = col[k]
        done = np.minimum(done, line)
        if tower and i + 1 < len(far_) and far_[i] <= tower[1] < far_[i + 1]:
            tower_at = (int(tower[0] * W), line[int(tower[0] * W)], tower[2] / d * f, mist[int(tower[0] * W)][0])
            ridge = line.copy()
    if tower:
        out = put_castle(out, *tower_at, p, r, ridge) if p.get("castle") else put_tower(out, *tower_at, p, r)
    return finish(out, p)


def put_tower(out, x, foot, tall, mist, p, r):
    """A round tower with a pointed roof on its spur, a lower one beside it, and three lit windows."""
    H, W = out.shape[:2]
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
    c = lambda v: np.array(v, np.float32)
    rough = cv2.resize(r.normal(0, 1, (H // 5, W // 9)).astype(np.float32), (W, H), interpolation=cv2.INTER_LINEAR)

    def body(cx, base, wide, high, roof, lean=0.0):
        nonlocal out
        u = (xx - cx) / (wide / 2)
        v = (base - yy) / high
        wall = (np.abs(u) < 1 - 0.09 * np.clip(v, 0, 1)) & (v > -0.5) & (v < 1)
        crown = (np.abs(u) < 1.18) & (v >= 0.93) & (v < 1.0)
        cone = (np.abs(u) < 1.28 * (1 - (v - 1.0) * high / roof)) & (v >= 1.0) & (v < 1 + roof / high)
        side = np.sqrt(np.clip(1 - u * u * 0.98, 0, 1))
        lit = np.clip(u * 0.75 + side * 0.35, 0, 1)  # the moon stands to the right
        stone = c((0.20, 0.21, 0.23)) * (1 + 0.16 * rough)[..., None] * (c(p["sunlight"]) * lit[..., None] * 0.85 + c(p["ambient"]) * 1.1)
        tile = c((0.07, 0.08, 0.11)) * (1 + 0.2 * rough)[..., None] * (c(p["sunlight"]) * lit[..., None] * 1.1 + c(p["ambient"]))
        fade = np.clip(mist * 0.45, 0, 1)
        for mask, col in ((wall | crown, stone), (cone, tile)):
            col = col * (1 - fade) + c(p["mist"]) * fade * 0.8
            soft = cv2.GaussianBlur(mask.astype(np.float32), (0, 0), 1.0)[..., None]
            out = out * (1 - soft) + col * soft

    body(x - tall * 0.17, foot + tall * 0.06, tall * 0.20, tall * 0.42, tall * 0.20)
    body(x, foot + tall * 0.06, tall * 0.21, tall * 0.80, tall * 0.34)
    body(x + tall * 0.145, foot + tall * 0.06, tall * 0.10, tall * 0.62, tall * 0.18)
    for dx, up, size in ((0.0, 0.66, 0.030), (-0.18, 0.31, 0.024), (0.035, 0.40, 0.018)):
        d = np.hypot((xx - x - dx * tall) * 1.5, (yy - foot + up * tall) * 0.8)
        out = out + (np.clip((size * tall - d) / 1.5, 0, 1)[..., None] * 2.6 + np.exp(-d / (size * tall * 1.6))[..., None] * 0.35) * c((1.0, 0.50, 0.15))
    return out


def put_castle(out, x, foot, tall, mist, p, r, ridge):
    """A castle of our own on its rock: a keep, a hall with a steep roof, towers of all heights, walls between them, and many warm windows."""
    H, W = out.shape[:2]
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
    c = lambda v: np.array(v, np.float32)
    rough = cv2.resize(r.normal(0, 1, (H // 4, W // 7)).astype(np.float32), (W, H), interpolation=cv2.INTER_LINEAR)
    fade = np.clip(mist * 0.4, 0, 1)
    glow = np.zeros((H, W), np.float32)

    def lay(mask, albedo, lit):
        nonlocal out
        col = c(albedo) * (1 + 0.14 * rough)[..., None] * (c(p["sunlight"]) * lit[..., None] * 0.9 + c(p["ambient"]) * 1.6)
        col = col * (1 - fade) + c(p["mist"]) * fade * 0.8
        soft = cv2.GaussianBlur((mask & ground).astype(np.float32), (0, 0), 0.9)[..., None]
        out = out * (1 - soft) + col * soft

    ground = yy < ridge[None] + 5  # what is lower stands in the rock
    stone, tile, snow = (0.24, 0.25, 0.28), (0.09, 0.10, 0.15), (0.62, 0.68, 0.80)

    def window(wx, wy, size):
        nonlocal glow
        a, b = int(wx), int(wy)
        k = max(2, size)
        cv2.ellipse(glow, (a, b), (max(1, round(k * 0.5)), max(1, round(k))), 0, 0, 360, float(r.uniform(0.55, 1.0)), -1, cv2.LINE_AA)

    def tower(dx, wide, high, roof, sunk=0.10):
        cx, w, h, base = x + dx * tall, wide * tall, (high + sunk) * tall, foot + sunk * tall
        u, v = (xx - cx) / (w / 2), (base - yy) / h
        lit = np.clip(u * 0.8 + np.sqrt(np.clip(1 - u * u, 0, 1)) * 0.3, 0, 1)
        lay((np.abs(u) < 1) & (v > -0.6) & (v < 1), stone, lit)
        lay((np.abs(u) < 1.22) & (v > 1 - 0.09 * w / h * 4) & (v < 1), stone, lit * 1.1)
        cone = np.abs(u) < 1.34 * (1 - (v - 1) * h / (roof * tall))
        lay(cone & (v >= 1), tile, lit)
        lay(cone & (v >= 1) & (u > 0.35 * (1 - (v - 1) * h / (roof * tall))) & (rough > -0.5), snow, lit)  # snow on the side of the wind
        for k in range(max(1, round(high * 7))):
            window(cx + r.uniform(-0.5, 0.5) * w * 0.6, foot - high * tall * r.uniform(0.15, 0.92), tall * 0.0075)

    def hall(dx, wide, high, roof, sunk=0.10):
        cx, w, h, base = x + dx * tall, wide * tall, (high + sunk) * tall, foot + sunk * tall
        u, v = (xx - cx) / (w / 2), (base - yy) / h
        side = np.full((H, W), 0.42, np.float32)
        lay((np.abs(u) < 1) & (v > -0.6) & (v < 1), stone, side)
        top = (v >= 1) & (v < 1 + roof * tall / h) & (np.abs(u) < 1.03 - 0.10 * (v - 1) * h / (roof * tall))
        lay(top, tile, side * 1.2)
        lay(top & (rough > 0.1), snow, side)
        n = max(3, round(wide * 26))
        for k in range(n):  # tall windows of a great hall
            window(cx + ((k + 0.5) / n - 0.5) * w * 0.88, foot - high * tall * 0.55, tall * 0.014)

    deep = 0.5
    hall(-0.34, 0.30, 0.22, 0.09, deep), hall(0.33, 0.34, 0.20, 0.09, deep)
    tower(-0.50, 0.105, 0.36, 0.17, deep), tower(0.51, 0.110, 0.32, 0.16, deep), tower(0.36, 0.060, 0.45, 0.13, deep)
    hall(0.02, 0.36, 0.40, 0.17, deep)
    tower(-0.20, 0.120, 0.58, 0.22, deep), tower(0.20, 0.095, 0.62, 0.20, deep), tower(-0.10, 0.055, 0.72, 0.15, deep)
    tower(0.03, 0.150, 0.80, 0.28, deep), tower(0.125, 0.050, 0.94, 0.15, deep)
    hall(-0.06, 0.66, 0.10, 0.02, deep)
    big = cv2.GaussianBlur(glow, (0, 0), tall * 0.02) * 1.2 + cv2.GaussianBlur(glow, (0, 0), tall * 0.006) * 0.6
    return out + (glow * 1.5 + big)[..., None] * c((1.0, 0.52, 0.15))


def finish(out, p):
    out = cv2.resize(out.astype(np.float32), p["size"], interpolation=cv2.INTER_AREA)
    return np.clip(cv2.GaussianBlur(out, (0, 0), 0.7), 0, 1)


if __name__ == "__main__":
    a = picture(sys.argv[2])
    cv2.imwrite(sys.argv[1], (a[..., ::-1] ** (1 / 2.2) * 255).round().astype(np.uint8), [cv2.IMWRITE_WEBP_QUALITY, 92])
