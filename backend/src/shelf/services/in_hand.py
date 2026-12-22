"""What a photo shows: a book in somebody's hand, or another shelf than somebody said (the preview
does the same, app/src/demo/scan.ts)."""

from __future__ import annotations

from collections.abc import Callable, Iterable, Sequence
from typing import Any

import numpy as np

from shelf.db.models import Capture, CaptureKind, CaptureStatus, Detection, DetectionStatus
from shelf.domain.types import ItemKind, Orientation
from shelf.metadata.matching import title_similarity
from shelf.pipeline.identify import READER_SURE, Outcome

FEW = 3  # spines: somebody can hold no more of them than this
COVER = 0.5  # a cover is at least this wide for its height; a spine is narrower
LARGE = 0.04  # of the photo
BIG = 0.15  # of the photo: there is hardly room for a shelf beside it
MANY = 8  # titles on a photo of a shelf that we know: then it is that shelf


def is_placed(photo: Capture) -> bool:
    """It was recognised where on a bookcase it was taken, or somebody said which shelf it is."""
    located = (photo.alignment or {}).get("method") not in (None, "none")
    return located or photo.compartment_id is not None


def book_of(d: Detection) -> dict[str, Any]:
    """What it was taken for, with a title if there is one: a record of the book, or else what was
    read. As long as nothing was decided, a record with another title than what could be read well
    is only a guess."""
    decision = d.decision or {}
    reading = d.readings[0] if d.readings else {}
    title, sure = reading.get("title"), reading.get("confidence", 0) >= READER_SURE
    records = [b for b in (decision.get("candidate"), *d.candidates[:1]) if b and b.get("title")]
    if title and sure and decision.get("outcome") != Outcome.IDENTIFIED:
        records = [
            b for b in records if title_similarity(title, b["title"], b.get("subtitle")) >= 0.85
        ]
    return records[0] if records else reading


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
    front = _covers(photo, seen if on_shelf else books, on_shelf)
    if not said and _on_the_shelf(photo, front, seen, on_shelf):
        front = []
    few = not front and not on_shelf and len(books) <= FEW
    named = [d for d in (books if few else front) if book_of(d).get("title")]
    return named if named or said else None


def _covers(photo: Capture, seen: Sequence[Detection], on_shelf: bool) -> list[Detection]:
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


def _on_the_shelf(
    photo: Capture, large: Sequence[Detection], seen: Sequence[Detection], known: bool
) -> bool:
    """A cover that faces the room, an atlas and a boxed set stand on a shelf like any other book.
    One in somebody's hand covers a part of another book, or hangs in the air, or fills a good part
    of the photo with few titles in its own row. In doubt, on a shelf that we know with many titles,
    it is a shelf: a shelf that is taken for a book is lost without a word. The preview has the same
    rule, app/src/demo/scan.ts."""
    others = [d for d in seen if d.box_image and not any(d is one for one in large)]

    def titles(among: Sequence[Detection]) -> int:
        return sum(not _is_object(d) and bool(book_of(d).get("title")) for d in among)

    def is_loose(d: Detection) -> bool:
        behind = any(_is_behind(o, d) for o in others if not _is_object(o))
        row, (w, h) = _beside(d, others), _sides(d)
        is_big = w * h >= BIG * photo.width * photo.height
        return behind or not row or (is_big and titles(row) <= FEW)

    return (known and titles(others) >= MANY) or not all(map(is_loose, large))


def _beside(d: Detection, others: Sequence[Detection]) -> list[Detection]:
    """What stands on the same board, its foot at the same height, or lies in a pile on that. It may
    stand on a pile itself."""
    top, foot = d.box_image["y0"], d.box_image["y1"]
    near = 0.15 * (foot - top)  # no photo is quite level
    row = [o for o in others if abs(o.box_image["y1"] - foot) <= near]
    flat = [
        o
        for o in others
        if o.orientation == Orientation.FLAT and abs(o.box_image["y1"] - foot) > near
    ]
    lying = [
        o
        for o in flat
        if any(o.box_image["y0"] < r.box_image["y0"] and _across(o, r) > 0 for r in row)
    ]
    under = [o for o in flat if o.box_image["y0"] >= foot - near and _across(o, d) > 0]
    on_it = any(o.box_image["y0"] <= foot + near for o in under)
    return row + lying + (under if on_it else [])


def _across(a: Detection, b: Detection, side: str = "x") -> float:
    """How far two things overlap in the photo, from left to right or from top to bottom."""
    (a0, a1), (b0, b1) = ((d.box_image[f"{side}0"], d.box_image[f"{side}1"]) for d in (a, b))
    return min(a1, b1) - max(a0, b0)


def _is_behind(d: Detection, front: Detection) -> bool:
    """Partly, that is: what is seen as a whole is a volume in its box. Nor is what only touches it,
    for a box is never quite right: half of its thickness has to be behind it."""
    wide, high = _across(d, d), _across(d, d, "y")
    x, y = max(0.0, _across(d, front)), max(0.0, _across(d, front, "y"))
    hidden = x * y / ((wide * high) or 1)
    return 0.2 <= hidden < 0.9 and (x >= 0.5 * wide if wide <= high else y >= 0.5 * high)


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
