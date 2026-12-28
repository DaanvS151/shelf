"""From raw light to the files of a room. No Blender in here: a change of exposure or of one lamp takes seconds.

    python develop.py ROOM_FOLDER                 room, glow and light again out of raw.exr and white.exr
    python develop.py ROOM_FOLDER fire=1.2 window=0.8 exposure=0.3 white=1.02,1,0.95     try other lamps first

Every source of light in a room belongs to a group ("fire", "candle", "window", "lamp", ...), and Cycles keeps the light
of each group apart. The picture is their sum, each times its weight, through the AgX film of Blender.
"""

import json
import math
import struct
import sys
from pathlib import Path

import numpy as np
import PyOpenColorIO as ocio
from PIL import Image

LON, LAT = (-62, 62), (-42, 40)  # what a room picture covers, in degrees; everything else follows from it
GRID = (125, 83)  # points of the depth map
FLICKER = ("fire", "candle")  # what the app lets flicker
GREY = 0.4  # how light an ordinary book is; the light for the books is right for this one

SETTINGS = {
    "exposure": 0.0,  # stops
    "look": "AgX - Medium High Contrast",
    "white": (1.0, 1.0, 1.0),  # what the camera takes for white: more than 1 makes that colour stronger
    "weights": {},  # group -> how strong: a number, or three (red, green, blue) to give its light another colour
    "bloom": 0.06,  # share of the very bright light that spreads in the lens
    "veil": 0.0,  # light that is everywhere: a trace lifts black holes
    "colourful": 1.0,
}


# ------------------------------------------------------------------ reading and cleaning


def read(path) -> dict[str, np.ndarray]:
    import OpenEXR

    found = {}
    with OpenEXR.File(str(path), separate_channels=True) as f:
        for part in f.parts:
            for name, channel in part.channels.items():
                layer, _, letter = name.rpartition(".")
                layer = layer.split(".")[-1] or part.name() or ""
                found.setdefault(layer.partition(".")[2] if layer.startswith("ViewLayer.") else layer, {})[letter] = channel.pixels
    out = {}
    for layer, channels in found.items():
        order = [k for k in ("R", "G", "B") if k in channels] or [k for k in ("X", "Y", "Z") if k in channels] or list(channels)[:1]
        out[layer] = np.nan_to_num(np.stack([channels[k] for k in order], axis=2).astype(np.float32), posinf=0, neginf=0)
    return out


def clean(raw: dict) -> dict:
    """The light of each group without the noise of the paths. Kept beside raw.exr, for it takes a while."""
    import pyoidn

    albedo, normal = (raw.get(k) for k in ("Denoising Albedo", "Denoising Normal"))
    groups = {}
    for name, light in raw.items():
        if not name.startswith("Combined_"):
            continue
        if light.max() <= 0:
            continue
        groups[name.partition("_")[2]] = np.maximum(pyoidn.denoise(np.ascontiguousarray(light), albedo=np.clip(albedo, 0, 1), normal=normal, hdr=True), 0)
    if not groups:
        groups["all"] = np.maximum(pyoidn.denoise(np.ascontiguousarray(raw["Combined"]), albedo=np.clip(albedo, 0, 1), normal=normal, hdr=True), 0)
    return groups


# ------------------------------------------------------------------ the darkroom

_films = {}


def film(light: np.ndarray, look: str) -> np.ndarray:
    """Linear light to an sRGB picture (0..1), as Blender's AgX does it."""
    if look not in _films:
        import importlib.util

        base = Path(importlib.util.find_spec("bpy").submodule_search_locations[0] if importlib.util.find_spec("bpy").submodule_search_locations else Path(importlib.util.find_spec("bpy").origin).parent)
        config = ocio.Config.CreateFromFile(str(next(base.glob("*/datafiles/colormanagement/config.ocio"))))
        line = ocio.LegacyViewingPipeline()
        line.setDisplayViewTransform(ocio.DisplayViewTransform(src="Linear Rec.709", display="sRGB", view="AgX"))
        line.setLooksOverrideEnabled(True)
        line.setLooksOverride(look)
        _films[look] = line.getProcessor(config).getDefaultCPUProcessor()
    a = np.ascontiguousarray(light, np.float32).copy()
    _films[look].applyRGB(a)
    return np.clip(a, 0, 1)


def to_linear(v):
    return np.where(v <= 0.04045, v / 12.92, ((v + 0.055) / 1.055) ** 2.4)


def to_screen(v):
    v = np.clip(v, 0, 1)
    return np.where(v <= 0.0031308, v * 12.92, 1.055 * np.maximum(v, 1e-9) ** (1 / 2.4) - 0.055)


def bloom(light, share):
    """A breath of light round flames and lamps."""
    import cv2

    if not share:
        return light
    h = light.shape[0]
    bright = np.minimum(np.maximum(light - 1.0, 0), 12)
    halo = sum(cv2.GaussianBlur(bright, (0, 0), h * s) * k for s, k in ((0.004, 0.5), (0.014, 0.3), (0.05, 0.2)))
    return light + halo * share


def mix(groups: dict, how: dict, only=None, times=None) -> np.ndarray:
    total = 0
    for name, light in groups.items():
        if only and name not in only:
            continue
        w = np.asarray(how["weights"].get(name, 1.0), np.float32) * (times or {}).get(name, 1.0)
        total = total + light * w
    if isinstance(total, int):
        total = np.zeros_like(next(iter(groups.values())))
    return total * 2.0 ** how["exposure"] * np.asarray(how["white"], np.float32)


def picture(light, how):
    light = bloom(light, how["bloom"]) + how["veil"]
    if how["colourful"] != 1:
        grey = light @ np.array([0.2126, 0.7152, 0.0722], np.float32)
        light = np.maximum(grey[..., None] + (light - grey[..., None]) * how["colourful"], 0)
    return film(light, how["look"])


def coded(light, most=None):
    """Linear light as a small picture: divided by its maximum, gamma 2.2."""
    most = float(most or max(np.percentile(light.max(axis=2), 99.9), 1e-4))
    return np.clip(light / most, 0, 1) ** (1 / 2.2), round(most, 4)


def save(picture, path, quality):
    Image.fromarray((np.clip(picture, 0, 1) * 255).round().astype(np.uint8)).save(path, quality=quality, method=6)


def shrink(a, wide, high):
    import cv2

    return cv2.resize(a, (wide, high), interpolation=cv2.INTER_AREA)


# ------------------------------------------------------------------ the files of the contract


def develop(folder: Path, change=None, quality=90, most=960_000) -> dict:
    """room, glow and light.webp and their numbers in room.json, out of raw.exr, white.exr and how.json."""
    how = {**SETTINGS, **json.loads((folder / "how.json").read_text())}
    for key, value in (change or {}).items():
        if key in SETTINGS:
            how[key] = value
        else:
            how["weights"] = {**how["weights"], key: value}
    groups = kept(folder, "raw")
    whole = mix(groups, how)
    seen = picture(whole, how)
    # What a flame adds on the screen: how the picture changes when the flames are a fifth stronger or weaker.
    more, less = (picture(mix(groups, how, times=dict.fromkeys(FLICKER, f)), how) for f in (1.2, 0.8))
    glow = np.maximum(to_linear(more) - to_linear(less), 0) / 0.4
    h, w = seen.shape[:2]
    room = json.loads((folder / "room.json").read_text())
    small, room["glowMax"] = coded(shrink(glow.astype(np.float32), w // 2, h // 2))
    save(small, folder / "glow.webp", 72)
    if (folder / "white.exr").exists():
        books, blocks = books_light(folder, how)
        small, room["lightMax"] = coded(books, max(np.percentile(books.max(axis=2)[blocks > 0.5], 99.8) if (blocks > 0.5).any() else books.max(), 0.05))
        save(small, folder / "light.webp", 84)
    mean = whole.reshape(-1, 3).mean(axis=0)
    room["colour"] = "#" + "".join(f"{int(v * 255):02x}" for v in to_screen(mean / max(mean.max(), 1e-6)))
    (folder / "room.json").write_text(json.dumps(room, indent=1))
    while True:
        save(seen, folder / "room.webp", quality)
        size = sum((folder / n).stat().st_size for n in ("room.webp", "glow.webp", "light.webp", "depth.bin", "room.json") if (folder / n).exists())
        if size < most or quality < 60:
            break
        quality -= 3
    print(f"room.webp quality {quality}, together {size / 1000:.0f} kB, glowMax {room['glowMax']}, lightMax {room.get('lightMax')}, colour {room['colour']}")
    return room


def kept(folder: Path, name: str) -> dict:
    """The clean light of raw.exr or white.exr; cleaned again only when that is newer."""
    exr, npz = folder / f"{name}.exr", folder / f"{name}.npz"
    files = [exr] if exr.exists() else sorted(folder.glob(f"{name}-*.exr"), key=lambda p: int(p.stem.rpartition("-")[2]))  # whole, or in strips
    if not npz.exists() or npz.stat().st_mtime < max(p.stat().st_mtime for p in files):
        parts = [read(p) for p in files]
        raw = {k: np.concatenate([p[k] for p in parts]) for k in parts[0]}
        groups = clean(raw)
        if name == "white":
            groups["_blocks"] = (np.abs(raw["Object Index"][..., :1] - 77) < 0.5).astype(np.float32)
        np.savez(npz, **{k: v.astype(np.float16) for k, v in groups.items()})
    with np.load(npz) as f:
        return {k: f[k].astype(np.float32) for k in f.files}


def books_light(folder, how):
    """How light a white book is, everywhere: read from the white blocks on the boards, and spread from there into the air.
    The film bends the light, so it is not the light itself but what makes an ordinary book look as it would in the picture."""
    import cv2

    groups = kept(folder, "white")
    mask = groups.pop("_blocks")[..., 0]
    light = mix(groups, {**how, "bloom": 0})
    mask = cv2.erode(mask, np.ones((3, 3), np.uint8)) if mask.sum() > 400 else mask
    fair = to_linear(film(light, how["look"])) / GREY  # the blocks are GREY themselves
    far, weight = np.zeros_like(fair), np.zeros((*mask.shape, 1), np.float32)
    for size in (2, 5, 12, 30, 80, 200):  # near ones count first
        soft = cv2.GaussianBlur(mask, (0, 0), size)[..., None]
        part = cv2.GaussianBlur(fair * mask[..., None], (0, 0), size) / np.maximum(soft, 1e-6)
        share = np.clip(soft * 6, 0, 1) * (1 - weight) if size < 200 else 1 - weight
        far += part * share
        weight += share
    return np.where(mask[..., None] > 0.5, fair, far).astype(np.float32), mask


def pack(folder: Path, out: Path) -> int:
    names = [n for n in ("room.json", "room.webp", "glow.webp", "light.webp", "depth.bin") if (folder / n).exists()]
    index, at, data = {}, 0, b""
    for n in names:
        b = (folder / n).read_bytes()
        index[n] = [at, len(b)]
        at += len(b)
        data += b
    head = json.dumps(index, separators=(",", ":")).encode()
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_bytes(struct.pack("<I", len(head)) + head + data)
    return out.stat().st_size


def seen_from(pano: np.ndarray, lon: float, lat: float, wide: int, high: int, across=None) -> np.ndarray:
    """The panorama part through an ordinary lens. A phone sees 52 degrees across, but never more than 78 from top to bottom."""
    import cv2

    f = max(wide / 2 / math.tan(math.radians(across or 52) / 2), 0 if across else high / 2 / math.tan(math.radians(39)))
    x, y = np.meshgrid(np.arange(wide) - wide / 2 + 0.5, high / 2 - 0.5 - np.arange(high))
    d = np.stack([x / f, y / f, np.ones_like(x)], axis=2).astype(np.float64)
    a, b = math.radians(lat), math.radians(lon)
    up, ahead = d[..., 1] * math.cos(a) + d[..., 2] * math.sin(a), d[..., 2] * math.cos(a) - d[..., 1] * math.sin(a)
    right, ahead = d[..., 0] * math.cos(b) + ahead * math.sin(b), ahead * math.cos(b) - d[..., 0] * math.sin(b)
    lo, la = np.degrees(np.arctan2(right, ahead)), np.degrees(np.arctan2(up, np.hypot(right, ahead)))
    h, w = pano.shape[:2]
    u = (lo - LON[0]) / (LON[1] - LON[0]) * w - 0.5
    v = (LAT[1] - la) / (LAT[1] - LAT[0]) * h - 0.5
    return cv2.remap(pano, u.astype(np.float32), v.astype(np.float32), cv2.INTER_AREA if h / (LAT[1] - LAT[0]) > f / 57 * 2 else cv2.INTER_CUBIC, borderMode=cv2.BORDER_CONSTANT)


def phone(folder: Path, out: Path) -> None:
    """The first view as three phones see it, side by side, and what is left when somebody has come close (30 degrees)."""
    room = json.loads((folder / "room.json").read_text())
    pano = np.asarray(Image.open(folder / "room.webp").convert("RGB"))
    views = [seen_from(pano, *room["look"], w * 2, h * 2) for w, h in ((384, 678), (384, 832), (384, 597))]
    near = room["boards"][0] if room["boards"] else None
    if near:
        x, y, z = ((near["at"][k] + near["to"][k]) / 2 - room["eye"][k] for k in range(3))
        views.append(seen_from(pano, math.degrees(math.atan2(x, -z)), math.degrees(math.atan2(y + 0.12, math.hypot(x, z))), 768, 1356, 30))
    sheet = np.full((max(v.shape[0] for v in views), sum(v.shape[1] + 24 for v in views) - 24, 3), 18, np.uint8)
    at = 0
    for v in views:
        sheet[: v.shape[0], at : at + v.shape[1]] = v
        at += v.shape[1] + 24
    out.parent.mkdir(parents=True, exist_ok=True)
    Image.fromarray(sheet).save(out)
    judge(views[0])


def judge(view) -> None:
    """The numbers of the contract: how light the first view is, and how much of it is nearly black."""
    v = np.asarray(view, np.float32)
    grey = v @ np.array([0.2126, 0.7152, 0.0722], np.float32)
    print(f"first view: mean {v.mean():.0f} (95-130 wanted), nearly black {100 * (grey < 14).mean():.0f} % (10 at most), burnt out {100 * (grey > 250).mean():.1f} %")


def words(args):
    out = {}
    for a in args:
        k, _, v = a.partition("=")
        out[k] = v if k == "look" else tuple(map(float, v.split(","))) if "," in v else float(v)
    return out


if __name__ == "__main__":
    where = Path(sys.argv[1])
    develop(where, words(sys.argv[2:]))
    phone(where, where / "first.png")
