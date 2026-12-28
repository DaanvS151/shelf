"""Things drawn by ourselves: maps, star charts, letters, sketches, rugs. No writing that says anything, no art of others.

    python papers.py FOLDER            one of each, to look at
    papers.old_map(path, seed=3)       from a room; every function writes a .png and gives its path
"""

import math
import sys
from pathlib import Path

import cv2
import numpy as np

INK, RED, BLUE, GREEN = (52, 36, 24), (128, 38, 26), (44, 66, 92), (70, 82, 48)


def soft(r, h, w, spots):
    g = r.normal(0, 1, (max(2, round(spots * h / w)), max(2, spots))).astype(np.float32)
    return cv2.resize(g, (w, h), interpolation=cv2.INTER_CUBIC)


def parchment(r, w, h, tone=(214, 190, 146), age=1.0):
    """Old paper: fibres, stains, browned edges."""
    base = np.array(tone, np.float32)
    n = soft(r, h, w, 5) * 0.045 + soft(r, h, w, 24) * 0.025 + soft(r, h, w, 180) * 0.018 + r.normal(0, 0.012, (h, w))
    y, x = np.mgrid[0:h, 0:w].astype(np.float32)
    rim = np.minimum(np.minimum(x, w - x), np.minimum(y, h - y)) / min(w, h)
    dark = np.exp(-rim * 16) * 0.32 + np.clip(soft(r, h, w, 7) - 1.1, 0, 1) * 0.16
    a = base[None, None] * (1 + n * age)[..., None] * (1 - (dark * age)[..., None] * np.array([0.55, 0.8, 1.0]))
    return np.clip(a, 0, 255)


class Pen:
    """Ink on paper, in a hand that is not quite steady."""

    def __init__(self, r, paper):
        self.r, self.paper, self.h, self.w = r, paper, *paper.shape[:2]
        self.ink = np.zeros((self.h, self.w, 3), np.float32)  # how much, by colour, is taken away

    def line(self, pts, colour=INK, wide=2.0, shaky=0.8, closed=False):
        p = np.asarray(pts, float)
        if closed:
            p = np.vstack([p, p[:1]])
        far = np.append(0, np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1)))
        n = max(2, int(far[-1] / 6))
        s = np.linspace(0, far[-1], n)
        q = np.stack([np.interp(s, far, p[:, k]) for k in (0, 1)], 1)
        if n > 6 and shaky:
            q += np.stack([np.interp(s, np.linspace(0, far[-1], n // 5 + 2), self.r.normal(0, shaky, n // 5 + 2)) for _ in range(2)], 1)
        strong = np.zeros((self.h, self.w), np.uint8)
        cv2.polylines(strong, [np.round(q * 16).astype(np.int32)], False, 255, max(1, round(wide)), cv2.LINE_AA, 4)
        self.add(strong, colour, min(1.0, wide) if wide < 1 else 1)

    def fill(self, pts, colour, share=0.4):
        m = np.zeros((self.h, self.w), np.uint8)
        cv2.fillPoly(m, [np.round(np.asarray(pts) * 16).astype(np.int32)], 255, cv2.LINE_AA, 4)
        self.add(m, colour, share)

    def add(self, mask, colour, share=1.0):
        take = 1 - np.array(colour, np.float32) / 255
        self.ink = np.maximum(self.ink, mask[..., None].astype(np.float32) / 255 * share * take)

    def circle(self, c, rad, **how):
        t = np.linspace(0, 2 * math.pi, max(16, int(rad)))
        self.line(np.stack([c[0] + rad * np.cos(t), c[1] + rad * np.sin(t)], 1), **how)

    def writing(self, x, y, wide, size=14, colour=INK, slant=0.25):
        """A line of handwriting that cannot be read."""
        at = x
        while at < x + wide - size:
            n = self.r.integers(2, 8)
            pts = []
            for k in range(n):
                up = size * (0.45 if self.r.random() < 0.72 else self.r.choice([1.0, -0.45]))
                pts += [(at + k * size * 0.42, y), (at + k * size * 0.42 + size * 0.2 + slant * up, y - up), (at + k * size * 0.42 + size * 0.38, y - size * 0.05)]
            self.line(pts, colour, max(1.0, size * 0.10), shaky=size * 0.05)
            at += n * size * 0.42 + size * self.r.uniform(0.4, 0.7)

    def save(self, path):
        worn = np.clip(0.86 + soft(self.r, self.h, self.w, 60) * 0.12, 0.45, 1)[..., None]
        a = self.paper * (1 - self.ink * worn)
        cv2.imwrite(str(path), np.clip(a, 0, 255).astype(np.uint8)[..., ::-1])
        return path


def old_map(path, seed=1, w=1400, h=1000, tone=(212, 186, 140)):
    """A coast nobody has sailed: mountains, woods, rivers, towns, a compass rose."""
    r = np.random.default_rng(seed)
    p = Pen(r, parchment(r, w, h, tone))
    land = soft(r, h, w, 4) + soft(r, h, w, 10) * 0.42 + soft(r, h, w, 30) * 0.15
    y, x = np.mgrid[0:h, 0:w]
    land += 0.75 - 1.9 * np.hypot((x / w - 0.44) * 1.35, (y / h - 0.5) * 1.2)
    coasts, _ = cv2.findContours((land > 0).astype(np.uint8), cv2.RETR_LIST, cv2.CHAIN_APPROX_NONE)
    for c in (c for c in coasts if len(c) > 60):
        p.line(c[:, 0], INK, 3, 0.6, True)
    for k in range(1, 5):  # lines in the water
        rings, _ = cv2.findContours((cv2.GaussianBlur(land, (0, 0), 5) > -0.05 * k).astype(np.uint8), cv2.RETR_LIST, cv2.CHAIN_APPROX_NONE)
        for c in (c for c in rings if len(c) > 90):
            p.line(c[:, 0], BLUE, 1, 0.5, True)
    high = soft(r, h, w, 6)
    spots = sorted(((r.uniform(0.08, 0.9) * w, r.uniform(0.1, 0.92) * h) for _ in range(900)), key=lambda q: q[1])
    for a, b in spots:
        i, j = int(b), int(a)
        if land[i, j] < 0.22:
            continue
        if high[i, j] > 0.7:
            s = r.uniform(14, 30)
            top = (a + r.normal(0, 3), b - s * 1.3)
            p.fill([(a - s, b), top, (a + s, b)], tuple(np.array(tone) * 0.93), 0.5)
            p.line([(a - s, b), top, (a + s, b)], INK, 2)
            for t in (0.35, 0.6, 0.85):
                p.line([(top[0] + (a + s - top[0]) * t, top[1] + (b - top[1]) * t), (top[0] + (a + s - top[0]) * t - s * 0.32, b - s * 0.1)], INK, 1)
        elif high[i, j] < -0.75:
            s = r.uniform(6, 10)
            p.circle((a, b - s), s, colour=GREEN, wide=1)
            p.line([(a, b), (a, b + s * 0.6)], INK, 1, 0)
    for _ in range(4):  # rivers run down to the sea
        q = np.array([r.uniform(0.3, 0.6) * w, r.uniform(0.3, 0.65) * h])
        pts, way = [q.copy()], r.uniform(0, 6)
        for _ in range(160):
            way += r.normal(0, 0.28)
            q = q + 7 * np.array([math.cos(way), math.sin(way)])
            if not (20 < q[0] < w - 20 and 20 < q[1] < h - 20) or land[int(q[1]), int(q[0])] < 0:
                break
            pts.append(q.copy())
        if len(pts) > 12:
            p.line(pts, BLUE, 2, 0.6)
    n = 0
    while n < 9:
        a, b = r.uniform(0.1, 0.85) * w, r.uniform(0.12, 0.9) * h
        if land[int(b), int(a)] > 0.2:
            p.circle((a, b), 6, colour=RED, wide=3)
            p.writing(a + 12, b - 8, r.uniform(60, 130), 15)
            n += 1
    c, s = (0.86 * w, 0.8 * h), 74
    for k in range(16):
        t, l = k * math.pi / 8, s * (1 if k % 4 == 0 else 0.7 if k % 2 == 0 else 0.42)
        tip, a, b = ((c[0] + l_ * math.sin(t_), c[1] - l_ * math.cos(t_)) for l_, t_ in ((l, t), (s * 0.16, t + 0.4), (s * 0.16, t - 0.4)))
        p.line([a, tip, b], INK, 1, 0.2)
        p.fill([c, tip, a], INK, 0.75)
    p.circle(c, s * 0.52, wide=2)
    for k in (18, 26):
        p.line([(k, k), (w - k, k), (w - k, h - k), (k, h - k)], INK, 3 if k == 18 else 1, 0.7, True)
    p.writing(0.62 * w, 0.115 * h, 0.3 * w, 34, RED)
    return p.save(path)


def star_chart(path, seed=1, size=1100, tone=(214, 192, 150), night=False):
    """The sky in a circle, with its figures; ``night``: pale lines on dark blue."""
    r = np.random.default_rng(seed)
    p = Pen(r, parchment(r, size, size, (150, 170, 196) if night else tone))
    m = size / 2
    for k, wide in ((0.46, 4), (0.44, 1), (0.40, 2), (0.30, 1), (0.20, 1), (0.10, 1)):
        p.circle((m, m), k * size, wide=wide, shaky=0.3)
    p.circle((m + size * 0.055, m), 0.27 * size, colour=RED, wide=2, shaky=0.3)
    for k in range(72):
        t = k * math.pi / 36
        a, b = 0.40, 0.44 if k % 6 == 0 else 0.415
        p.line([(m + a * size * math.cos(t), m + a * size * math.sin(t)), (m + b * size * math.cos(t), m + b * size * math.sin(t))], wide=1, shaky=0)
        if k % 6 == 0:
            p.line([(m + 0.05 * size * math.cos(t), m + 0.05 * size * math.sin(t)), (m + 0.40 * size * math.cos(t), m + 0.40 * size * math.sin(t))], wide=1, shaky=0.2)
    for _ in range(22):  # figures
        a, d = r.uniform(0, 6.3), 0.37 * math.sqrt(r.uniform(0.02, 1)) * size
        q, way, pts = np.array([m + d * math.cos(a), m + d * math.sin(a)]), r.uniform(0, 6), []
        for _ in range(r.integers(4, 8)):
            pts.append(q.copy())
            way += r.normal(0, 0.9)
            q = q + r.uniform(22, 60) * np.array([math.cos(way), math.sin(way)])
            if np.hypot(*(q - m)) > 0.385 * size:
                break
        p.line(pts, BLUE, 1, 0.3)
        for s in pts:
            _star(p, s, r.uniform(3, 8))
    for _ in range(260):
        a, d = r.uniform(0, 6.3), 0.39 * math.sqrt(r.uniform(0, 1)) * size
        _star(p, (m + d * math.cos(a), m + d * math.sin(a)), r.uniform(1, 2.6))
    for x, y in ((0.06, 0.07), (0.72, 0.07), (0.06, 0.95), (0.72, 0.95)):
        p.writing(x * size, y * size, 0.2 * size, 20)
        p.writing(x * size, y * size + 26, 0.16 * size, 14)
    if night:
        p.paper = 255 - p.paper  # drawn light on dark
        p.ink = -p.ink * 1.6
        p.paper = p.paper * np.array([0.35, 0.5, 0.95])
    return p.save(path)


def _star(p, c, s):
    if s < 3:
        return p.fill([(c[0] + s * math.cos(t), c[1] + s * math.sin(t)) for t in np.linspace(0, 6.28, 7)], INK, 1)
    pts = [(c[0] + (s if k % 2 == 0 else s * 0.42) * math.sin(k * math.pi / 5), c[1] - (s if k % 2 == 0 else s * 0.42) * math.cos(k * math.pi / 5)) for k in range(10)]
    return p.fill(pts, INK, 1)


def letter(path, seed=1, w=700, h=960, lines=20, tone=(222, 206, 170), seal=False, size=17):
    r = np.random.default_rng(seed)
    p = Pen(r, parchment(r, w, h, tone, 0.8))
    p.writing(0.55 * w, 0.09 * h, 0.35 * w, size)
    p.writing(0.10 * w, 0.17 * h, 0.4 * w, size * 1.4)
    for k in range(lines):
        y = (0.23 + 0.62 * k / lines) * h
        p.writing(0.1 * w, y, (0.8 if k % 7 != 6 else r.uniform(0.3, 0.6)) * w, size)
    p.writing(0.55 * w, 0.92 * h, 0.3 * w, size * 1.8)
    if seal:
        t = np.linspace(0, 6.28, 40)
        rad = 44 * (1 + 0.1 * np.sin(t * 5 + 1) + 0.05 * np.sin(t * 9))
        p.fill(np.stack([0.25 * w + rad * np.cos(t), 0.90 * h + rad * np.sin(t)], 1), (120, 18, 16), 1)
    return p.save(path)


def sketches(path, seed=1, w=1000, h=760, tone=(216, 196, 156)):
    """A page of a study book: leaves, a crystal, circles with lines, notes."""
    r = np.random.default_rng(seed)
    p = Pen(r, parchment(r, w, h, tone))
    for x0, y0, tall in ((0.17, 0.80, 0.6), (0.36, 0.62, 0.4)):  # sprigs
        bend = r.uniform(-60, 60)
        stem = [(x0 * w + bend * t * t, (y0 - tall * t) * h) for t in np.linspace(0, 1, 24)]
        p.line(stem, INK, 2)
        for k in range(3, 24, 2):
            a = np.array(stem[k])
            for side in (-1, 1):
                l, t = 62 * (1.1 - k / 26), -0.9 + r.normal(0, 0.1)
                tip = a + l * np.array([side * math.cos(t), math.sin(t)])
                out = np.array([-(tip - a)[1], (tip - a)[0]]) * 0.24
                leaf = [a + (tip - a) * s + out * math.sin(math.pi * s) for s in np.linspace(0, 1, 9)] + [tip + (a - tip) * s - out * math.sin(math.pi * s) for s in np.linspace(0, 1, 9)]
                p.fill(leaf, GREEN, 0.35)
                p.line(leaf, INK, 1, 0.3)
                p.line([a, tip], INK, 1, 0.2)
    c = np.array([0.72 * w, 0.34 * h])
    for k in (150, 118, 60):
        p.circle(c, k, wide=2, shaky=0.4)
    for k in range(7):
        a, b = k * 2 * math.pi / 7, (k + 3) * 2 * math.pi / 7
        p.line([c + 118 * np.array([math.sin(a), -math.cos(a)]), c + 118 * np.array([math.sin(b), -math.cos(b)])], RED, 1, 0.3)
    for k in range(9):
        p.writing(0.56 * w, (0.66 + 0.033 * k) * h, r.uniform(0.2, 0.36) * w, 14)
    for k in range(5):
        p.writing(0.05 * w, (0.86 + 0.028 * k) * h, r.uniform(0.2, 0.4) * w, 12)
    return p.save(path)


def carpet(path, seed=1, w=900, h=1400, colours=((104, 24, 20), (24, 34, 58), (176, 128, 66), (196, 176, 134), (58, 70, 44))):
    """A knotted rug: a field with medallions, borders in borders; every knot a little different, worn where people walk.
    colours: field, border, gold, light, green."""
    r = np.random.default_rng(seed)
    K = 5  # points of the picture for one knot
    a, b = w // K, h // K
    y, x = np.mgrid[0:b, 0:a]
    X, Y = np.minimum(x, a - 1 - x), np.minimum(y, b - 1 - y)
    rim = np.minimum(X, Y)
    pat = np.zeros((b, a), int)
    # field: a lattice of diamonds with stars in it
    u, v = np.abs(x - a / 2), np.abs(y - b / 2)
    s = 26
    d = (np.abs((u + s / 2) % s - s / 2) + np.abs((v * 0.72 + s / 2) % s - s / 2)).round()
    pat[d == 13] = 2
    pat[(d < 7)] = 1
    pat[(d < 5)] = 4
    pat[(d < 3)] = 3
    mid = u / (a * 0.27) + v / (b * 0.25)
    for lim, c in ((1.0, 1), (0.95, 2), (0.91, 1), (0.62, 0), (0.58, 3), (0.54, 4), (0.30, 2), (0.26, 0), (0.12, 3)):
        pat[mid < lim] = c
    ray = (np.arctan2(v * 1.05, u + 1e-3) * 12 / math.pi).round() % 2 == 0
    pat[(mid < 0.88) & (mid > 0.66) & ray] = 2
    pat[(mid < 0.86) & (mid > 0.70) & ray & ((u + v).astype(int) % 5 < 2)] = 3
    # borders
    along = np.where(X < Y, y, x)
    pat[rim < 26] = 1
    k = (along % 18) - 9
    q = np.abs(k) + np.abs(rim - 16)
    pat[(rim < 26) & (rim > 6) & (q < 8)] = 0
    pat[(rim < 26) & (rim > 6) & (q < 5)] = 2
    pat[(rim < 26) & (rim > 6) & (q < 2)] = 3
    for lo, c in ((26, 2), (27, 3), (28, 1), (5, 2), (6, 3)):
        pat[rim == lo] = c
    pat[(rim < 5) & ((along // 3) % 2 == 0)] = 0
    pat[rim < 1] = 1
    base = np.array(colours, np.float32)[pat]
    band = np.repeat(r.normal(0, 0.05, (b, 1)), a, 1) + np.repeat(np.repeat(r.normal(0, 0.05, (b // 9 + 1, 1)), 9, 0)[:b], a, 1)  # each dye bath its own tone
    base *= (1 + band + r.normal(0, 0.075, (b, a)))[..., None]
    big = cv2.resize(base, (w, h), interpolation=cv2.INTER_NEAREST)
    big = cv2.GaussianBlur(big, (0, 0), 1.3)
    yy, xx = np.mgrid[0:h, 0:w]
    knot = 0.86 + 0.14 * np.abs(np.sin(xx * math.pi / K)) * np.abs(np.sin(yy * math.pi / K))
    worn = np.clip(soft(r, h, w, 5) * 0.12 + soft(r, h, w, 60) * 0.05, -0.2, 0.3)
    grey = np.array([150, 122, 92], np.float32)
    big = big * knot[..., None] * (1 - np.clip(worn, 0, 1)[..., None]) + grey * np.clip(worn, 0, 1)[..., None]
    cv2.imwrite(str(path), np.clip(big, 0, 255).astype(np.uint8)[..., ::-1])
    return path


# ------------------------------------------------------------------ cloth with pictures


def _limb(m, pts, widths):
    """A tapered limb through points: overlapping discs."""
    pts, widths = np.asarray(pts, float), np.asarray(widths, float)
    for (a, b), (u, v) in zip(zip(pts[:-1], pts[1:], strict=True), zip(widths[:-1], widths[1:], strict=True), strict=True):
        for t in np.linspace(0, 1, 40):
            c, r = a + (b - a) * t, u + (v - u) * t
            cv2.circle(m, (round(c[0] * 16), round(c[1] * 16)), max(8, round(r * 16)), 255, -1, cv2.LINE_AA, 4)


def _stag(s):
    """A standing stag that looks to the left, as a mask of s x s."""
    m = np.zeros((s, s), np.uint8)
    q = lambda *v: [(x * s, y * s) for x, y in v]
    w = lambda *v: [x * s for x in v]
    _limb(m, q((0.40, 0.555), (0.50, 0.565), (0.62, 0.55), (0.70, 0.555)), w(0.085, 0.078, 0.076, 0.082))  # body
    _limb(m, q((0.385, 0.53), (0.325, 0.42), (0.295, 0.335)), w(0.080, 0.048, 0.034))  # neck
    _limb(m, q((0.38, 0.60), (0.335, 0.50)), w(0.045, 0.030))  # mane
    _limb(m, q((0.295, 0.325), (0.245, 0.345), (0.195, 0.372)), w(0.034, 0.024, 0.014))  # head
    _limb(m, q((0.325, 0.315), (0.375, 0.285)), w(0.016, 0.004))  # ear
    _limb(m, q((0.765, 0.52), (0.795, 0.565)), w(0.018, 0.008))  # tail
    for pts, ws in (
        (((0.365, 0.60), (0.352, 0.72), (0.362, 0.80), (0.350, 0.895)), (0.036, 0.017, 0.011, 0.012)),
        (((0.415, 0.60), (0.425, 0.71), (0.395, 0.785), (0.415, 0.88)), (0.034, 0.016, 0.010, 0.011)),
        (((0.70, 0.58), (0.735, 0.69), (0.705, 0.775), (0.722, 0.895)), (0.054, 0.024, 0.012, 0.012)),
        (((0.665, 0.59), (0.655, 0.70), (0.655, 0.785), (0.640, 0.88)), (0.048, 0.020, 0.011, 0.011)),
    ):
        _limb(m, q(*pts), w(*ws))
        x, y = pts[-1]
        cv2.fillPoly(m, [np.int32(q((x - 0.017, y + 0.024), (x + 0.013, y + 0.024), (x + 0.010, y), (x - 0.009, y)))], 255, cv2.LINE_AA)
    for side, tip in ((-1, 0.0), (1, 0.03)):  # antlers: a beam with tines
        beam = [(0.300, 0.300), (0.300 + side * 0.045 + tip, 0.225), (0.300 + side * 0.085 + tip, 0.150), (0.300 + side * 0.075 + tip, 0.075)]
        _limb(m, q(*beam), w(0.010, 0.009, 0.007, 0.003))
        for (x, y), (dx, dy) in (((0.300 + side * 0.022 + tip * 0.5, 0.262), (-0.062, -0.030)), ((0.300 + side * 0.052 + tip, 0.212), (side * 0.050, -0.040)), ((0.300 + side * 0.075 + tip, 0.168), (side * 0.052, -0.050)), ((0.300 + side * 0.083 + tip, 0.128), (-side * 0.035, -0.055))):
            _limb(m, q((x, y), (x + dx * 0.6, y + dy * 0.35), (x + dx, y + dy)), w(0.007, 0.006, 0.0025))
    return m


def _tree(r, s):
    """A tree with roots that mirror its crown."""
    m = np.zeros((s, s), np.uint8)

    def grow(a, way, long, wide, depth, up):
        b = a + long * np.array([math.sin(way), -math.cos(way) * up])
        _limb(m, [a, b], [wide, wide * 0.7])
        if depth == 0:
            if up > 0:
                for _ in range(3):
                    c = b + r.normal(0, s * 0.014, 2)
                    cv2.ellipse(m, (int(c[0]), int(c[1])), (max(2, int(s * 0.013)), max(2, int(s * 0.007))), float(r.uniform(0, 180)), 0, 360, 255, -1, cv2.LINE_AA)
            return
        for d in (-1, 1):
            grow(b, way + d * r.uniform(0.28, 0.55), long * r.uniform(0.66, 0.80), wide * 0.62, depth - 1, up)

    o = np.array([0.5 * s, 0.62 * s])
    grow(o + [0, s * 0.02], 0.0, s * 0.165, s * 0.034, 6, 1)
    grow(o, 0.0, s * 0.07, s * 0.034, 5, -1)
    return m


def tapestry(path, motif="stag", w=700, h=1200, seed=1, colours=((92, 16, 20), (20, 32, 58), (164, 118, 54), (178, 152, 108), (38, 62, 42))):
    """A woven hanging of our own: a stag under moon and stars, a tree, or the moon alone; leaves at its foot, a border round it.
    colours: field, border, gold, light, green."""
    r = np.random.default_rng(seed)
    field, border, gold, light, green = (np.array(c, np.float32) for c in colours)
    a = np.zeros((h, w, 3), np.float32) + field
    a *= (1 - 0.35 * np.linspace(0, 1, h)[::-1])[:, None, None]
    sky = np.linspace(1, 0, h)[:, None, None] ** 1.5
    a = a * (1 - sky * 0.75) + border * sky * 0.75

    def lay(mask, colour, x=0, y=0):
        mh, mw = mask.shape
        x0, y0, x1, y1 = max(0, x), max(0, y), min(w, x + mw), min(h, y + mh)
        part = mask[y0 - y : y1 - y, x0 - x : x1 - x, None].astype(np.float32) / 255
        a[y0:y1, x0:x1] = a[y0:y1, x0:x1] * (1 - part) + colour * part

    def star(cx, cy, s, colour=gold, n=8):
        pts = [(cx + (s if k % 2 == 0 else s * 0.36) * math.sin(k * math.pi / n), cy - (s if k % 2 == 0 else s * 0.36) * math.cos(k * math.pi / n)) for k in range(2 * n)]
        m = np.zeros((h, w), np.uint8)
        cv2.fillPoly(m, [np.int32(np.array(pts) * 16)], 255, cv2.LINE_AA, 4)
        lay(m, colour)

    cx, cy, rad = w * 0.5, h * 0.20, w * 0.15  # the moon with a face of rings
    m = np.zeros((h, w), np.uint8)
    cv2.circle(m, (int(cx), int(cy)), int(rad), 255, -1, cv2.LINE_AA)
    lay(m, light)
    m[:] = 0
    cv2.circle(m, (int(cx + rad * 0.42), int(cy - rad * 0.12)), int(rad * 0.86), 255, -1, cv2.LINE_AA)
    lay(m, border * 1.15)
    for k in range(24):  # rays
        t = k * math.pi / 12
        m[:] = 0
        cv2.line(m, (int(cx + rad * 1.22 * math.cos(t)), int(cy + rad * 1.22 * math.sin(t))), (int(cx + rad * (1.55 if k % 2 else 1.40) * math.cos(t)), int(cy + rad * (1.55 if k % 2 else 1.40) * math.sin(t))), 255, 5, cv2.LINE_AA)
        lay(m, gold)
    for x, y, s in ((0.19, 0.12, 0.040), (0.81, 0.14, 0.034), (0.16, 0.30, 0.026), (0.84, 0.31, 0.042), (0.28, 0.225, 0.016), (0.73, 0.235, 0.017), (0.22, 0.40, 0.018), (0.80, 0.42, 0.020)):
        star(x * w, y * h, s * w, light if s < 0.03 else gold)
    if motif == "stag":
        s = int(w * 0.98)
        m = _stag(s)
        lay(m, border * 0.5, int(w * 0.03) + 5, int(h * 0.37) + 6)
        lay(m, light * 0.98, int(w * 0.03), int(h * 0.37))
        inner = cv2.erode(m, np.ones((3, 3), np.uint8), iterations=max(1, s // 90))
        lay(np.where(inner > 0, cv2.GaussianBlur(((soft(r, s, s, 22) > 0.65) * 255).astype(np.uint8), (0, 0), 2), 0).astype(np.uint8), gold, int(w * 0.03), int(h * 0.37))
        ground = h * 0.905
    elif motif == "tree":
        s = int(w * 0.98)
        lay(_tree(r, s), gold, int(w * 0.01), int(h * 0.36))
        ground = h * 0.905
    else:
        for k in range(26):
            star(r.uniform(0.15, 0.85) * w, r.uniform(0.42, 0.86) * h, r.uniform(0.008, 0.030) * w, light if k % 3 else gold)
        ground = h * 0.93
    for k in range(70):  # a meadow of leaves and small flowers
        x, y = r.uniform(0.11, 0.89) * w, ground + r.uniform(-0.035, 0.03) * h
        t, l = r.normal(0, 0.6), r.uniform(0.03, 0.07) * w
        q = np.zeros((h, w), np.uint8)
        cv2.ellipse(q, (int(x + math.sin(t) * l / 2), int(y - math.cos(t) * l / 2)), (max(2, int(l * 0.16)), int(l / 2)), math.degrees(t), 0, 360, 255, -1, cv2.LINE_AA)
        lay(q, green * r.uniform(1.0, 2.0) if k % 4 else gold)
    b = int(w * 0.085)  # the border: a running leaf between two gold lines
    y, x = np.mgrid[0:h, 0:w]
    rim = np.minimum(np.minimum(x, w - 1 - x), np.minimum(y, h - 1 - y))
    a[rim < b] = border * 0.9
    for lo, hi, c in ((b, b + 5, gold), (b - 9, b - 6, light), (6, 11, gold)):
        a[(rim >= lo) & (rim < hi)] = c
    along = np.where(np.minimum(x, w - 1 - x) < np.minimum(y, h - 1 - y), y, x)
    wave = np.abs(rim - b * 0.5 - np.sin(along / b * 2.6) * b * 0.16) < 2.2
    leaf = (np.abs(((along / b * 1.7) % 1) - 0.5) * 2 + np.abs(rim - b * 0.5) / (b * 0.28)) < 0.62
    a[(rim < b - 10) & (rim > 12) & wave] = gold
    a[(rim < b - 10) & (rim > 12) & leaf] = field * 1.5
    # weave: ribs across, every thread its own tone, faded where the light has come
    ribs = np.repeat(r.normal(0, 0.055, (h // 3 + 1, 1)), 3, 0)[:h] + 0.07 * np.sin(y * 2 * math.pi / 6)
    warp = np.repeat(r.normal(0, 0.045, (1, w // 4 + 1)), 4, 1)[:, :w]
    worn = np.clip(soft(r, h, w, 4) * 0.12 + soft(r, h, w, 40) * 0.05 + 0.14, 0, 0.42)[..., None]
    a = a * (1 + ribs + warp + r.normal(0, 0.05, (h, w)))[..., None]
    a = a * (1 - worn) + np.array([128, 104, 78], np.float32) * worn
    cv2.imwrite(str(path), np.clip(a, 0, 255).astype(np.uint8)[..., ::-1])
    return path


def patchwork(path, seed=1, n=5, size=700, colours=((126, 24, 26), (32, 66, 44), (28, 42, 78), (188, 136, 58), (206, 186, 146), (96, 44, 60), (150, 74, 34))):
    """Patches of old cloth sewn together, each with its own small pattern, with the stitches to be seen. For cushions and quilts."""
    r = np.random.default_rng(seed)
    k = size // n
    a = np.zeros((size, size, 3), np.float32)
    y, x = np.mgrid[0:k, 0:k].astype(np.float32)
    last = -1
    for i in range(n):
        for j in range(n):
            c = r.integers(len(colours))
            c = (c + 1) % len(colours) if c == last else c
            last = c
            one, two = np.array(colours[c], np.float32), np.array(colours[(c + r.integers(1, len(colours))) % len(colours)], np.float32)
            kind, g = r.integers(6), k / r.integers(5, 9)
            m = {0: x * 0, 1: ((x // (g / 2)) % 2), 2: ((x // g + y // g) % 2) * 0.6, 3: (np.hypot(x % g - g / 2, y % g - g / 2) < g * 0.22) * 1.0, 4: (np.abs((x + y) % g - g / 2) < g * 0.12) * 1.0, 5: ((x // (g * 0.6)) % 2 + (y // (g * 0.6)) % 2) * 0.35}[int(kind)][..., None]
            patch = one * (1 - m) + two * m
            rim = np.minimum(np.minimum(x, k - 1 - x), np.minimum(y, k - 1 - y))
            patch *= (1 - 0.45 * np.exp(-rim / 4))[..., None] * r.uniform(0.85, 1.1)
            stitch = (np.abs(rim - 9) < 1.3) & (((np.where(np.minimum(x, k - 1 - x) < np.minimum(y, k - 1 - y), y, x)) // 7) % 2 == 0)
            patch[stitch] = (206, 190, 156)
            a[i * k : (i + 1) * k, j * k : (j + 1) * k] = patch
    a = a[: n * k, : n * k]
    h, w = a.shape[:2]
    y, x = np.mgrid[0:h, 0:w]
    a = a * (1 + 0.05 * np.sin(x * 2.1) * np.sin(y * 2.1) + r.normal(0, 0.05, (h, w)) + soft(r, h, w, 6) * 0.05)[..., None]
    cv2.imwrite(str(path), np.clip(a, 0, 255).astype(np.uint8)[..., ::-1])
    return path


if __name__ == "__main__":
    out = Path(sys.argv[1])
    out.mkdir(parents=True, exist_ok=True)
    for f in (old_map, star_chart, letter, sketches, carpet, tapestry, patchwork):
        f(out / f"{f.__name__}.png")
