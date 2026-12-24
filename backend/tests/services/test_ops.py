"""Every change a phone can make, judged by what the app shows afterwards.

``Home``, ``server`` and ``signed_in`` also serve the other tests around the library.
"""

from __future__ import annotations

import time
import uuid
from collections.abc import Iterator
from concurrent.futures import Future, ThreadPoolExecutor
from contextlib import contextmanager
from pathlib import Path
from typing import Any

import pytest
from fastapi.testclient import TestClient
from procrastinate.testing import InMemoryConnector
from pydantic import ValidationError
from sqlalchemy import create_engine, text
from sqlalchemy.orm import Session, sessionmaker

from shelf.api.app import create_app
from shelf.config import Settings
from shelf.db.models import Capture, CaptureKind, Copy, Placement, Unit, Work
from shelf.domain.types import BookCandidate, ItemKind, Orientation
from shelf.services import access
from shelf.services.catalog import save_copy
from shelf.services.house import NewUnit, add_unit, remove_unit
from shelf.services.ops import OPS, apply_op
from shelf.services.scans import ScanError, ScanService
from shelf.services.snapshot import build_snapshot
from shelf.storage import Storage
from tests.fake_web import FakeWeb
from tests.virtual_shelf import (
    SHELVES,
    FakeResolver,
    FakeRouter,
    VBook,
    VirtualShelf,
    adds_up,
    build_house,
    row,
)

pytestmark = pytest.mark.db

BOOKS = row(
    "A-1-1", "Middlemarch / George Eliot", "Beloved / Toni Morrison", "The Trial / Franz Kafka"
) + row("A-1-2", "Stoner / John Williams")
KINDRED = {"source": "manual", "title": "Kindred", "authors": ["Octavia E. Butler"]}


class Home:
    """The virtual bookcase with measured books in it, changed one thing at a time like the
    phones do, and seen like the app shows it."""

    def __init__(self, sessions: sessionmaker[Session], books: list[VBook] = BOOKS) -> None:
        self.sessions = sessions
        with sessions.begin() as db:
            house = build_house(db)
            self.library, self.user, self.unit = house.library, house.user, house.unit
            self.left, self.right = (str(house.shelves[s]) for s in ("A-1-1", "A-1-2"))
            for n, b in enumerate(books):
                book = BookCandidate(source="manual", title=b.title, authors=[b.author])
                copy = save_copy(db, self.library, book, confirmed=True)
                db.add(
                    Placement(
                        library_id=self.library,
                        compartment_id=house.shelves[b.shelf],
                        copy_id=copy.id,
                        box=b.box.model_dump(),
                        orientation=Orientation.UPRIGHT,
                        reading_order=n,
                    )
                )

    def op(self, kind: str, *, by: uuid.UUID | None = None, **fields: Any) -> dict[str, Any]:
        change = {"id": str(uuid.uuid4()), "kind": kind, **fields}
        with self.sessions.begin() as db:
            return apply_op(db, self.library, by or self.user, change)

    def see(self) -> dict[str, Any]:
        """The snapshot, without the time it was made."""
        with self.sessions() as db:
            snapshot = build_snapshot(db, self.library, self.user)
        del snapshot["generated"]
        return snapshot

    def copy(self, title: str, seen: dict[str, Any] | None = None) -> dict[str, Any] | None:
        """The book as the app knows it; None when it isn't in the library."""
        seen = seen or self.see()
        works = {w["id"] for w in seen["works"] if w["title"] == title}
        return next((c for c in seen["copies"] if c["work"] in works), None)

    def id(self, title: str) -> str:
        copy = self.copy(title)
        assert copy, f"{title} isn't in the library"
        return copy["id"]

    def item(self, title: str) -> dict[str, Any] | None:
        """What stands on a shelf for a book; None when it has no place."""
        seen = self.see()
        copy = self.copy(title, seen)
        assert copy, f"{title} isn't in the library"
        return next((i for i in seen["items"] if i.get("copy") == copy["id"]), None)

    def titles(self, shelf: str) -> list[str]:
        """The books on a shelf, from left to right."""
        seen = self.see()
        names = {w["id"]: w["title"] for w in seen["works"]}
        works = {c["id"]: c["work"] for c in seen["copies"]}
        return [names[works[i["copy"]]] for i in seen["items"] if i["shelf"] == shelf]

    def guest(self) -> uuid.UUID:
        """Somebody else who uses this library."""
        with self.sessions.begin() as db:
            return access.add_person(db, self.library, "Guest").id

    def until_waiting(self, other: Future[Any]) -> None:
        """Until another thread waits for something this one holds, or didn't have to."""
        waiting = text(
            "SELECT count(*) FROM pg_stat_activity"
            " WHERE datname = current_database() AND wait_event_type = 'Lock'"
        )
        with self.sessions() as db:
            while not other.done() and not db.scalar(waiting):
                db.rollback()

    async def scan_left(
        self,
        folder: Path,
        books: list[VBook],
        router: FakeRouter | None = None,
        resolver: FakeResolver | None = None,
    ) -> uuid.UUID:
        """Somebody takes a close-up of the left shelf, and these books are on it."""
        router, view = router or FakeRouter(), SHELVES["A-1-1"]
        router.shelf, router.regions = VirtualShelf(books), [view]
        scans = ScanService(self.sessions, Storage(folder), router, resolver or FakeResolver())
        scan = scans.start(self.library, self.user)
        photo = router.shelf.photo(view)
        capture = scans.add_photo(scan, photo, compartment_id=uuid.UUID(self.left))
        await scans.process_photo(capture)
        assert scans.request_finish(scan)
        adds_up(scans.settle(scan))
        return scan


@contextmanager
def server(database_url: str, folder: Path) -> Iterator[TestClient]:
    """The API, with nobody signed in yet. Jobs are queued, but nobody works on them."""
    settings = Settings(
        database_url=database_url,
        storage_dir=str(folder),
        app_dir=str(folder / "app"),
        run_jobs=False,
    )
    parts = {"connector": InMemoryConnector(), "transport": FakeWeb().transport()}
    app = create_app(settings, router=FakeRouter(), **parts)
    with TestClient(app, base_url="https://shelf.test") as client:
        yield client


def signed_in(client: TestClient, home: Home, user: uuid.UUID | None = None) -> TestClient:
    """A phone of its own for somebody of this library."""
    with home.sessions.begin() as db:
        link = access.sign_in_link(db, home.library, user or home.user)
    phone = TestClient(client.app, base_url="https://shelf.test")
    assert phone.post("/api/join", json={"link": link, "device": "Phone"}).status_code == 200
    return phone


@pytest.fixture(scope="module")
def sessions(database_url):
    """One engine for all tests here; preparing the same statements again takes the most time."""
    engine = create_engine(database_url)
    yield sessionmaker(engine, expire_on_commit=False)
    engine.dispose()


@pytest.fixture
def home(sessions):
    return Home(sessions)


# ------------------------------------------------------------------- off and on the shelf


def test_a_book_somebody_is_reading_keeps_its_place(home):
    beloved, before = home.id("Beloved"), home.item("Beloved")
    home.op("take_out", copy=beloved)
    assert home.copy("Beloved")["status"] == "out"
    assert home.item("Beloved") == before
    home.op("put_back", copy=beloved)
    assert home.copy("Beloved")["status"] == "on_shelf"
    assert home.item("Beloved") == before


def test_a_loan_says_to_whom_since_when_and_until_when(home):
    home.op(
        "lend",
        copy=home.id("Beloved"),
        to="The neighbours",
        due="2026-04-01",
        at="2026-03-01T19:00:00Z",  # the phone was offline for a while
    )
    book = home.copy("Beloved")
    assert book["status"] == "lent"
    assert book["loan"] == {"to": "The neighbours", "since": "2026-03-01", "due": "2026-04-01"}
    assert home.titles(home.left) == ["Middlemarch", "Beloved", "The Trial"]  # where it belongs


def test_a_loan_ends_when_the_book_is_back(home):
    beloved = home.id("Beloved")
    home.op("lend", copy=beloved, to="The neighbours")
    home.op("lend", copy=beloved, to="The book club")
    assert home.copy("Beloved")["loan"]["to"] == "The book club"
    home.op("put_back", copy=beloved, shelf=home.right)
    book = home.copy("Beloved")
    assert book["status"] == "on_shelf" and "loan" not in book


def test_a_lent_book_that_gets_another_place_is_still_lent(home):
    beloved = home.id("Beloved")
    home.op("lend", copy=beloved, to="The neighbours", since="2026-02-01")
    home.op("move", copy=beloved, shelf=home.right)
    book = home.copy("Beloved")
    assert book["status"] == "lent"
    assert book["loan"] == {"to": "The neighbours", "since": "2026-02-01"}
    assert "Beloved" in home.titles(home.right)


@pytest.mark.parametrize("kind", ["put_back", "move"])
def test_on_another_shelf_a_book_comes_last_until_a_scan_measures_it(home, kind):
    x0, y0, x1, y1 = home.item("Middlemarch")["box"]
    home.op(kind, copy=home.id("Middlemarch"), shelf=home.right)
    assert home.titles(home.left) == ["Beloved", "The Trial"]
    assert home.titles(home.right) == ["Stoner", "Middlemarch"]
    item = home.item("Middlemarch")
    assert item["where"]["shelf"] == "right section" and "box" not in item
    assert item["size"] == pytest.approx([x1 - x0, y1 - y0], abs=1)  # as thick and tall as it was
    home.op(kind, copy=home.id("Middlemarch"), shelf=home.left)
    assert home.item("Middlemarch")["size"] == item["size"]


def test_moving_a_book_to_the_shelf_it_is_on_keeps_its_exact_spot(home):
    before = home.item("Beloved")
    home.op("move", copy=home.id("Beloved"), shelf=home.left)
    assert home.item("Beloved") == before


async def test_a_book_a_scan_did_not_see_goes_back_where_it_was(home, tmp_path):
    """The app offers "It's back" for a missing book, without asking for a shelf."""
    beloved, before = home.id("Beloved"), home.item("Beloved")
    await home.scan_left(tmp_path, [b for b in BOOKS if b.title != "Beloved"])
    assert home.copy("Beloved")["status"] == "missing"
    home.op("put_back", copy=beloved)
    assert home.copy("Beloved")["status"] == "on_shelf"
    item = home.item("Beloved")
    assert item and item["shelf"] == before["shelf"]


# ---------------------------------------------------------------------- removed, and back


def without_numbers(snapshot: dict[str, Any]) -> dict[str, Any]:
    """What a person sees of it: not the revision, nor the ids of items on a shelf."""
    items = [{**i, "id": None} for i in snapshot["items"]]
    return {**snapshot, "items": items, "revision": None}


@pytest.fixture
def amsterdam(monkeypatch):
    monkeypatch.setenv("TZ", "Europe/Amsterdam")
    time.tzset()
    yield
    monkeypatch.undo()
    time.tzset()


@pytest.mark.parametrize(
    ("at", "since"),
    [
        ("2026-07-09T22:30:00Z", "2026-07-10"),  # half past twelve at night
        ("2026-07-09T21:30:00Z", "2026-07-09"),
        ("2026-07-10T00:30:00+02:00", "2026-07-10"),
        ("2026-07-10T09:00:00+09:00", "2026-07-10"),
    ],
)
def test_a_loan_begins_on_the_date_it_is_at_home(home, amsterdam, at, since):
    home.op("lend", copy=home.id("Beloved"), to="Anna", at=at)
    assert home.copy("Beloved")["loan"]["since"] == since


@pytest.mark.parametrize(
    "away",
    [
        None,
        {"kind": "take_out"},
        {"kind": "lend", "to": "The neighbours", "due": "2027-01-31", "at": "2026-12-01T08:00:00Z"},
    ],
    ids=["on the shelf", "in use", "lent out"],
)
def test_a_book_removed_by_mistake_comes_back_as_it_was(home, away):
    beloved = home.id("Beloved")
    if away:
        home.op(copy=beloved, **away)
    before = home.see()

    home.op("remove", copy=beloved)
    assert home.copy("Beloved") is None
    assert home.titles(home.left) == ["Middlemarch", "The Trial"]

    home.op("restore", copy=beloved)
    assert without_numbers(home.see()) == without_numbers(before)
    home.op("restore", copy=beloved)  # the other phone had the same idea
    assert without_numbers(home.see()) == without_numbers(before)


def test_a_book_comes_back_without_a_place_when_its_shelf_is_gone(sessions):
    home = Home(sessions, row("A-1-1", "Beloved / Toni Morrison"))
    beloved = home.id("Beloved")
    home.op("remove", copy=beloved)
    with sessions.begin() as db:
        remove_unit(db, home.library, home.unit)
    home.op("restore", copy=beloved)
    assert home.copy("Beloved")["status"] == "on_shelf"
    assert home.see()["items"] == []


def test_a_book_removed_on_both_phones_can_still_come_back(home):
    beloved, before = home.id("Beloved"), home.see()
    home.op("remove", copy=beloved)
    home.op("remove", by=home.guest(), copy=beloved)
    home.op("restore", copy=beloved)
    assert home.see()["copies"] == before["copies"]
    assert home.titles(home.left) == ["Middlemarch", "Beloved", "The Trial"]


def test_a_book_comes_back_in_its_spot_after_the_bookcase_was_measured(home):
    beloved = home.id("Beloved")
    home.op("remove", copy=beloved)
    home.op("measure_unit", unit=str(home.unit), width_mm=3200)  # twice as wide as we thought
    home.op("restore", copy=beloved)
    left, middle, right = (home.item(t)["box"] for t in home.titles(home.left))
    assert left[2] < middle[0] and middle[2] < right[0]  # none stands in front of another


def test_a_removed_book_is_listed_until_it_is_back(home):
    beloved, trial = home.id("Beloved"), home.id("The Trial")
    assert "removed" not in home.see() or not home.see()["removed"]
    home.op("remove", copy=beloved)
    home.op("remove", copy=trial)
    last, first = home.see()["removed"]
    assert (last["title"], first["title"], first["by"]) == ("The Trial", "Beloved", "Toni Morrison")
    home.op("restore", copy=first["id"])
    assert [r["id"] for r in home.see()["removed"]] == [trial]
    home.op("add_book", book={"source": "manual", "title": "The Trial", "authors": ["Franz Kafka"]})
    assert not home.see()["removed"]  # bought again


@pytest.mark.parametrize("kind", ["take_out", "lend", "put_back", "move"])
def test_a_late_change_does_not_bring_a_removed_book_back(home, kind):
    """The other phone was offline when the book was given away."""
    beloved = home.id("Beloved")
    home.op("remove", copy=beloved)
    fields = {"lend": {"to": "The neighbours"}, "move": {"shelf": home.right}}
    with pytest.raises(ScanError, match="isn't in the library any more"):
        home.op(kind, copy=beloved, **fields.get(kind, {}))
    assert home.copy("Beloved") is None


# ------------------------------------------------------------------------ about the books


def test_a_book_was_read_on_a_day_or_in_a_year_or_nobody_knows_when(home):
    work = home.copy("Beloved")["work"]

    def said() -> dict[str, Any]:
        return next(s for s in home.see()["states"] if s["work"] == work)

    home.op("reading", work=work, status="read")
    assert not said().keys() & {"begun", "finished"}
    for when in ("2026-12-24", "2019-05", "2019", "long ago"):
        home.op("reading", work=work, begun="2018", finished=when)
        assert (said()["begun"], said()["finished"], said()["status"]) == ("2018", when, "read")
    home.op("reading", work=work, finished="")
    assert "finished" not in said()
    with pytest.raises(ValidationError):
        home.op("reading", work=work, finished="last winter")


def test_how_far_somebody_has_got_in_a_book(home):
    work = home.copy("Beloved")["work"]

    def said() -> dict[str, Any]:
        return next(s for s in home.see()["states"] if s["work"] == work)

    home.op("reading", work=work, status="reading", reached=" Sethe is at the river ")
    assert (said()["status"], said()["reached"]) == ("reading", "Sethe is at the river")
    home.op("reading", work=work, notes="Slowly")
    assert said()["reached"] == "Sethe is at the river"
    home.op("reading", work=work, status="read", reached="")
    assert "reached" not in said()


def test_somebody_says_what_they_are_called(home):
    home.op("my_name", name="Anna")
    me = next(p for p in home.see()["people"] if p["id"] == str(home.user))
    assert me["name"] == "Anna"
    with pytest.raises(ScanError, match="already somebody called anna"):
        home.op("my_name", by=home.guest(), name="anna")


def test_a_note_about_a_copy(home):
    stoner = home.id("Stoner")
    home.op("copy_notes", copy=stoner, notes=" Signed by the author\n")
    assert home.copy("Stoner")["notes"] == "Signed by the author"
    home.op("copy_notes", copy=stoner, notes="  ")
    assert "notes" not in home.copy("Stoner")


def test_the_right_title_takes_the_place_of_the_wrong_one(home):
    trial, before = home.id("The Trial"), home.item("The Trial")
    castle = {"source": "manual", "title": "The Castle", "authors": ["Franz Kafka"]}
    assert home.op("correct", copy=trial, book=castle)["copy"] == trial
    assert home.item("The Castle") == before
    assert "The Trial" not in {w["title"] for w in home.see()["works"]}


CASTLE = {"source": "manual", "title": "The Castle", "authors": ["Franz Kafka"]}


@pytest.fixture
def printed(home):
    """A book in two parts that came from a scan, with all we know about this printing of it."""
    book = {**KINDRED, "isbn13": ["9780807083697"], "volume": "2", "set_name": "Black Women"}
    book["contents"] = ["Kindred, Part One", "Bloodchild"]
    copy = home.op("add_book", book=book, shelf=home.left)["copy"]
    with home.sessions.begin() as db:
        ours = db.get_one(Copy, uuid.UUID(copy))
        ours.confirmed, ours.confidence = False, 0.8
        ours.art = {"front": "kindred.jpg", "back": "#102030"}
    return copy


def undo_by_title(home, copy):
    home.op("correct", copy=copy, book=KINDRED)


def undo_by_restore(home, copy):
    home.op("restore", copy=copy)


@pytest.mark.parametrize("undo", [undo_by_title, undo_by_restore])
@pytest.mark.parametrize(
    "mistake",
    [
        CASTLE,
        {**KINDRED, "title": "Kindred!", "authors": ["Octavia Estelle Butler"]},
        {
            **KINDRED,
            "source": "openlibrary",
            "work_id": "OL1W",
            "cover_url": "https://c.test/1.jpg",
        },
    ],
    ids=["another book", "only spelled differently", "a record of the same book"],
)
def test_a_correction_by_mistake_is_taken_back(home, printed, mistake, undo):
    home.op("wish", title="The Castle", authors=["Franz Kafka"])
    before = home.see()
    home.op("correct", copy=printed, book=mistake)
    assert bool(home.see()["wishlist"]) == (mistake is not CASTLE)
    undo(home, printed)
    assert without_numbers(home.see()) == without_numbers(before)
    home.op("restore", copy=printed)  # the other phone had the same idea
    assert without_numbers(home.see()) == without_numbers(before)


def test_undo_of_a_correction_leaves_an_earlier_move_alone(home):
    trial = home.id("The Trial")
    home.op("move", copy=trial, shelf=home.right)
    home.op("correct", copy=trial, book=CASTLE)
    for _ in range(2):
        home.op("restore", copy=trial)
        assert home.titles(home.right) == ["Stoner", "The Trial"]


def test_undo_of_a_move_leaves_an_earlier_correction_alone(home, printed):
    home.op("correct", copy=printed, book=CASTLE)
    home.op("move", copy=printed, shelf=home.right)
    home.op("restore", copy=printed)
    assert home.titles(home.left)[-1] == "The Castle"
    assert "isbn" not in home.copy("The Castle")
    undo_by_title(home, printed)  # and it can still be called what it was
    assert home.copy("Kindred")["isbn"] == "9780807083697"


def test_a_record_that_is_picked_after_a_mistake_is_kept(home, printed):
    """Its title is what the book was called before, but somebody chose it."""
    record = {**KINDRED, "source": "openlibrary", "work_id": "OL1W", "cover_url": "https://c.test"}
    home.op("correct", copy=printed, book=CASTLE)
    home.op("correct", copy=printed, book=record)
    with home.sessions() as db:
        ours = db.get_one(Copy, uuid.UUID(printed))
        work = db.get_one(Work, ours.work_id)
        assert (work.title, work.source_ids) == ("Kindred", {"openlibrary": "OL1W"})
        assert ours.confirmed


def test_a_correction_that_comes_twice_is_no_undo(home, printed):
    """Somebody says on both phones that the title is right."""
    for _ in range(2):
        home.op("correct", copy=printed, book=KINDRED)
        with home.sessions() as db:
            assert db.get_one(Copy, uuid.UUID(printed)).confirmed


def test_a_book_added_by_hand(home):
    added = home.op("add_book", book=KINDRED, shelf=home.left)
    assert home.titles(home.left)[-1] == "Kindred"
    assert home.id("Kindred") == added["copy"]
    home.op("add_book", book={**KINDRED, "title": "Wild Seed"})  # on no shelf yet
    assert home.item("Wild Seed") is None


def test_everybody_has_their_own_opinion_of_a_book(home):
    guest, stoner = home.guest(), home.copy("Stoner")["work"]
    home.op("reading", work=stoner, status="read", rating=5, notes="Quiet")
    home.op("reading", by=guest, work=stoner, status="reading")
    home.op("reading", work=stoner, rating=0)  # no stars after all
    states = {s.pop("user"): s for s in home.see()["states"]}
    assert states == {
        str(home.user): {"work": stoner, "status": "read", "notes": "Quiet"},
        str(guest): {"work": stoner, "status": "reading"},
    }


def test_a_wish_stays_until_somebody_takes_it_off_the_list(home):
    guest = home.guest()
    answer = home.op("wish", by=guest, title="Kindred", authors=["Octavia E. Butler"], note="Used")
    (wish,) = home.see()["wishlist"]
    assert (wish["title"], wish["note"], wish["by"]) == ("Kindred", "Used", str(guest))
    home.op("unwish", wish=answer["wish"])
    assert home.see()["wishlist"] == []


def test_a_wish_made_and_taken_back_without_a_connection(home):
    """Until the server has answered, the app knows a wish by the id of the change."""
    change = str(uuid.uuid4())
    home.op("wish", id=change, title="Kindred", authors=["Octavia E. Butler"])
    home.op("unwish", wish=change)
    assert home.see()["wishlist"] == []


# ----------------------------------------------------------------------- about the places


def test_a_new_name_shows_wherever_a_place_is_named(home):
    (room,) = home.see()["rooms"]
    home.op("rename_room", room=room["id"], name=" Library ")
    home.op("rename_unit", unit=str(home.unit), name="Oak bookcase")
    seen = home.see()
    assert [r["name"] for r in seen["rooms"]] == ["Library"]
    assert [u["name"] for u in seen["units"]] == ["Oak bookcase"]
    named = {(i["where"]["room"], i["where"]["unit"]) for i in seen["items"]}
    assert named == {("Library", "Oak bookcase")}


def in_photo(unit: dict[str, Any], x: float, y: float) -> list[float]:
    """Where a spot on the bookcase is in the photo of it, in pixels."""
    a, b, w = (row[0] * x + row[1] * y + row[2] for row in unit["photo"]["fromFace"])
    return [a / w, b / w]


def test_a_measured_width_scales_all_of_that_bookcase_and_nothing_else(home):
    with home.sessions.begin() as db:
        photo = Capture(
            unit_id=home.unit,
            kind=CaptureKind.OVERVIEW,
            image=f"captures/{'0' * 24}.jpg",
            width=4000,
            height=3000,
            homography=[[0.5, 0.02, -30], [0.01, 0.52, -20], [1e-5, 2e-5, 1]],  # from the side
        )
        db.add(photo)
        db.flush()
        unit = db.get_one(Unit, home.unit)
        unit.overview_capture_id, unit.depth_mm = photo.id, 300
        unit.outline = [[0, 0], [1600, 0], [1600, 700], [0, 700]]
        add_unit(db, home.library, NewUnit(name="Small", room="Study", rows=[1], width_mm=600))
    before = home.see()

    home.op("measure_unit", unit=str(home.unit), width_mm=3200)

    after = home.see()
    (old, other), (new, untouched) = before["units"], after["units"]
    assert (new["width"], new["height"], new["depth"]) == (3200, 1400, 600)
    assert new["outline"] == [[0, 0], [3200, 0], [3200, 1400], [0, 1400]]
    for was, shelf in zip(old["compartments"], new["compartments"], strict=True):
        assert shelf["polygon"] == [[2 * x, 2 * y] for x, y in was["polygon"]]
    for was, item in zip(before["items"], after["items"], strict=True):
        assert item["box"] == [2 * v for v in was["box"]]
        assert item["where"] == was["where"]
        assert in_photo(new, *item["box"][:2]) == pytest.approx(in_photo(old, *was["box"][:2]))
    assert untouched == other


@pytest.mark.parametrize(
    ("width_mm", "error"),
    [(15, ValidationError), (200, ScanError), (12000, ScanError), (30000, ValidationError)],
)
def test_a_slip_of_the_tape_measure_changes_nothing(home, width_mm, error):
    before = home.see()
    with pytest.raises(error):
        home.op("measure_unit", unit=str(home.unit), width_mm=width_mm)
    assert home.see() == before


# --------------------------------------------------------------- twice, or somebody else's


def every_change(home: Home) -> dict[str, dict[str, Any]]:
    """One of each kind, all of them possible in this house and in this order."""
    copy, seen = {"copy": home.id("Beloved")}, home.see()
    with home.sessions.begin() as db:
        owl = Placement(
            library_id=home.library,
            compartment_id=uuid.UUID(home.left),
            kind=ItemKind.NON_BOOK,
            label="Brass owl",
            orientation=Orientation.UPRIGHT,
            reading_order=9,
        )
        db.add(owl)
        db.flush()
        thing = {"item": str(owl.id)}
    return {
        "take_out": copy,
        "lend": {**copy, "to": "The neighbours"},
        "put_back": copy,
        "move": {**copy, "shelf": home.right},
        "remove": copy,
        "restore": copy,
        "copy_notes": {**copy, "notes": "Signed"},
        "correct": {**copy, "book": KINDRED},
        "add_book": {"book": KINDRED, "shelf": home.left},
        "reading": {"work": seen["works"][0]["id"], "status": "read"},
        "wish": {"title": "Wild Seed"},
        "unwish": {"wish": str(uuid.uuid4())},
        "rename_room": {"room": seen["rooms"][0]["id"], "name": "Library"},
        "rename_unit": {"unit": str(home.unit), "name": "Oak bookcase"},
        "measure_unit": {"unit": str(home.unit), "width_mm": 1500},
        "name_item": {**thing, "label": "Hedwig", "is": "Brass owl"},
        "reopen": thing,
        "slip": {"slip": str(uuid.uuid4()), "state": "read"},
        "keep_talk": {
            **copy,
            "who": "nell",
            "text": "Try page nine.",
            "talk": [{"heard": "Why?", "said": []}],
        },
        "remember": {"memory": str(uuid.uuid4()), "text": "Likes short chapters"},
        "forget": {"memory": str(uuid.uuid4())},
        "my_name": {"name": "Anna"},
    }


def test_a_change_that_arrives_twice_counts_once(home):
    changes = every_change(home)
    assert set(changes) == set(OPS.json_schema()["discriminator"]["mapping"])
    for kind, fields in changes.items():
        change = str(uuid.uuid4())
        answer = home.op(kind, id=change, **fields)
        seen = home.see()
        assert home.op(kind, id=change, **fields) == answer, kind
        assert home.see() == seen, kind  # not even a new revision to fetch


def test_a_change_sent_again_while_the_first_is_being_saved(home):
    """The phone lost its patience. It must hear that it went well, not that it can't be saved."""
    wish = {"id": str(uuid.uuid4()), "kind": "wish", "title": "Wild Seed"}

    def send() -> dict[str, Any]:
        with home.sessions.begin() as db:
            return apply_op(db, home.library, home.user, wish)

    with home.sessions() as first, ThreadPoolExecutor(1) as phone:
        answer = apply_op(first, home.library, home.user, wish)
        again = phone.submit(send)
        home.until_waiting(again)
        first.commit()
        assert again.result() == answer
    assert len(home.see()["wishlist"]) == 1


def test_an_old_change_sent_again_does_not_undo_a_newer_one(home):
    change, beloved = str(uuid.uuid4()), home.id("Beloved")
    home.op("lend", id=change, copy=beloved, to="The neighbours")
    home.op("put_back", copy=beloved)
    home.op("lend", id=change, copy=beloved, to="The neighbours")
    assert home.copy("Beloved")["status"] == "on_shelf"


def test_books_and_places_of_another_library_are_out_of_reach(home, sessions):
    others = Home(sessions)
    others.op("wish", title="Wild Seed")
    tries = every_change(others)
    ours, theirs = home.see(), others.see()

    for harmless in ("reading", "wish", "unwish", "slip", "remember", "forget", "my_name"):
        del tries[harmless]
    beloved = {"copy": home.id("Beloved"), "shelf": others.left}
    accepted = []
    for kind, fields in [*tries.items(), ("move", beloved), ("put_back", beloved)]:
        try:
            home.op(kind, **fields)
        except ScanError:
            continue
        accepted.append(kind)
    assert accepted == []

    home.op("unwish", wish=theirs["wishlist"][0]["id"])
    assert others.see() == theirs
    assert {**home.see(), "revision": None} == {**ours, "revision": None}


# ------------------------------------------------------------------------ over the network


@pytest.fixture
def phone(database_url, tmp_path, home):
    with server(database_url, tmp_path) as client:
        yield signed_in(client, home)


def send(phone: TestClient, *changes: dict[str, Any]) -> list[dict[str, Any]]:
    """What the server says about each change in one batch."""
    ops = [{"id": str(uuid.uuid4()), **change} for change in changes]
    response = phone.post("/api/ops", json={"ops": ops})
    assert response.status_code == 200, response.text
    results = response.json()["results"]
    assert [r["id"] for r in results] == [op["id"] for op in ops]
    return results


def test_one_impossible_change_does_not_hold_up_the_others(phone, home):
    beloved = home.id("Beloved")
    results = send(
        phone,
        {"kind": "take_out", "copy": str(uuid.uuid4())},
        {"kind": "fold", "copy": beloved},  # from a newer app than this server
        {"kind": "lend", "copy": beloved, "to": ""},
        {"kind": "take_out", "copy": beloved},
    )
    assert [r["ok"] for r in results] == [False, False, False, True]
    assert all(r["error"] for r in results[:3])
    assert home.copy("Beloved")["status"] == "out"


def test_a_room_name_that_is_taken_is_refused_and_the_rest_goes_on(phone, home):
    with home.sessions.begin() as db:
        add_unit(db, home.library, NewUnit(name="Low shelf", room="Bedroom", rows=[1]))
    bedroom = next(r for r in home.see()["rooms"] if r["name"] == "Bedroom")
    refused, taken_out = send(
        phone,
        {"kind": "rename_room", "room": bedroom["id"], "name": "Study"},
        {"kind": "take_out", "copy": home.id("Beloved")},
    )
    assert not refused["ok"] and taken_out["ok"]
    assert home.copy("Beloved")["status"] == "out"


@pytest.mark.parametrize("change", ["rename_room", "rename_unit"])
def test_a_name_of_only_spaces_is_no_name(phone, home, change):
    seen = home.see()
    where = seen["rooms"][0] if change == "rename_room" else seen["units"][0]
    (answer,) = send(
        phone, {"kind": change, change.removeprefix("rename_"): where["id"], "name": "  "}
    )
    assert not answer["ok"]
    assert (home.see()["rooms"], home.see()["units"]) == (seen["rooms"], seen["units"])


def test_a_lent_book_that_is_being_read_here_is_not_lent_any_more(home):
    beloved = home.id("Beloved")
    home.op("lend", copy=beloved, to="The neighbours")
    home.op("take_out", copy=beloved)
    assert home.copy("Beloved")["status"] == "out" and "loan" not in home.copy("Beloved")
