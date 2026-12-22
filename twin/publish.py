"""Puts what Blender made into the app: python publish.py WORK_DIR TEXTURES APP/public/rooms SNAPSHOT"""

import json
import shutil
import sys
from pathlib import Path

WORK, TEXTURES, OUT, SNAPSHOT = (Path(a) for a in sys.argv[1:5])
# Where you can stand: walls, and a ceiling that may slope down to the right.
ROOMS = {
    "blue-room": {"left": -0.62, "right": 3.32, "back": 4.7, "ceiling": 2.72, "slope": 0},
    "loft": {"left": 0.0, "right": 1.99, "back": 4.4, "ceiling": 3.38, "slope": 0.7548},
}

OUT.mkdir(parents=True, exist_ok=True)
used = {"pine", "plaster"}  # also for bookcases nobody has modelled
for name, bounds in ROOMS.items():
    source = WORK / name
    if not (source / "room.json").exists():
        print("not baked yet:", name)
        continue
    room = json.loads((source / "room.json").read_text())
    room["bounds"] = bounds
    target = OUT / name
    shutil.rmtree(target, ignore_errors=True)
    target.mkdir()
    shutil.copy(source / "room.bin", target)
    for sets in [*room["light"].values(), room["around"]]:
        for lit in sets.values():
            shutil.copy(source / lit["image"], target)
    (target / "room.json").write_text(json.dumps(room, separators=(",", ":")))
    used |= {p["material"].partition("@")[0] for p in room["pieces"]} - set(room["plain"])
for name in used | {"paint-black"}:
    shutil.copy(TEXTURES / f"{name}.webp", OUT)
print("published", sum(f.stat().st_size for f in OUT.rglob("*") if f.is_file()) // 1024, "KB")
