"""A book in somebody's hand, or a shelf?"""

import uuid

import pytest
from fastapi.testclient import TestClient

from shelf.db.models import Capture, CaptureKind, CaptureStatus, Detection, DetectionStatus
from shelf.domain.types import BookCandidate, Box, ItemKind, Orientation
from shelf.services.in_hand import book_of, in_hand
from shelf.services.scans import ScanService
from shelf.storage import Storage
from tests.services.test_ops import BOOKS, Home, server, signed_in
from tests.virtual_shelf import FakeResolver, FakeRouter, VBook, VirtualShelf


def photo(shelf=None, **more):
    kind, done = CaptureKind.CLOSEUP, CaptureStatus.DONE
    return Capture(kind=kind, status=done, width=1000, height=1000, compartment_id=shelf, **more)


def seen(title, x, y, w, h, kind=ItemKind.BOOK, flat=False):
    return Detection(
        box_image={"x0": x, "y0": y, "x1": x + w, "y1": y + h},
        readings=[{"title": title}],
        candidates=[],
        orientation=Orientation.FLAT if flat else Orientation.UPRIGHT,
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


# The same photos as in the preview, app/src/demo/scan.test.ts: both decide alike.


def wide(shelf=None, **more):
    shot = photo(shelf, **more)
    shot.width, shot.height = 1600, 1200
    return shot


def at(title, x, y, w, h, **more):
    """In thousandths of the photo."""
    return seen(title, x * 1.6, y * 1.2, w * 1.6, h * 1.2, **more)


def thin(count, x=20, foot=900, h=700):
    """Thin spines in a row, all with their feet on the board."""
    return [at(f"Volume {n}", x + n * 26, foot - h, 22, h) for n in range(count)]


def facing(x, foot=900, w=240, h=600):
    return at("Kookboek", x, foot - h, w, h)


ON_THE_SHELF = {
    "it faces the room next to a row": [*thin(20), facing(600)],
    "an atlas between two halves of a row": [*thin(5), facing(200, 905, 300, 660), *thin(5, 520)],
    "a box with the volumes in it": [
        *thin(8),
        facing(300),
        *(at(f"Part {n}", 310 + n * 55, 330, 50, 560) for n in range(4)),
    ],
    "next to a stack": [
        *(at(f"Lying {n}", 100, 700 + n * 40, 300, 38, flat=True) for n in range(5)),
        facing(500),
    ],
    "its box is a little too wide": [*thin(6), facing(164, 900, 240, 640)],
    "on a pile": [
        *(at(f"Lying {n}", 100, 700 + n * 40, 300, 38, flat=True) for n in range(5)),
        facing(130, 702, 200, 480),
    ],
    "on a photo that isn't quite level": [*thin(20, foot=930), facing(600, 880)],
}
IN_THE_HAND = {
    "it covers a part of the row": [
        *thin(6),
        facing(110, 760),
        at("Behind it", 340, 200, 22, 700),
    ],
    "it fills a good part of the photo": [*thin(3), facing(300, 900, 350, 700)],
    "it hangs in the air": [*thin(6, foot=990, h=140), facing(500, 800, 200, 400)],
}


@pytest.mark.parametrize("shelf", [None, "low"])
@pytest.mark.parametrize("things", ON_THE_SHELF.values(), ids=ON_THE_SHELF)
def test_one_large_book_stands_on_the_shelf(things, shelf):
    assert in_hand(wide(shelf), things) is None


@pytest.mark.parametrize("shelf", [None, "low"])
@pytest.mark.parametrize("things", IN_THE_HAND.values(), ids=IN_THE_HAND)
def test_one_large_book_is_in_the_hand(things, shelf):
    assert titles(in_hand(wide(shelf), things)) == ["Kookboek"]


def test_in_doubt_a_shelf_with_many_titles_that_we_know_is_a_shelf():
    things = [*thin(20), facing(300, 840)]
    assert titles(in_hand(wide(), things)) == ["Kookboek"]
    assert in_hand(wide("low"), things) is None
    said = wide("low", quality={"shows": "hand"})
    assert titles(in_hand(said, things)) == ["Kookboek"]


# ------------------------------------------------------------------------ which book it is

GUESS = {"source": "openlibrary", "title": "Middlemarch", "authors": ["George Eliot"]}
KRAAL = {"source": "model", "title": "Middlemost Kraal", "authors": ["G. E. Smit"]}


@pytest.mark.parametrize(
    ("reading", "decision", "title"),
    [
        (("Middlemost Kraal", 0.95), {"outcome": "identified", "candidate": KRAAL}, KRAAL["title"]),
        (("Middlemost Kraal", 0.95), {"outcome": "review", "candidate": GUESS}, KRAAL["title"]),
        (("Middlemrach", 0.95), {"outcome": "review", "candidate": GUESS}, "Middlemarch"),
        (("Middlem", 0.5), {"outcome": "review", "candidate": GUESS}, "Middlemarch"),
        (("Middlem", 0.5), {"outcome": "unreadable"}, "Middlemarch"),
    ],
)
def test_what_was_decided_goes_before_a_guess(reading, decision, title):
    d = seen(None, 0, 0, 10, 10)
    d.readings = [{"title": reading[0], "confidence": reading[1]}]
    d.candidates, d.decision = [GUESS], decision
    assert book_of(d)["title"] == title


class OneIdea(FakeResolver):
    """A catalogue that knows something a little like it."""

    async def resolve(self, query, *, limit=None):
        return [BookCandidate(**GUESS, source_id="OL5W", work_id="OL5W", score=0.62)]


@pytest.mark.db
async def test_a_book_that_no_catalogue_knows_is_what_was_read(sessions, database_url, tmp_path):
    home, view = Home(sessions, BOOKS[:3]), Box(x0=200, y0=100, x1=790, y1=690)
    assert home.copy("Middlemarch")
    router = FakeRouter()
    book = VBook("Middlemost Kraal", "Georg Elias Smit", "A-1-1", 300, w=300, h=450)
    router.shelf, router.regions = VirtualShelf([book]), [view]
    scans = ScanService(sessions, Storage(tmp_path), router, OneIdea())
    with server(database_url, tmp_path) as client:
        phone: TestClient = signed_in(client, home)
        scan = phone.post("/api/scans").json()["id"]
        await scans.process_photo(scans.add_photo(uuid.UUID(scan), router.shelf.photo(view)))
        (shot,) = phone.get(f"/api/scans/{scan}").json()["captures"]
    (answer,) = shot["loose"]
    assert (answer["verdict"], answer["title"]) == ("new", "Middlemost Kraal")
    assert answer["book"]["authors"] == ["Georg Elias Smit"]
    assert [s["title"] for s in shot["spines"]] == ["Middlemost Kraal"]
