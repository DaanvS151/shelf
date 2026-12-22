"""What a photo shows: a book in somebody's hand, or another shelf than somebody said (the preview
does the same, app/src/demo/scan.ts)."""

from __future__ import annotations

from collections.abc import Callable, Iterable, Sequence
from typing import Any

import numpy as np

from shelf.db.models import Capture, CaptureKind, CaptureStatus, Detection, DetectionStatus
from shelf.domain.types import ItemKind, Orientation

FEW = 3  # spines: somebody can hold no more of them than this
COVER = 0.5  # a cover is at least this wide for its height; a spine is narrower
LARGE = 0.04  # of the photo


def is_placed(photo: Capture) -> bool:
    """It was recognised where on a bookcase it was taken, or somebody said which shelf it is."""
    located = (photo.alignment or {}).get("method") not in (None, "none")
    return located or photo.compartment_id is not None


def book_of(d: Detection) -> dict[str, Any]:
    """What it was taken for, with a title if there is one."""
    return d.candidates[0] if d.candidates else (d.readings[0] if d.readings else {})


def in_hand(photo: Capture, seen: Sequence[Detection]) -> list[Detection] | None:
    """The books somebody holds or has put down, whatever stands behind them and whichever shelf was
    chosen for the photo. None when it is of a shelf, or when nobody can tell; an empty list when
    somebody says that it is a book, and its title can't be read."""
    said = (photo.quality or {}).get("shows")  # by a person: "hand" or "shelf"
    done = photo.status == CaptureStatus.DONE and photo.kind == CaptureKind.CLOSEUP
    if not done or said == "shelf":
        return None
    on_shelf = is_placed(photo) and not said
    books = [d for d in seen if not _is_object(d)]
    front = _in_front(photo, seen if on_shelf else books, on_shelf)
    few = not front and not on_shelf and len(books) <= FEW
    named = [d for d in (books if few else front) if book_of(d).get("title")]
    return named if named or said else None


def _in_front(photo: Capture, seen: Sequence[Detection], on_shelf: bool) -> list[Detection]:
    """Those that are seen by their covers, much larger than whatever else there is. On a photo of
    a shelf we know it is a single one, and larger than the ornaments too."""
    sides = [(d, _sides(d)) for d in seen]
    largest = max((w * h for _, (w, h) in sides), default=0.0)
    if largest < LARGE * photo.width * photo.height:
        return []
    large = [(d, s) for d, s in sides if s[0] * s[1] > largest / (4 if on_shelf else 3)]
    covers = all(
        not _is_object(d) and (d.orientation == Orientation.FACE_OUT or min(s) >= COVER * max(s))
        for d, s in large
    )
    return [d for d, _ in large] if covers and not (on_shelf and len(large) > 1) else []


def other_shelf(
    photo: Capture, seen: Sequence[Detection], stand: Callable[[str], Iterable[str]]
) -> str | None:
    """The shelf where most of these books stand, when somebody chose quite another one. Books do
    move, so it is only asked. `stand` gives the shelves on which a work stands."""
    located = (photo.alignment or {}).get("method") not in (None, "none", "compartment_fit")
    if photo.compartment_id is None or located or (photo.quality or {}).get("shows") == "shelf":
        return None
    votes: dict[str, float] = {}
    for d in seen:
        shelves = set(stand(work)) if (work := (d.decision or {}).get("work_id")) else set()
        for shelf in shelves:  # a book that stands on two says less about either
            votes[shelf] = votes.get(shelf, 0) + 1 / len(shelves)
    best, count = max(votes.items(), key=lambda v: v[1], default=("", 0))
    named = sum(bool(book_of(d).get("title")) for d in seen)
    chosen = votes.get(str(photo.compartment_id), 0)
    return best if count >= 2 and count >= 4 * chosen and count >= named / 4 else None


def _is_object(d: Detection) -> bool:
    return d.item_kind == ItemKind.NON_BOOK or d.status == DetectionStatus.NOT_A_BOOK


def _sides(d: Detection) -> tuple[float, float]:
    """Width and height in the photo, also when it leans."""
    box = d.box_image
    if not box:
        return 0.0, 0.0
    if quad := box.get("quad"):
        a, b, _, c = np.asarray(quad, dtype=float)
        return float(np.hypot(*(b - a))), float(np.hypot(*(c - a)))
    return box["x1"] - box["x0"], box["y1"] - box["y0"]
