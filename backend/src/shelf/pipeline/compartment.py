"""From compartment readings to positions, observations and change reports.

Steps for a scan session:

1. ``place_reading``: each item the reader found gets a box in image pixels and, when the
   capture is aligned to the unit overview, a box in the overview/unit frame.
2. ``merge_overlapping``: overlapping photos see some books twice; items whose frame boxes
   overlap strongly and whose readings agree are merged, keeping the more confident one.
3. ``assign_compartments``: every item goes to the compartment containing it.
4. ``observations``: per compartment, items are grouped into runs and stacks and put in
   reading order; identified items become diff observations.

Everything here is deterministic and model-free; models only produce the readings.
"""

from __future__ import annotations

from collections.abc import Callable, Sequence

import numpy as np
from pydantic import BaseModel, Field
from rapidfuzz import fuzz

from shelf.ai.schemas import CompartmentReading, ShelfItem
from shelf.domain.diff import Observation
from shelf.domain.geometry import (
    Compartment,
    PlacedItem,
    assign_compartment,
    describe_position,
    group_items,
    reading_order,
)
from shelf.domain.types import Box, ItemKind
from shelf.imaging.rectify import map_box_through_homography

MERGE_IOU = 0.4
MERGE_TITLE_SIMILARITY = 75


class ScannedItem(BaseModel):
    id: str  # "<capture id>:<reading index>"
    capture_id: str
    reading: ShelfItem
    image_box: Box | None = None  # pixels in the capture
    frame_box: Box | None = None  # overview / unit frame
    merged_from: list[str] = Field(default_factory=list)

    @property
    def box(self) -> Box | None:
        return self.frame_box or self.image_box


def place_reading(
    reading: CompartmentReading,
    *,
    capture_id: str,
    image_width: int,
    image_height: int,
    homography: Sequence[Sequence[float]] | None = None,
) -> list[ScannedItem]:
    """Attach pixel boxes (and frame boxes, given an alignment) to every item read."""
    H = np.asarray(homography, dtype=float) if homography is not None else None
    items = []
    for item in reading.items:
        image_box = frame_box = None
        if item.box is not None:
            image_box = Box(
                x0=item.box.x0 * image_width / 1000,
                y0=item.box.y0 * image_height / 1000,
                x1=item.box.x1 * image_width / 1000,
                y1=item.box.y1 * image_height / 1000,
            )
            if H is not None:
                frame_box = map_box_through_homography(image_box, H)
        items.append(
            ScannedItem(
                id=f"{capture_id}:{item.index}",
                capture_id=capture_id,
                reading=item,
                image_box=image_box,
                frame_box=frame_box,
            )
        )
    return items


def _same_item(a: ScannedItem, b: ScannedItem) -> bool:
    if a.capture_id == b.capture_id or a.frame_box is None or b.frame_box is None:
        return False
    if a.frame_box.iou(b.frame_box) < MERGE_IOU:
        return False
    ta, tb = a.reading.title, b.reading.title
    if ta and tb:
        return fuzz.token_set_ratio(ta.lower(), tb.lower()) >= MERGE_TITLE_SIMILARITY
    return a.reading.item_kind == b.reading.item_kind


def merge_overlapping(items: Sequence[ScannedItem]) -> list[ScannedItem]:
    """Merge the same physical item seen in two overlapping captures."""
    ordered = sorted(items, key=lambda i: -i.reading.confidence)
    kept: list[ScannedItem] = []
    for item in ordered:
        twin = next((k for k in kept if _same_item(k, item)), None)
        if twin is None:
            kept.append(item.model_copy(deep=True))
        else:
            twin.merged_from.append(item.id)
    original_order = {i.id: n for n, i in enumerate(items)}
    return sorted(kept, key=lambda i: original_order[i.id])


def assign_compartments(
    items: Sequence[ScannedItem], compartments: Sequence[Compartment]
) -> dict[str, list[ScannedItem]]:
    """Group items by the compartment that contains them (items without a box are dropped)."""
    out: dict[str, list[ScannedItem]] = {c.id: [] for c in compartments}
    for item in items:
        if item.frame_box is None:
            continue
        comp = assign_compartment(item.frame_box, compartments)
        if comp is not None:
            out[comp.id].append(item)
    return out


def _placed(items: Sequence[ScannedItem]) -> list[PlacedItem]:
    return [
        PlacedItem(id=i.id, box=i.box, orientation=i.reading.orientation, kind=i.reading.item_kind)
        for i in items
        if i.box is not None
    ]


def ordered_ids(items: Sequence[ScannedItem]) -> list[str]:
    """Reading order of the items in one compartment."""
    return reading_order(group_items(_placed(items)))


def describe(items: Sequence[ScannedItem], compartment: Compartment) -> dict[str, str]:
    """Human-readable positions for the items of one compartment."""
    groups = group_items(_placed(items))
    return {item_id: describe_position(item_id, groups, compartment) for g in groups for item_id in g.item_ids}


def observations(
    by_compartment: dict[str, list[ScannedItem]],
    identity: Callable[[ScannedItem], list[str]],
) -> list[Observation]:
    """Diff observations for every book-like item, in each compartment's reading order.

    ``identity`` returns the item's identity keys (empty when it is not identified yet).
    Non-book items are left out: they are props, not catalogue entries.
    """
    out: list[Observation] = []
    for compartment_id, items in by_compartment.items():
        books = [i for i in items if i.reading.item_kind != ItemKind.NON_BOOK]
        by_id = {i.id: i for i in books}
        for order, item_id in enumerate(ordered_ids(books)):
            item = by_id[item_id]
            out.append(
                Observation(
                    observation_id=item.id,
                    compartment_id=compartment_id,
                    order=order,
                    identity_keys=identity(item),
                )
            )
    return out
