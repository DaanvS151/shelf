"""Thriller: the saloon car of a grand night train, somewhere between two borders, a quarter to twelve.

Walnut with brass let into it, bottle green velvet, small lamps with red shades. On the left a bookcase stands across the car, on the right the windows run
away in a row with rain on them and the lights of a town over the water; at the far end a door with a frosted pane, and somebody behind it."""

import os

import cv2

import papers
from house import *  # noqa: F403
from kit import *  # noqa: F403

L = os.environ.get("LAYOUT", "b")
GREEN, OX = (0.012, 0.050, 0.032), (0.085, 0.014, 0.010)
CX = 0.60 if L == "b" else 0.12  # the middle of the car; the eye sits a little to the left of it
XL, XR = CX - 1.95, CX + 1.95
Y0, Y1 = -2.3, 8.9
SILL, HIGH, PITCH = 0.80, 1.22, 1.80
BAYS = [0.35, 2.15, 3.95, 5.75, 7.55]  # the middle of each window


# ------------------------------------------------------------------ pictures of our own


def drawn(name, how, *a, **k):
    """A picture made once."""
    path = library.GR / "tmp" / "drawn" / f"thriller-{name}.png"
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


def town(path, w=5000, h=1250):
    """The night outside, all round: lon -100..100, lat -25..25. A low moon in a gap of the clouds, wooded hills, a lake with the moon in it, and far off on
    its shore a small town with its lamps lit."""
    r = np.random.default_rng(12)
    k = w / 200  # pixels a degree
    lat = (h / 2 - np.arange(h)[:, None]) / k
    x = np.arange(w) / k - 100
    c = lambda v: np.array(v, np.float32)
    row, col = (lambda v: int(h / 2 - v * k)), (lambda v: int((v + 100) * k))
    t = np.clip(lat / 25, 0, 1)[..., None] ** 0.7
    sky = (c((0.026, 0.058, 0.118)) * (1 - t) + c((0.005, 0.014, 0.040)) * t) * np.ones((1, w, 1), np.float32)
    puff = cloudy(r, h, w, 12)
    moons = ((31.2, 5.6), (-38.0, 8.5))  # (the one on the left is there for who looks round: it is another night on that side)
    halo = np.zeros((h, w), np.float32)
    for a, b in moons:
        d = np.hypot(x[None] - a, (lat - b))
        halo += np.exp(-d / 5.5) + 0.8 * np.exp(-d / 1.8)
    sky *= (1 + 0.45 * np.clip(puff, -1.2, 1.4))[..., None]
    sky += (halo * (0.55 + 0.55 * np.clip(puff, -0.8, 1.2)))[..., None] * c((0.075, 0.115, 0.185))
    for a, b in moons:
        d = np.hypot(x[None] - a, lat - b)
        face = np.clip((0.62 - d) * k / 2, 0, 1) * np.clip(1.1 - 0.9 * np.clip(puff - 0.1, 0, 1), 0.2, 1)
        sky = sky * (1 - face[..., None]) + face[..., None] * c((0.80, 0.90, 1.0)) * 0.95
    out = sky

    def ridge(base, wild, seed, tone, firs=0.0, light=0.0):
        """A line of hills with firs on it, and moonlight on its upper slopes."""
        nonlocal out
        q = np.random.default_rng(seed)
        line = np.interp(x, np.linspace(-100, 100, 26), q.normal(0, wild, 26)) + np.interp(x, np.linspace(-100, 100, 90), q.normal(0, wild * 0.22, 90))
        line = base + cv2.GaussianBlur(line.astype(np.float32)[None], (0, 0), 24)[0]
        top = line.copy()
        if firs:
            for a in np.arange(-100, 100, firs * 0.20):
                a += q.normal(0, firs * 0.1)
                tall, half = firs * q.uniform(0.5, 1.25), firs * q.uniform(0.13, 0.22)
                i0, i1 = max(col(a - half), 0), min(col(a + half) + 1, w)
                if i1 > i0:
                    u = np.abs(x[i0:i1] - a) / half
                    step = (1 - u) + 0.10 * ((1 - u) * 5 % 1)
                    top[i0:i1] = np.maximum(top[i0:i1], line[min(col(a), w - 1)] - 0.15 * firs + tall * step)
        mask = np.clip((top[None] - lat) * k, 0, 1)[..., None]
        wood_ = cloudy(np.random.default_rng(seed + 50), h, w, 90, 3)
        body = c(tone) * (1 + 0.35 * np.clip(wood_, -1.4, 1.6))[..., None]
        if light:
            body = body + (light * np.clip(1 - (top[None] - lat) / 1.6, 0, 1) ** 2 * np.clip(wood_ + 0.4, 0, 1.5))[..., None] * c((0.030, 0.052, 0.085))
        out = out * (1 - mask) + body * mask

    ridge(4.3, 1.5, 3, (0.020, 0.040, 0.072), 0.0, 1.0)
    ridge(2.7, 1.1, 8, (0.011, 0.022, 0.038), 0.35, 0.8)
    ridge(1.0, 0.6, 15, (0.006, 0.012, 0.018), 0.6, 0.4)
    glow = np.zeros((h, w, 3), np.float32)
    lamps = [c((0.80, 0.40, 0.10)), c((0.80, 0.48, 0.17)), c((0.80, 0.30, 0.05)), c((0.45, 0.58, 0.70))]
    for mid, wide, many, up in ((23.5, 3.2, 95, 1.3), (39.5, 3.8, 80, 1.1), (50, 4.5, 26, 0.9), (17.5, 1.3, 14, 0.7), (-31, 3.0, 40, 0.9), (-56, 2.2, 16, 0.8)):  # the town and its villages
        for _ in range(many):
            a = r.normal(mid, wide * 0.5)
            b = -0.25 + abs(r.normal(0, up * 0.55)) * math.exp(-(((a - mid) / wide) ** 2))
            x0, y0, big = col(a), row(b), r.uniform(0.22, 0.5)
            tone = c((0.010, 0.014, 0.020)) + c((0.012, 0.006, 0.002)) * r.random()
            cv2.rectangle(out, (x0 - int(big * k * 0.6), y0 - 2), (x0 + int(big * k * 0.6), y0 + int(big * k * 0.7)), tuple(float(v) for v in tone), -1)
            cv2.fillPoly(out, [np.array([(x0 - int(big * k * 0.7), y0 - 2), (x0 + int(big * k * 0.7), y0 - 2), (x0, y0 - int(big * k * 0.55))])], tuple(float(v) for v in tone * 0.7))
            for _ in range(r.integers(1, 3)):
                cv2.circle(glow, (x0 + int(r.uniform(-0.4, 0.4) * big * k), y0 + int(r.uniform(0.1, 0.5) * big * k)), 1 if r.random() < 0.6 else 2, tuple(float(v) for v in lamps[r.choice(4, p=(0.45, 0.35, 0.14, 0.06))] * r.uniform(0.5, 1.1)), -1)
    for a, b in ((24.2, 2.9), (39.0, 2.5)):  # two church towers with a lit clock
        cv2.fillPoly(out, [np.array([(col(a - 0.16), row(-0.2)), (col(a - 0.16), row(b * 0.62)), (col(a), row(b)), (col(a + 0.16), row(b * 0.62)), (col(a + 0.16), row(-0.2))])], (0.010, 0.014, 0.020))
        cv2.circle(glow, (col(a), row(b * 0.52)), 2, (0.8, 0.55, 0.25), -1)
    # the lake: the sky in it, darker, drawn long; the moon as a road of light; short gold strokes under the lamps
    shore, below = row(-0.45), h - row(-0.45)
    yy = np.arange(below, dtype=np.float32)[:, None]
    wave = cloudy(r, below, w, 330, 3) * (1.5 + yy / below * 9)
    both = cv2.GaussianBlur(out, (3, 61), 1.0, sigmaY=16)
    m = lambda a, q=0.55: cv2.remap(a, (np.arange(w)[None] + wave * 0.5).astype(np.float32), (np.clip(shore - yy * q, 0, h - 1) + wave * 0.6).astype(np.float32), cv2.INTER_LINEAR, borderMode=cv2.BORDER_REFLECT)
    water = m(both) * 0.62 + c((0.004, 0.010, 0.020))
    soft = cv2.GaussianBlur(glow, (3, 61), 0.9, sigmaY=11) * 7
    water += m(soft, 1.0) * np.exp(-yy / (1.5 * k))[..., None] * 0.55
    rows = np.repeat(np.random.default_rng(5).normal(0, 1, (below // 3 + 1, w // 10 + 1)).astype(np.float32), 3, 0)[:below]
    rows = cv2.GaussianBlur(cv2.resize(rows, (w, below), interpolation=cv2.INTER_CUBIC), (0, 0), 1.0)
    for a, _ in moons:
        broad = 0.55 + yy / k * 0.20
        water += (np.clip(rows * 1.5 - 0.35, 0, 1.6) * np.exp(-(((x[None] - a) / broad) ** 2)) * np.exp(-yy / (7 * k)))[..., None] * c((0.42, 0.55, 0.72))
    out[shore:] = water
    glow[shore:] = 0
    out += glow * 1.15 + cv2.GaussianBlur(glow, (0, 0), 3) * 0.7 + cv2.GaussianBlur(glow, (0, 0), 12) * 0.9
    # the bank beside the line goes by: bushes and grass, dark and drawn sideways
    q = np.random.default_rng(20)
    grass = -8.2 + cv2.GaussianBlur((np.interp(x, np.linspace(-100, 100, 300), q.normal(0, 1.6, 300)) + np.interp(x, np.linspace(-100, 100, 40), q.normal(0, 1.8, 40))).astype(np.float32)[None], (0, 0), 14)[0]
    dark = cv2.GaussianBlur((lat < grass).astype(np.float32), (0, 0), sigmaX=22, sigmaY=5)[..., None]
    streak = cv2.GaussianBlur(cloudy(r, h, w, 300, 2), (301, 1), 60) * 1.5
    out = out * (1 - dark) + (c((0.005, 0.010, 0.013)) * (1 + np.clip(streak, -0.6, 1.5))[..., None]) * dark
    keep(path, out)


def telegram(path, piece=0, w=760, h=460):
    """A telegram that somebody has torn across. Red channel etc. = the picture, alpha = the paper that is left."""
    from PIL import Image, ImageDraw, ImageFont

    r = np.random.default_rng(31)
    a = np.ones((h, w, 3), np.float32) * np.array([222, 200, 150], np.float32) + cloudy(r, h, w, 8)[..., None] * 9
    im = Image.fromarray(np.clip(a, 0, 255).astype(np.uint8))
    d = ImageDraw.Draw(im)
    f = lambda s_, n="DejaVuSansMono-Bold": ImageFont.truetype(f"/usr/share/fonts/truetype/dejavu/{n}.ttf", s_)
    d.rectangle([22, 20, w - 22, 92], outline=(96, 30, 24), width=4)
    d.text((w / 2, 56), "T E L E G R A M", fill=(96, 30, 24), font=f(44, "DejaVuSerif-Bold"), anchor="mm")
    for i, text in enumerate(("DO NOT GET OFF AT", "THE PASS  STOP  HE", "IS ON THE TRAIN", "BURN THIS  STOP")):
        y = 118 + i * 80
        d.rectangle([30 + (i * 17) % 23, y, w - 60 - (i * 31) % 40, y + 58], fill=(238, 222, 180))  # the strips that were pasted on
        d.text((46 + (i * 17) % 23, y + 5), text, fill=(34, 30, 40), font=f(43))
    line = 0.60 * w + np.cumsum(r.normal(0, 7, h)) * 0.8 + 60 * np.sin(np.arange(h) / h * 3)
    xx = np.arange(w)[None]
    left = xx < line[:, None] - 5 if piece == 0 else xx > line[:, None] + 5
    im = np.dstack([np.asarray(im), (left * 255).astype(np.uint8)])
    Image.fromarray(im).save(path)


def luggage_label(path, kind=0, n=420):
    """Three labels of hotels that never were: only pictures, no names."""
    from PIL import Image, ImageDraw

    im = Image.new("RGBA", (n, n), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    if kind == 0:  # mountains in a circle
        d.ellipse([6, 6, n - 6, n - 6], fill=(228, 206, 150, 255)), d.ellipse([26, 26, n - 26, n - 26], fill=(36, 74, 98, 255))
        d.polygon([(60, 300), (160, 130), (215, 215), (265, 150), (362, 300)], fill=(232, 226, 208, 255)), d.polygon([(48, 300), (372, 300), (330, 360), (210, 392), (90, 360)], fill=(26, 66, 50, 255))
        d.ellipse([270, 74, 316, 120], fill=(238, 200, 110, 255))
    elif kind == 1:  # a palm and the sea, upright
        d.rounded_rectangle([60, 6, n - 60, n - 6], 26, fill=(216, 96, 46, 255)), d.rectangle([84, 250, n - 84, n - 34], fill=(30, 92, 110, 255))
        d.line([(200, 330), (215, 230), (240, 140)], fill=(40, 30, 24, 255), width=15)
        for q in range(0, 360, 45):
            e = (240 + 92 * math.cos(math.radians(q)), 140 + 62 * math.sin(math.radians(q)) + 22)
            d.line([(240, 140), ((240 + e[0]) / 2, (140 + e[1]) / 2 - 18), e], fill=(28, 70, 40, 255), width=15, joint="curve")
        d.ellipse([110, 60, 170, 120], fill=(244, 214, 130, 255))
    else:  # a star on a lozenge
        d.polygon([(n / 2, 6), (n - 6, n / 2), (n / 2, n - 6), (6, n / 2)], fill=(222, 204, 160, 255)), d.polygon([(n / 2, 42), (n - 42, n / 2), (n / 2, n - 42), (42, n / 2)], fill=(122, 22, 26, 255))
        d.polygon([(n / 2 + (120 if q % 2 == 0 else 44) * math.sin(q * math.pi / 5), n / 2 - (120 if q % 2 == 0 else 44) * math.cos(q * math.pi / 5)) for q in range(10)], fill=(226, 180, 84, 255))
    im.save(path)


def behind_the_door(path, w=760, h=1240):
    """The frosted pane of the end door: a lit corridor, and in it a man with a hat, his hand flat on the glass."""
    r = np.random.default_rng(3)
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    u, v = xx / w - 0.5, yy / h
    light = (0.60 + 0.55 * np.exp(-((u + 0.12) ** 2 / 0.09 + (v - 0.18) ** 2 / 0.10)) - 0.20 * v)[..., None] * np.array([1.0, 0.74, 0.34], np.float32)
    man = np.zeros((h, w), np.float32)
    p = lambda pts: np.array([(int((a + 0.5) * w), int(b * h)) for a, b in pts])
    cv2.fillPoly(man, [p([(-0.33, 1.05), (-0.31, 0.62), (-0.24, 0.475), (-0.05, 0.415), (0.17, 0.415), (0.34, 0.475), (0.41, 0.62), (0.45, 1.05)])], 1.0)  # coat
    cv2.fillPoly(man, [p([(-0.09, 0.43), (-0.13, 0.36), (0.055, 0.40), (0.23, 0.35), (0.20, 0.44)])], 1.0)  # collar turned up
    cv2.ellipse(man, (int(0.56 * w), int(0.315 * h)), (int(0.105 * w), int(0.092 * h)), 0, 0, 360, 1.0, -1)  # head
    cv2.ellipse(man, (int(0.56 * w), int(0.262 * h)), (int(0.245 * w), int(0.020 * h)), -4, 0, 360, 1.0, -1)  # hat
    cv2.fillPoly(man, [p([(-0.075, 0.262), (-0.055, 0.165), (0.03, 0.150), (0.075, 0.162), (0.12, 0.148), (0.175, 0.165), (0.195, 0.255)])], 1.0)
    body = cv2.GaussianBlur(man, (0, 0), 13) * 0.85
    hand = np.zeros((h, w), np.float32)
    cv2.ellipse(hand, (int(0.215 * w), int(0.560 * h)), (int(0.056 * w), int(0.040 * h)), 0, 0, 360, 1.0, -1)
    for a, b, c_, d, t in ((0.180, 0.545, 0.150, 0.468, 17), (0.205, 0.535, 0.195, 0.447, 18), (0.230, 0.535, 0.240, 0.452, 18), (0.252, 0.545, 0.282, 0.475, 16), (0.255, 0.575, 0.320, 0.545, 18)):
        cv2.line(hand, (int(a * w), int(b * h)), (int(c_ * w), int(d * h)), 1.0, t, cv2.LINE_AA)
    arm = np.zeros((h, w), np.float32)
    cv2.line(arm, (int(0.215 * w), int(0.60 * h)), (int(0.27 * w), int(0.74 * h)), 1.0, 60, cv2.LINE_AA)
    shade = np.maximum(np.maximum(body, cv2.GaussianBlur(hand, (0, 0), 4.5) * 0.92), cv2.GaussianBlur(arm, (0, 0), 12) * 0.8)
    out = light * (1 - 0.93 * shade[..., None]) + np.array([0.010, 0.012, 0.014]) * shade[..., None]
    out *= (1 + 0.05 * spots(r, h, w, 200))[..., None]
    # clear lines cut in the frost: a border, and a fan in each corner
    cut = np.zeros((h, w), np.float32)
    for m, t in ((34, 5), (50, 2)):
        cv2.rectangle(cut, (m, m), (w - m, h - m), 1.0, t, cv2.LINE_AA)
    for a, b, t0 in ((50, 50, 0), (w - 50, 50, 90), (w - 50, h - 50, 180), (50, h - 50, 270)):
        for q in (50, 72, 94):
            cv2.ellipse(cut, (a, b), (q, q), 0, t0, t0 + 90, 1.0, 2, cv2.LINE_AA)
        for q in np.radians(np.linspace(t0 + 9, t0 + 81, 6)):
            cv2.line(cut, (int(a + 24 * math.cos(q)), int(b + 24 * math.sin(q))), (int(a + 94 * math.cos(q)), int(b + 94 * math.sin(q))), 1.0, 2, cv2.LINE_AA)
    keep(path, out * (1 - 0.5 * cut[..., None]))


def green_carpet(path, n=1024):
    """Bottle green wool with a small figure of gold leaves in a lattice; repeats on all sides (one picture is 0.8 m)."""
    r = np.random.default_rng(7)
    yy, xx = np.mgrid[0:n, 0:n].astype(np.float32) / n
    out = np.ones((n, n, 3), np.float32) * np.array([0.014, 0.047, 0.021], np.float32)
    a, b = np.abs((xx * 2 + yy * 2) % 1 - 0.5), np.abs((xx * 2 - yy * 2) % 1 - 0.5)
    band = np.clip((np.maximum(a, b) - 0.478) * n / 14, 0, 1)
    gold, wine = np.array([0.19, 0.115, 0.024], np.float32), np.array([0.13, 0.012, 0.010], np.float32)
    out = out * (1 - band[..., None] * 0.55) + gold * band[..., None] * 0.55
    for i in range(4):
        for j in range(4):
            if (i + j) % 2:
                continue
            u, v = ((xx - i / 4 + 0.5) % 1 - 0.5) * 8, ((yy - j / 4 + 0.5) % 1 - 0.5) * 8  # each figure lies in a field 0.25 wide
            d, t = np.hypot(u, v), np.arctan2(v, u)
            leaf = np.clip((0.30 + 0.28 * np.abs(np.cos(2 * t)) ** 0.8 - d) * n / 40, 0, 1) * (np.abs(np.sin(4 * t)) > 0.10)
            eye_ = np.clip((0.14 - d) * n / 40, 0, 1)
            out = out * (1 - leaf[..., None] * 0.75) + gold * leaf[..., None] * 0.75
            out = out * (1 - eye_[..., None]) + wine * eye_[..., None]
    knots = r.normal(0, 1, (n // 4, n // 4)).astype(np.float32)
    out *= (1 + 0.16 * cv2.resize(knots, (n, n), interpolation=cv2.INTER_NEAREST))[..., None]
    keep(path, out)


def rail_map(path, w=1500, h=1000):
    """A railway map of a country that is on no other map, with one place circled in red."""
    from PIL import Image, ImageDraw, ImageFont

    r = np.random.default_rng(21)
    f = lambda s, kind="Regular": ImageFont.truetype(f"/usr/share/fonts/truetype/liberation/LiberationSerif-{kind}.ttf", s)
    high = cloudy(r, h, w, 5, 6)
    paper_ = np.ones((h, w, 3), np.float32) * np.array([226, 212, 178], np.float32)
    paper_ += np.clip(high, -1, 1.6)[..., None] * np.array([-10, -14, -26])
    woods = np.clip((cloudy(r, h, w, 9, 5) - 0.35) * 4, 0, 1)[..., None]
    paper_ = paper_ * (1 - 0.45 * woods) + np.array([150, 168, 118]) * 0.45 * woods
    for lev in np.arange(-1.5, 2.2, 0.16):
        d = np.abs(high - lev) / (np.hypot(*np.gradient(high)) + 1e-5)
        paper_ -= np.clip(1.1 - d, 0, 1)[..., None] * np.array([34, 46, 60]) * 0.7
    sea = np.clip((np.mgrid[0:h, 0:w][1] / w - 0.86 - 0.05 * spots(r, h, w, 6)) * 60, 0, 1)[..., None]
    paper_ = paper_ * (1 - sea) + np.array([158, 186, 192]) * sea
    im = Image.fromarray(np.clip(paper_, 0, 255).astype(np.uint8))
    d = ImageDraw.Draw(im)
    river = [tuple(p) for p in papers_line(r, [(0, 640), (300, 560), (560, 640), (820, 520), (1080, 600), (1300, 540)], 26)]
    d.line(river, fill=(108, 150, 168), width=11, joint="curve")
    towns = {"Valmor": (170, 250), "Ostrand": (420, 420), "Brenn": (640, 230), "Kessel Pass": (760, 690), "Sankt Ilo": (980, 380), "Port Averin": (1255, 470), "Lunde": (330, 800), "Tarn": (1090, 800), "Mirov": (560, 900)}
    links = [("Valmor", "Ostrand"), ("Ostrand", "Brenn"), ("Brenn", "Sankt Ilo"), ("Sankt Ilo", "Port Averin"), ("Ostrand", "Kessel Pass"), ("Kessel Pass", "Sankt Ilo"), ("Lunde", "Ostrand"), ("Kessel Pass", "Tarn"), ("Tarn", "Port Averin"), ("Lunde", "Mirov"), ("Mirov", "Kessel Pass")]
    for a, b in links:
        p, q = np.array(towns[a], float), np.array(towns[b], float)
        line = papers_line(r, [p, (p + q) / 2 + r.normal(0, 34, 2), q], 9)
        d.line([tuple(v) for v in line], fill=(40, 34, 32), width=6, joint="curve")
        for i in range(4, len(line) - 1, 5):
            t = line[i + 1] - line[i - 1]
            t = np.array([-t[1], t[0]]) / max(np.hypot(*t), 1e-6) * 8
            d.line([tuple(line[i] - t), tuple(line[i] + t)], fill=(40, 34, 32), width=3)
    for name, (x, y) in towns.items():
        s = 13 if name in ("Port Averin", "Ostrand") else 9
        d.ellipse([x - s, y - s, x + s, y + s], fill=(240, 230, 205), outline=(40, 34, 32), width=5)
        d.text((x + 18, y - 44), name, fill=(40, 34, 32), font=f(38 if s > 9 else 30, "Italic" if s < 10 else "Bold"))
    d.rectangle([18, 18, w - 18, h - 18], outline=(60, 50, 44), width=4)
    d.rectangle([28, 28, w - 28, h - 28], outline=(60, 50, 44), width=1)
    x, y = towns["Kessel Pass"]
    for k in range(3):  # somebody's red pencil, twice round and a bit
        t = np.linspace(0, 6.6, 80) + r.uniform(0, 1)
        q = np.stack([x + (66 + 5 * k + 4 * np.sin(t * 2 + k)) * np.cos(t), y + (54 + 4 * k + 5 * np.sin(t * 3 + k)) * np.sin(t)], 1)
        d.line([tuple(v) for v in q], fill=(196, 26, 22), width=7, joint="curve")
    d.text((x + 92, y + 34), "23:58", fill=(196, 26, 22), font=f(54, "Italic"))
    im.save(path)


def papers_line(r, pts, wild):
    p = curve(np.array(pts, float), 70)
    k = np.linspace(0, 1, 70)
    return p + np.stack([np.interp(k, np.linspace(0, 1, 16), r.normal(0, wild, 16) * np.sin(np.linspace(0, np.pi, 16))) for _ in range(2)], 1)


def marquetry(path, w=360, h=1500):
    """What is let into the pilasters: a tall reed with leaves in pale wood, lines round it. Red = pale wood, green = brass."""
    m, b = np.zeros((h, w), np.float32), np.zeros((h, w), np.float32)
    for e, t in ((14, 7), (32, 3)):
        cv2.rectangle(b, (e, e), (w - e, h - e), 1.0, t, cv2.LINE_AA)
    x = w // 2
    cv2.line(m, (x, 260), (x, h - 150), 1.0, 5, cv2.LINE_AA)
    for k, y in enumerate(range(h - 190, 330, -105)):
        big = 1.0 - 0.45 * (h - y) / h
        for s in (-1, 1):
            t = np.linspace(0, 1, 30)
            q = np.stack([x + s * (6 + 118 * big * t), y - 150 * big * t**0.8], 1)
            half = 17 * big * np.sin(np.pi * t**0.8)
            n = np.gradient(q, axis=0)
            n = np.stack([-n[:, 1], n[:, 0]], 1) / np.hypot(*n.T)[:, None]
            cv2.fillPoly(m, [np.vstack([q + n * half[:, None], (q - n * half[:, None])[::-1]]).astype(np.int32)], 1.0, cv2.LINE_AA)
            cv2.polylines(m, [q[3:].astype(np.int32)], False, 0.25, 2, cv2.LINE_AA)
    for k in range(9):  # a fan at its head
        a = math.radians(-90 + (k - 4) * 20)
        q = np.array([(x + 24 * math.cos(a), 250 + 24 * math.sin(a)), (x + 120 * math.cos(a - 0.10), 250 + 120 * math.sin(a - 0.10)), (x + 132 * math.cos(a), 250 + 132 * math.sin(a)), (x + 120 * math.cos(a + 0.10), 250 + 120 * math.sin(a + 0.10))])
        cv2.fillPoly(m, [q.astype(np.int32)], 1.0, cv2.LINE_AA)
    cv2.circle(b, (x, 250), 20, 1.0, -1, cv2.LINE_AA)
    cv2.circle(b, (x, h - 130), 14, 1.0, -1, cv2.LINE_AA)
    cv2.imwrite(str(path), (np.stack([m * 0, b, m], 2) * 255).astype(np.uint8))


def ceiling_panel(path, w=1440, h=1200, tone=(0.36, 0.46, 0.33)):
    """One bay of the painted ceiling: pale green, a dark green band with gold lines, and a gold fan in each corner. w along the car."""
    r = np.random.default_rng(17)
    out = np.ones((h, w, 3), np.float32) * np.array(tone, np.float32) * (1 + 0.035 * np.clip(cloudy(r, h, w, 5), -2, 2))[..., None]
    out *= (1 - 0.10 * np.clip(np.maximum(np.abs(np.linspace(-1, 1, w))[None] ** 8, np.abs(np.linspace(-1, 1, h))[:, None] ** 8), 0, 1))[..., None]  # smoke of a hundred years at the ribs

    def lay(mask, colour, much=1.0):
        nonlocal out
        a = mask[..., None] * much
        out = out * (1 - a) + np.array(colour, np.float32) * a

    gold, green = (0.50, 0.30, 0.080), (0.020, 0.080, 0.050)
    m = lambda: np.zeros((h, w), np.float32)
    a = m()
    cv2.rectangle(a, (130, 130), (w - 130, h - 130), 1.0, 26, cv2.LINE_AA)
    lay(a, green, 0.92)
    a = m()
    for e, t in ((106, 5), (154, 5), (184, 3)):
        cv2.rectangle(a, (e, e), (w - e, h - e), 1.0, t, cv2.LINE_AA)
    for x in range(165, w - 150, 37):  # beads in the green
        for y in (130, h - 130):
            cv2.circle(a, (x, y), 5, 1.0, -1, cv2.LINE_AA)
    for y in range(165, h - 150, 37):
        for x in (130, w - 130):
            cv2.circle(a, (x, y), 5, 1.0, -1, cv2.LINE_AA)
    for x, y, t0 in ((184, 184, 0), (w - 184, 184, 90), (w - 184, h - 184, 180), (184, h - 184, 270)):
        for k in range(6):
            q = math.radians(t0 + 7.5 + k * 15)
            for d, big in ((60, 0), (150, 1)):
                c, s_ = math.cos(q), math.sin(q)
                n_ = np.array([-s_, c])
                p = np.array([c, s_])
                o = np.array([x, y], float)
                cv2.fillPoly(a, [np.array([o + p * 34, o + p * (0.65 * d) + n_ * d * 0.09, o + p * d, o + p * (0.65 * d) - n_ * d * 0.09]).astype(np.int32)], 1.0, cv2.LINE_AA) if big else None
        cv2.ellipse(a, (x, y), (166, 166), 0, t0, t0 + 90, 1.0, 5, cv2.LINE_AA)
        cv2.ellipse(a, (x, y), (30, 30), 0, t0, t0 + 90, 1.0, -1, cv2.LINE_AA)
    lay(a, gold, 0.9)
    keep(path, out)


def clock_face(path, n=600):
    from PIL import Image, ImageDraw, ImageFont

    im = Image.new("RGB", (n, n), (236, 226, 200))
    d, c, f = ImageDraw.Draw(im), n / 2, ImageFont.truetype("/usr/share/fonts/truetype/liberation/LiberationSerif-Bold.ttf", 62)
    for k in range(60):
        a = math.radians(k * 6)
        r0 = 258 if k % 5 else 244
        d.line([(c + r0 * math.sin(a), c - r0 * math.cos(a)), (c + 272 * math.sin(a), c - 272 * math.cos(a))], fill=(25, 22, 20), width=4 if k % 5 else 10)
    for k, s in enumerate("XII I II III IIII V VI VII VIII IX X XI".split()):
        a = math.radians(k * 30)
        d.text((c + 196 * math.sin(a), c - 196 * math.cos(a)), s, fill=(25, 22, 20), font=f, anchor="mm")
    for a, l, w in ((-7.5, 130, 20), (-90 + 0, 0, 0), (270, 205, 12)):  # a quarter to twelve
        a = math.radians(a)
        d.line([(c, c), (c + l * math.sin(a), c - l * math.cos(a))], fill=(20, 18, 18), width=w or 1)
    d.ellipse([c - 16, c - 16, c + 16, c + 16], fill=(20, 18, 18))
    im.save(path)


# ------------------------------------------------------------------ what it is made of


def on(x, y, deg=0, z=0):
    return Matrix.Translation((x, y, z)) @ Matrix.Rotation(math.radians(deg), 4, "Z")


def inlay_stuff(path):
    """Pale wood and brass, flush with the walnut round them (the rest of the card is not there)."""
    m, n, shader = blank("inlay")
    t = n.add("TexImage", {"Vector": n.add("UVMap", uv_map="uv").outputs[0]}, extension="EXTEND")
    t.image = image(path)
    c = n.add("SeparateColor", {0: t.outputs[0]})
    where = n.add("TexCoord").outputs["Object"]
    grain = n.noise(n.add("Mapping", {"Vector": where, "Scale": (60, 60, 5)}), 1.0, 3)
    wood_ = n.mixed(n.between(grain, 0.35, 0.65), (0.40, 0.235, 0.095), (0.56, 0.36, 0.165))
    n.put(shader.inputs["Base Color"], n.mixed(c.outputs[1], wood_, (0.80, 0.54, 0.22)))
    n.put(shader.inputs["Metallic"], c.outputs[1])
    shader.inputs["Roughness"].default_value = 0.30
    n.put(m.node_tree.nodes["Material Output"].inputs[0], n.add("MixShader", {0: n.maths("MAXIMUM", c.outputs[0], c.outputs[1]), 1: n.add("BsdfTransparent"), 2: shader}))
    return m


def painted_panels(path):
    m = picture_stuff(path, 0.42, bump=0.25).copy()
    for t in m.node_tree.nodes:
        if t.type == "TEX_IMAGE":
            t.extension = "REPEAT"
        if t.type == "BSDF_PRINCIPLED":
            t.inputs["Coat Weight"].default_value, t.inputs["Coat Roughness"].default_value = 0.18, 0.3
    return m


def carpet_stuff(path, size=0.62):
    m, n, shader = blank("carpet")
    where = n.add("UVMap", uv_map="uv").outputs[0]
    t = n.add("TexImage", {"Vector": n.add("Mapping", {"Vector": where, "Scale": (1 / size,) * 3})})
    t.image = image(path, True)
    walked = n.between(n.noise(where, 1.1, 4), 0.3, 0.75, 0.80, 1.35)
    n.put(shader.inputs["Base Color"], n.mixed(1.0, t.outputs[0], n.add("CombineColor", {0: walked, 1: walked, 2: walked}), "MULTIPLY"))
    shader.inputs["Roughness"].default_value = 0.95
    shader.inputs["Sheen Weight"].default_value, shader.inputs["Sheen Roughness"].default_value = 0.5, 0.4
    n.put(shader.inputs["Normal"], n.add("Bump", {"Strength": 0.7, "Distance": 0.003, "Height": n.noise(where, 330, 2)}))
    return m


def wet_glass(side):
    """A pane in the rain at speed. Every drop holds the night outside, small and upside down (looked up in the picture of the town, not traced: no noise);
    the streaks run slantwise, for the train moves. The rest of the pane is clear and mirrors the lamps a little."""
    m, n, shader = blank("wet glass")
    where = n.add("UVMap", uv_map="uv").outputs[0]
    part = n.add("SeparateXYZ", {0: where})
    slant = n.add("CombineXYZ", {0: n.maths("ADD", part.outputs[0], n.maths("MULTIPLY", part.outputs[1], -0.62 * side)), 1: part.outputs[1]})
    wobble = lambda v, scale, far: n.add("VectorMath", {0: v, 1: n.add("VectorMath", {0: n.add("TexNoise", {"Vector": v, "Scale": scale}).outputs[1], "Scale": far}, operation="SCALE").outputs[0]}, operation="ADD").outputs[0]
    drops, high = wobble(where, 40.0, 0.010), 0.0
    for scale, least in ((48, 0.62), (105, 0.50), (210, 0.45)):
        cells = n.add("TexVoronoi", {"Vector": drops, "Scale": float(scale)})
        there = n.between(n.add("SeparateColor", {0: cells.outputs["Color"]}).outputs[0], least, least + 0.02)
        bead = n.maths("SQRT", n.between(cells.outputs["Distance"], 0.04, 0.34, 1, 0, soft=False), clamp=True)
        high = n.maths("MAXIMUM", high, n.maths("MULTIPLY", n.maths("MULTIPLY", bead, there), 30 / scale))
    lanes = n.add("TexVoronoi", {"Vector": n.add("Mapping", {"Vector": wobble(slant, 14.0, 0.018), "Scale": (30, 1.5, 1)}), "Scale": 1.0})
    runs = n.between(n.add("SeparateColor", {0: lanes.outputs["Color"]}).outputs[1], 0.62, 0.64)
    high = n.maths("MAXIMUM", high, n.maths("MULTIPLY", n.maths("MULTIPLY", n.maths("SQRT", n.between(lanes.outputs["Distance"], 0.0, 0.25, 1, 0, soft=False), clamp=True), runs), 0.45))
    geo = n.add("NewGeometry")
    bump = n.add("Bump", {"Strength": 1.0, "Distance": 0.007, "Height": high})
    bend = n.add("SeparateXYZ", {0: n.add("VectorMath", {0: bump.outputs[0], 1: geo.outputs["Normal"]}, operation="SUBTRACT").outputs[0]})
    way = n.add("SeparateXYZ", {0: geo.outputs["Incoming"]})
    dx, dy, dz = (n.maths("MULTIPLY", way.outputs[k], -1.0) for k in range(3))
    lon = n.maths("ARCTAN2", dx, dy)
    flat = n.maths("SQRT", n.maths("ADD", n.maths("MULTIPLY", dx, dx), n.maths("MULTIPLY", dy, dy)))
    u = n.maths("ADD", n.maths("DIVIDE", lon, math.radians(200)), n.maths("ADD", 0.5, n.maths("MULTIPLY", bend.outputs[1], 0.05)))
    v = n.maths("ADD", n.maths("DIVIDE", n.maths("DIVIDE", dz, flat), 2 * math.tan(math.radians(25))), n.maths("ADD", 0.5, n.maths("MULTIPLY", bend.outputs[2], 0.42)))
    t = n.add("TexImage", {"Vector": n.add("CombineXYZ", {0: u, 1: v})}, extension="EXTEND")
    t.image = image(drawn("town", town), True)
    inside = n.add("Emission", {"Color": t.outputs[0], "Strength": 0.62})
    clear = n.add("MixShader", {0: n.maths("MULTIPLY", n.add("Fresnel", {"IOR": 1.45}), 0.45), 1: n.add("BsdfTransparent"), 2: n.add("BsdfGlossy", {"Roughness": 0.015})})
    drop = n.maths("MULTIPLY", n.maths("MULTIPLY", n.between(high, 0.03, 0.12), 0.9), n.add("LightPath").outputs["Is Camera Ray"])
    n.put(m.node_tree.nodes["Material Output"].inputs[0], n.add("MixShader", {0: drop, 1: clear, 2: inside}))
    m.node_tree.nodes.remove(shader)
    return m


def night_glass():
    m, n, shader = blank("night glass")
    where = n.add("TexCoord").outputs["Object"]
    shader.inputs["Base Color"].default_value, shader.inputs["Roughness"].default_value = (0.006, 0.016, 0.045, 1), 0.10
    n.put(shader.inputs["Normal"], n.add("Bump", {"Strength": 0.25, "Distance": 0.004, "Height": n.noise(where, 16, 3)}))
    n.put(shader.inputs["Emission Color"], n.mixed(n.noise(where, 2.2, 4), (0.004, 0.014, 0.050), (0.018, 0.050, 0.120)))
    shader.inputs["Emission Strength"].default_value = 0.8
    return m


def cut_picture(path, rough=0.8):
    """A picture with a shape of its own (alpha): torn paper, labels."""
    m, n, shader = blank("cut picture")
    t = n.add("TexImage", {"Vector": n.add("UVMap", uv_map="uv").outputs[0]}, extension="CLIP")
    t.image = image(path, True)
    n.put(shader.inputs["Base Color"], t.outputs[0])
    n.put(shader.inputs["Alpha"], t.outputs[1])
    shader.inputs["Roughness"].default_value = rough
    return m


def silk(colour=(0.42, 0.010, 0.008), glow=0.16):
    """A red shade with a bulb behind it: brightest in the middle, the light comes through the cloth."""
    m, n, shader = blank("shade")
    h = n.add("Attribute", attribute_name="lit").outputs["Fac"]
    ramp = n.maths("MULTIPLY", n.between(h, 0.0, 0.45), n.between(h, 1.0, 0.5, 0.25, 1.0))
    front = n.between(n.add("LayerWeight", {0: 0.5}).outputs["Facing"], 0.0, 0.9, 1.0, 0.35)
    e = n.add("Emission", {"Color": n.mixed(n.maths("MULTIPLY", ramp, front), (0.55, 0.005, 0.002), (1.0, 0.030, 0.004)), "Strength": n.maths("MULTIPLY", n.maths("ADD", 0.25, n.maths("MULTIPLY", ramp, front)), glow)})
    shader.inputs["Base Color"].default_value, shader.inputs["Roughness"].default_value = (*colour, 1), 0.7
    n.put(m.node_tree.nodes["Material Output"].inputs[0], n.add("AddShader", {0: shader, 1: e}))
    return m


class Stuffs:
    def __init__(self):
        deep = {"tint": (1.15, 0.80, 0.58), "value": 0.62, "coat": 0.35, "rough": 0.75, "worn": 0.35, "dirt": 0.4}
        self.wood = material("walnut_veneer", size=1.1, across=True, **deep)  # grain along
        self.upright = material("walnut_veneer", size=1.1, across=False, **deep)  # on walls: grain up
        self.burr = material("walnut_veneer", size=0.8, across=False, **{**deep, "tint": (1.02, 0.84, 0.56), "value": 0.50})
        self.brass, self.old_brass = metal("brass", 0.75, 0.25), metal("brass", 0.5, 0.55)
        self.ivory = painted_panels(drawn("ceiling", ceiling_panel))
        self.velvet = velvet((0.012, 0.058, 0.036))
        self.shade, self.inlay = silk(), inlay_stuff(drawn("reed", marquetry))
        self.lining = plain("lining", (0.75, 0.60, 0.42), 0.8)
        self.opal = light_stuff((1.0, 0.52, 0.19), 1.6, "opal")


# ------------------------------------------------------------------ parts of the car


def loft(line, y0, y1, mat, step=0.05, name="vault", bay=False):
    """A profile (x, z) drawn out along the car, its face to the inside."""
    p = curve_straight(line, 0.03)
    y = np.linspace(y0, y1, round((y1 - y0) / step) + 1)
    v = np.stack([np.tile(p[:, 0], len(y)), np.repeat(y, len(p)), np.tile(p[:, 1], len(y))], 1)
    far = np.append(0, np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1)))
    uv = np.stack([np.repeat(y, len(p)), np.tile(far, len(y))], 1)
    if bay:  # one picture from rib to rib
        uv = np.stack([(uv[:, 0] - (BAYS[0] - PITCH / 2)) / PITCH, uv[:, 1] / far[-1]], 1)
    f = grid_faces(len(y), len(p))
    ob = new(name, v, f, mat, uv[f.ravel()])
    ob.data.shade_smooth()
    ob.data.set_sharp_from_angle(angle=math.radians(40))
    return ob


def side_vault(s):
    """From the cornice to the foot of the clerestory; s: -1 left, 1 right."""
    t = np.linspace(0, math.pi / 2, 24)
    return [(CX + s * (0.80 + 1.15 * math.cos(a)), 2.40 + 0.56 * math.sin(a)) for a in t]


def lit_shade(r, at, s, size=1.0, watts=5.0, stem=True):
    """The small lamp of the house: a turned brass foot and a pleated red shade. at: its foot."""
    o = Vector(at)
    k = size
    z = 0.0
    if stem:
        foot = [(0.0005, 0), (0.056, 0), (0.060, 0.004), (0.058, 0.010), (0.040, 0.016), (0.022, 0.024), (0.013, 0.040), (0.018, 0.052), (0.011, 0.066), (0.0085, 0.12), (0.014, 0.135), (0.0085, 0.150), (0.0075, 0.215), (0.013, 0.225), (0.0005, 0.232)]
        lathe([(a * k, b * k) for a, b in foot], s.brass, o, sides=40, name="lamp foot")
        z = 0.200 * k
    h, lo, hi = 0.135 * k, 0.112 * k, 0.064 * k
    t = np.linspace(0, 1, 12)
    prof = np.stack([(lo + (hi - lo) * t**0.85), z + h * t], 1)
    ob = lathe(prof, s.shade, o, sides=120, name="shade", smooth=0, marks=lambda v: {"lit": np.clip((v[:, 2] - z) / h, 0, 1)})
    v = np.array([p.co for p in ob.data.vertices])
    a = np.arctan2(v[:, 1], v[:, 0])
    v[:, :2] *= (1 + 0.020 * np.cos(a * 30))[:, None]
    ob.data.vertices.foreach_set("co", v.ravel())
    ob.data.shade_smooth()
    group(ob, "shades")
    for rad, zz in ((lo, z), (hi, z + h)):  # gold braid on both edges
        w = np.linspace(0, 2 * math.pi, 60)
        tube([o + Vector((rad * 1.012 * math.cos(q), rad * 1.012 * math.sin(q), zz)) for q in w], 0.0030 * k, plain("braid", (0.55, 0.34, 0.09), 0.6), sides=6, straight=True, closed_ends=False, name="braid")
    lamp(o + Vector((0, 0, z + h * 0.42)), watts, warm(2650), 0.018 * k, "shades")
    return ob


def side_wall(r, s, side):
    """One long side: panels below, windows in a row, inlaid pilasters between them, curtains, the rack."""
    x = XR if side > 0 else XL
    long = Y1 - Y0
    w = wall([(XR, Y1), (XR, Y0)] if side > 0 else [(XL, Y0), (XL, Y1)], 2.46, s.upright, None, 0, [Hole("box", (Y1 - y) if side > 0 else (y - Y0), SILL, 1.30, HIGH) for y in BAYS], step=0.05, uneven=0.0015, dirt=0.2)
    far = lambda y: (Y1 - y) if side > 0 else (y - Y0)
    glass_ = wet_glass(side)
    for i, y in enumerate(BAYS):
        hole = Hole("box", far(y), SILL, 1.30, HIGH)
        reveal(w, hole, 0.10, s.wood, uneven=0.0005)
        a = w.at(hole.s)
        q = lambda u, d, z, a=a: a @ Vector((u, d, z))
        face = a.to_3x3() @ Vector((0, -1, 0))
        lo, hi = SILL, SILL + HIGH
        box = lambda e, d=0.0, q=q, lo=lo, hi=hi: [q(-0.65 + e, d, lo + e), q(0.65 - e, d, lo + e), q(0.65 - e, d, hi - e), q(-0.65 + e, d, hi - e)]
        for e, d, wide, deep, mat in ((-0.022, -0.012, 0.060, 0.034, s.wood), (0.012, 0.070, 0.024, 0.030, s.brass)):
            c = box(e, d)
            for p0, p1 in zip(c, c[1:] + c[:1], strict=True):
                moulding([p0, p1], wide, deep, mat, face, round_=0.006, name="frame")
        moulding([q(-0.64, 0.070, hi - 0.33), q(0.64, 0.070, hi - 0.33)], 0.022, 0.028, s.brass, face, name="transom")
        moulding([q(0, 0.070, hi - 0.33), q(0, 0.070, hi)], 0.016, 0.024, s.brass, face, name="transom")
        pane = air(sheet([q(-0.65, 0.085, lo), q(0.65, 0.085, lo), q(0.65, 0.085, hi), q(-0.65, 0.085, hi)], glass_, step=0.6, uneven=0, name="rain"))
        group(pane, "window")
        pane.data.uv_layers[0].data.foreach_set("uv", (np.array([(l.uv[0] + i * 1.7 + side, l.uv[1]) for l in pane.data.uv_layers[0].data], np.float32)).ravel())
        block((1.42, 0.13, 0.034), s.wood, a @ Matrix.Translation((0, -0.045, lo - 0.036)), round_=0.012, rough=0.0005, step=0.05, name="sill")
        for e in (-1, 1):  # curtains, drawn right back
            curtain(q(e * 0.60 - 0.13, -0.055, hi + 0.045), q(e * 0.60 + 0.13, -0.055, hi + 0.045), HIGH + 0.10, s.velvet, folds=5, deep=0.030, gather=(0.62, 0.45, e * 0.3))
            ring_ = [q(e * (0.60 + 0.02) + 0.075 * math.cos(t), -0.055 + 0.045 * math.sin(t), lo + 0.44 + 0.02 * math.cos(t)) for t in np.linspace(0, 2 * math.pi, 24)]
            tube(ring_, 0.007, plain("gold cord", (0.50, 0.31, 0.08), 0.7), sides=8, straight=True, closed_ends=False, name="tie")
        tube([q(-0.76, -0.055, hi + 0.052), q(0.76, -0.055, hi + 0.052)], 0.009, s.brass, straight=True, sides=12, name="rail")
        # the panel under the window
        for e, wide, deep, mat in ((0.0, 0.030, 0.022, s.wood), (0.055, 0.005, 0.004, s.brass)):
            c = [q(-0.60 + e, -0.004, 0.24 + e), q(0.60 - e, -0.004, 0.24 + e), q(0.60 - e, -0.004, 0.68 - e), q(-0.60 + e, -0.004, 0.68 - e)]
            for p0, p1 in zip(c, c[1:] + c[:1], strict=True):
                moulding([p0, p1], wide, deep, mat, face, round_=0.002, name="panel")
        moon = lamp(q(0, 0.9, 1.75), 6, (0.40, 0.62, 1.0), None, "window", "AREA", q(0, -1.5, 0.5), (1.3, 0.9))
        moon.visible_transmission = moon.visible_glossy = False  # or every drop shows it
    for y in [BAYS[0] - PITCH / 2, *[v + PITCH / 2 for v in BAYS]]:  # pilasters
        if y > Y1 - 0.1:
            continue
        a = w.at(far(y))
        block((0.34, 0.030, 2.30), s.burr, a @ Matrix.Translation((0, -0.012, 1.24)), round_=0.005, rough=0.0004, step=0.08, name="pilaster")
        c = [a @ Vector(v) for v in ((-0.135, -0.0285, 0.80), (0.135, -0.0285, 0.80), (0.135, -0.0285, 1.80), (-0.135, -0.0285, 1.80))]
        card(c, s.inlay, "reed")
        block((0.36, 0.05, 0.05), s.wood, a @ Matrix.Translation((0, -0.018, 2.38)), round_=0.01, rough=0.0005, name="cap")
        # a bracket with one red shade
        p = a @ Vector((0, -0.13, 1.90))
        lathe([(0.0005, 0.018), (0.020, 0.014), (0.034, 0.005), (0.036, 0)][::-1], s.brass, a @ Matrix.Translation((0, -0.028, 1.84)) @ Matrix.Rotation(math.radians(90), 4, "X"), sides=28, name="plate")
        tube([a @ Vector((0, -0.03, 1.84)), a @ Vector((0, -0.085, 1.80)), a @ Vector((0, -0.13, 1.82)), p], 0.006, s.brass, sides=10, name="arm")
        lit_shade(r, p, s, 0.78, 3.0, stem=False)
    # skirting, dado rail, cornice
    for z, high, deep, mat in ((0.09, 0.18, 0.030, s.wood), (0.195, 0.012, 0.036, s.brass), (2.42, 0.09, 0.08, s.wood), (2.37, 0.010, 0.066, s.brass)):
        a, b = w.at(0.0), w.at(long)
        moulding([a @ Vector((0, -deep / 2 + 0.006, z)), b @ Vector((0, -deep / 2 + 0.006, z))], high, deep, mat, (-side, 0, 0), round_=0.008 if high > 0.02 else 0.002, name="long")
    # the rack
    z = 2.13
    inn = lambda d: x - side * d
    for y in [BAYS[0] - PITCH / 2, *[v + PITCH / 2 for v in BAYS]]:
        if y > Y1 - 0.1:
            continue
        tube([(inn(0.02), y, z + 0.13), (inn(0.05), y, z - 0.005), (inn(0.20), y, z - 0.012), (inn(0.36), y, z - 0.004), (inn(0.395), y, z + 0.035), (inn(0.40), y, z + 0.09)], 0.0085, s.brass, sides=12, name="bracket")
    for d, h in ((0.14, 0), (0.28, 0), (0.40, 0.08)):
        tube([(inn(d), Y0, z + h), (inn(d), Y1, z + h)], 0.0095 if h else 0.007, s.brass, sides=10, straight=True, name="rack")
    return w


def ceiling(r, s):
    for side in (-1, 1):
        v = side_vault(side)
        loft(v if side < 0 else v[::-1], Y0, Y1 + 0.1, s.ivory, bay=True)
        x = CX + side * 0.80
        # the clerestory: a band of dark blue glass, the night over the roof, with the lamps in it
        loft([(x, 2.96), (x, 3.02)] if side < 0 else [(x, 3.02), (x, 2.96)], Y0, Y1 + 0.1, s.wood)
        ob = loft([(x + side * 0.015, 3.02), (x + side * 0.015, 3.24)], Y0, Y1 + 0.1, night_glass(), 0.5)
        group(ob, "window")
        for z in (3.02, 3.24):
            moulding([(x, Y0, z), (x, Y1, z)], 0.030, 0.035, s.wood, (-side, 0, 0), name="rail")
        moulding([(x - side * 0.02, Y0, 2.965), (x - side * 0.02, Y1, 2.965)], 0.012, 0.020, s.brass, (-side, 0, 0), round_=0.003, name="line")
        for y in np.arange(Y0, Y1, PITCH / 6):
            moulding([(x, y, 3.02), (x, y, 3.24)], 0.014, 0.022, s.brass, (-side, 0, 0), round_=0.003, name="bar")
    t = np.linspace(-1, 1, 24)
    top = [(CX + 0.80 * k, 3.26 + 0.13 * (1 - k * k)) for k in t]
    loft(top, Y0, Y1 + 0.1, s.ivory, bay=True)
    for y in [BAYS[0] - PITCH / 2, *[v + PITCH / 2 for v in BAYS]]:  # ribs
        for side in (-1, 1):
            moulding([(a, y, b) for a, b in side_vault(side)], 0.045, 0.075, s.wood, (0, -1, 0), round_=0.010, name="rib")
            moulding([(a - side * 0.012, y, b - 0.022) for a, b in side_vault(side)[2:-1]], 0.006, 0.030, s.brass, (0, -1, 0), round_=0.002, name="rib line")
        moulding([(a, y, b) for a, b in top], 0.045, 0.075, s.wood, (0, -1, 0), round_=0.010, name="rib")
    for y in (1.25, 3.05, 4.85, 6.65):  # bowls of milk glass
        o = Vector((CX, y + (0.45 if y < 2 else 0), 0))
        lathe([(0.0005, 3.40), (0.075, 3.395), (0.08, 3.375), (0.03, 3.36), (0.016, 3.33), (0.016, 3.17), (0.03, 3.155), (0.20, 3.13), (0.212, 3.12), (0.205, 3.112), (0.19, 3.114)][::-1], s.brass, o, sides=48, name="fitting")
        a = np.linspace(0, math.pi / 2, 14)
        ob = lathe([(max(0.195 * math.cos(q), 0.0005), 3.118 - 0.095 * math.sin(q)) for q in a][::-1], s.opal, o, sides=48, name="bowl")
        group(air(ob), "ceiling")
        ob.visible_shadow = False
        lathe([(0.0005, 2.995), (0.012, 3.002), (0.018, 3.014), (0.012, 3.026)], s.brass, o, sides=20, name="drop")
        lamp(o + Vector((0, 0, 2.97)), 24, warm(2850), 0.15, "ceiling")


def view(r):
    """The night, on a cylinder round the eye."""
    m, n, shader = blank("night")
    t = n.add("TexImage", {"Vector": n.add("UVMap", uv_map="uv").outputs[0]}, extension="EXTEND")
    t.image = image(drawn("town", town), True)
    bright = n.between(n.add("SeparateColor", {0: t.outputs[0]}).outputs[0], 0.60, 1.0, 1.0, 3.2)
    n.put(m.node_tree.nodes["Material Output"].inputs[0], n.add("Emission", {"Color": t.outputs[0], "Strength": n.maths("MULTIPLY", bright, 0.62)}))
    lon = np.radians(np.linspace(-100, 100, 161))
    d = 40.0
    v = np.concatenate([np.stack([d * np.sin(lon), d * np.cos(lon), np.full(161, r.eye + d * math.tan(math.radians(e)))], 1) for e in (-25, 25)])
    f = grid_faces(2, 161)
    u = np.tile(np.linspace(0, 1, 161), 2)
    ob = air(group(new("night", v, f, m, np.stack([u, np.repeat([0, 1], 161)], 1)[f.ravel()]), "window"))
    ob.visible_shadow = ob.visible_diffuse = False


def end_wall(r, s, y=Y1):
    """The end of the car: a bookcase beside the door, a clock over it, and the frosted pane."""
    sheet([(XL - 0.3, y, 0), (XR + 0.3, y, 0), (XR + 0.3, y, 3.6), (XL - 0.3, y, 3.6)], s.upright, step=0.2, uneven=0.001)
    a = on(CX, y)
    half, top = 0.43, 2.10
    for x in (-half - 0.05, half + 0.05):
        moulding([a @ Vector((x, -0.03, 0)), a @ Vector((x, -0.03, top + 0.10))], 0.10, 0.07, s.burr, (0, -1, 0), name="post")
    moulding([a @ Vector((-half - 0.12, -0.035, top + 0.07)), a @ Vector((half + 0.12, -0.035, top + 0.07))], 0.13, 0.09, s.burr, (0, -1, 0), name="head")
    moulding([a @ Vector((-half - 0.12, -0.045, top + 0.14)), a @ Vector((half + 0.12, -0.045, top + 0.14))], 0.018, 0.11, s.brass, (0, -1, 0), name="head")
    block((half * 2, 0.045, 0.72), s.burr, a @ Matrix.Translation((0, -0.02, 0.36)), round_=0.004, rough=0.0005, step=0.05, name="door")
    for x in (-half + 0.055, half - 0.055):
        block((0.11, 0.045, top - 0.70), s.burr, a @ Matrix.Translation((x, -0.02, 0.70 + (top - 0.70) / 2)), round_=0.004, rough=0.0005, step=0.05, name="door")
    block((half * 2, 0.045, 0.11), s.burr, a @ Matrix.Translation((0, -0.02, top - 0.055)), round_=0.004, rough=0.0005, step=0.05, name="door")
    m, n, shader = blank("frosted")
    t = n.add("TexImage", {"Vector": n.add("UVMap", uv_map="uv").outputs[0]}, extension="EXTEND")
    t.image = image(drawn("door", behind_the_door), True)
    shader.inputs["Base Color"].default_value, shader.inputs["Roughness"].default_value = (0.02, 0.02, 0.02, 1), 0.35
    n.put(shader.inputs["Emission Color"], t.outputs[0])
    shader.inputs["Emission Strength"].default_value = 0.40
    q = lambda x, z, d=-0.012: a @ Vector((x, d, z))
    group(card([q(-half + 0.11, 0.72), q(half - 0.11, 0.72), q(half - 0.11, top - 0.11), q(-half + 0.11, top - 0.11)], m, "frosted"), "door")
    c = [q(-half + 0.11, 0.72, -0.045), q(half - 0.11, 0.72, -0.045), q(half - 0.11, top - 0.11, -0.045), q(-half + 0.11, top - 0.11, -0.045)]
    for p0, p1 in zip(c, c[1:] + c[:1], strict=True):
        moulding([p0, p1], 0.018, 0.014, s.brass, (0, -1, 0), round_=0.004, name="bead")
    block((0.05, 0.008, 0.20), s.brass, a @ Matrix.Translation((half - 0.05, -0.047, 1.02)), round_=0.003, rough=0.0003, step=0.02, name="plate")
    tube([q(half - 0.05, 1.05, -0.05), q(half - 0.05, 1.05, -0.095), q(half - 0.09, 1.05, -0.100), q(half - 0.16, 1.045, -0.095)], 0.0085, s.brass, sides=12, name="handle")
    block((half * 1.7, 0.006, 0.18), s.brass, a @ Matrix.Translation((0, -0.045, 0.13)), round_=0.002, rough=0.0003, step=0.05, name="kick")
    # the clock
    o = a @ Matrix.Translation((0, -0.05, 2.47))
    ring((0, 0), 0.135, 0.030, 0.05, s.brass, o)
    rad = 0.138
    t = np.linspace(0, 2 * math.pi, 48, endpoint=False)
    v = [(rad * math.cos(k), 0.0, rad * math.sin(k)) for k in t]
    new("clock", v, [list(range(48))], picture_stuff(drawn("clock", clock_face), 0.4, value=1.1), np.array([(0.5 + 0.5 * math.cos(k), 0.5 + 0.5 * math.sin(k)) for k in t]), at=o)


def bookcase_across(r, s, x0, x1, y, rows, top, ranks, covers=None, salt=0, dark=0.9):
    """A bookcase that stands across the car. covers: the number of the board that shows covers to you. Every other board without a rank is full of old books."""
    wide = x1 - x0
    at = on(x0, y)
    bookcase(r, at, wide, rows, 0.27, s.wood, top=top, ranks=ranks, crown=False, thick=0.036, part=[(0, 0.42) if q == 2 else (0, 1) for q in ranks])
    for k, z in enumerate(rows):
        a, b = at @ Vector((0.03, 0.012, z)), at @ Vector((wide - 0.03, 0.012, z))
        free = (rows[k + 1] if k + 1 < len(rows) else top) - z - 0.05
        if k == covers:
            n = max(1, int(wide / 0.235))
            for j in range(n):
                r.stand(at @ Vector((wide * (j + 0.5) / n, 0.085, z + 0.002)), -math.degrees(math.atan2(x0 + wide * (j + 0.5) / n, y)) * 0.6, 9, min(free - 0.02, 0.27))
        elif ranks[k] is None:
            tomes(a, b, 0.25, free, salt + k, dark=dark)
        elif ranks[k] == 2:
            tomes(a.lerp(b, 0.46), b, 0.25, free, salt + k, dark=dark)
    for z in rows:  # a brass line on the edge of each board, and a lamp under each
        block((wide - 0.05, 0.004, 0.010), s.brass, at @ Matrix.Translation((wide / 2, 0.004, z - 0.018)), round_=0.0015, rough=0.0002, step=0.05, name="line")
    block((wide + 0.05, 0.33, 0.055), s.wood, at @ Matrix.Translation((wide / 2, 0.12, top + 0.02)), round_=0.014, rough=0.0006, step=0.05, name="crown")
    block((wide + 0.03, 0.31, 0.014), s.brass, at @ Matrix.Translation((wide / 2, 0.12, top - 0.02)), round_=0.004, rough=0.0003, step=0.05, name="crown line")
    lamp(at @ Vector((wide / 2, -0.55, top + 0.15)), 6, warm(2800), None, "lamp", "AREA", at @ Vector((wide / 2, 0.1, 1.3)), (wide * 0.9, 0.05), spread=130)
    for x in (0.0, wide):  # uprights with an inlaid front
        block((0.075, 0.03, top - 0.02), s.burr, at @ Matrix.Translation((x, -0.010, top / 2)), round_=0.006, rough=0.0004, step=0.06, name="stile")
        block((0.006, 0.004, top - 0.30), s.brass, at @ Matrix.Translation((x, -0.0265, top / 2)), round_=0.001, rough=0.0002, step=0.1, name="stile line")


def side_table(r, s, x, y, wide=0.52, deep=0.62):
    """A small table that is fixed to the wall under a window, with its lamp."""
    side = 1 if x > CX else -1
    block((wide, deep, 0.028), s.burr, (x, y, 0.705), round_=0.010, rough=0.0004, step=0.03, name="table")
    block((wide + 0.008, deep + 0.008, 0.012), s.brass, (x, y, 0.692), round_=0.004, rough=0.0003, step=0.04, name="edge")
    lathe([(0.0005, 0), (0.15, 0.002), (0.155, 0.014), (0.05, 0.035), (0.026, 0.06), (0.024, 0.35), (0.032, 0.38), (0.024, 0.41), (0.026, 0.62), (0.07, 0.69)], s.brass, (x - side * 0.12, y, 0), sides=36, name="leg")


def near_table(r, s, x=0.25, y=1.62, turn=-5):
    z, wide, deep = 0.72, 1.12, 0.78
    m = on(x, y, turn)
    p = lambda dx, dy, h=0.0: m @ Vector((dx, dy, z + h))
    top = stained(s.burr, [(-0.40, -0.02, 0.036, 0.35), (-0.36, 0.20, 0.036, 0.25)], 0.2, 0.35)
    block((wide, deep, 0.034), top, m @ Matrix.Translation((0, 0, z - 0.017)), round_=0.012, rough=0.0005, step=0.02, name="top", worn=0.6)
    block((wide + 0.010, deep + 0.010, 0.014), s.brass, m @ Matrix.Translation((0, 0, z - 0.020)), round_=0.005, rough=0.0003, step=0.04, name="edge")
    for e, t in ((0.035, 0.005), (0.048, 0.002)):  # brass let into the top
        for a, b in (((-1, -1), (1, -1)), ((1, -1), (1, 1)), ((1, 1), (-1, 1)), ((-1, 1), (-1, -1))):
            c = [p(k[0] * (wide / 2 - e), k[1] * (deep / 2 - e), 0.0004) for k in (a, b)]
            moulding(c, t, 0.0012, s.brass, (0, 0, 1), round_=0.0003, rough=0, name="let in")
    lathe([(0.0005, 0), (0.24, 0.002), (0.25, 0.020), (0.10, 0.05), (0.045, 0.09), (0.040, 0.45), (0.055, 0.49), (0.040, 0.53), (0.045, 0.62), (0.16, 0.685)], s.wood, (x, y, 0), sides=44, name="leg")
    book_rest(r, p(-0.215, 0.075), 0.325, s.wood, turn=turn + 9, lean=42)
    book_rest(r, p(0.140, 0.075), 0.325, s.wood, turn=turn - 7, lean=42)
    return p, turn


def folded_map(at, wide=0.60, high=0.40, folds=(4, 2)):
    """The map, spread out again after it has been folded for a long time: its creases still stand up. at: matrix, flat, x to the right."""
    n, m_ = 65, 41
    u, v = np.meshgrid(np.linspace(0, 1, n), np.linspace(0, 1, m_))
    u, v = u.ravel(), v.ravel()
    zig = lambda t, k: np.abs((t * k / 2) % 1 - 0.5) * 2
    z = 0.0015 + 0.011 * zig(u, folds[0]) * (0.6 + 0.4 * v) + 0.006 * zig(v + 0.5, folds[1]) + 0.012 * np.clip((u - 0.88) / 0.12, 0, 1) ** 2 * v
    f = grid_faces(m_, n)
    m = picture_stuff(drawn("map", rail_map), 0.8, bump=0.15)
    return new("map", np.stack([(u - 0.5) * wide, (v - 0.5) * high, z], 1), f, m, np.stack([u, v], 1)[f.ravel()], at=at)


def tumbler(at, drink=(0.93, 0.62, 0.22), full=0.34):
    """A heavy cut glass with two fingers of whisky."""
    o, g = Vector(at), glass(thick=True, wavy=0.0)
    ob = lathe([(0.0005, 0), (0.033, 0), (0.0365, 0.004), (0.038, 0.030), (0.0395, 0.086), (0.0385, 0.088), (0.0372, 0.086), (0.0350, 0.030), (0.033, 0.016), (0.0005, 0.014)], g, o, sides=72, name="tumbler", smooth=20)
    v = np.array([p.co for p in ob.data.vertices])
    a, d = np.arctan2(v[:, 1], v[:, 0]), np.hypot(v[:, 0], v[:, 1])
    cut = (np.abs((a / (2 * math.pi) * 14 + v[:, 2] * 12) % 1 - 0.5) + np.abs((a / (2 * math.pi) * 14 - v[:, 2] * 12) % 1 - 0.5)) * (d > 0.0362) * (v[:, 2] < 0.05) * (v[:, 2] > 0.003)
    v[:, :2] *= (1 - 0.03 * cut)[:, None]
    ob.data.vertices.foreach_set("co", v.ravel())
    liquid = glass(tint=drink, thick=True, wavy=0.0)
    lathe([(0.0005, 0.0145), (0.0326, 0.0165), (0.0348, 0.030), (0.0356, 0.088 * full + 0.012), (0.0005, 0.088 * full + 0.012)], liquid, o, sides=60, name="whisky")


def lips(at, turn=0.0):
    """Lipstick on the rim of a tumbler that stands at `at`; turn: which side."""
    path = library.GR / "tmp" / "drawn" / "thriller-lips.png"
    if not path.exists():
        a = np.zeros((160, 320), np.float32)
        t = np.linspace(-1, 1, 60)
        up, lo = 62 - 40 * (1 - t**2) ** 0.8 + 16 * np.exp(-((t / 0.18) ** 2)), 66 + 52 * (1 - t**2) ** 0.7
        cv2.fillPoly(a, [np.vstack([np.stack([160 + 140 * t, up], 1), np.stack([160 + 140 * t, lo], 1)[::-1]]).astype(np.int32)], 1.0, cv2.LINE_AA)
        r = np.random.default_rng(3)
        lines = np.clip(cv2.GaussianBlur(r.normal(0, 1, (160, 320)).astype(np.float32), (1, 41), 0.8, sigmaY=14) * 3.2 + 0.75, 0.1, 1)
        a = cv2.GaussianBlur(a * lines, (0, 0), 1.2) * 0.9
        cv2.imwrite(str(path), np.dstack([np.full_like(a, 26), np.full_like(a, 12), np.full_like(a, 168), a * 255]).astype(np.uint8))
    n, m_ = 13, 7
    u, v = np.meshgrid(np.linspace(0, 1, n), np.linspace(0, 1, m_))
    u, v = u.ravel(), v.ravel()
    a, z = np.radians(turn - 90 + (u - 0.5) * 52), 0.066 + 0.0195 * v
    rad = 0.0381 + (z - 0.030) / 0.056 * 0.0015 + 0.0004
    f = grid_faces(m_, n)
    return new("lips", np.stack([at[0] + rad * np.cos(a), at[1] + rad * np.sin(a), at[2] + z], 1), f, cut_picture(path, 0.4), np.stack([u, v], 1)[f.ravel()])


def glove(at, size=0.30, colour=(0.50, 0.40, 0.27), salt=0):
    """A lady's long glove, put down and forgotten. at: matrix, lying flat, its fingers to +y."""
    h, w = 600, 300
    a = np.zeros((h, w), np.uint8)
    cv2.fillPoly(a, [np.array([(92, 590), (104, 400), (84, 300), (88, 205), (214, 205), (222, 300), (200, 400), (212, 590)])], 255)
    for x0, y0, x1, y1, t in ((102, 225, 88, 92, 26), (134, 215, 130, 40, 28), (166, 215, 172, 48, 28), (198, 225, 214, 104, 24), (104, 330, 44, 226, 30)):
        cv2.line(a, (x0, y0), (x1, y1), 255, t, cv2.LINE_AA)
    d = cv2.distanceTransform((a > 127).astype(np.uint8), cv2.DIST_L2, 5)
    d = np.minimum(d, 15) / 15
    step = 4
    d = d[::step, ::step]
    n, m_ = d.shape[1], d.shape[0]
    k = size / h * step
    x, y = np.meshgrid((np.arange(n) - n / 2) * k, (m_ / 2 - np.arange(m_)) * k)
    p = np.stack([x.ravel(), y.ravel(), np.zeros(n * m_)], 1)
    fold = noise3(p * [1.0, 2.4, 1], 26, salt, 2) * 0.004 + 0.004 * np.sin(y.ravel() * 95 + 6 * x.ravel() * 20) * np.clip(-y.ravel() / size * 3, 0, 1)
    p[:, 2] = 0.002 + np.sqrt(d.ravel()) * (0.0075 + fold)
    p[:, 0] += 0.10 * np.clip(-p[:, 1] - 0.02, 0, 1) ** 1.3  # the arm of it bends away
    f = grid_faces(m_, n)
    f = f[(d.ravel()[f] > 0).all(1)][:, ::-1]
    bpy.context.view_layer.update()  # it lies on what is under it
    deps, up = bpy.context.evaluated_depsgraph_get(), Vector((0, 0, 1))
    q = np.array([at @ Vector(v) for v in p])
    for i in np.unique(f):
        hit, spot, *_ = bpy.context.scene.ray_cast(deps, Vector((q[i, 0], q[i, 1], q[i, 2] + 0.2)), -up, distance=0.5)
        q[i, 2] = (spot.z if hit else q[i, 2]) + p[i, 2]
    p, at = q, None
    ob = new("glove", p, f, plain("kid", colour, 0.5, vary=0.10, bump=0.3, grain=200, sheen=(0.8, 0.7, 0.55)), at=at)
    s_ = ob.modifiers.new("soft", "SUBSURF")
    s_.levels = s_.render_levels = 1
    return ob


def walking_stick(a, b, s):
    """Black wood with a silver knob and a ferrule."""
    a, b = Vector(a), Vector(b)
    tube([a, b], [0.0085, 0.0125], plain("ebony", (0.018, 0.012, 0.009), 0.22, coat=0.6), sides=16, straight=True, name="stick")
    turn = (b - a).to_track_quat("Z", "Y").to_matrix().to_4x4()
    t = np.linspace(0.3, math.pi, 14)
    lathe([(0.0135, -0.05), (0.0150, -0.045), (0.0145, 0.0), (0.011, 0.006), *[(max(0.024 * math.sin(q), 0.0005), 0.028 - 0.024 * math.cos(q)) for q in t]], metal("silver", 0.75, 0.25), Matrix.Translation(b) @ turn, sides=28, name="knob")
    tube([a, a.lerp(b, 0.03)], 0.0095, s.old_brass, sides=14, straight=True, name="ferrule")


def decanter(at):
    lathe([(0.0005, 0), (0.050, 0), (0.055, 0.005), (0.058, 0.09), (0.052, 0.120), (0.022, 0.150), (0.016, 0.170), (0.017, 0.215), (0.026, 0.222), (0.024, 0.226), (0.012, 0.222), (0.012, 0.170), (0.047, 0.115), (0.052, 0.09), (0.050, 0.014), (0.0005, 0.012)], glass(thick=True, wavy=0.0), at, sides=8, name="decanter", smooth=0)
    lathe([(0.0005, 0.0125), (0.0485, 0.0145), (0.0505, 0.075), (0.0005, 0.075)], glass(tint=(0.93, 0.62, 0.22), thick=True, wavy=0.0), at, sides=8, name="whisky", smooth=0)
    t = np.linspace(0.12, math.pi, 12)
    lathe([(0.0115, 0.190), (0.0125, 0.224), *[(max(0.026 * math.sin(a), 0.0005), 0.250 - 0.026 * math.cos(a)) for a in t]], glass(thick=True, wavy=0.0), at, sides=10, name="stopper", smooth=0)


def pencil(a, b, colour=(0.45, 0.012, 0.010)):
    a, b = Vector(a), Vector(b)
    w = (b - a).normalized()
    tube([a + w * 0.018, b], 0.0036, plain("red pencil", colour, 0.3, coat=0.4), sides=6, straight=True, name="pencil")
    tube([a + w * 0.004, a + w * 0.018], [0.0012, 0.0036], plain("bare wood", (0.55, 0.36, 0.19), 0.7), sides=6, straight=True, name="point")
    tube([a, a + w * 0.004], [0.0002, 0.0012], plain("lead", colour, 0.5), sides=6, straight=True, name="lead")


def case(at, wide, deep, high, colour, brass, straps=True):
    """A leather suitcase lying or standing: round corners, a seam where it opens, straps, brass locks, a handle on its front (-y). at: matrix of the middle of its foot."""
    m = plain(f"hide-{colour}", colour, 0.42, vary=0.18, bump=0.7, grain=130, worn=0.8, dust=0.15, coat=0.12)
    dark = plain("strap", tuple(c * 0.45 for c in colour), 0.5, vary=0.15, bump=0.5, grain=150, worn=0.6)
    t = lambda x, y, z: at @ Matrix.Translation((x, y, z))
    block((wide, deep, high * 0.62), m, t(0, 0, high * 0.31), round_=0.020, rough=0.0012, step=0.03, name="case")
    block((wide + 0.004, deep + 0.004, high * 0.375), m, t(0, 0, high * 0.812), round_=0.020, rough=0.0012, step=0.03, name="lid")
    if straps:
        for x in (-0.29, 0.29):
            block((0.034, deep + 0.012, high + 0.008), dark, t(x * wide, 0, high / 2), round_=0.016, rough=0.0006, step=0.03, name="strap")
            block((0.044, 0.006, 0.030), brass, t(x * wide, -deep / 2 - 0.007, high * 0.62), round_=0.002, rough=0.0002, step=0.01, name="buckle")
    for x in (-0.17, 0.17):
        block((0.030, 0.007, 0.036), brass, t(x * wide, -deep / 2 - 0.003, high * 0.62), round_=0.002, rough=0.0002, step=0.01, name="lock")
    tube([at @ Vector((x, -deep / 2 + y, high * 0.55)) for x, y in ((-0.065, -0.002), (-0.060, -0.022), (-0.03, -0.034), (0.03, -0.034), (0.060, -0.022), (0.065, -0.002))], 0.0085, dark, sides=12, name="handle")
    for x in (-1, 1):
        for y in (-1, 1):
            for z in (0, 1):
                block((0.036, 0.036, 0.036), brass, t(x * (wide / 2 - 0.013), y * (deep / 2 - 0.013), 0.013 + z * (high - 0.026)), round_=0.016, rough=0.0003, step=0.01, name="corner")


def near_things(r, s, p, turn):
    """On the table before you: the map with one place circled, the watch, a glass, the lamp."""
    m = on(*p(0, 0, 0)[:2], turn, p(0, 0, 0.0008).z)
    folded_map(m @ Matrix.Translation((-0.075, -0.165, 0)) @ Matrix.Rotation(math.radians(4), 4, "Z"), 0.58, 0.385)
    pencil(p(0.075, -0.255, 0.013), p(0.19, -0.335, 0.013))
    watch = m @ Matrix.Translation((0.305, -0.275, 0.0))  # its lid has been left open: a quarter to twelve
    lathe([(0.0005, 0), (0.020, 0.0005), (0.0255, 0.004), (0.0262, 0.007), (0.0255, 0.010), (0.0235, 0.0112), (0.0228, 0.0100), (0.0005, 0.0100)], s.brass, watch, sides=64, name="watch")
    t = np.linspace(0, 2 * math.pi, 48, endpoint=False)
    face = watch @ Matrix.Translation((0, 0, 0.0104)) @ Matrix.Rotation(math.radians(-14), 4, "Z")
    new("watch face", [(0.0228 * math.cos(k), 0.0228 * math.sin(k), 0) for k in t], [list(range(48))], picture_stuff(drawn("clock", clock_face), 0.35), np.array([(0.5 + 0.5 * math.cos(k), 0.5 + 0.5 * math.sin(k)) for k in t]), at=face)
    tube([watch @ Vector((0, 0.025, 0.006)), watch @ Vector((0, 0.034, 0.006))], 0.0032, s.brass, sides=12, straight=True, name="crown")
    tube([watch @ Vector((0.0075 * math.sin(k), 0.038 - 0.0065 * math.cos(k), 0.006)) for k in np.linspace(0.3, 6.0, 24)], 0.0012, s.brass, sides=8, straight=True, name="bow")
    line = curve([watch @ Vector(v) for v in ((0, 0.044, 0.004), (0.03, 0.055, 0.002), (0.055, 0.03, 0.002), (0.085, 0.035, 0.002), (0.10, 0.005, 0.002), (0.075, -0.012, 0.002), (0.05, 0.004, 0.002))], 90)
    for k in range(0, 88, 2):  # its chain
        tube([line[k], line[k + 1]], 0.0013 if k % 4 else 0.0009, s.brass, sides=6, straight=True, name="chain")
    tumbler(p(-0.475, 0.14))
    tumbler(p(-0.500, 0.015), full=0.20)
    lips(p(-0.500, 0.015), 12)
    for k, (x, y, t) in enumerate(((0.395, -0.125, -14), (0.455, -0.170, -31))):  # what is left of a telegram
        q = m @ Matrix.Translation((x, y, 0.0015 + 0.001 * k)) @ Matrix.Rotation(math.radians(t), 4, "Z")
        ob = card([q @ Vector(v) for v in ((-0.108, -0.066, 0), (0.108, -0.066, 0), (0.108, 0.066, 0), (-0.108, 0.066, 0))], cut_picture(drawn(f"telegram{k}", telegram, k)), "telegram", 10, 14, lambda u, v: 0.006 * (2 * u - 1) ** 4 + 0.004 * np.sin(u * 5 + v * 3) ** 2)
        ob.data.shade_smooth()
    # a passport that is not ours to open, a key with a brass tag
    pas = m @ Matrix.Translation((-0.455, -0.135, 0.0)) @ Matrix.Rotation(math.radians(17), 4, "Z")
    block((0.088, 0.125, 0.006), plain("passport", (0.090, 0.010, 0.012), 0.45, vary=0.12, bump=0.5, grain=170, worn=0.7), pas @ Matrix.Translation((0, 0, 0.0038)), round_=0.0028, rough=0.0004, step=0.008, name="passport")
    gilt = metal("gold", 0.6, 0.35)
    t = np.linspace(0, 2 * math.pi, 40)
    tube([pas @ Vector((0.017 * math.cos(k), 0.012 + 0.017 * math.sin(k), 0.0070)) for k in t], 0.0007, gilt, sides=5, straight=True, closed_ends=False, name="crest")
    for k in range(8):
        q = k * math.pi / 4
        tube([pas @ Vector((0.005 * math.cos(q), 0.012 + 0.005 * math.sin(q), 0.0070)), pas @ Vector((0.014 * math.cos(q), 0.012 + 0.014 * math.sin(q), 0.0070))], 0.0008, gilt, sides=5, straight=True, name="crest")
    for y, w in ((0.043, 0.052), (-0.026, 0.040), (-0.034, 0.028)):
        block((w, 0.0032, 0.0006), gilt, pas @ Matrix.Translation((0, y, 0.0071)), round_=0.0002, rough=0, step=0.01, name="line")
    key = m @ Matrix.Translation((-0.37, -0.285, 0.0)) @ Matrix.Rotation(math.radians(-28), 4, "Z")
    tube([key @ Vector((x, 0, 0.004)) for x in (-0.055, 0.0)], 0.0028, s.old_brass, sides=10, straight=True, name="key")
    tube([key @ Vector((0.011 + 0.012 * math.cos(k), 0.012 * math.sin(k), 0.004)) for k in t], 0.0026, s.old_brass, sides=8, straight=True, closed_ends=False, name="bow")
    for x in (-0.052, -0.043):
        block((0.005, 0.014, 0.0035), s.old_brass, key @ Matrix.Translation((x, -0.008, 0.004)), round_=0.0008, rough=0.0001, step=0.005, name="bit")
    lathe([(0.0005, 0), (0.021, 0), (0.0215, 0.0015), (0.021, 0.003), (0.0005, 0.003)], s.brass, key @ Matrix.Translation((0.046, 0.012, 0.001)), sides=40, name="tag")
    lit_shade(r, p(0.485, 0.18), s, 1.15, 4.2)


def tub_chair(at, turn, s, wide=0.86, deep=0.84, back=0.98, arm=0.64):
    """A deep round chair of the saloon: one shell of green velvet in upright channels that runs from arm to arm, a fat seat, a gold cord, brass feet. Front to -y."""
    m = on(*at[:2], turn, at[2] if len(at) > 2 else 0)
    rx, ry, thick = wide / 2 - 0.065, 0.36, 0.115
    # the line of the shell seen from above: straight arms, round at the back
    t = np.linspace(0, 1, 40)
    arc = np.linspace(math.pi, 0, 90)
    line = np.vstack([np.stack([np.full(40, -rx), -0.36 + t * 0.36], 1)[:-1], np.stack([rx * np.cos(arc), ry * np.sin(arc)], 1), np.stack([np.full(40, rx), -t * 0.36], 1)[1:]])
    line = curve_straight(line, 0.0085)
    n = len(line)
    way = np.gradient(line, axis=0)
    way /= np.linalg.norm(way, axis=1, keepdims=True)
    inn = np.stack([way[:, 1], -way[:, 0]], 1)  # to the inside
    far = np.linspace(0, 1, n)
    rise = np.clip((0.5 - np.abs(far - 0.5)) / 0.36, 0, 1)
    top = arm + (back - arm) * (rise * rise * (3 - 2 * rise))
    channels = 25
    pleat = np.abs(np.sin(far * math.pi * channels)) ** 0.55
    shell = []
    for k in range(n):
        end = min(k, n - 1 - k) * 0.0085  # the front of the arms is round too
        slim = math.sqrt(max(0.0, 1 - max(0.0, 1 - end / 0.055) ** 2))
        h, foot, half = top[k] - 0.055 * (1 - slim), 0.27, thick / 2 * (0.25 + 0.75 * slim)
        lean = lambda z: 0.055 * max(0.0, (z - 0.45)) / 0.5 * rise[k]
        pts = []
        for z in np.linspace(foot, h - 0.055, 14):
            belly = 0.012 * math.sin(math.pi * (z - foot) / (h - foot))
            pts.append((half + belly + 0.017 * (pleat[k] - 0.6) * slim - lean(z), z))
        for a in np.linspace(0, math.pi, 9)[1:-1]:
            pts.append((math.cos(a) * (half + 0.012 + 0.012 * (pleat[k] - 0.6) * slim * (1 if a < 1.8 else 0)) - lean(h), h - 0.055 + 0.055 * math.sin(a) * (0.94 + 0.06 * pleat[k])))
        for z in np.linspace(h - 0.055, 0.115, 10):
            pts.append((-half - lean(z) * 0.9, z))
        shell.append([(*(line[k] + inn[k] * d), z) for d, z in pts])
    shell = np.array(shell)
    c = shell.shape[1]
    f = grid_faces(n, c)[:, ::-1]
    v = shell.reshape(-1, 3) + np.stack([noise3(shell.reshape(-1, 3), 7, q) for q in range(3)], 1) * 0.004
    ob = new("shell", v, [*f.tolist(), list(range(c)), list(range(len(v) - c, len(v)))[::-1]], s.velvet, at=m)
    ob.data.shade_smooth()
    # gold cord along the outer edge of the top
    tube([m @ Vector((*(line[k] - inn[k] * (thick / 2 + 0.004 + 0.05 * rise[k])), top[k] - 0.062)) for k in range(6, n - 6, 3)], 0.0055, plain("gold cord", (0.50, 0.31, 0.08), 0.7), sides=8, straight=True, name="piping")

    def seat(p, big=0.64, long=0.70):  # a cushion: square in front, round at the back, fat in the middle, with the dent of somebody
        x, y = p[:, 0] / big * 2, p[:, 1] / long * 2
        q = p.copy()
        q[:, 0] *= 1 - 0.34 * np.clip(y, 0, 1) ** 2.2 - 0.03 * np.clip(-y, 0, 1) ** 4
        swell = np.clip(1 - x**2, 0, 1) ** 0.5 * np.clip(1 - y**2, 0, 1) ** 0.5
        q[:, 2] += np.where(p[:, 2] > 0, 0.050 * swell - 0.030 * np.exp(-(x**2 + (y - 0.1) ** 2) / 0.35), 0) + noise3(q * [1, 1, 0], 6, 5) * 0.004
        q[:, 1] -= 0.018 * (1 - x**2) * (p[:, 1] < -long * 0.4)
        return q

    block((0.64, 0.70, 0.15), s.velvet, m @ Matrix.Translation((0, -0.055, 0.40)), shape=seat, round_=0.045, rough=0.001, step=0.02, name="seat")
    block((0.66, 0.66, 0.18), s.velvet, m @ Matrix.Translation((0, -0.045, 0.225)), round_=0.03, rough=0.001, step=0.03, name="base", shape=lambda p: np.stack([p[:, 0] * (1 - 0.34 * np.clip(p[:, 1] / 0.33, 0, 1) ** 2.2), p[:, 1], p[:, 2]], 1))
    for x, y in ((-0.35, -0.33), (0.35, -0.33), (-0.22, 0.24), (0.22, 0.24)):
        lathe([(0.0005, 0), (0.016, 0.001), (0.018, 0.02), (0.027, 0.10), (0.030, 0.128), (0.0005, 0.130)], s.brass, m @ Vector((x, y, 0)), sides=24, name="foot")
    return m


def chairs(r, s):
    if L == "b":
        a = tub_chair((1.62, 4.78), -20, s)
        b = tub_chair((1.86, 3.00), -66, s)
        c = model("chesterfield_chair", (-0.66, 3.36, 0), 32, size=1.04, cover=OX, rough=1.2)
        tub_chair((1.85, 5.95 + 0.72), -8, s)
        tub_chair((-0.75, 6.4), 40, s)
        r.stand(a @ Vector((0.02, 0.06, 0.505)), -20, 24, 0.23)
        glove(b @ Matrix.Translation((-0.15, -0.21, 0.508)) @ Matrix.Rotation(math.radians(24), 4, "Z"))
        r.stand(b @ Vector((0.02, 0.12, 0.515)), -46, 26, 0.23)
        w = c.root.matrix_world
        r.stand(w @ Vector((0.05, 0.02, 0.40)), 22, 28, 0.22)
        cushion(w @ Matrix.Translation((-0.20, 0.12, 0.56)) @ Matrix.Rotation(math.radians(62), 4, "X") @ Matrix.Rotation(math.radians(-10), 4, "Z"), 0.36, stuff_=s.velvet)
    else:
        for x, y, t in ((1.35, 3.75, -38), (-1.05, 3.65, 36), (1.35, 7.0, -14), (-1.2, 7.1, 12)):
            tub_chair((x, y), t, s)


def build(r):
    r.look, r.air = ((9, -1) if L == "b" else (1, -1)), "dust"
    s = Stuffs()
    sheet([(XL - 0.1, Y0, 0), (XR + 0.1, Y0, 0), (XR + 0.1, Y1 + 0.1, 0), (XL - 0.1, Y1 + 0.1, 0)], carpet_stuff(drawn("carpet", green_carpet)), step=0.05, uneven=0.004)
    sheet([(XR + 0.2, Y0, 0), (XL - 0.2, Y0, 0), (XL - 0.2, Y0, 3.6), (XR + 0.2, Y0, 3.6)], s.upright, step=0.3, uneven=0.001)
    ceiling(r, s)
    walls = [side_wall(r, s, k) for k in (-1, 1)]
    view(r)
    end_wall(r, s)
    chairs(r, s)
    near_things(r, s, *near_table(r, s))
    if L == "b":
        rows = [0.13, 0.46, 0.79, 1.12, 1.45, 1.78]
        bookcase_across(r, s, XL + 0.06, -0.02, 4.35, rows, 2.14, [None, None, 2, None, 1, None], covers=3, salt=10)
        bookcase_across(r, s, CX + 0.62, XR - 0.05, Y1 - 0.30, rows, 2.14, [None] * 6, salt=30)
        bookcase_across(r, s, XL + 0.05, CX - 0.62, Y1 - 0.30, rows, 2.14, [None] * 6, salt=40)
        side_table(r, s, XR - 0.33, 3.90)
        lit_shade(r, (XR - 0.22, 3.98, 0.72), s, 1.0, 6)
        side_table(r, s, XR - 0.33, 2.02)
        lit_shade(r, (XR - 0.20, 2.10, 0.72), s, 1.0, 6)
        tumbler((XR - 0.42, 1.92, 0.72))
        side_table(r, s, XL + 0.33, 2.15)
        lit_shade(r, (XL + 0.20, 2.22, 0.72), s, 1.0, 6)
        tub_chair((-0.93, 1.02), 158, s)
        side_table(r, s, XR - 0.33, 6.0)
        lit_shade(r, (XR - 0.22, 6.0, 0.72), s, 1.0, 6)
    else:
        rows = [0.13, 0.46, 0.79, 1.12, 1.45, 1.78]
        bookcase_across(r, s, XL + 0.06, CX - 0.62, 5.0, rows, 2.14, [None, None, None, None, 1, None], covers=3, salt=10)
        bookcase_across(r, s, CX + 0.62, XR - 0.06, 5.0, rows, 2.14, [None, None, None, None, 2, None], covers=3, salt=20)
        t = np.linspace(0, math.pi, 40)
        moulding([(CX - 0.62, 5.0, 0), (CX - 0.62, 5.0, 2.1), *[(CX - 0.62 * math.cos(a), 5.0, 2.12 + 0.55 * math.sin(a)) for a in t], (CX + 0.62, 5.0, 2.1), (CX + 0.62, 5.0, 0)], 0.09, 0.10, s.burr, (0, -1, 0), name="arch")
        for x in (XL + 0.35, XR - 0.35):
            side_table(r, s, x, 2.75)
            lit_shade(r, (x, 2.75, 0.72), s, 1.0, 6)
            lit_shade(r, (x, 6.1, 0.72), s, 1.0, 6)
    # what travels along
    lie = lambda y, side=1, t=0, z=2.142: on((XR - 0.215) if side > 0 else XL + 0.215, y, -90 * side + t, z)
    case(lie(3.42), 0.62, 0.36, 0.19, (0.17, 0.060, 0.022), s.old_brass)
    case(lie(3.38, t=4, z=2.336), 0.46, 0.30, 0.13, (0.030, 0.045, 0.030), s.old_brass, straps=False)
    up = on(XR - 0.235, 4.36, 6, 2.142 + 0.155) @ Matrix.Rotation(math.radians(-90), 4, "X")  # the one that nobody has asked for, on its foot, its broad side to you
    case(up, 0.44, 0.31, 0.135, (0.150, 0.052, 0.020), s.brass)
    for k, (x, y, t, big) in enumerate(((-0.115, 0.035, 12, 0.105), (0.02, -0.055, -8, 0.115), (0.115, 0.075, 20, 0.095))):
        q = up @ Matrix.Translation((x, y, -0.0025)) @ Matrix.Rotation(math.radians(180), 4, "X") @ Matrix.Rotation(math.radians(t), 4, "Z")
        card([q @ Vector(v) for v in ((-big / 2, -big / 2, 0), (big / 2, -big / 2, 0), (big / 2, big / 2, 0), (-big / 2, big / 2, 0))], cut_picture(drawn(f"label{k}", luggage_label, k), 0.55), "label")
    unlit(lamp((XR - 0.75, 3.55, 2.50), 2.2, warm(2800), 0.06, "shades"), [])  # a breath of light for it
    walking_stick((XR - 0.36, 5.55, 2.158), (XR - 0.33, 4.66, 2.160), s)
    case(lie(2.1), 0.64, 0.36, 0.20, (0.10, 0.034, 0.016), s.old_brass)
    case(lie(5.50), 0.60, 0.36, 0.21, (0.085, 0.030, 0.014), s.old_brass)
    model("bowler_hat", (XR - 0.23, 6.15, 2.142), 20)
    case(lie(6.8), 0.60, 0.36, 0.18, (0.20, 0.090, 0.035), s.old_brass)
    case(lie(2.3, -1), 0.66, 0.36, 0.20, (0.13, 0.045, 0.020), s.old_brass)
    case(lie(3.2, -1, 3), 0.52, 0.34, 0.17, (0.045, 0.050, 0.030), s.old_brass)
    # a small table beside the leather chair: a decanter, a glass
    o = (0.10, 3.62, 0)
    lathe([(0.0005, 0), (0.13, 0.002), (0.135, 0.014), (0.05, 0.035), (0.020, 0.06), (0.017, 0.30), (0.026, 0.33), (0.017, 0.36), (0.022, 0.50), (0.17, 0.545), (0.20, 0.548), (0.205, 0.558), (0.20, 0.568), (0.0005, 0.568)], s.brass, o, sides=64, name="round table")
    decanter((0.05, 3.68, 0.569))
    tumbler((0.15, 3.57, 0.569))
    w, y = walls[1], BAYS[2]
    a = w.at(Y1 - y)
    r.pane([a @ Vector((u, 0.085, z)) for u, z in ((-0.62, SILL + HIGH), (0.62, SILL + HIGH), (0.62, 1.00), (-0.62, 1.00))], "rain")
    # true colours: the lamps are a little less orange than real ones, so that plush stays green, the carpet too, and the night blue
    r.how.update(exposure=3.12, white=(0.89, 1.0, 1.30), weights={"ceiling": (0.155, 0.19, 0.245), "shades": (1.42, 1.86, 2.40), "lamp": (0.85, 1.0, 1.4), "window": (0.70, 0.77, 0.86), "door": (0.80, 0.80, 0.62)})
