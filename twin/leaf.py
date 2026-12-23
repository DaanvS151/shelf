"""Draws the leaf of a monstera for things.py: python leaf.py TEXTURES
An old leaf beside a young one (leaf.webp), and how its surface lies between the veins (leaf-nr.webp)."""

import sys
from pathlib import Path

import cv2
import numpy as np
from PIL import Image

OUT, HIGH, SLOPE = Path(sys.argv[1]), 512, 0.5  # the steepest slope in the picture: `slope` in materials.json
WIDE = HIGH // 2
rng = np.random.default_rng(3)


def spot(u, v):
    """From the leaf (across, along) to the picture, as plants.py lays it on."""
    return (0.5 + u * 0.9) * WIDE, (1 - (0.2 + v * 0.75)) * HIGH


def lines(points, width):
    picture = np.zeros((HIGH, WIDE), np.uint8)
    path = np.array([spot(*p) for p in points]) * 16
    cv2.polylines(picture, [path.round().astype(np.int32)], False, 255, width, cv2.LINE_AA, 4)
    return picture.astype(np.float32) / 255


veins, fine = np.zeros((HIGH, WIDE), np.float32), np.zeros((HIGH, WIDE), np.float32)
veins = np.maximum(veins, lines([(0, -0.03), (0, 1)], 3))
for side in (-1, 1):
    for i, v in enumerate(np.linspace(0.0, 0.80, 8)):
        t = np.linspace(0, 1, 12)
        v += 0.02 * (side > 0)
        reach = 0.55 - 0.2 * v
        bow = [(side * reach * s, v + (0.42 - 0.2 * (1 - v)) * s**1.5 - (0.30 * s if i == 0 else 0)) for s in t]
        veins = np.maximum(veins, lines(bow, 1) * 0.42)
        for s in np.linspace(0.15, 0.95, 7):  # small ones between them
            a, b = bow[int(s * 11)], (side * reach * min(s + 0.12, 1), v + 0.115 + (0.42 - 0.2 * (1 - v)) * s**1.5)
            fine = np.maximum(fine, lines([a, ((a[0] + b[0]) / 2 + 0.01 * side, (a[1] + b[1]) / 2 - 0.012), b], 1) * 0.3)

blur = lambda x, s: cv2.GaussianBlur(x, (0, 0), s)
cloud = blur(rng.normal(0, 1, (HIGH, WIDE)).astype(np.float32), 14)
cloud /= np.abs(cloud).max()
grain = blur(rng.normal(0, 1, (HIGH, WIDE)).astype(np.float32), 1.2)
grain /= np.abs(grain).max()
near = np.clip(blur(veins, 5) * 2.2, 0, 1)
halves = []
for green, pale in (((0.019, 0.050, 0.006), (0.055, 0.100, 0.022)), ((0.085, 0.128, 0.008), (0.15, 0.20, 0.035))):
    green, pale = np.array(green), np.array(pale)
    tone = (1 + 0.28 * cloud + 0.07 * grain + 0.10 * near)[..., None]
    colour = green * tone * [1, 1, 0.9]
    strength = np.clip(blur(veins, 0.7) * 0.85 + fine * 0.16, 0, 1)[..., None]
    halves.append(colour * (1 - strength) + pale * strength)
colour = np.hstack(halves)
srgb = np.where(colour < 0.0031308, colour * 12.92, 1.055 * np.maximum(colour, 1e-6) ** (1 / 2.4) - 0.055)
Image.fromarray((np.clip(srgb, 0, 1) * 255).round().astype(np.uint8)).save(OUT / "leaf.webp", quality=90, method=6)

# Between two veins the leaf swells up a little; on the vein lies a gutter.
swell = 1 - np.clip(blur(veins, 11) * 3.2, 0, 1)
height = 6.0 * blur(swell, 6) - 1.8 * blur(veins, 1.8) - 0.35 * blur(fine, 1.2)
dx, dy = np.gradient(height, axis=1), -np.gradient(height, axis=0)
rough = 0.30 + 0.10 * cloud + 0.10 * near
sheet = np.dstack([np.clip(0.5 + d / (2 * SLOPE), 0, 1) for d in (dx, dy)] + [np.clip(rough, 0, 1)])
sheet = np.hstack([sheet, sheet])
Image.fromarray((cv2.resize(sheet, (HIGH // 2, HIGH // 2), interpolation=cv2.INTER_AREA) * 255).round().astype(np.uint8)).save(OUT / "leaf-nr.webp", quality=86, method=6)
print("slope", np.abs(dx).max(), np.abs(dy).max(), [(OUT / n).stat().st_size for n in ("leaf.webp", "leaf-nr.webp")])
