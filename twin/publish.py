"""Puts what Blender made into the app: python publish.py WORK_DIR TEXTURES APP/public/rooms"""

import json
import shutil
import sys
from pathlib import Path

import cv2
import numpy as np
from PIL import Image

WORK, TEXTURES, OUT = (Path(a) for a in sys.argv[1:4])
# Brighter than this looks the same in the app (see seenLight in app/src/twin/light.ts).
BRIGHTEST = 5.0


FORMAT = 3  # of the light as the app reads it (lighting.ts)
VIVID = 3
FULL = 0.93  # so bright is white, to leave some room for its colour
GREY = np.array([0.299, 0.587, 0.114], np.float32)  # what an image format takes for the brightness


def finer(path: Path, lit: dict, out: Path, smooth=True, quality=92, most=4096) -> None:
    """The light on a room, small but without a stain. A sunny window frame is many times brighter than
    the ceiling, and with 256 steps for both the ceiling gets bands, each with a tint of its own. So
    those steps are smoothed out, and what is very bright gives its share to the rest. An image format
    keeps colours far more coarsely than brightness: so the mean colour goes in ``scale``, and what
    is left of it is laid on VIVID times stronger, which the app takes back (glow.ts)."""
    root = cv2.cvtColor(cv2.imread(str(path)), cv2.COLOR_BGR2RGB).astype(np.float32) / 255
    if smooth:  # only differences of a few steps: a shadow keeps its edge
        light = cv2.cvtColor(cv2.bilateralFilter(root, 15, 4.5 / 255, 6), cv2.COLOR_RGB2YCrCb)
        light[..., 1:] = cv2.bilateralFilter(light, 25, 6 / 255, 10)[..., 1:]
        root = np.clip(cv2.cvtColor(light, cv2.COLOR_YCrCb2RGB), 0, 1)
    if len(root) > most:
        root = np.cbrt(cv2.resize(root**3, (most, most), interpolation=cv2.INTER_AREA))
    scale = min(lit["scale"], BRIGHTEST)
    root *= (lit["scale"] / scale) ** (1 / 3)
    mean = (root**3).mean(axis=(0, 1)) + 1e-6
    mean /= mean.max()
    root /= np.cbrt(mean)
    root *= FULL / np.maximum(root.max(axis=2, keepdims=True), 1)  # what is brighter still keeps its colour
    grey = root @ GREY
    tint = root - grey[..., None]
    room = np.where(tint > 0, 1 - grey[..., None], grey[..., None]) / np.maximum(np.abs(tint), 1e-4)
    room = room.min(axis=2)  # how much stronger the colour of each point could be
    root = grey[..., None] + tint * np.minimum(room, VIVID)[..., None]
    lit["scale"], lit["vivid"] = [round(float(scale * m / FULL**3), 5) for m in mean], VIVID
    pixels = root * 255 + np.random.default_rng(1).uniform(-0.5, 0.5, grey.shape)[..., None]
    Image.fromarray(np.clip(np.round(pixels), 0, 255).astype(np.uint8)).save(out, quality=quality, method=6)


def pictures(file: dict) -> set[str]:
    return {look[k] for look in file["looks"].values() for k in ("image", "fine") if k in look}


OUT.mkdir(parents=True, exist_ok=True)
used = {"pine"}  # also for bookcases nobody has modelled
shutil.copytree(WORK / "things", OUT / "things", dirs_exist_ok=True)
for path in (OUT / "things").glob("*.json"):
    thing = json.loads(path.read_text())
    used |= pictures(thing)
for source in sorted(p.parent for p in WORK.glob("*/room.json")):
    target = OUT / source.name
    if not (source / "shell.json").exists():
        print("not made yet:", source.name)
        continue
    shutil.rmtree(target, ignore_errors=True)
    target.mkdir()
    for file in ("shell.json", "shell.bin"):
        shutil.copy(source / file, target)
    room = json.loads((source / "room.json").read_text())
    kinds = {t["kind"] for t in room["things"]}  # what somebody walks round is known before the shapes are there
    room["boxes"] = {k: json.loads(p.read_text())["blocks"] for k in sorted(kinds) if (p := WORK / "things" / f"{k}.json").exists()}
    (target / "room.json").write_text(json.dumps(room, separators=(",", ":")))
    shell = json.loads((source / "shell.json").read_text())
    used |= pictures(shell)
    if not (source / "bake.json").exists():
        print("not baked yet:", source.name)  # the app makes do with an estimate
        continue
    bake = json.loads((source / "bake.json").read_text())
    del bake["made"]
    bake["format"] = FORMAT
    for group, sources in bake["light"].items():
        for name, lit in sources.items():
            kept: dict = {}
            for about in (name.partition("-")[0], name, f"{group}-{name}"):  # the more it says, the more it counts
                kept |= room.get("light", {}).get(about, {})
            finer(source / lit["image"], lit, target / lit["image"], **kept)
    for lit in (lit for place in (bake["around"], *bake["around"].get("more", [])) for lit in place["images"].values()):
        finer(source / lit["image"], lit, target / lit["image"], smooth=False)
    for lit in bake["probes"]["images"].values():
        if step := room.get("light", {}).get("probes", {}).get("step"):
            rows = np.asarray(Image.open(source / lit["image"]).convert("RGB")).astype(np.float32)
            Image.fromarray((np.round(rows / step) * step).clip(0, 255).astype(np.uint8)).save(target / lit["image"], lossless=True, quality=100, method=6)
        else:
            shutil.copy(source / lit["image"], target)
    (target / "bake.json").write_text(json.dumps(bake, separators=(",", ":")))
for name in used:
    shutil.copy(TEXTURES / f"{name}.webp", OUT)
print("published", sum(f.stat().st_size for f in OUT.rglob("*") if f.is_file()) // 1024, "KB")
