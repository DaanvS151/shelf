"""The picture of every room for the list of genres, side by side in one file: python doors.py [names]
A part of each room.webp round where the first view looks. Run it after a room is made; the order is that of the names."""
import io
import json
import struct
import sys
from pathlib import Path

from PIL import Image

APP = Path(__file__).resolve().parents[2] / "app"
WIDE, HIGH = 480, 330  # dots; shown at most 350 wide
SEEN = 62  # degrees from left to right


def door(path):
    data = path.read_bytes()
    size = struct.unpack("<I", data[:4])[0]
    index = json.loads(data[4 : 4 + size])
    part = lambda name: data[4 + size + index[name][0] :][: index[name][1]]
    room = json.loads(part("room.json"))
    picture = Image.open(io.BytesIO(part("room.webp"))).convert("RGB")
    (left, right), (low, high) = room["span"]["lon"], room["span"]["lat"]
    dots = picture.width / (right - left)
    lon, lat = room.get("door", [room["look"][0], room["look"][1] - 3])
    wide, tall = SEEN * dots, SEEN * dots * HIGH / WIDE
    x = min(max((lon - left) * dots - wide / 2, 0), picture.width - wide)
    y = min(max((high - lat) * dots - tall / 2, 0), picture.height - tall)
    return picture.resize((WIDE, HIGH), Image.LANCZOS, (x, y, x + wide, y + tall))


rooms = [p for p in sorted((APP / "public/genres").glob("*.bin")) if p.stem in sys.argv[1:] or not sys.argv[1:]]
sheet = Image.new("RGB", (WIDE * len(rooms), HIGH))
for n, path in enumerate(rooms):
    sheet.paste(door(path), (n * WIDE, 0))
to = APP / "src/genre/doors.webp"
sheet.save(to, quality=80, method=6)
print([p.stem for p in rooms], to.stat().st_size)
