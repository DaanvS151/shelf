"""Every spine of a bookcase in one picture.

The 3D view shows hundreds of books at once. One picture is one download and one texture for
the phone's graphics chip, where hundreds of small ones would be too slow for both.
"""

from __future__ import annotations

import hashlib
import json
import logging
import threading
from collections.abc import Sequence
from typing import Any

import cv2
import numpy as np

from shelf.storage import FileKind, Storage

logger = logging.getLogger(__name__)

LAYOUT = 3  # raise when the arrangement below changes
WIDTH = 2048
TALLEST = 4096  # what every phone's graphics chip can hold
SHARP, FAR = 2.4, 1.3  # pixels per millimetre: read from close by, or only seen from afar
GAP = 2

_building = threading.Lock()


def atlas_for(storage: Storage, items: Sequence[dict[str, Any]]) -> dict[str, Any]:
    """The picture and where each item is on it: ``{image, width, height, at: {id: [x,y,w,h]}}``.

    Made once for each set of spines and kept on disk.
    """
    shown = [i for i in items if i.get("image") and i.get("box")]
    recipe = [[i["id"], i["image"], *_size(i), bool(i.get("far"))] for i in shown]
    name = hashlib.sha256(json.dumps([LAYOUT, recipe]).encode()).hexdigest()[:24]
    index = storage.root / "atlases" / f"{name}.json"
    if not index.exists():
        with _building:
            if not index.exists():
                made = _build(storage, shown)
                index.parent.mkdir(parents=True, exist_ok=True)
                partial = index.with_suffix(".part")
                partial.write_text(json.dumps(made, separators=(",", ":")))
                partial.replace(index)
    result: dict[str, Any] = json.loads(index.read_text())
    return result


def _size(item: dict[str, Any]) -> tuple[float, float]:
    x0, y0, x1, y1 = item["box"]
    return x1 - x0, y1 - y0


def _build(storage: Storage, items: Sequence[dict[str, Any]]) -> dict[str, Any]:
    pictures: list[tuple[str, np.ndarray, float]] = []
    for item in items:
        image = cv2.imread(str(storage.path(item["image"])), cv2.IMREAD_COLOR)
        if image is None:
            logger.warning("the picture of item %s is gone", item["id"])
            continue
        # A leaning book is stored upright, so its longest side is the reliable one.
        longest = max(_size(item))
        density = max(image.shape[:2]) / longest
        pictures.append(
            (item["id"], image, min(1.0, (FAR if item.get("far") else SHARP) / density))
        )
    shrink = 1.0
    while True:
        sizes = [
            (max(2, round(p.shape[1] * s * shrink)), max(2, round(p.shape[0] * s * shrink)))
            for _, p, s in pictures
        ]
        places, height = pack(sizes, WIDTH, GAP)
        if height <= TALLEST:
            break
        shrink *= 0.93
    height = max(64, -(-height // 64) * 64)
    sheet = np.full((height, WIDTH, 3), 90, np.uint8)
    at: dict[str, list[int]] = {}
    for (key, picture, _), (w, h), (x, y) in zip(pictures, sizes, places, strict=True):
        small = cv2.resize(picture, (w, h), interpolation=cv2.INTER_AREA)
        # The edge pixels go on into the gap, so a book never shows its neighbour's colour.
        framed = cv2.copyMakeBorder(small, GAP, GAP, GAP, GAP, cv2.BORDER_REPLICATE)
        sheet[y - GAP : y + h + GAP, x - GAP : x + w + GAP] = framed
        at[key] = [x, y, w, h]
    image_key = storage.put_image(FileKind.ATLAS, sheet, quality=86)
    return {"image": image_key, "width": WIDTH, "height": height, "at": at}


def pack(
    sizes: Sequence[tuple[int, int]], width: int, gap: int
) -> tuple[list[tuple[int, int]], int]:
    """Rows of rectangles, tallest first. Returns each one's corner and the height used."""
    places: list[tuple[int, int]] = [(0, 0)] * len(sizes)
    rows: list[list[int]] = []  # top, height, how far it is filled
    bottom = 0
    for n in sorted(range(len(sizes)), key=lambda n: (-sizes[n][1], -sizes[n][0])):
        w, h = sizes[n][0] + 2 * gap, sizes[n][1] + 2 * gap
        if w > width:
            raise ValueError("wider than the picture")
        row = next((r for r in rows if r[2] + w <= width and h <= r[1]), None)
        if row is None:
            row = [bottom, h, 0]
            rows.append(row)
            bottom += h
        places[n] = (row[2] + gap, row[0] + gap)
        row[2] += w
    return places, bottom
