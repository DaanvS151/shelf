"""A book in somebody's hand, or a shelf?"""

import pytest

from shelf.db.models import Capture, CaptureKind, CaptureStatus, Detection, DetectionStatus
from shelf.domain.types import ItemKind, Orientation
from shelf.services.in_hand import in_hand


def photo(shelf=None, **more):
    kind, done = CaptureKind.CLOSEUP, CaptureStatus.DONE
    return Capture(kind=kind, status=done, width=1000, height=1000, compartment_id=shelf, **more)


def seen(title, x, y, w, h, kind=ItemKind.BOOK):
    return Detection(
        box_image={"x0": x, "y0": y, "x1": x + w, "y1": y + h},
        readings=[{"title": title}],
        candidates=[],
        orientation=Orientation.UPRIGHT,
        item_kind=kind,
        status=DetectionStatus.READ,
    )


HELD = seen("Piranesi", 500, 400, 250, 400)
BEHIND = [
    seen(None, 100, 200, 500, 30),
    seen("Digital Fortress", 50, 450, 450, 40),
    *(seen(f"Volume {n}", n * 40, 800, 30, 180) for n in range(6)),
]
SPINES = [seen(f"Volume {n}", 50 + n * 90, 200, 60, 700) for n in range(8)]
TIN = seen("Sherlock Holmes", 300, 200, 300, 500)
BOTTLE = seen("air freshener", 650, 200, 160, 600, ItemKind.NON_BOOK)


def titles(answer):
    return None if answer is None else [d.readings[0]["title"] for d in answer]


@pytest.mark.parametrize(
    ("shot", "things", "held"),
    [
        (photo(), [*BEHIND, HELD], ["Piranesi"]),
        (photo(shelf="low"), [*BEHIND, HELD], ["Piranesi"]),
        (photo(shelf="low", quality={"shows": "shelf"}), [*BEHIND, HELD], None),
        (photo(), SPINES, None),
        (photo(), SPINES[:3], ["Volume 0", "Volume 1", "Volume 2"]),
        (photo(shelf="low"), SPINES[:3], None),
        (photo(shelf="low"), [SPINES[0], TIN, BOTTLE], None),
        (photo(), [*SPINES, seen("Kookboek", 780, 200, 200, 400)], None),
        (photo(), [seen(None, 500, 400, 250, 400), *BEHIND], None),
        (photo(quality={"shows": "hand"}), [seen(None, 500, 400, 250, 400), *BEHIND], []),
        (photo(), [], None),
    ],
)
def test_who_holds_it(shot, things, held):
    assert titles(in_hand(shot, things)) == held
