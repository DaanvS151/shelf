"""Everything that happens to one photo before the database gets involved.

1. The reader lists every item with a rough box.
2. Each box is turned into the item's real outline (books lean), cut out and straightened.
3. Spines the reader could not make out get a **second look**: straightened, enlarged,
   numbered, a dozen to a sheet. This finds a fair share of small or tilted titles for the
   price of one more call.
4. With an alignment (photo -> bookcase front in mm) every item gets its real position.

Model calls are async; the image work runs in a thread so the API stays responsive.
"""

from __future__ import annotations

import asyncio
from collections.abc import Sequence
from dataclasses import dataclass, field
from typing import Any

import cv2
import numpy as np
from pydantic_ai.models import Model
from rapidfuzz import fuzz

from shelf.ai.models import OutputMode
from shelf.ai.reader import Provenance, read_compartment, read_strips
from shelf.ai.schemas import ShelfItem, SpineReading
from shelf.domain.types import Box, ItemKind
from shelf.imaging.io import encode_jpeg
from shelf.imaging.rectify import map_points
from shelf.imaging.spines import (
    STRIPS_PER_SHEET,
    Spine,
    cut_spine,
    reading_strip,
    spine_outline,
    strip_sheet,
)
from shelf.metadata.text import fold

READ_MAX_SIDE = 2048  # pixels sent to the model
SPINE_MAX_SIDE = 720  # pixels kept of each cut-out
SURE = 0.7  # below this a spine gets a second look
MIN_STRIP_PX = 5  # thinner than this there is nothing to enlarge
SAME_TITLE = 80


@dataclass
class FoundItem:
    """One item in one photo."""

    index: int
    reading: SpineReading
    readings: list[dict[str, Any]] = field(default_factory=list)  # every attempt, for the record
    group: int = 0
    box: Box | None = None  # photo pixels
    outline: Spine | None = None
    face_box: Box | None = None  # millimetres on the bookcase front
    lean_deg: float = 0.0
    cut: np.ndarray | None = None  # straightened, as seen on the shelf
    colour: str | None = None


@dataclass
class PhotoReading:
    items: list[FoundItem]
    obstructions: list[str]
    issues: list[str]
    provenance: list[Provenance]

    def as_record(self) -> dict[str, Any]:
        """Raw answer and cost, stored with the capture."""
        return {
            "obstructions": self.obstructions,
            "issues": self.issues,
            "calls": [p.model_dump() for p in self.provenance],
        }


def typical_colour(image: np.ndarray) -> str:
    """The spine's main colour as '#rrggbb'.

    The most common colour, not the average: gold lettering on dark blue should give dark
    blue, not brown.
    """
    small = cv2.resize(image, (24, 24), interpolation=cv2.INTER_AREA)
    inner = small[2:-2, 2:-2].reshape(-1, 3).astype(np.int32)
    keys = (inner // 32) @ np.array([64, 8, 1])
    values, counts = np.unique(keys, return_counts=True)
    members = inner[keys == values[np.argmax(counts)]]
    b, g, r = (int(v) for v in np.median(members, axis=0))
    return f"#{r:02x}{g:02x}{b:02x}"


def _pixel_box(item: ShelfItem, width: int, height: int) -> Box | None:
    if item.box is None or item.box.x1 <= item.box.x0 or item.box.y1 <= item.box.y0:
        return None
    return Box(
        x0=item.box.x0 * width / 1000,
        y0=item.box.y0 * height / 1000,
        x1=item.box.x1 * width / 1000,
        y1=item.box.y1 * height / 1000,
    )


def _face_geometry(outline: Spine, to_face: np.ndarray) -> tuple[Box, float]:
    """Bounding box (mm) and lean of an outline after mapping it onto the bookcase front."""
    quad = np.asarray(map_points([tuple(map(float, p)) for p in outline.quad], to_face))
    x0, y0 = quad.min(axis=0)
    x1, y1 = quad.max(axis=0)
    return Box(x0=float(x0), y0=float(y0), x1=float(x1), y1=float(y1)), outline.lean_deg


def _outline_items(
    photo: np.ndarray, items: Sequence[ShelfItem], to_face: np.ndarray | None
) -> list[FoundItem]:
    height, width = photo.shape[:2]
    found = []
    # Numbered here, not by the model: numbers label the second-look strips and must be unique.
    for number, item in enumerate(items):
        reading = SpineReading.model_validate(item.model_dump(exclude={"index", "group", "box"}))
        entry = FoundItem(
            index=number,
            group=item.group,
            reading=reading,
            box=_pixel_box(item, width, height),
        )
        if entry.box is not None:
            entry.outline = spine_outline(photo, entry.box, item.orientation)
            entry.lean_deg = entry.outline.lean_deg
            entry.cut = cut_spine(photo, entry.outline, max_long_side=SPINE_MAX_SIDE)
            entry.colour = typical_colour(entry.cut)
            if to_face is not None:
                entry.face_box, entry.lean_deg = _face_geometry(entry.outline, to_face)
        found.append(entry)
    return found


def needs_second_look(item: FoundItem) -> bool:
    if item.reading.item_kind == ItemKind.NON_BOOK or item.outline is None:
        return False
    if min(item.outline.width, item.outline.height) < MIN_STRIP_PX:
        return False
    return not item.reading.title or item.reading.confidence < SURE


def combine(first: SpineReading, second: SpineReading) -> SpineReading:
    """Best of two looks at the same spine.

    Two independent looks that agree are worth more than either alone; two that disagree
    are worth less.
    """
    if not second.title:
        return _completed(first, second)
    if not first.title:
        return _keep_shape(_completed(second, first), first)
    if _same_book(first, second):
        best, other = sorted((first, second), key=lambda r: (-len(r.authors), -r.confidence))
        chosen = _completed(best, other)
        chosen.confidence = min(0.97, 1 - (1 - first.confidence) * (1 - second.confidence))
        chosen.inferred = first.inferred and second.inferred
        return _keep_shape(chosen, first)
    chosen = max(first, second, key=lambda r: r.confidence).model_copy(deep=True)
    chosen.confidence = min(chosen.confidence, 0.6)
    return _keep_shape(chosen, first)


def _same_book(a: SpineReading, b: SpineReading) -> bool:
    """The same words, give or take a letter. What one has more must be on the spine of the
    other too: "Sapiens" and "Sapiens A Brief History", but not "Dune" and "Dune Messiah"."""
    if a.volume and b.volume and _digits(a.volume) != _digits(b.volume):
        return False
    one, other = (fold(r.title or "").split() for r in (a, b))
    if fuzz.ratio(" ".join(sorted(one)), " ".join(sorted(other))) >= SAME_TITLE:
        return True
    if fuzz.token_set_ratio(" ".join(one), " ".join(other)) < SAME_TITLE:
        return False
    short, long, rest = (one, other, a) if len(one) < len(other) else (other, one, b)
    parts = [rest.visible_text, rest.subtitle, rest.set_name, *rest.authors]
    printed = fold(" ".join(p for p in parts if p)).split()
    return all(
        any(fuzz.ratio(word, seen) >= SAME_TITLE for seen in [*short, *printed]) for word in long
    )


def _digits(text: str) -> str:
    return "".join(c for c in text if c.isdigit()) or text.strip().lower()


def _completed(reading: SpineReading, other: SpineReading) -> SpineReading:
    """What only the other look could read is kept as well."""
    missing = {
        name: getattr(other, name)
        for name in ("subtitle", "authors", "publisher", "set_name", "volume", "isbn", "language")
        if not getattr(reading, name) and getattr(other, name)
    }
    if not reading.title and not other.title:
        missing["confidence"] = max(reading.confidence, other.confidence)
    return reading.model_copy(update=missing, deep=True)


def _keep_shape(chosen: SpineReading, seen_in_place: SpineReading) -> SpineReading:
    """How the book sits on the shelf is judged from the whole photo, never from a strip."""
    chosen.orientation = seen_in_place.orientation
    if seen_in_place.item_kind != ItemKind.UNKNOWN:
        chosen.item_kind = seen_in_place.item_kind
    chosen.contents = chosen.contents or seen_in_place.contents
    return chosen


async def _second_look(
    photo: np.ndarray,
    items: Sequence[FoundItem],
    model: Model,
    output_mode: OutputMode,
    hints: str | None,
) -> list[Provenance]:
    unsure = [i for i in items if needs_second_look(i)]
    if not unsure:
        return []

    def make_sheet(part: Sequence[FoundItem]) -> bytes:
        strips = []
        for item in part:
            assert item.outline is not None
            cut = cut_spine(photo, item.outline)
            strips.append((item.index, reading_strip(cut, item.reading.orientation)))
        return encode_jpeg(strip_sheet(strips), 92)

    async def look(part: Sequence[FoundItem]) -> Provenance:
        sheet = await asyncio.to_thread(make_sheet, part)
        result = await read_strips(sheet, model, output_mode=output_mode, hints=hints)
        by_number = {s.number: s for s in result.reading.strips}
        for item in part:
            strip = by_number.get(item.index)
            if strip is None:
                continue
            second = SpineReading.model_validate(strip.model_dump(exclude={"number"}))
            item.readings.append({"look": 2, **second.model_dump(mode="json", exclude_none=True)})
            item.reading = combine(item.reading, second)
        return result.provenance

    parts = [unsure[i : i + STRIPS_PER_SHEET] for i in range(0, len(unsure), STRIPS_PER_SHEET)]
    results = await asyncio.gather(*(look(p) for p in parts), return_exceptions=True)
    # A failed second look costs a few titles, never the whole photo.
    return [r for r in results if isinstance(r, Provenance)]


def _shrink(photo: np.ndarray, max_side: int) -> np.ndarray:
    scale = max_side / max(photo.shape[:2])
    if scale >= 1:
        return photo
    return cv2.resize(photo, None, fx=scale, fy=scale, interpolation=cv2.INTER_AREA)


async def read_photo(
    photo: np.ndarray,
    model: Model,
    *,
    to_face: np.ndarray | None = None,
    hints: str | None = None,
    second_look: bool = True,
    second_look_hints: str | None = None,
    output_mode: OutputMode = OutputMode.TOOL,
) -> PhotoReading:
    """Read one shelf photo completely. ``to_face`` maps photo pixels to bookcase millimetres."""
    jpeg = await asyncio.to_thread(lambda: encode_jpeg(_shrink(photo, READ_MAX_SIDE), 92))
    first = await read_compartment(jpeg, model, output_mode=output_mode, hints=hints)
    items = await asyncio.to_thread(_outline_items, photo, first.reading.items, to_face)
    for item in items:
        item.readings.append({"look": 1, **item.reading.model_dump(mode="json", exclude_none=True)})
    provenance = [first.provenance]
    if second_look:
        provenance += await _second_look(photo, items, model, output_mode, second_look_hints)
    return PhotoReading(
        items=items,
        obstructions=first.reading.obstructions,
        issues=first.reading.photo_issues,
        provenance=provenance,
    )


def compartment_fit(items: Sequence[FoundItem], bounds: Box) -> np.ndarray | None:
    """Rough photo -> face mapping when the photo couldn't be found in the overview.

    Assumes the photo shows the whole compartment: the items' left and right edges span its
    width and their lowest edge stands on its board.
    """
    boxes = [i.box for i in items if i.box is not None]
    if not boxes:
        return None
    x0, x1 = min(b.x0 for b in boxes), max(b.x1 for b in boxes)
    top, floor = min(b.y0 for b in boxes), max(b.y1 for b in boxes)
    if x1 - x0 < 10 or floor - top < 10:
        return None
    scale = min(bounds.width / (x1 - x0), bounds.height / (floor - top))
    return np.array(
        [[scale, 0, bounds.x0 - scale * x0], [0, scale, bounds.y1 - scale * floor], [0, 0, 1]],
        dtype=float,
    )


def place_on_face(items: Sequence[FoundItem], to_face: np.ndarray) -> None:
    """Fill in real positions for items that were read before the alignment was known."""
    for item in items:
        if item.outline is not None:
            item.face_box, item.lean_deg = _face_geometry(item.outline, to_face)
