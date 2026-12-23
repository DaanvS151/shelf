"""The print on the wall of the loft: a piece of a photographed wood, faded behind its mount.

    python print.py PANORAMA.exr YAW PITCH OUT.webp [WIDE HIGH ANGLE MOUNT COLOUR]
    (Poly Haven, CC0: "forest" 60 4 painting.webp, or lying: 60 0 wood-print.webp 704 400 42 0 0.85)
"""

import sys

import cv2
import numpy as np
import OpenEXR
from PIL import Image

WIDE, HIGH, ANGLE, MOUNT, COLOUR = (float(a) if i > 1 else int(a) for i, a in enumerate(sys.argv[5:10] or (384, 504, 44, 46, 0.45)))
path, yaw, pitch, out = sys.argv[1], *np.radians([float(v) for v in sys.argv[2:4]]), sys.argv[4]
panorama = next(iter(OpenEXR.File(path).channels().values())).pixels[..., :3].astype(np.float32)
t = np.tan(np.radians(ANGLE) / 2)
x, y = np.meshgrid(np.linspace(-t, t, WIDE) * WIDE / HIGH, np.linspace(t, -t, HIGH))
y, z = y * np.cos(pitch) + np.sin(pitch), np.cos(pitch) - y * np.sin(pitch)
h, w = panorama.shape[:2]
u, v = ((np.arctan2(x, z) + yaw) / (2 * np.pi) + 0.5) % 1 * w, (0.5 - np.arctan2(y, np.hypot(x, z)) / np.pi) * h
light = cv2.remap(np.minimum(panorama, 4), u.astype(np.float32), v.astype(np.float32), cv2.INTER_LINEAR, borderMode=cv2.BORDER_WRAP)
light = np.maximum(light, 0) / np.percentile(light, 90)
light = light / (1 + 0.5 * light)
grey = light.mean(axis=2, keepdims=True)
light = 0.03 + 0.62 * (grey + (light - grey) * COLOUR) * np.array([1.06, 1.0, 0.82])  # ink on old paper
mount = np.full((HIGH, WIDE, 3), (0.60, 0.55, 0.45), np.float32)
m = int(MOUNT)
mount[m : HIGH - m, m : WIDE - m] = cv2.resize(light.astype(np.float32), (WIDE - 2 * m, HIGH - 2 * m), interpolation=cv2.INTER_AREA)
Image.fromarray((np.clip(mount, 0, 1) ** (1 / 2.2) * 255).astype(np.uint8)).save(out, quality=78, method=6)
