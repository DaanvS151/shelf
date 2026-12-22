"""Puts what Blender made into the app: python publish.py WORK_DIR TEXTURES APP/public/rooms SNAPSHOT"""

import json
import math
import shutil
import sys
from pathlib import Path

import cv2
import numpy as np
from PIL import Image

WORK, TEXTURES, OUT, SNAPSHOT = (Path(a) for a in sys.argv[1:5])
MM = 0.001
# Where you can stand: walls, and a ceiling that may slope down to the right.
ROOMS = {
    "blue-room": {"left": -0.62, "right": 3.32, "back": 4.7, "ceiling": 2.72, "slope": 0},
    "loft": {"left": 0.0, "right": 1.99, "back": 4.4, "ceiling": 3.38, "slope": 0.7548},
}
# Where most of the light comes from, and what can be tapped besides the things on the shelves:
# its foot, its turn round its own height, and its size (see app/src/twin/decor).
FROM = {
    "blue-room": {"day": [-0.62, 1.5, 1.68], "evening": [1.12, 2.155, 1.75]},
    "loft": {"day": [1.7, 2.3, 3.4], "evening": [0.103, 2.22, 0.95]},
}
FIXTURES = {
    "blue-room": [
        {"kind": "ball", "at": [-0.25, 0.29, 0.34], "size": [0.65, 0.65, 0.65]},
        {"kind": "clock", "at": [3.2535, 1.315, 1.05], "turn": -math.pi / 2, "size": [0.62, 0.93, 0.004]},
    ],
    "loft": [{"kind": "chess", "at": [0.40, 0.6206, 1.02], "turn": math.radians(-9), "size": [0.592, 0.16, 0.592]}],
}
# Blender gives the ornaments a simple shape, so that their shadows are baked. In the app they are
# alive, so those shapes are taken out again: the whole material, or only what is in their place.
STAND_INS = {"terracotta", "petals", "tin", "stone", "silver@front", "clock"}
SHARED = {"white": "air freshener", "toy-green": "green metal tin"}


def lift_out(room: dict, blob: bytes, boxes: dict[str, tuple]) -> bytes:
    """The room without the stand-ins; the pieces in ``room`` are brought up to date."""
    out, pieces = bytearray(), []

    def add(array: np.ndarray) -> int:
        out.extend(b"\0" * (-len(out) % 4))
        at = len(out)
        out.extend(array.tobytes())
        return at

    for p in room["pieces"]:
        name, count = p["material"], p["vertices"]
        if name in STAND_INS:
            continue
        read = lambda kind, at, n: np.frombuffer(blob, kind, count * n, at).reshape(-1, n)  # noqa: E731
        position = read(np.float32, p["position"], 3)
        index = np.frombuffer(blob, np.uint32 if count > 65535 else np.uint16, p["indices"], p["index"])
        faces = index.reshape(-1, 3)
        if box := boxes.get(SHARED.get(name, "")):
            low, high = np.array(box[0]) - 0.006, np.array(box[1]) + 0.006
            middle = position[faces].mean(axis=1)[:, :2]
            faces = faces[~((middle > low) & (middle < high)).all(axis=1)]
        used, faces = np.unique(faces, return_inverse=True)
        faces = faces.astype(np.uint32 if len(used) > 65535 else np.uint16).reshape(-1)
        pieces.append({
            **p, "vertices": len(used), "indices": len(faces), "position": add(position[used]),
            "normal": add(read(np.int8, p["normal"], 3)[used]), "tile": add(read(np.float32, p["tile"], 2)[used]),
            "light": add(read(np.uint16, p["light"], 2)[used]), "index": add(faces),
        })  # fmt: skip
    room["pieces"] = pieces
    return bytes(out)


def places() -> dict[str, tuple]:
    """Where the ornaments that share a material stand: x and height, in metres."""
    data = json.loads(SNAPSHOT.read_text())
    tall = {c["id"]: u["height"] * MM for u in data["units"] for c in u["compartments"]}
    out = {}
    for item in data["items"]:
        label = item.get("label", "").lower()
        for word in SHARED.values():
            if item["kind"] == "prop" and word in label and item.get("box"):
                x0, y0, x1, y1 = (v * MM for v in item["box"])
                out[word] = ((x0, tall[item["shelf"]] - y1), (x1, tall[item["shelf"]] - y0))
    return out


# Brighter than this looks the same in the app (see seenLight in app/src/twin/light.ts).
BRIGHTEST = 5.0


def finer(path: Path, lit: dict, out: Path) -> None:
    """The light on a room in smaller steps. A sunny window frame is many times brighter than the
    ceiling, and with 256 steps for both the ceiling gets bands, each with a tint of its own. So
    those steps are smoothed out, and what is very bright gives its share to the rest."""
    root = cv2.imread(str(path)).astype(np.float32) / 255
    # Only differences of a few steps are smoothed: a shadow keeps its edge.
    smooth = cv2.bilateralFilter(root, 15, 4.5 / 255, 6)
    light = cv2.cvtColor(smooth, cv2.COLOR_BGR2YCrCb)
    tint = cv2.bilateralFilter(light, 21, 3.5 / 255, 9)
    light[..., 1:] = tint[..., 1:]
    root = np.clip(cv2.cvtColor(light, cv2.COLOR_YCrCb2BGR), 0, 1)
    scale = min(lit["scale"], BRIGHTEST)
    root = np.minimum(root * (lit["scale"] / scale) ** (1 / 3), 1)
    lit["scale"] = round(scale, 4)
    pixels = root * 255 + np.random.default_rng(1).uniform(-0.5, 0.5, root.shape[:2])[..., None]
    rgb = cv2.cvtColor(np.clip(np.round(pixels), 0, 255).astype(np.uint8), cv2.COLOR_BGR2RGB)
    Image.fromarray(rgb).save(out, quality=93, method=6, use_sharp_yuv=True)


OUT.mkdir(parents=True, exist_ok=True)
used = {"pine", "plaster"}  # also for bookcases nobody has modelled
for name, bounds in ROOMS.items():
    source = WORK / name
    if not (source / "room.json").exists():
        print("not baked yet:", name)
        continue
    room = json.loads((source / "room.json").read_text())
    room["bounds"] = bounds
    room["from"], room["fixtures"] = FROM[name], FIXTURES[name]
    target = OUT / name
    shutil.rmtree(target, ignore_errors=True)
    target.mkdir()
    (target / "room.bin").write_bytes(lift_out(room, (source / "room.bin").read_bytes(), places()))
    for group, sets in [*room["light"].items(), ("around", room["around"])]:
        for lit in sets.values():
            if group in ("room", "case"):
                finer(source / lit["image"], lit, target / lit["image"])
            else:
                shutil.copy(source / lit["image"], target)
    (target / "room.json").write_text(json.dumps(room, separators=(",", ":")))
    used |= {p["material"].partition("@")[0] for p in room["pieces"]} - set(room["plain"])
for name in used | {"paint-black"}:
    shutil.copy(TEXTURES / f"{name}.webp", OUT)
print("published", sum(f.stat().st_size for f in OUT.rglob("*") if f.is_file()) // 1024, "KB")
