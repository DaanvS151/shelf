"""What the windows show: a real place, all round, as an eye close to the glass sees it.

    python outside.py PANORAMA.exr YAW PITCH BLUR OUT.webp

PANORAMA: a photographed sky and its land (equirectangular, high range). The rooms use two in the public domain
(CC0, Poly Haven, small versions in @pmndrs/assets): "forest" -150 6 5 garden.webp and "sky" -140 58 4 sky.webp.
The picture is round: its middle is straight out, its edge 88 degrees to the side (shapes.py `dome`). It is a
little out of focus, as it is in a photo of a room.
"""

import sys

import cv2
import numpy as np
import OpenEXR
from PIL import Image

EDGE = np.radians(88)
SIZE = 768


def look(panorama, yaw, pitch):
    x, y = np.meshgrid(np.linspace(-1, 1, SIZE), np.linspace(1, -1, SIZE))
    far = np.minimum(np.hypot(x, y), 1.12)
    side = np.sin(far * EDGE) / np.maximum(far, 1e-6)
    x, y, z = x * side, y * side, np.cos(far * EDGE)
    p = np.radians(pitch)
    y, z = y * np.cos(p) + z * np.sin(p), z * np.cos(p) - y * np.sin(p)
    high, wide = panorama.shape[:2]
    u = ((np.arctan2(x, z) + np.radians(yaw)) / (2 * np.pi) + 0.5) % 1 * wide
    v = (0.5 - np.arctan2(y, np.hypot(x, z)) / np.pi) * high
    soft = cv2.remap(np.log1p(panorama * 8), u.astype(np.float32), v.astype(np.float32), cv2.INTER_CUBIC, borderMode=cv2.BORDER_WRAP)
    return np.maximum(np.expm1(soft) / 8, 0)


path, yaw, pitch, blur, out = sys.argv[1], float(sys.argv[2]), float(sys.argv[3]), int(sys.argv[4]), sys.argv[5]
panorama = next(iter(OpenEXR.File(path).channels().values())).pixels[..., :3].astype(np.float32)
light = look(np.clip(panorama, 0, 30), yaw, pitch)
y, x = np.ogrid[-blur : blur + 1, -blur : blur + 1]
disc = (x * x + y * y <= blur * blur).astype(np.float32)
light = cv2.filter2D(light, -1, disc / disc.sum())
light /= np.percentile(light.max(axis=2), 92)
light = np.where(light > 0.6, 0.6 + 0.4 * (1 - np.exp(-(light - 0.6) / 0.4)), light)  # the brightest keeps some shape
picture = np.where(light < 0.0031308, light * 12.92, 1.055 * light ** (1 / 2.4) - 0.055)
Image.fromarray((np.clip(picture, 0, 1) * 255).round().astype(np.uint8)).save(out, quality=84, method=6)
