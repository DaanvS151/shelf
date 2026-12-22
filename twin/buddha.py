"""The bronze Buddha for the bookcase, sculpted after his photo: written as distances, turned into
triangles, and packed small enough to travel along in the code.

    python buddha.py [OUT_FILE]      (app/src/twin/decor/buddha/shape.ts)

Needs numpy, scipy, numba, scikit-image, fast-simplification and opencv-python-headless, and some minutes.
Millimetres; the foot stands on y = 0, he looks towards +z, and +x is on the right of whoever looks at him.

First the fine  Then far fewer triangles; what those lose comes back as a picture of heights,
seen from the front and from the back, with a second picture for the patina.
"""

import base64
import math
import os
import sys
import time
import zlib
from pathlib import Path

os.environ.setdefault('NUMBA_NUM_THREADS', '3')

import cv2
import fast_simplification
import numpy as np
from numba import njit, prange
from scipy.sparse import coo_matrix, diags
from scipy.sparse.linalg import cg
from scipy.spatial import cKDTree
from skimage.measure import marching_cubes

OUT = Path(sys.argv[1]) if len(sys.argv) > 1 else Path(__file__).parent.parent / 'app/src/twin/decor/buddha/shape.ts'
t0 = time.time()

def tell(*a): print(f'{time.time() - t0:6.1f}s', *a, flush=True)

F = np.float32

def vec(*a): return np.array(a, F)

# ---------------------------------------------------------------- blends
def join(a, b, k):
    h = np.maximum(k - np.abs(a - b), 0) / k
    return np.minimum(a, b) - h * h * k * 0.25
def meet(a, b, k): return -join(-a, -b, k)
def carve(a, b, k): return meet(a, -b, k)

@njit(parallel=True, fastmath=True)
def _limb(p, line, r, low, high, far):
    out = np.empty(len(p), np.float32)
    for i in prange(len(p)):
        x, y, z = p[i, 0], p[i, 1], p[i, 2]
        qx = max(low[0] - x, x - high[0], 0.0)
        qy = max(low[1] - y, y - high[1], 0.0)
        qz = max(low[2] - z, z - high[2], 0.0)
        q = qx * qx + qy * qy + qz * qz
        if q > far * far:
            out[i] = math.sqrt(q)  # too far away to matter
            continue
        best = 1e9
        for s in range(len(line) - 1):
            ax, ay, az = line[s, 0], line[s, 1], line[s, 2]
            bx, by, bz = line[s + 1, 0] - ax, line[s + 1, 1] - ay, line[s + 1, 2] - az
            dx, dy, dz = x - ax, y - ay, z - az
            t = (dx * bx + dy * by + dz * bz) / (bx * bx + by * by + bz * bz + 1e-12)
            t = min(1.0, max(0.0, t))
            ex, ey, ez = dx - t * bx, dy - t * by, dz - t * bz
            d = math.sqrt(ex * ex + ey * ey + ez * ez) - (r[s] + t * (r[s + 1] - r[s]))
            if d < best: best = d
        out[i] = best
    return out

def _limb_in_box(p, line, r, far=10.0):
    return _limb(p.astype(F), line.astype(F), r.astype(F), (line - r[:, None]).min(0).astype(F), (line + r[:, None]).max(0).astype(F), far)

def curve(points, each=8):
    """A smooth line through the points (Catmull-Rom), every row [x, y, z, radius, ...]."""
    q = np.asarray(points, float)
    q = np.vstack([2 * q[0] - q[1], q, 2 * q[-1] - q[-2]])
    out = []
    for i in range(1, len(q) - 2):
        a, b, c, d = q[i - 1], q[i], q[i + 1], q[i + 2]
        for t in np.linspace(0, 1, each, endpoint=False):
            out.append(0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3))
    out.append(q[-2])
    return np.array(out, F)

def limb(p, points, each=12, squash=None):
    """A smooth round limb; `squash` (sx, sy, sz) flattens it."""
    q = curve(points, each)
    if squash is not None:
        s = np.array(squash, F)
        return _limb_in_box(p / s, q[:, :3] / s, q[:, 3]) * F(min(squash))
    return _limb_in_box(p, q[:, :3], q[:, 3])

def turned(p, c, angles=(0, 0, 0)):
    """The points as seen from something at c, turned by these angles (radians) about x, y, z."""
    q = p - np.array(c, F)
    ax, ay, az = angles
    if ax or ay or az:
        cx, sx, cy, sy, cz, sz = math.cos(ax), math.sin(ax), math.cos(ay), math.sin(ay), math.cos(az), math.sin(az)
        rx = np.array([[1, 0, 0], [0, cx, -sx], [0, sx, cx]])
        ry = np.array([[cy, 0, sy], [0, 1, 0], [-sy, 0, cy]])
        rz = np.array([[cz, -sz, 0], [sz, cz, 0], [0, 0, 1]])
        q = q @ (rz @ ry @ rx).astype(F)  # transpose of the inverse
    return q

def egg(p, c, r, angles=(0, 0, 0)):
    q = turned(p, c, angles)
    r = np.array(r, F)
    k0 = np.sqrt(((q / r) ** 2).sum(1))
    k1 = np.sqrt(((q / (r * r)) ** 2).sum(1)) + 1e-6
    return k0 * (k0 - 1) / k1

def spline(knots, y):
    """Monotone-ish smooth interpolation of rows [y, a, b, c...]."""
    k = np.asarray(knots, float)
    t = k[:, 0]
    out = []
    for c in range(1, k.shape[1]):
        v = k[:, c]
        m = np.gradient(v, t)
        i = np.clip(np.searchsorted(t, y) - 1, 0, len(t) - 2)
        h = t[i + 1] - t[i]
        s = np.clip((y - t[i]) / h, 0, 1)
        out.append(((2*s**3 - 3*s**2 + 1) * v[i] + (s**3 - 2*s**2 + s) * h * m[i] + (-2*s**3 + 3*s**2) * v[i+1] + (s**3 - s**2) * h * m[i+1]).astype(F))
    return out

def hull(p, knots, n=2.2):
    """A body with an oval section that changes with height: rows [y, half width, half depth, middle z]."""
    y = p[:, 1]
    a, b, c = spline(knots, y)
    x, z = p[:, 0], p[:, 2] - c
    q = ((np.abs(x) / a) ** n + (np.abs(z) / b) ** n) ** (1 / n) + 1e-6
    v = np.sqrt(x * x + z * z)
    d = np.where(q > 0.05, v * (1 - 1 / q), -np.minimum(a, b))
    lo, hi = knots[0][0], knots[-1][0]
    return np.maximum(np.maximum(d, lo - y), y - hi).astype(F)

@njit(parallel=True, fastmath=True)
def _reach(p, line, low, high, far):
    """Distance to a line and how far along it (0..1)."""
    d, t = np.empty(len(p), np.float32), np.empty(len(p), np.float32)
    n = len(line) - 1
    for i in prange(len(p)):
        q = 0.0
        for c in range(3):
            v = max(low[c] - p[i, c], p[i, c] - high[c], 0.0)
            q += v * v
        if q > far * far:
            d[i], t[i] = far, 0.0
            continue
        best, at = 1e9, 0.0
        for s in range(n):
            q = 0.0; w = 0.0
            for c in range(3):
                b = line[s + 1, c] - line[s, c]
                q += (p[i, c] - line[s, c]) * b
                w += b * b
            u = min(1.0, max(0.0, q / (w + 1e-12)))
            e = 0.0
            for c in range(3):
                v = p[i, c] - line[s, c] - u * (line[s + 1, c] - line[s, c])
                e += v * v
            if e < best: best, at = e, (s + u) / n
        d[i], t[i] = math.sqrt(best), at
    return d, t

def reach(p, points, each=8, flat=None, far=7.0):
    """`flat`: weight per axis, so (1, 1, 0) measures only from the front."""
    q = curve(points, each)[:, :3]
    if flat is not None:
        w = np.array(flat, F)
        p, q = p * w, q * w
    return _reach(p.astype(F), q.astype(F), q.min(0).astype(F), q.max(0).astype(F), far)

def bell(d, w): return np.exp(-(d / w) ** 2)
def step(a, b, v):
    t = np.clip((v - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)

# ---------------------------------------------------------------- from field to mesh
def sample(field, low, high, h):
    """The field on a fine grid, worked out only near the surface."""
    low, high = np.array(low, float), np.array(high, float)
    n = (np.ceil((high - low) / (8 * h)).astype(int)) * 8 + 1
    axes = [low[c] + h * np.arange(n[c]) for c in range(3)]
    vol = np.full(n, 1e3, F)
    known = np.zeros(n, bool)
    def fill(idx):
        pts = np.stack([axes[c][idx[c]] for c in range(3)], 1).astype(F)
        for s in range(0, len(pts), 400000):
            part = tuple(i[s:s + 400000] for i in idx)
            vol[part] = field(pts[s:s + 400000])
        known[idx] = True
    g = np.meshgrid(*[np.arange(0, n[c], 8) for c in range(3)], indexing='ij')
    fill(tuple(a.ravel() for a in g))
    for size in (8, 4, 2):
        cells = np.stack(np.meshgrid(*[np.arange(0, n[c] - 1, size) for c in range(3)], indexing='ij'), -1).reshape(-1, 3)
        v = vol[cells[:, 0], cells[:, 1], cells[:, 2]]
        close = np.abs(v) < size * h * 1.7
        # everything else keeps the sign of its corner
        half = size // 2
        far = cells[~close]
        for dx in range(0, size, half):
            for dy in range(0, size, half):
                for dz in range(0, size, half):
                    i = far + [dx, dy, dz]
                    new = ~known[i[:, 0], i[:, 1], i[:, 2]]
                    i = i[new]
                    vol[i[:, 0], i[:, 1], i[:, 2]] = v[~close][new]
        near = cells[close]
        pts = []
        for dx in range(0, size + 1, half):
            for dy in range(0, size + 1, half):
                for dz in range(0, size + 1, half):
                    pts.append(near + [dx, dy, dz])
        pts = np.concatenate(pts)
        flat = np.unique(pts[:, 0] * n[1] * n[2] + pts[:, 1] * n[2] + pts[:, 2])
        idx = np.unravel_index(flat, n)
        need = ~known[idx]
        fill(tuple(i[need] for i in idx))
    return vol, low

def slopes(field, p, e=0.12):
    g = np.stack([field(p + vec(*(e * (c == k) for k in range(3)))) - field(p - vec(*(e * (c == k) for k in range(3)))) for c in range(3)], 1)
    return g / (np.linalg.norm(g, axis=1, keepdims=True) + 1e-9)

@njit(fastmath=True)
def _raster(xy, z, tri, w, h, out, depth):
    for t in range(len(tri)):
        a, b, c = tri[t, 0], tri[t, 1], tri[t, 2]
        x0, y0, x1, y1, x2, y2 = xy[a, 0], xy[a, 1], xy[b, 0], xy[b, 1], xy[c, 0], xy[c, 1]
        area = (x1 - x0) * (y2 - y0) - (x2 - x0) * (y1 - y0)
        if abs(area) < 1e-9: continue
        for py in range(max(0, int(math.ceil(min(y0, y1, y2)))), min(h - 1, int(math.floor(max(y0, y1, y2)))) + 1):
            for px in range(max(0, int(math.ceil(min(x0, x1, x2)))), min(w - 1, int(math.floor(max(x0, x1, x2)))) + 1):
                u = ((x1 - px) * (y2 - py) - (x2 - px) * (y1 - py)) / area
                v = ((x2 - px) * (y0 - py) - (x0 - px) * (y2 - py)) / area
                q = 1 - u - v
                if u < -1e-6 or v < -1e-6 or q < -1e-6: continue
                d = u * z[a] + v * z[b] + q * z[c]
                if d < depth[py, px]:
                    depth[py, px] = d
                    out[py, px, 0] = t; out[py, px, 1] = u; out[py, px, 2] = v


# ================================================================ the figure

BIG = 60.0

def mirrored(p):
    q = p.copy(); q[:, 0] = np.abs(q[:, 0]); return q

def at_height(p, low, high, make, out, k):
    """Joins a part that lives between two heights."""
    on = (p[:, 1] > low) & (p[:, 1] < high)
    if on.any(): out[on] = join(out[on], make(p[on]), k)

# ------------------------------------------------------------------ plinth
def plinth(p):
    x, y, z = p[:, 0], p[:, 1], p[:, 2]
    top = 12.8 + 3.9 * np.abs(x / 60) ** 2.2
    flare = np.clip(1 - y / 13.5, 0, 1) ** 1.6 * 3.2
    a, b = 58.8 + flare, 30.4 + flare * 0.9
    n = 3.8
    zc = z - 0.6
    q = ((np.abs(x) / a) ** n + (np.abs(zc) / b) ** n) ** (1 / n) + 1e-6
    v = np.sqrt(x * x + zc * zc)
    side = np.where(q < 0.3, -20, v * (1 - 1 / q))
    return meet(meet(side, y - top, 1.5), -y, 0.8)

# ------------------------------------------------------------------ legs
R_THIGH = [(-13, 35, -9, 15), (-28, 34.6, -2, 14), (-42, 32.4, 6.0, 12.0), (-52.6, 30.4, 11.0, 10.2)]
R_SHIN = [(-53.2, 29.8, 12.4, 9.8), (-39, 28.8, 20.0, 8.9), (-22, 28.6, 25.8, 8.0), (-5, 30.2, 28.0, 7.2), (10, 33.0, 26.4, 6.0), (17, 35.0, 24.2, 4.9)]
L_THIGH = [(13, 34, -9, 15), (30, 34.4, -4, 14.6), (42, 31.6, 3, 12.6), (46.8, 29.0, 8.5, 10.8)]
L_SHIN = [(46.8, 28.2, 9.5, 10.8), (38, 25.4, 18.0, 10.0), (24, 23.0, 24.4, 9.2), (9, 20.4, 28.2, 7.8), (-5, 18.7, 29.2, 6.3), (-15, 17.8, 29.0, 5.2)]
L_FOOT = [(-12, 17.7, 29.2, 5.1), (-22, 17.1, 28.4, 4.5), (-32, 16.8, 26.2, 3.4), (-40, 16.6, 23.0, 2.3)]

def legs(p):
    d = join(limb(p, R_THIGH), limb(p, L_THIGH), 10)
    d = join(d, egg(p, (0, 28, -10), (30, 16, 20)), 6)
    # what the robe hides between the legs and the plinth
    d = join(d, egg(p, (-2, 19, -1), (55, 10, 27.5)), 8)
    d = join(d, join(limb(p, L_SHIN), limb(p, L_FOOT), 3), 3.0)
    d = join(d, limb(p, R_SHIN), 2.6)
    d = join(d, egg(p, (2, 31, 15), (27, 8.5, 13)), 5)
    return join(d, foot(p), 1.4)

def foot(p):
    """The right foot, its sole turned up on the left thigh."""
    q = turned(p, (25.0, 38.6, 21.4), (0.62, 0.26, 0.12))
    d = join(egg(q, (0.6, 0, 0), (11.4, 3.0, 4.7)), egg(q, (-7.0, -0.2, -0.2), (5.0, 3.5, 4.2)), 2.5)
    d = join(d, egg(q, (6.8, 0.8, 0.4), (4.0, 2.9, 4.6)), 2)
    for n in range(5):
        z, r = 3.7 - n * 1.85, 1.35 - 0.10 * n
        d = join(d, limb(q, [(8.2 - 0.3 * n, 0.9, z, r), (11.4 - 0.55 * n, 1.2, z * 1.03, r), (14.2 - 0.9 * n, 1.0, z * 1.05, r * 0.92)], 3), 0.6)
    return d

# ------------------------------------------------------------------ trunk
TRUNK = [  # height, half width, half depth, middle
    (26, 22, 15, -5), (36, 17.5, 12.0, -4), (42, 15.8, 10.8, -2.6), (48, 15.2, 10.8, -1.6), (55, 14.9, 10.8, -1.0), (63, 14.4, 10.2, -1.6),
    (72, 15.4, 10.5, -2.2), (81, 18.0, 11.3, -2.6), (89, 20.6, 11.6, -3.0), (96, 22.8, 11.2, -3.6), (101, 23.6, 10.2, -4.2), (104.5, 22.6, 9.2, -4.6),
    (107.2, 19.8, 8.5, -4.6), (109.6, 16.2, 8.1, -4.1), (112, 12.2, 7.9, -3.0), (114.6, 9.6, 7.9, -1.7), (118, 8.8, 8.1, -0.7), (126, 8.6, 8.2, 0.2)]

def trunk(p):
    d = hull(p, TRUNK, 2.15)
    d = join(d, egg(p, (0, 91.5, 1.6), (19.5, 8.6, 9.0)), 6)
    return join(d, egg(p, (0, 54.0, 1.0), (15.2, 10.5, 10.8)), 8)

ARM = [(19.5, 102.0, -4.8, 6.4), (24.6, 98.0, -5.6, 7.9), (27.2, 88, -6.8, 7.2), (28.8, 76, -7.4, 6.5), (30.2, 65.5, -6.6, 6.2), (29.8, 56.5, -2.6, 6.1), (25.8, 50.4, 5.4, 5.5), (19.6, 46.8, 13.2, 4.6), (13.6, 45.0, 18.6, 3.9)]

def arms(p): return limb(mirrored(p), ARM)

def sleeve(p):
    """The robe that hangs from the left arm and closes the gap beside the body."""
    d = egg(p, (20.5, 68, -5.5), (11, 27, 5.0))
    x, y = p[:, 0], p[:, 1]
    return d - 0.32 * np.sin(x * 1.25 + y * 0.12 + 1.2 * np.sin(y * 0.11 + 0.8)) * step(10, 14, x)

# ------------------------------------------------------------------ hands
def hand(p, wrist, tip, up, out, thick=1.75):
    """Four fingers side by side, from the wrist to the tips. `up` bends the tips, `out` is across the hand."""
    wrist, tip, out = (np.array(a, float) for a in (wrist, tip, out))
    along = tip - wrist
    d = limb(p, [(*(wrist + along * 0.02), 3.3), (*(wrist + along * 0.24), 3.3), (*(wrist + along * 0.44), 2.9)], 4)
    for s in (-1, 1):
        d = join(d, limb(p, [(*(wrist + along * 0.05 + out * s * 0.8), 2.5), (*(wrist + along * 0.42 + out * s * 2.3), 2.3)], 4), 2.2)
    for n in range(4):
        o = out * (n - 1.5) * 2.4
        reach_ = 1.0 - (0.10, 0.02, 0.0, 0.05)[n]
        line = [(*(wrist + along * t * reach_ + o * (0.9 + 0.1 * t) + np.array([0, up * t * t, 0])), thick * r) for t, r in ((0.34, 1.0), (0.55, 1.04), (0.78, 0.96), (0.97, 0.72))]
        d = join(d, limb(p, line, 4), 0.55)
    return d

def hands(p):
    lower = hand(p, (15.5, 42.4, 19.6), (-13.0, 37.2, 24.0), 0.4, (0.05, 0.62, -0.78), 1.6)
    upper = hand(p, (-15.0, 43.6, 19.4), (11.6, 44.4, 24.4), 4.0, (-0.05, 0.62, -0.78), 1.6)
    d = join(lower, upper, 0.5)
    d = join(d, limb(p, [(-15, 46.6, 19.5, 2.4), (-9.5, 48.2, 22.2, 2.0), (-4.8, 48.6, 23.2, 1.75), (-0.6, 48.8, 22.6, 1.35)], 4), 0.9)
    return join(d, limb(p, [(15, 45.6, 19.5, 2.4), (9.8, 47.2, 21.8, 2.0), (5.4, 47.8, 22.6, 1.75), (1.4, 48.4, 22.2, 1.35)], 4), 0.9)

# ------------------------------------------------------------------ head: seen from its own middle
HEAD = (0.0, 136.6, 1.8)
NOD = 0.07

def face(q):
    m = mirrored(q)
    d = join(egg(q, (0, 3.4, -1.5), (12.4, 13.8, 13.3)), egg(q, (0, -7.0, 1.2), (10.0, 10.4, 10.0)), 7)
    d = join(d, egg(m, (5.4, -5.4, 5.0), (5.4, 6.8, 5.6)), 4)
    d = join(d, egg(q, (0, -14.4, 8.0), (3.7, 2.8, 3.3)), 3.4)
    # the brow is one sweep from the nose outwards; under it lies the lid, down to a narrow slit
    d = carve(d, egg(m, (4.7, 2.5, 14.7), (4.3, 2.7, 4.0), (0, 0.38, -0.05)), 2.2)
    r, t = reach(m, [(0.95, -0.2, 12.6), (1.4, 2.6, 12.3), (3.4, 5.1, 11.7), (6.2, 5.2, 10.1), (8.8, 3.0, 7.2)], flat=(1, 1, 0.35))
    d = d - 0.55 * bell(r, 0.62) * step(1.0, 0.75, t) * (m[:, 2] > 2)
    d = join(d, egg(m, (4.7, 1.3, 9.2), (3.3, 2.1, 2.7), (0, 0.34, -0.05)), 1.3)
    r, t = reach(m, [(2.0, 0.3, 11.8), (3.3, -0.2, 11.9), (4.8, -0.35, 11.4), (6.3, 0.15, 10.4), (7.4, 0.8, 9.4)], flat=(1, 1, 0.3))
    d = d + 0.52 * bell(r, 0.42) * (m[:, 2] > 3) * step(0.0, 0.18, t) * step(1.0, 0.8, t)
    # nose
    d = join(d, limb(q, [(0, 4.2, 10.4, 0.75), (0, 1.2, 11.4, 0.85), (0, -1.8, 12.6, 1.05), (0, -3.9, 13.5, 1.38)]), 1.8)
    d = join(d, egg(m, (1.15, -4.3, 12.2), (1.0, 1.0, 1.4)), 0.8)
    d = carve(d, egg(m, (0.75, -5.45, 13.0), (0.5, 0.5, 0.8)), 0.35)
    # a small full mouth with its corners up
    d = join(d, egg(m, (0.85, -8.0, 11.25), (1.55, 0.95, 1.5), (0, 0.22, 0.18)), 0.7)
    d = join(d, egg(q, (0, -10.1, 10.9), (1.85, 1.0, 1.5)), 0.8)
    r, t = reach(m, [(0, -9.1, 13), (1.0, -9.05, 12.6), (2.0, -8.7, 11.8), (3.0, -8.0, 11.0)], flat=(1, 1, 0.3))
    d = d + 0.55 * bell(r, 0.40) * (m[:, 2] > 4) * step(1.0, 0.75, t)
    d = d + 0.22 * bell(np.sqrt(m[:, 0] ** 2 + ((q[:, 1] + 6.3) * 0.7) ** 2), 0.6) * (m[:, 2] > 8)
    return d + 0.22 * bell(np.sqrt((m[:, 0] - 3.3) ** 2 + (q[:, 1] + 8.0) ** 2), 0.9) * (m[:, 2] > 5)

HAIR = [(-16, 7.5, 7.5, -2.5), (-10, 9.8, 9.8, -2.6), (-4, 12.0, 12.4, -2.2), (2, 13.1, 13.4, -1.8), (6, 13.3, 13.5, -1.6), (9.5, 12.8, 13.0, -1.4), (12.5, 11.6, 11.8, -1.1), (15, 10.0, 10.3, -0.9), (17.5, 8.1, 8.4, -0.7), (20, 6.3, 6.5, -0.5), (22.5, 5.1, 5.2, -0.4), (25, 4.8, 4.9, -0.3)]

def hairline(q):
    """Positive where there is hair."""
    x, y, z = q[:, 0], q[:, 1], q[:, 2]
    return y - (-0.4 + 0.90 * z - 0.018 * x * x * step(2, 9, z))

def cap(q): return meet(hull(q, HAIR, 2.0), -hairline(q), 0.9)

def finial(q):
    """The flame on top, worn down to a stump."""
    x, y, z = q[:, 0], q[:, 1], q[:, 2] + 0.3
    a = np.arctan2(x, z)
    h = np.clip((y - 21) / 10.5, 0, 1)
    r = 4.85 + 0.25 * np.sin(h * 3.1) - 0.7 * step(0.7, 1.0, h)
    r = r + 0.38 * np.sin(a * 6 + h * 2.2 + 0.6) * step(-0.05, 0.35, h) + 0.13 * np.sin(y * 2.6) * step(0.3, -0.5, np.sin(a))
    d = np.sqrt(x * x + z * z) - r
    d = meet(d, y - (31.0 + 0.7 * np.sin(a * 2 + 0.6) + 0.4 * np.sin(a * 5)), 1.5)
    d = np.maximum(d, 19 - y)
    d = join(d, limb(q, [(1.8, 29.5, 0.2, 1.3), (1.9, 32.2, 0.2, 0.9), (1.7, 33.4, 0.2, 0.5)], 3), 0.9)
    return join(d, egg(q, (-0.9, 32.4, 0.4), (1.45, 2.0, 1.45)), 0.9)

def ears(q):
    """Long ears that look forward: a broad plate above, a lobe down to the shoulders, a rim all round."""
    m = turned(mirrored(q), (12.6, -4.0, 0.4), (0, 0.62, 0.02))
    d = join(egg(m, (0, 1.2, -1.0), (1.3, 5.4, 3.8)), limb(m, [(0, -1, -0.8, 2.6), (-0.1, -6.5, -0.2, 2.3), (0.1, -12, 0.2, 2.2), (0.6, -15.8, 0.3, 2.2)], squash=(0.62, 1, 1)), 2.0)
    rim = [(0.6, -3.2, 1.5, 0.6), (0.9, 0.8, 2.5, 0.75), (0.95, 4.8, 1.6, 0.9), (0.95, 6.2, -1.2, 0.95), (0.9, 3.8, -4.0, 0.9), (0.8, -0.8, -3.9, 0.8), (0.8, -5.0, -2.5, 0.7), (0.9, -10.0, -1.7, 0.65), (1.4, -15.4, -1.4, 0.65), (1.6, -17.4, 0.2, 0.65), (1.4, -15.4, 1.8, 0.65), (0.9, -10.0, 1.9, 0.6), (0.7, -5.2, 1.8, 0.6), (0.65, -3.2, 1.6, 0.6)]
    d = join(d, limb(m, rim), 0.6)
    d = carve(d, egg(m, (1.7, 1.8, -0.7), (0.9, 3.0, 1.8)), 0.7)
    # cast in one piece with the neck
    return join(d, egg(mirrored(q), (9.4, -11.0, -2.2), (3.4, 10.5, 3.0)), 1.6)

def head(p):
    q = turned(p, HEAD, (NOD, 0, 0))
    d = join(face(q), cap(q), 0.45)
    return join(join(d, finial(q), 1.0), ears(q), 1.0)

# ------------------------------------------------------------------ what lies on the skin
SASH = [(15.6, 113.0, -4), (13.4, 110.4, 1), (10.4, 107.0, 4), (7.4, 102.6, 7), (5.2, 97.0, 9), (4.2, 90, 10), (4.0, 82, 10), (4.1, 74, 9), (4.2, 64.4, 9)]

def robe(p, d):
    x, y, z = p[:, 0], p[:, 1], p[:, 2]
    front = step(-7, -2, z)
    r, t = reach(p, SASH, flat=(1, 1, 0.25), far=9)
    wide = 1.5 + 3.4 * step(0.55, 0.0, t)
    on = step(wide + 0.55, wide - 0.45, r) * front
    d = d - 0.85 * on - 0.36 * bell(r - wide + 0.8, 0.55) * on
    d = d + 0.42 * bell(r - wide * 0.34, 0.55) * on * step(0.62, 0.45, t) + 0.42 * bell(r, 0.5) * on * step(0.42, 0.56, t) * step(74.5, 76, y)
    # its end, cut into a double leaf
    q, h = np.abs(x - 4.2), y - 63.6
    end = step(2.75 - 0.5 * np.abs(np.sin(h * 0.6)), 2.0 - 0.5 * np.abs(np.sin(h * 0.6)), q) * step(0.1 + 0.45 * q, 1.1 + 0.45 * q, h) * step(12.2, 11.2, h) * front
    d = d - (0.55 + 0.4 * np.sin(h * 1.16 + 0.55 * q)) * end
    # the edge of the robe under the right breast, round to the back
    r, t = reach(p, [(4.5, 95.5, 10), (0.4, 92.4, 10.5), (-3.4, 87.4, 10.5), (-6.6, 83.2, 10), (-11, 80.4, 8), (-15.4, 79.6, 4), (-18.4, 80, -2), (-18, 80.6, -7)], flat=(1, 1, 0.5))
    d = d - 0.5 * bell(r, 0.7) * step(-9, -5, z) * step(0.0, 0.1, t)
    r, t = reach(p, [(-19.5, 80.4, 0), (-14, 84, 0), (-7, 91, 0), (1, 100, 0), (8, 108, 0), (12, 113, 0)], flat=(1, 1, 0))
    d = d - 0.5 * bell(r, 0.7) * step(-7, -10, z)
    on = step(3.0, 2.2, np.abs(x - 9 - (y - 80) * 0.02)) * step(66, 67, y) * step(112, 108, y) * step(-7, -10, z)
    d = d - 0.6 * on
    d = d - 0.55 * bell(np.sqrt((np.abs(x) - 11.0) ** 2 + (y - 90.4) ** 2), 1.0) * front
    neck = step(11.0, 8.5, np.abs(x)) * step(-7, -3, z)
    d = d + 0.22 * bell(y - 115.6 - 0.012 * x * x, 0.6) * neck
    return d - 0.3 * bell(y - (110.0 + 0.022 * x * x), 0.6) * step(12.5, 9, np.abs(x)) * front

def folds(p, d):
    """The hems on the legs, and the pleat that hangs in the middle; all of them seen from the front."""
    front = step(8, 13, p[:, 2])
    r, t = reach(p, [(3.0, 37.4, 0), (-6, 36.4, 0), (-22, 35.4, 0), (-39, 36.0, 0), (-49.5, 35.2, 0), (-55.0, 31.6, 0), (-56.6, 27, 0), (-55.4, 22.6, 0)], flat=(1, 1, 0))
    d = d - 0.42 * bell(r, 0.75) * front
    r, t = reach(p, [(-41, 18.9, 0), (-28, 21.6, 0), (-16, 24.0, 0), (-4, 25.2, 0), (8, 26.6, 0), (20, 30.6, 0), (32, 35.6, 0), (41, 40.2, 0)], flat=(1, 1, 0))
    d = d - 0.5 * bell(r, 0.8) * front
    for line, high in (([(1.4, 36.6, 0), (2.2, 31, 0), (3.4, 26.0, 0)], 0.42), ([(4.6, 37.2, 0), (4.9, 31, 0), (5.2, 26.0, 0)], 0.42), ([(3.1, 36.0, 0), (3.6, 31, 0), (4.3, 27.0, 0)], -0.3),
                       ([(5.0, 24.8, 0), (5.8, 19, 0), (6.4, 14.5, 0)], 0.42), ([(8.0, 25.4, 0), (8.2, 19, 0), (8.4, 14.5, 0)], 0.42), ([(6.5, 24.0, 0), (7.0, 19, 0), (7.4, 15, 0)], -0.3)):
        r, t = reach(p, line, flat=(1, 1, 0))
        d = d - high * bell(r, 0.75) * front * step(1.0, 0.8, t) * step(0.0, 0.15, t)
    return d

def statue(p):
    out = np.full(len(p), BIG, F)
    at_height(p, -5, 62, lambda q: folds(q, legs(q)), out, 0.1)
    at_height(p, 24, 130, lambda q: join(join(robe(q, trunk(q)), arms(q), 4.5), sleeve(q), 2.2), out, 1.8)
    at_height(p, 32, 58, hands, out, 0.8)
    at_height(p, 106, 180, head, out, 2.2)
    return out.astype(F)

# ================================================================ fewer triangles
PARTS = {'head': ((-19, 111, -19), (19, 173, 20), 0.24), 'low': ((-66, 8, -38), (66, 114, 41), 0.42)}

def build(low, high, h):
    vol, at = sample(statue, low, high, h)
    v, f, _, _ = marching_cubes(vol, 0.0, spacing=(h, h, h))
    return {'v': (v + at).astype(F), 'f': f, 'vol': vol, 'at': at, 'h': h}

HEAD_TRIS, LOW_TRIS, CURLS = 3400, 4700, 360

def whole(p): return join(statue(p), plinth(p), 0.2)

# ------------------------------------------------------------ fewer triangles
def stretched(p, spots, front=0.0):
    """Space pulled apart round the fine parts: the reducer then keeps more triangles there."""
    q = p.astype(np.float64).copy()
    for c, r, k in spots:
        v = p - np.array(c)
        q += v * (k * np.exp(-(v ** 2).sum(1) / r ** 2))[:, None]
    return q * (1 + front * step(-12, 8, p[:, 2]))[:, None]

def fewer(v, f, count, spots, front):
    a, b = stretched(v, spots, front).astype(F), f.astype(np.int32)
    for goal in [g for g in (120000, 40000, 16000) if g < len(f)] + [count]:
        for hard in (3.5, 5, 6, 7, 8, 9):
            a, b = fast_simplification.simplify(a, b, target_count=goal, agg=hard)
            if len(b) < goal * 1.03: break
    # back from stretched space: the nearest point of the fine mesh
    _, i = cKDTree(stretched(v, spots, front)).query(a)
    return v[i].astype(F), b

def settle(p, eps, rounds=2):
    for _ in range(rounds):
        s = slopes(statue, p, 0.2)
        p = (p - s * np.clip(statue(p), -0.4, 0.4)[:, None]).astype(F)
    n = np.zeros_like(p)
    for e in np.unique(eps):
        on = eps == e
        n[on] = slopes(statue, p[on], float(e))
    return p, n

def tidy(v, n, f):
    c = np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]])
    f = np.where(((c * n[f].sum(1)).sum(1) < 0)[:, None], f[:, ::-1], f)
    f = f[np.linalg.norm(c, axis=1) > 2e-4]
    used, g = np.unique(f, return_inverse=True)
    return v[used], n[used], g.reshape(-1, 3)

# ------------------------------------------------------------ the plinth, in rings
def plinth_rings(around=60):
    a = np.linspace(0, 2 * np.pi, 4001)
    e = 2 / 3.8
    shape = np.stack([np.sign(np.sin(a)) * np.abs(np.sin(a)) ** e, np.sign(np.cos(a)) * np.abs(np.cos(a)) ** e], 1)
    long = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(shape * [59, 31], axis=0), axis=1))])
    at = np.linspace(0, long[-1], around, endpoint=False)
    ring = np.stack([np.interp(at, long, shape[:, c]) for c in (0, 1)], 1)
    rows = []
    def top(x): return 12.8 + 3.9 * np.abs(x / 60) ** 2.2
    for inset, drop in ((22, 0), (3.2, 0), (0.9, 0.12), (0.25, 0.75), (0.0, 1.9), (0, 4.6), (0, 7.6), (0, 10.0), (0, 11.8), (0.25, 12.6)):
        x = ring[:, 0] * (58.8 - inset)
        y = top(x) * (1 - drop / 12.6) if drop > 1 else top(x) - drop
        flare = np.clip(1 - y / 13.5, 0, 1) ** 1.6 * 3.2
        rows.append(np.stack([ring[:, 0] * (58.8 - inset + flare), y, ring[:, 1] * (30.4 - inset + flare * 0.9) + 0.6], 1))
    v = np.concatenate(rows).astype(F)
    n = slopes(plinth, v, 0.25)
    k = np.arange(around); m = (k + 1) % around
    f = np.concatenate([np.concatenate([np.stack([r * around + k, (r + 1) * around + k, r * around + m], 1), np.stack([r * around + m, (r + 1) * around + k, (r + 1) * around + m], 1)]) for r in range(len(rows) - 1)])
    return v, n, f

# ------------------------------------------------------------ how open every corner lies
@njit(fastmath=True)
def _at(vol, low, h, x, y, z):
    gx, gy, gz = (x - low[0]) / h, (y - low[1]) / h, (z - low[2]) / h
    if gx < 0 or gy < 0 or gz < 0 or gx >= vol.shape[0] - 1.001 or gy >= vol.shape[1] - 1.001 or gz >= vol.shape[2] - 1.001: return -99.0
    i, j, k = int(gx), int(gy), int(gz)
    a, b, c = gx - i, gy - j, gz - k
    return ((vol[i, j, k] * (1 - a) + vol[i + 1, j, k] * a) * (1 - b) + (vol[i, j + 1, k] * (1 - a) + vol[i + 1, j + 1, k] * a) * b) * (1 - c) + \
           ((vol[i, j, k + 1] * (1 - a) + vol[i + 1, j, k + 1] * a) * (1 - b) + (vol[i, j + 1, k + 1] * (1 - a) + vol[i + 1, j + 1, k + 1] * a) * b) * c

@njit(parallel=True, fastmath=True)
def openness(p, n, fine, flow, fh, wide, wlow, wh, rays, reach):
    out = np.empty(len(p))
    for i in prange(len(p)):
        nx, ny, nz = n[i, 0], n[i, 1], n[i, 2]
        if abs(nx) > 0.9: ux, uy, uz = 0.0, 1.0, 0.0
        else: ux, uy, uz = 1.0, 0.0, 0.0
        tx, ty, tz = uy * nz - uz * ny, uz * nx - ux * nz, ux * ny - uy * nx
        l = math.sqrt(tx * tx + ty * ty + tz * tz); tx /= l; ty /= l; tz /= l
        bx, by, bz = ny * tz - nz * ty, nz * tx - nx * tz, nx * ty - ny * tx
        total = 0.0
        for r in range(rays):
            q = (r + 0.5) / rays
            s, a = math.sqrt(q), r * 2.399963
            lx, ly, lz = s * math.cos(a), s * math.sin(a), math.sqrt(1 - q)
            dx, dy, dz = tx * lx + bx * ly + nx * lz, ty * lx + by * ly + ny * lz, tz * lx + bz * ly + nz * lz
            far, light = 0.55, 1.0
            while far < reach and light > 0.02:
                x, y, z = p[i, 0] + nx * 0.12 + dx * far, p[i, 1] + ny * 0.12 + dy * far, p[i, 2] + nz * 0.12 + dz * far
                if y < 0:
                    light *= 0.45  # the shelf it stands on
                    break
                d = _at(fine, flow, fh, x, y, z) if far < 5 else -99.0
                k = 0.6
                if d < -90: d, k = _at(wide, wlow, wh, x, y, z), 0.85
                if d < -90: break
                light = min(light, max(0.0, d / (far * 0.09 + 0.06)))
                far += max(0.3, d * k)
            total += light
        out[i] = total / rays
    return out

# ------------------------------------------------------------ hair
def spread(points, count, rounds=60):
    chosen = [int(np.argmax(points[:, 2]))]
    d = np.linalg.norm(points - points[chosen[0]], axis=1)
    for _ in range(count - 1):
        chosen.append(int(np.argmax(d)))
        d = np.minimum(d, np.linalg.norm(points - points[chosen[-1]], axis=1))
    c = points[chosen].copy()
    tree = cKDTree(points)
    for _ in range(rounds):
        _, who = cKDTree(c).query(points)
        m, w = np.zeros_like(c), np.zeros(count)
        np.add.at(m, who, points); np.add.at(w, who, 1)
        c = points[tree.query(np.where(w[:, None] > 0, m / np.maximum(w, 1)[:, None], c))[1]]
    return c


# ================================================================ what they lose, as a picture
SPAN, SOFT, BITS = 0.7, 6.5, 32767  # millimetres up and down
WIDE, HIGH = 128.0, 172.0

def normals(v, f):
    c = np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]])
    n = np.zeros_like(v); [np.add.at(n, f[:, k], c) for k in range(3)]
    return n / (np.linalg.norm(n, axis=1, keepdims=True) + 1e-12)

def seen_from(v, f, side, px):
    w, h = int(WIDE * px), int(HIGH * px)
    xy = np.stack([(v[:, 0] + WIDE / 2) * px, (HIGH - v[:, 1]) * px], 1)
    out, zb = np.full((h, w, 3), -1.0), np.full((h, w), 1e9)
    _raster(xy, 1000 - side * v[:, 2], f, w, h, out, zb)
    return out, zb

def front(v, f, side):
    """Which triangles can be seen from this side."""
    px = 6.0
    _, zb = seen_from(v, f, side, px)
    n = np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]])[:, 2] * side
    c = v[f].mean(1)
    ok = np.zeros(len(f))
    for k in range(4):
        p = c if k == 3 else c * 0.45 + v[f[:, k]] * 0.55
        x, y = np.clip((p[:, 0] + WIDE / 2) * px, 0, zb.shape[1] - 1).astype(int), np.clip((HIGH - p[:, 1]) * px, 0, zb.shape[0] - 1).astype(int)
        ok += 1000 - side * p[:, 2] < zb[y, x] + 0.7
    return (ok >= 3) & (n > 0)

def picture(v, n, f, side, px):
    out, _ = seen_from(v, f, side, px)
    hit = out[..., 0] >= 0
    t = f[out[..., 0][hit].astype(int)]
    a, b = out[..., 1][hit][:, None], out[..., 2][hit][:, None]
    mixed = lambda q: q[t[:, 0]] * a + q[t[:, 1]] * b + q[t[:, 2]] * (1 - a - b)
    P, N = mixed(v).astype(F), mixed(n); N /= np.linalg.norm(N, axis=1, keepdims=True)
    chunks = lambda fn, p: np.concatenate([fn(p[s:s + 60000]) for s in range(0, len(p), 60000)])
    Q = P.copy()
    for _ in range(2):
        s = chunks(lambda p: slopes(whole, p, 0.2), Q)
        Q = (Q - s * np.clip(chunks(whole, Q), -0.6, 0.6)[:, None]).astype(F)
    fine = chunks(lambda p: slopes(whole, p, 0.14), Q)
    near = chunks(whole, (Q + fine * 1.3).astype(F)) / 1.3
    wide = chunks(whole, (Q + fine * 5).astype(F)) / 5
    ridge = 1 + chunks(whole, (Q - fine * 1.1).astype(F)) / 1.1
    tell('normals', side, hit.sum())
    return shape_of(P, N, fine, near, wide, ridge, hit, side, px)

def shape_of(P, N, fine, near, wide, ridge, hit, side, px):
    # slope of the lost relief along the surface, then as a function of x and y
    d = np.maximum((fine * N).sum(1), 0.35)[:, None]
    s = -(fine / d - N)
    s *= np.minimum(1, 1.3 / (np.linalg.norm(s, axis=1, keepdims=True) + 1e-9))
    nz = np.maximum(side * N[:, 2], 0.22)
    gx = s[:, 0] + s[:, 2] * (-N[:, 0] / nz) * side
    gy = s[:, 1] + s[:, 2] * (-N[:, 1] / nz) * side
    h, w = hit.shape
    GX, GY, Z = np.zeros((h, w)), np.zeros((h, w)), np.full((h, w), -99.0)
    GX[hit], GY[hit], Z[hit] = np.clip(gx, -2, 2) / px, -np.clip(gy, -2, 2) / px, side * P[:, 2]
    # the height whose slopes come closest to these; across an edge in depth they mean nothing
    idx = np.arange(h * w).reshape(h, w)
    wx = np.where(np.abs(np.diff(Z, axis=1)) < 1.6 / px + 0.35, 1.0, 0.004); wy = np.where(np.abs(np.diff(Z, axis=0)) < 1.6 / px + 0.35, 1.0, 0.004)
    ex = (GX[:, 1:] + GX[:, :-1]) / 2 * (wx == 1); ey = (GY[1:] + GY[:-1]) / 2 * (wy == 1)
    i = np.concatenate([idx[:, :-1].ravel(), idx[:-1].ravel()]); j = np.concatenate([idx[:, 1:].ravel(), idx[1:].ravel()])
    ww, g = np.concatenate([wx.ravel(), wy.ravel()]), np.concatenate([ex.ravel(), ey.ravel()])
    n_ = h * w
    A = coo_matrix((np.concatenate([ww, ww, -ww, -ww]), (np.concatenate([i, j, i, j]), np.concatenate([i, j, j, i]))), shape=(n_, n_)).tocsr() + diags(np.where(hit.ravel(), 1 / (SOFT * px) ** 2, 1.0))
    r = np.zeros(n_); np.add.at(r, j, ww * g); np.add.at(r, i, -ww * g)
    M = diags(1 / A.diagonal())
    H, info = cg(A, r, rtol=1e-4, maxiter=400, M=M)
    H = H.reshape(h, w)
    tell('height', info, np.percentile(H[hit], [0.5, 5, 50, 95, 99.5]).round(3))
    # colour: dust where nobody wipes, bare bronze where hands have been
    out = np.zeros((h, w, 3)); out[hit] = np.stack([near, wide, ridge], 1)
    return hit, H, out


# ================================================================ packing
srgb = lambda l: np.where(l <= 0.0031308, l * 12.92, 1.055 * np.maximum(l, 1e-9) ** (1 / 2.4) - 0.055)

def walk(tris, v):
    edge = {}
    for t, (a, b, c) in enumerate(tris):
        for e in ((a, b), (b, c), (c, a)): edge.setdefault((min(e), max(e)), []).append(t)
    left, out, stack = np.ones(len(tris), bool), [], []
    order = np.lexsort((v[tris].mean(1)[:, 0], v[tris].mean(1)[:, 1]))
    for first in order:
        if not left[first]: continue
        stack.append(first)
        while stack:
            t = stack.pop()
            if not left[t]: continue
            left[t] = False; out.append(t)
            a, b, c = tris[t]
            for e in ((a, b), (b, c), (c, a)):
                stack += [n for n in edge[(min(e), max(e))] if left[n]]
    return out
zig = lambda x: np.where(x >= 0, 2 * x, -2 * x - 1)
def varint(x):
    out = bytearray()
    for n in np.asarray(x).ravel().tolist():
        while n > 127: out.append(n & 127 | 128); n >>= 7
        out.append(n)
    return bytes(out)
# ---- pictures: from the front on the left, from the back at half the size beside it, and a plain spot
def beside(a, b, plain):
    h, w = a.shape[:2]
    out = np.full((h, w + w // 2) + a.shape[2:], plain, a.dtype); out[:, :w] = a; out[h - h // 2:, w:] = b
    return out
def spread_out(im, hit):
    """Colours run on past the outline, so no edge shows a light or dark line."""
    k, a, b = hit.astype(np.float32), im * hit[..., None], hit.astype(np.float32)[..., None]
    for s_ in (1.5, 4, 12, 40):
        x, y = cv2.GaussianBlur(im * hit[..., None], (0, 0), s_), cv2.GaussianBlur(k, (0, 0), s_)[..., None]
        on = np.clip(1 - b, 0, 1) * (y > 0.01); a += on * x / np.maximum(y, 1e-4); b = b + on
    return np.where(b > 0.5, a, im[hit].mean(0))
def blotch(h, w, n, seed):
    r = np.random.default_rng(seed)
    return cv2.resize(r.standard_normal((int(n * h / w) + 2, n + 2)).astype(np.float32), (w, h), interpolation=cv2.INTER_CUBIC)

# ================================================================ all of it, in order
def main():
    fine = {name: build(*part) for name, part in PARTS.items()}
    tell('sculpted')
    pieces = []
    for name, count, spots, pull in (('head', HEAD_TRIS, [((0, 132, 15), 10.0, 1.1), ((0, 128, 14), 4.0, 0.5)], 0.35), ('low', LOW_TRIS, [((0, 43, 24), 17.0, 0.35), ((36, 38, 22), 9.0, 0.3), ((4, 78, 9), 14, 0.25)], 0.45)):
        q = fine[name]
        v, f = fewer(q['v'], q['f'], count, spots, pull)
        eps = np.where((v[:, 1] > 112) & (v[:, 2] > 6), 0.16, np.where((v[:, 1] > 112) | ((np.abs(v[:, 1] - 42) < 9) & (v[:, 2] > 10)), 0.24, 0.45))
        v, n = settle(v, eps)
        v, n, f = tidy(v, n, f)
        if name == 'low':  # what stands inside the plinth is never seen
            deep = plinth(v) < -0.5
            f = f[~deep[f].all(1)]
            v, n, f = tidy(v, n, f)
        tell(f'{name}: {len(v)} points, {len(f)} triangles')
        pieces.append((v, n, f, name))
    v, n, f = plinth_rings()
    v, n, f = tidy(v, n, f)
    pieces.append((v, n, f, 'low'))
    # hair
    hv = fine['head']['v']
    q = turned(hv, HEAD, (NOD, 0, 0))
    hair = (hairline(q) > 0.25) & (np.abs(cap(q)) < 0.15) & (q[:, 1] < 20.8) & (q[:, 1] > -10)
    curls = spread(hv[hair], CURLS)
    up = slopes(statue, curls.astype(F), 0.7)
    dd, _ = cKDTree(curls).query(curls, 2)
    tell(f'curls {len(curls)}, apart {np.percentile(dd[:, 1], [0, 10, 50, 90]).round(2)}')
    # light
    low = np.array([-70.0, -2, -42]); wh = 1.0
    grid = np.stack(np.meshgrid(*[low[c] + wh * np.arange(m) for c, m in enumerate((141, 178, 90))], indexing='ij'), -1).reshape(-1, 3).astype(F)
    wide = np.concatenate([whole(grid[s:s + 400000]) for s in range(0, len(grid), 400000)]).reshape(141, 178, 90)
    tell('wide field')
    out = [[], [], [], []]
    base = 0
    for v, n, f, name in pieces:
        q = fine[name]
        op = openness(v.astype(float), n.astype(float), q['vol'], q['at'].astype(float), float(q['h']), wide, low, wh, 120, 36.0)
        for o, a in zip(out, (v, n, f + base, op)): o.append(a)
        base += len(v)
    v, n, f, op = (np.concatenate(o) for o in out)
    tell(f'open {np.percentile(op, [1, 10, 50, 90]).round(2)}')
    way = up
    lo, hi = v.min(0).astype(float), v.max(0).astype(float)
    v = np.round((v - lo) / (hi - lo).max() * BITS) / BITS * (hi - lo).max() + lo
    n = normals(v, f)
    a = front(v, f, 1)
    b = front(v, f, -1) & ~a
    seen = {'front': picture(v, n, f, 1, 4.0), 'back': picture(v, n, f, -1, 2.0)}
    curls = curls.astype(np.float64)
    low = v.min(0); step_ = (v.max(0) - low).max() / BITS
    op = op * np.where(cKDTree(curls).query(v)[0] < 1.75, 0.35, 1.0)  # in the shade between the curls
    grid = np.round((v - low) / step_).astype(int)
    f = f.astype(int)
    sides = [np.flatnonzero(a), np.flatnonzero(b), np.flatnonzero(~a & ~b)]
    runs = [f[q][walk(f[q], v)] for q in sides]
    tris = np.concatenate(runs)
    new, order, codes = {}, [], []
    for t in tris:
        # begin with the newest corner: then the others are close to it
        for a in t:
            if a in new: codes.append(len(order) - new[a])
            else: codes.append(0); new[a] = len(order); order.append(a)
    order = np.array(order); codes = np.array(codes)
    print('corners', len(order), 'triangles', [len(r) for r in runs], 'codes < 128:', (codes < 128).mean().round(3))
    g = grid[order]
    dg = np.diff(np.vstack([[0, 0, 0], g]), axis=0)
    o = np.round(op[order] * 255).astype(int); do = np.diff(np.concatenate([[0], o]))
    # curls from the forehead to the neck, row by row
    co = np.lexsort((np.arctan2(curls[:, 0], curls[:, 2]), np.round(curls[:, 1] / 2.2)))
    cg = np.round((curls[co] - low) / step_).astype(int); dc = np.diff(np.vstack([[0, 0, 0], cg]), axis=0)
    cw = np.round(way[co] * 127).astype(int)
    raw = b''.join([varint(zig(dg[:, k])) for k in range(3)] + [varint(zig(do)), varint(codes)] + [varint(zig(dc[:, k])) for k in range(3)] + [varint(zig(cw[:, k])) for k in range(3)])
    small = zlib.compressobj(9, zlib.DEFLATED, -15); shape = small.compress(raw) + small.flush()
    print('raw', len(raw), 'small', len(shape))

    # ---- pictures: from the front on the left, from the back at half the size beside it, and a plain spot
    def beside(a, b, plain):
        h, w = a.shape[:2]
        out = np.full((h, w + w // 2) + a.shape[2:], plain, a.dtype); out[:, :w] = a; out[h - h // 2:, w:] = b
        return out
    def spread_out(im, hit):
        """Colours run on past the outline, so no edge shows a light or dark line."""
        k, a, b = hit.astype(np.float32), im * hit[..., None], hit.astype(np.float32)[..., None]
        for s_ in (1.5, 4, 12, 40):
            x, y = cv2.GaussianBlur(im * hit[..., None], (0, 0), s_), cv2.GaussianBlur(k, (0, 0), s_)[..., None]
            on = np.clip(1 - b, 0, 1) * (y > 0.01); a += on * x / np.maximum(y, 1e-4); b = b + on
        return np.where(b > 0.5, a, im[hit].mean(0))
    def blotch(h, w, n, seed):
        r = np.random.default_rng(seed)
        return cv2.resize(r.standard_normal((int(n * h / w) + 2, n + 2)).astype(np.float32), (w, h), interpolation=cv2.INTER_CUBIC)
    high, tone = {}, {}
    for name, px in (('front', 4.0), ('back', 2.0)):
        hit, H, extra = seen[name]; near, wide, ridge = np.moveaxis(extra, 2, 0)
        h, w = hit.shape
        grain = blotch(h, w, int(128 * 1.1), 5) * 0.012 + blotch(h, w, 60, 6) * 0.018  # it was cast, not turned
        high[name] = np.clip(128 + (H + grain * hit) / SPAN * 127, 0, 255)
        y = HIGH - (np.arange(h) + 0.5) / px; Y = np.repeat(y[:, None], w, 1)
        n1, n2, n3 = blotch(h, w, 5, 11), blotch(h, w, 14, 12), blotch(h, w, 44, 13)
        dust = np.clip(1 - near, 0, 1) ** 0.8 * 0.9 + np.clip(1 - wide, 0, 1) * 0.45
        crest = H - cv2.GaussianBlur(H, (0, 0), 1.6 * px)  # what stands out a little, whatever stands round it
        worn = np.clip(ridge * 1.9 + crest * 2.6 - 0.06, 0, 1) * np.clip(near * 1.6 - 0.45, 0, 1)
        green = np.clip(0.3 + 0.24 * n1 + 0.2 * n2 + 0.1 * n3 + 0.3 * (Y < 62) - 0.2 * (Y > 112), 0, 1)
        bronze = np.array([0.205, 0.15, 0.092]); olive = np.array([0.15, 0.15, 0.1]); bare = np.array([0.66, 0.49, 0.29]); dusty = np.array([0.33, 0.30, 0.20])
        c = bronze + (olive - bronze) * green[..., None]
        c = c * (1 + 0.12 * n2 + 0.08 * n3)[..., None]
        c = c + (bare - c) * (worn * (0.8 + 0.2 * n1).clip(0, 1) * 0.9)[..., None]
        c = c + (dusty - c) * np.clip(dust * 1.3, 0, 0.7)[..., None]
        tone[name] = spread_out(np.clip(c, 0.01, 1).astype(np.float32), hit)
    R = beside(high['front'], high['back'], 128.0).round().astype(np.uint8)
    C = beside(tone['front'], tone['back'], 0.0); C[:C.shape[0] - C.shape[0] // 2, 512:] = tone['front'][300:380, 150:350].mean((0, 1))
    C8 = np.clip(srgb(np.clip(C, 0, 1))[..., ::-1] * 255, 0, 255).astype(np.uint8)
    C8 = cv2.resize(C8, None, fx=0.75, fy=0.75, interpolation=cv2.INTER_AREA)
    webp = lambda im, q: cv2.imencode('.webp', im, [cv2.IMWRITE_WEBP_QUALITY, q])[1].tobytes()
    r_, c_ = webp(R, 93), webp(C8, 84)
    print('relief', R.shape, len(r_), 'colour', C8.shape, len(c_))
    text64 = lambda x: base64.b64encode(x).decode()
    text = f'''/** The Buddha, modelled after his own photo. Written by twin/buddha.py: change it there. */

/** The corners, in steps of \\`unit\\` metres from \\`low\\`, and the triangles: those seen from the front, from the back, and the rest. */
export const FORM = {{ unit: {step_ / 1000:.6g}, low: [{', '.join(f'{x / 1000:.6g}' for x in low)}], corners: {len(order)}, front: {len(runs[0])}, back: {len(runs[1])}, rest: {len(runs[2])}, curls: {len(curls)} }} as const;

/** Differences from one to the next, then deflated; base64. */
export const SHAPE =
  '{text64(shape)}';

/** How far the surface lies above or below the triangles: black to white is {2 * SPAN:g} mm. On the left from the front, on the right from the back. WebP, base64. */
export const RELIEF =
  '{text64(r_)}';

/** The colour of the bronze: bare where hands have been, dusty in the folds. The same places as in the relief. */
export const BRONZE =
  '{text64(c_)}';
'''.replace('\\`', '`')
    OUT.write_text(text)
    print('text', len(text))

if __name__ == '__main__':
    main()
