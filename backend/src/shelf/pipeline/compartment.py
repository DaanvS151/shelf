"""From single photos to whole shelves: merge overlaps, sort into compartments, order, describe.

Everything here is deterministic and model-free; models only produced the readings.
"""

from __future__ import annotations

from collections.abc import Iterable, Sequence

from pydantic import BaseModel, Field
from rapidfuzz import fuzz

from shelf.domain.diff import Observation
from shelf.domain.geometry import (
    Compartment,
    PlacedItem,
    assign_compartment,
    describe_position,
    group_items,
    reading_order,
)
from shelf.domain.types import Box, ItemKind, Orientation

MERGE_IOU = 0.4
MERGE_TITLE_SIMILARITY = 80
DOUBLE_OVERLAP = 0.3  # of the smaller box; two real copies side by side hardly overlap
MERGE_DISTANCE_MM = 60.0  # how far two sightings of one book may lie apart (alignment error)


class Seen(BaseModel):
    """One item as seen in one photo."""

    id: str
    capture_id: str
    kind: ItemKind = ItemKind.BOOK
    title: str | None = None
    confidence: float = 0.0
    orientation: Orientation = Orientation.UPRIGHT
    lean_deg: float = 0.0
    box: Box | None = None  # face frame, mm
    at_edge: bool = False  # touches the photo's border: probably cut off
    compartment_id: str | None = None  # known when the photo was taken for one compartment
    index: int = 0  # the reader's own order; used when there are no positions
    identity_keys: list[str] = Field(default_factory=list)
    copy_id: str | None = None
    merged_from: list[str] = Field(default_factory=list)


def _distance_if_same(a: Seen, b: Seen) -> float | None:
    """How far apart two sightings are, or None when they can't be the same object."""
    if a.box is None or b.box is None:
        return None
    if (a.kind == ItemKind.NON_BOOK) != (b.kind == ItemKind.NON_BOOK):
        return None
    (ax, ay), (bx, by) = a.box.center, b.box.center
    overlap = a.box.iou(b.box)
    if a.title and b.title:
        if fuzz.token_set_ratio(a.title.lower(), b.title.lower()) < MERGE_TITLE_SIMILARITY:
            return None
        if overlap == 0 and abs(ax - bx) > MERGE_DISTANCE_MM:
            return None
        # A spine cut off at a photo's edge has a shifted centre; sideways offset decides.
        if abs(ay - by) > max(a.box.height, b.box.height) * 0.6:
            return None
        return abs(ax - bx)
    return abs(ax - bx) + abs(ay - by) if overlap >= MERGE_IOU else None


def _better(a: Seen, b: Seen) -> tuple[Seen, Seen]:
    """(keep, drop): a whole spine beats a cut-off one, then the surer reading wins."""

    def rank(s: Seen) -> tuple[bool, bool, float]:
        return (not s.at_edge, bool(s.title), s.confidence)

    return (a, b) if rank(a) >= rank(b) else (b, a)


def _without_doubles(items: Sequence[Seen]) -> list[Seen]:
    """One photo can show the same book as two items: its back and its spine, at an angle."""
    kept: list[Seen] = []
    for item in items:
        twin = next((n for n, k in enumerate(kept) if _is_double(k, item)), None)
        if twin is None:
            kept.append(item)
            continue
        keep, drop = _better(kept[twin], item)
        kept[twin] = keep.model_copy(
            update={"merged_from": [*keep.merged_from, *drop.merged_from, drop.id]}
        )
    return kept


def _is_double(a: Seen, b: Seen) -> bool:
    if not (a.title and b.title and a.box and b.box):
        return False
    if fuzz.token_sort_ratio(a.title.lower(), b.title.lower()) < 92:
        return False
    across = min(a.box.x1, b.box.x1) - max(a.box.x0, b.box.x0)
    down = min(a.box.y1, b.box.y1) - max(a.box.y0, b.box.y0)
    smaller = min(a.box.width * a.box.height, b.box.width * b.box.height)
    return across > 0 and down > 0 and across * down >= DOUBLE_OVERLAP * smaller


def merge_overlapping(items: Sequence[Seen]) -> list[Seen]:
    """Overlapping photos see some books twice; keep each physical item once.

    Photos are added one at a time and matched one to one, nearest pairs first, so two
    copies of the same book standing side by side stay two.
    """
    order = {item.id: n for n, item in enumerate(items)}
    captures = list(dict.fromkeys(i.capture_id for i in items))
    kept: list[Seen] = []
    for capture_id in captures:
        fresh = _without_doubles([i for i in items if i.capture_id == capture_id])
        pairs = []
        for k, old in enumerate(kept):
            for f, new in enumerate(fresh):
                distance = _distance_if_same(old, new)
                if distance is not None:
                    pairs.append((distance, k, f))
        pairs.sort()
        used_old: set[int] = set()
        used_new: set[int] = set()
        for _, k, f in pairs:
            if k in used_old or f in used_new:
                continue
            used_old.add(k)
            used_new.add(f)
            keep, drop = _better(kept[k], fresh[f])
            kept[k] = keep.model_copy(
                update={"merged_from": [*keep.merged_from, *drop.merged_from, drop.id]}
            )
        kept += [new.model_copy() for f, new in enumerate(fresh) if f not in used_new]
    return sorted(kept, key=lambda i: order[i.id])


def sort_into_compartments(
    items: Iterable[Seen], compartments: Sequence[Compartment]
) -> dict[str, list[Seen]]:
    """Which compartment each item is in: by position if known, else by what the photo was for."""
    out: dict[str, list[Seen]] = {}
    for item in items:
        home = item.compartment_id
        if item.box is not None:
            found = assign_compartment(item.box, compartments)
            home = found.id if found is not None else home
        if home is not None:
            out.setdefault(home, []).append(item)
    return out


def _placed(items: Sequence[Seen]) -> list[PlacedItem]:
    return [
        PlacedItem(id=i.id, box=i.box, orientation=i.orientation, lean_deg=i.lean_deg, kind=i.kind)
        for i in items
        if i.box is not None
    ]


def books_of(items: Sequence[Seen]) -> list[Seen]:
    return [i for i in items if i.kind != ItemKind.NON_BOOK]


def ordered_ids(items: Sequence[Seen]) -> list[str]:
    """Reading order of the books in one compartment (props don't count)."""
    books = books_of(items)
    order = reading_order(group_items(_placed(books)))
    unplaced = sorted((i for i in books if i.box is None), key=lambda i: i.index)
    return order + [i.id for i in unplaced]


def describe(items: Sequence[Seen], compartment: Compartment) -> dict[str, str]:
    """Human-readable positions for the books of one compartment."""
    groups = group_items(_placed(books_of(items)))
    return {
        item_id: describe_position(item_id, groups, compartment)
        for g in groups
        for item_id in g.item_ids
    }


def observations(by_compartment: dict[str, list[Seen]]) -> list[Observation]:
    """Diff observations for every book, in each compartment's reading order."""
    out: list[Observation] = []
    for compartment_id, items in by_compartment.items():
        by_id = {i.id: i for i in items}
        for order, item_id in enumerate(ordered_ids(items)):
            item = by_id[item_id]
            out.append(
                Observation(
                    observation_id=item.id,
                    compartment_id=compartment_id,
                    order=order,
                    identity_keys=item.identity_keys,
                    copy_id=item.copy_id,
                    box=item.box,
                )
            )
    return out
