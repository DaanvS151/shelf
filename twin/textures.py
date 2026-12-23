"""Surfaces for the rooms, made from noise so they tile without a seam and belong to nobody.

    python textures.py OUT_DIR
"""

import shutil
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

FONTS = Path(__file__).parent.parent / "app/node_modules/@fontsource-variable"


def noise(size: int, u: float, v: float, seed: int, power: float = 1.0) -> np.ndarray:
    """Smooth periodic noise, about -1..1; ``u`` and ``v`` are the usual sizes of a feature as
    shares of the tile, so u >> v gives streaks along u (the columns)."""
    rng = np.random.default_rng(seed)
    fy = np.fft.fftfreq(size)[:, None] * size * v
    fx = np.fft.rfftfreq(size)[None, :] * size * u
    keep = np.exp(-((fx**2 + fy**2) ** power) * 0.7)
    field = np.fft.irfft2(np.fft.rfft2(rng.normal(size=(size, size))) * keep, s=(size, size))
    field -= field.mean()
    return field / (field.std() * 2.2 + 1e-9)


def mix(a, b, t):
    return np.asarray(a, float) * (1 - t[..., None]) + np.asarray(b, float) * t[..., None]


def hexa(colour: str) -> np.ndarray:
    return np.array([int(colour[i : i + 2], 16) for i in (1, 3, 5)], float)


def picture(pixels: np.ndarray) -> Image.Image:
    return Image.fromarray(np.clip(pixels, 0, 255).astype(np.uint8))


def wood(size, light, dark, knot, rings, seed, knots=3, contrast=1.0) -> Image.Image:
    """Boards with the grain running along u: slow darkening through each year, then a sharp edge."""
    y, x = np.mgrid[0:size, 0:size] / size
    rng = np.random.default_rng(seed)
    y = y + 0.034 * noise(size, 1.3, 0.33, seed) + 0.006 * noise(size, 0.5, 0.09, seed + 1)
    dirt = np.zeros((size, size))
    for _ in range(knots):
        cx, cy, r = rng.uniform(), rng.uniform(), rng.uniform(0.005, 0.010)
        dx = (x - cx + 0.5) % 1 - 0.5
        dy = (np.mgrid[0:size, 0:size][0] / size - cy + 0.5) % 1 - 0.5
        d = np.sqrt((dx / 2.3) ** 2 + dy**2) / r
        y = y + np.tanh(dy / r) * r * 1.5 * np.exp(-((d / 4.2) ** 2))  # the grain flows round it
        dirt = np.maximum(dirt, np.exp(-((d / 1.1) ** 4)))
    a, b, c = rng.uniform(0, 2 * np.pi, 3)
    turn = 2 * np.pi * y
    phase = rings * (y + 0.05 * np.sin(turn + a) + 0.022 * np.sin(3 * turn + b) + 0.012 * np.sin(5 * turn + c))
    year = phase % 1
    late = year**2.4 * (1 - np.clip((year - 0.93) / 0.07, 0, 1))
    late *= 0.62 + 0.38 * np.clip(0.5 + 0.6 * noise(size, 0.9, 0.06, seed + 5), 0, 1)
    fibre = noise(size, 0.25, 0.0024, seed + 2) * 0.5 + noise(size, 0.09, 0.0013, seed + 3) * 0.5
    broad = noise(size, 0.8, 0.22, seed + 4)
    t = np.clip((0.2 + 0.62 * late + 0.10 * fibre + 0.13 * broad) * contrast, 0, 1)
    out = mix(hexa(light), hexa(dark), t)
    dirt = dirt[..., None] * 0.8
    return picture(out * (1 - dirt) + hexa(knot) * dirt)


def paint(size, colour, seed, streak=7.0, blotch=4.0) -> Image.Image:
    """Brushed paint over wood: faint grain, uneven sheen."""
    lines = noise(size, 0.5, 0.004, seed) * streak + noise(size, 0.25, 0.012, seed + 1) * streak * 0.7
    cloud = noise(size, 0.3, 0.3, seed + 2) * blotch
    return picture(hexa(colour) + (lines + cloud)[..., None])


def plaster(size, colour, seed) -> Image.Image:
    fine = noise(size, 0.006, 0.006, seed) * 2.2
    cloud = noise(size, 0.25, 0.25, seed + 1) * 3.4 + noise(size, 0.06, 0.06, seed + 2) * 1.6
    return picture(hexa(colour) + (fine + cloud)[..., None])


def tiles(size, across, grout_share, colours, grout, seed, mottle=9.0) -> Image.Image:
    y, x = np.mgrid[0:size, 0:size] / size * across
    rng = np.random.default_rng(seed)
    tint = rng.uniform(-6, 6, (across, across))[np.floor(y).astype(int) % across, np.floor(x).astype(int) % across]
    cloud = noise(size, 0.13, 0.13, seed) * mottle + noise(size, 0.02, 0.02, seed + 1) * mottle * 0.5
    t = np.clip(0.5 + 0.5 * noise(size, 0.2, 0.1, seed + 2), 0, 1)
    out = mix(hexa(colours[0]), hexa(colours[1]), t) + (tint + cloud)[..., None]
    edge = np.minimum(np.minimum(x % 1, 1 - x % 1), np.minimum(y % 1, 1 - y % 1))
    edge = edge + noise(size, 0.02, 0.02, seed + 3) * 0.0022
    line = np.clip((grout_share - edge) / (grout_share * 0.35) + 0.5, 0, 1)
    soft = np.exp(-((np.maximum(edge - grout_share, 0) / 0.016) ** 2)) * 13
    out = out - soft[..., None]
    return picture(mix(np.ones(3), np.ones(3), line) * 0 + out * (1 - line[..., None]) + (hexa(grout) + cloud[..., None] * 0.6) * line[..., None])


def linen(size, colour, seed) -> Image.Image:
    weave = noise(size, 0.12, 0.0022, seed) * 5 + noise(size, 0.0022, 0.12, seed + 1) * 5
    return picture(hexa(colour) + weave[..., None])


def font(name: str, size: int, weight: int):
    path = next((FONTS / name).glob("files/*latin-wght-normal.woff2"), None)
    if path is None:
        return ImageFont.load_default(size)
    from fontTools.ttLib import TTFont

    plain = Path("/tmp") / f"twin-{name}.ttf"
    if not plain.exists():
        ttf = TTFont(path)
        ttf.flavor = None
        ttf.save(plain)
    face = ImageFont.truetype(str(plain), size)
    face.set_variation_by_axes([weight])
    return face


def clock(width=640, height=960) -> Image.Image:
    """The tall station clock on the blue wall: flaking white frame, big numerals."""
    white, bare = hexa("#e6e0d2"), hexa("#8d6d4d")
    flake = np.clip((noise(max(width, height), 0.035, 0.05, 3) + 0.4 * noise(max(width, height), 0.012, 0.012, 4) - 0.95) * 4, 0, 1)
    frame = picture(mix(white, bare, flake)[:height, :width] + noise(max(width, height), 0.01, 0.01, 5)[:height, :width, None] * 4)
    im = frame.copy()
    m = 78
    face = plaster(1024, "#ddd8c6", 8).crop((0, 0, width - 2 * m, height - 2 * m))
    d = ImageDraw.Draw(face)
    w, h = face.size
    ink = (52, 50, 47)
    cx, cy = w / 2, h / 2
    big = font("literata", 104, 700)
    for n in range(1, 13):
        a = np.radians(n * 30 - 90)
        # numerals follow the tall rectangle rather than a circle
        k = min((w / 2 - 62) / max(abs(np.cos(a)), 1e-6), (h / 2 - 74) / max(abs(np.sin(a)), 1e-6))
        d.text((cx + k * np.cos(a), cy + k * np.sin(a)), str(n), font=big, fill=ink, anchor="mm")
    d.ellipse((cx - 118, cy - 118, cx + 118, cy + 118), outline=ink, width=3)
    d.text((cx, cy - 176), "OLD TOWN", font=font("literata", 40, 700), fill=ink, anchor="mm")
    d.text((cx, cy - 138), "CLOCKS", font=font("literata", 22, 600), fill=ink, anchor="mm")
    d.text((cx, cy + 156), "LONDON", font=font("literata", 30, 600), fill=ink, anchor="mm")

    def hand(angle, length, thick):
        a = np.radians(angle - 90)
        p = np.array([np.cos(a), np.sin(a)])
        q = np.array([-p[1], p[0]])
        c = np.array([cx, cy])
        d.polygon([tuple(c - p * 34 + q * thick), tuple(c + p * length), tuple(c - p * 34 - q * thick)], fill=(28, 27, 26))

    hand(195, 168, 8)
    hand(0, 262, 6)
    d.ellipse((cx - 13, cy - 13, cx + 13, cy + 13), fill=(28, 27, 26))
    im.paste(face, (m, m))
    d = ImageDraw.Draw(im)
    d.rectangle((m - 5, m - 5, width - m + 4, height - m + 4), outline=(120, 108, 90), width=6)
    return im


def chessboard(size=768) -> Image.Image:
    # Neither as dark as the ebony men nor as pale as the boxwood ones: every man has to stand out on both.
    dark = np.asarray(wood(size, "#6f4d3d", "#58392c", "#3e291f", 9, 31, 2), float)
    light = np.asarray(wood(size, "#b09a7e", "#9d8465", "#7d6448", 9, 32, 1), float)
    table = np.asarray(wood(size, "#3a251b", "#1f130e", "#120a07", 7, 33, 2), float)
    y, x = np.mgrid[0:size, 0:size] / size
    m = 0.155
    inside = (x > m) & (x < 1 - m) & (y > m) & (y < 1 - m)
    odd = (np.floor((x - m) / (1 - 2 * m) * 8) + np.floor((y - m) / (1 - 2 * m) * 8)) % 2 == 1
    out = np.where(inside[..., None], np.where(odd[..., None], dark, light), table)
    return picture(out)


def painting(width=640, height=860) -> Image.Image:
    """The framed print in the loft: a green path between trees, loosely."""
    big = max(width, height)
    y, x = np.mgrid[0:height, 0:width] / np.array([height, width])[:, None, None]
    leaves = noise(big, 0.03, 0.04, 41)[:height, :width] + 0.7 * noise(big, 0.09, 0.09, 42)[:height, :width]
    trunks = np.clip(noise(big, 0.02, 0.9, 43)[:height, :width] * 2 - 1.1, 0, 1)
    glow = np.exp(-(((x - 0.55) / 0.22) ** 2 + ((y - 0.38) / 0.3) ** 2))
    out = mix(hexa("#1d3228"), hexa("#6f8f52"), np.clip(0.4 + 0.45 * leaves, 0, 1))
    out = mix(np.ones(3), np.ones(3), trunks) * 0 + out * (1 - trunks[..., None] * 0.8) + hexa("#241a12") * trunks[..., None] * 0.8
    out = out * (1 - glow[..., None] * 0.7) + hexa("#e9dca6") * glow[..., None] * 0.7
    path = np.clip(1 - np.abs(x - 0.52 - 0.08 * np.sin(y * 7)) / (0.02 + 0.3 * np.clip(y - 0.5, 0, 1)), 0, 1) * (y > 0.5)
    out = out * (1 - path[..., None] * 0.6) + hexa("#a48a5e") * path[..., None] * 0.6
    return picture(out).filter(ImageFilter.GaussianBlur(1.2))


def garden(width=512, height=512) -> Image.Image:
    """What the window shows: a bright garden, out of focus."""
    y = np.linspace(0, 1, height)[:, None]
    leaves = noise(512, 0.07, 0.07, 51) + 0.6 * noise(512, 0.03, 0.03, 52)
    out = mix(hexa("#dfeaf2"), hexa("#6f9450"), np.clip(y * 1.6 - 0.25 + 0.5 * leaves, 0, 1))
    return picture(out).filter(ImageFilter.GaussianBlur(5))


def velvet(size=512) -> Image.Image:
    """Deep blue pile, lighter and darker where a hand went over it."""
    nap = noise(size, 0.33, 0.33, 61) + 0.45 * noise(size, 0.12, 0.12, 62) + 0.25 * noise(size, 0.008, 0.008, 63)
    return picture(mix(hexa("#1a345f"), hexa("#29497d"), np.clip(0.5 + 0.55 * nap, 0, 1)))


ALL = {
    "paint-black": lambda: paint(1024, "#1c1d1f", 1, 5, 3),
    "pine": lambda: wood(1024, "#97683f", "#6f4528", "#3c2212", 24, 2),
    "beam": lambda: wood(1024, "#9c5a32", "#743c20", "#40200f", 24, 12),
    "board-dark": lambda: paint(512, "#31353f", 21, 3, 3),
    "window-wood": lambda: wood(512, "#80533a", "#613f2c", "#301d14", 13, 15, 1),
    "wall-blue": lambda: plaster(1024, "#4b6382", 3),
    "wall-teal": lambda: plaster(1024, "#5b7e92", 4),
    "plaster": lambda: plaster(1024, "#e6e1d6", 5),
    "ceiling": lambda: plaster(1024, "#ece8df", 6),
    "wall-grey": lambda: plaster(1024, "#958f86", 7),
    "velvet": velvet,
    "kitchen": lambda: tiles(1024, 4, 0.012, ("#d9d3c4", "#cdc6b4"), "#a59e8f", 9, 4),
    "linen": lambda: linen(512, "#e3dccd", 10),
    "drape": lambda: linen(512, "#cbc1b2", 10),
    "voile": lambda: linen(512, "#e4dfd4", 10),
    "clock": clock,
    "chessboard": chessboard,
    "painting": painting,
    "garden": garden,
}

# The real things, made from photos of the house: they live in the app and are not drawn again.
REAL = ("floor", "skirting", "persian-rug", "round-rug")

if __name__ == "__main__":
    out = Path(sys.argv[1])
    out.mkdir(parents=True, exist_ok=True)
    for name, make in ALL.items():
        make().save(out / f"{name}.webp", quality=88, method=5)
        print(name, (out / f"{name}.webp").stat().st_size // 1024, "KB")
    for name in REAL:
        shutil.copy(Path(__file__).parent.parent / f"app/public/rooms/{name}.webp", out)
