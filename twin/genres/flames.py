"""Fire, as a picture: tongues of burning gas, as a camera sees them.

    python flames.py OUT_FOLDER [seeds...]        writes fire-<seed>.png: the light of a wood fire (gamma 2.2), black where there is none

Cards with these pictures stand between the logs, some behind others, so that the fire has depth.
"""

import sys
from pathlib import Path

import cv2
import numpy as np

W, H = 320, 448


def curl_noise(r, size):
    return cv2.GaussianBlur(r.normal(0, 1, (H + 200, W)).astype(np.float32), (0, 0), size) * size * 3.5


def burn(seed: int, tongues=15):
    """Tongues of flame: thin sheets of burning gas, brightest at their rims, each on its own bent spine, all pulled about by the same draught."""
    r = np.random.default_rng(seed)
    y, x = np.mgrid[0:H, 0:W].astype(np.float32)
    y = H - 1 - y  # height above the logs
    wide = [curl_noise(r, s)[: H] for s in (46, 20, 9)]
    up = np.clip(y / H, 0, 1)
    pull = (wide[0] * 26 + wide[1] * 11 * (0.4 + up) + wide[2] * 4.2) * np.clip(up * 5, 0, 1) ** 0.8  # the draught: less near the logs
    lift = (curl_noise(r, 24)[: H] * 13 + curl_noise(r, 10)[: H] * 5) * np.clip(up * 4, 0, 1)
    X, Y = x + pull, y + lift
    heat = np.zeros((H, W), np.float32)
    for k in range(tongues):
        big = k < 6
        off = r.normal(0, 0.17) if big else r.normal(0, 0.24)
        foot = (0.5 + np.clip(off, -0.36, 0.36)) * W
        tall = (r.uniform(0.5, 0.92) if big else r.uniform(0.16, 0.45)) * H * (1 - 1.3 * abs(off))
        start = r.uniform(-14, 8) if big or r.random() < 0.6 else r.uniform(20, 0.35 * H)  # some have let go of the wood
        w0 = tall * r.uniform(0.10, 0.17) + 5
        lean, bend, phase = r.normal(0, 0.10), r.uniform(5, 17), r.uniform(0, 6)
        t = (Y - start) / tall
        spine = foot + (Y - start) * lean + (0.5 * W - foot) * 0.45 * np.clip(t, 0, 1) + bend * np.sin(t * 5.2 + phase) * np.clip(t, 0, 1)
        shape = np.clip(t, 0, 1) ** 0.38 * np.clip(1 - t, 0, 1) ** 0.85 * 1.55
        c = np.abs(X - spine) / (w0 * shape + 0.8)
        inside = np.clip((1 - c) * (w0 * shape) / 5.0, 0, 1)  # a sharp rim, whatever the width
        sheet_ = inside * (0.42 + 0.5 * np.clip(c, 0, 1) ** 2.5) * np.clip(t * 9, 0, 1) * np.clip((1 - t) * 2.4, 0, 1) ** 0.7
        heat += sheet_ * r.uniform(0.55, 1.0)
    torn = np.clip(0.75 + 0.75 * curl_noise(r, 14)[: H] + 0.35 * curl_noise(r, 5)[: H], 0.12, 1.3)
    heat *= 1 - up**0.7 * (1 - torn)
    return heat


def seen(heat):
    """Colour and strength. A photo of a fire is orange at its thin edges and pale yellow where many sheets lie behind each other."""
    heat = cv2.GaussianBlur(cv2.blur(heat, (1, 9)), (0, 0), 1.1)  # it moves while the shutter is open
    t = 1 - np.exp(-heat * 1.15)
    light = t**1.5
    return np.stack([light, light * (0.17 + 0.42 * t), light * (0.012 + 0.16 * t**2.5)], axis=2)


if __name__ == "__main__":
    out = Path(sys.argv[1])
    out.mkdir(parents=True, exist_ok=True)
    for s in map(int, sys.argv[2:] or "1 2 3 4 5 6".split()):
        a = seen(burn(s))
        cv2.imwrite(str(out / f"fire-{s}.png"), (np.clip(a[..., ::-1], 0, 1) ** (1 / 2.2) * 255).round().astype(np.uint8))
