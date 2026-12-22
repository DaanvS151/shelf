"""What a scan may do to the shelves: photos from too far away, things that look like something
else, and an undo after somebody answered."""

from __future__ import annotations

import uuid
from dataclasses import replace

import pytest
from sqlalchemy import select

from shelf.db.models import Capture, Compartment, Detection, Placement, ScanSession, Unit
from shelf.domain.types import BookCandidate
from shelf.services.reviews import ReviewService
from shelf.services.scans import ScanService
from shelf.storage import Storage
from tests.services.test_ops import BOOKS, KINDRED, Home
from tests.services.test_scans import ALL, LEFT, START, rig  # noqa: F401
from tests.virtual_shelf import SHELVES, FakeResolver, FakeRouter, VBook, row

pytestmark = pytest.mark.db

MORT, EMMA = row("A-1-1", "Mort / Terry Pratchett", "Emma / Jane Austen", start=300)


@pytest.fixture
def home(sessions):
    return Home(sessions, BOOKS[:3])


@pytest.fixture
def desk(home, tmp_path):
    return ReviewService(home.sessions, FakeRouter(), FakeResolver())


def report(home: Home, scan: uuid.UUID) -> dict:
    with home.sessions() as db:
        return db.get_one(ScanSession, scan).change_report


# ------------------------------------------------------------------- the whole bookcase


@pytest.fixture
def four_shelves(rig):  # noqa: F811
    """The bookcase with a shelf above both others."""
    with rig.sessions.begin() as db:
        unit = db.get_one(Unit, rig.house.unit)
        for c in list(unit.compartments):
            x0, x1 = SHELVES[c.label].x0, SHELVES[c.label].x1
            c.polygon = [[x0, 360], [x1, 360], [x1, 680], [x0, 680]]
            above = [[x0, 20], [x1, 20], [x1, 340], [x0, 340]]
            db.add(Compartment(unit_id=unit.id, label=c.label.replace("A-1", "A-0"), polygon=above))
    return rig


async def test_a_photo_of_the_whole_bookcase_moves_and_misses_nothing(four_shelves):
    rig = four_shelves  # noqa: F811
    await rig.overview(START)
    await rig.scan(START)
    before = rig.shelf_titles("A-1-1"), rig.shelf_titles("A-1-2")
    misread = START.without("Emma").moved("Dune", "A-1-2", 500).plus(MORT)
    scan, said = await rig.scan(misread, ALL)
    assert said["entries"] == [] and said["compartments"] == []
    assert said["counts"] == {"unchanged": 5}  # one of the two Fiela's, and not Dune
    assert said["note"] == (
        "This shows more than one shelf. Come closer, one shelf at a time, for the rest."
    )
    assert (rig.shelf_titles("A-1-1"), rig.shelf_titles("A-1-2")) == before
    rig.scans.undo(scan)
    assert (rig.shelf_titles("A-1-1"), rig.shelf_titles("A-1-2")) == before


async def test_a_photo_from_close_by_has_the_word(four_shelves):
    rig = four_shelves  # noqa: F811
    await rig.overview(START)
    await rig.scan(START)
    _, said = await rig.scan(START.without("Emma"), ALL, LEFT)
    assert [(e["type"], e["title"]) for e in said["entries"]] == [("not_seen", "Emma")]
    assert said["books"] == 7
    assert said["note"].startswith("One photo shows more than one shelf.")


# ------------------------------------------------------------------------ what is a book


async def test_a_photo_given_to_the_wrong_shelf_waits_for_an_answer(rig):  # noqa: F811
    await rig.overview(START)
    await rig.scan(START)
    before = rig.shelf_titles("A-1-1"), rig.shelf_titles("A-1-2")
    scan = rig.scans.start(rig.house.library, rig.house.user)
    left, wrong = (rig.house.shelves[name] for name in ("A-1-1", "A-1-2"))
    one = LEFT.model_copy(update={"x1": SHELVES["A-1-1"].x1})
    photo = rig.scans.add_photo(scan, START.photo(one), compartment_id=wrong)
    rig.router.shelf, rig.router.regions = START, [one]
    await rig.scans.process_photo(photo)
    with rig.sessions.begin() as db:  # as if nothing in it says where on the bookcase it is
        capture = db.get_one(Capture, photo)
        capture.compartment_id, capture.alignment = wrong, {"method": "compartment_fit"}
    assert rig.scans.request_finish(scan)
    rig.scans.settle(scan)
    assert (rig.shelf_titles("A-1-1"), rig.shelf_titles("A-1-2")) == before
    with rig.sessions() as db:
        assert db.get_one(ScanSession, scan).change_report["entries"] == []
        assert db.get_one(Capture, photo).quality["aside"] == str(left)


async def test_every_book_counts_once(home, tmp_path):
    case = VBook("Two Novels", None, "A-1-1", 298, w=78, h=236)
    ribbon = [
        replace(MORT, x=500, h=110, y=118, look="top"),
        replace(MORT, title=None, x=500, h=112, look="low"),
    ]
    scan = await home.scan_left(tmp_path, [*BOOKS[:3], MORT, EMMA, case])
    assert home.titles(home.left)[3:] == ["Mort", "Emma"]
    assert report(home, scan)["books"] == 5
    await home.scan_left(tmp_path, [*BOOKS[:3], *ribbon])
    assert home.titles(home.left)[3:] == ["Mort"]
    mort, beloved = (home.item(title)["box"] for title in ("Mort", "Beloved"))
    assert mort[3] - mort[1] == pytest.approx(beloved[3] - beloved[1], abs=6)


async def test_a_book_just_outside_a_shelf_stands_on_it(rig):  # noqa: F811
    """The outline of the shelf was drawn a little too small. A book far from any shelf is told."""
    await rig.overview(START)
    with rig.sessions.begin() as db:
        shelf = db.get_one(Compartment, rig.house.shelves["A-1-1"])
        shelf.polygon = [[20, 20], [210, 20], [210, 680], [20, 680]]  # the last one is at 220
    _, said = await rig.scan(START.plus(replace(MORT, x=500), replace(EMMA, x=230)), LEFT)
    assert rig.shelf_titles("A-1-1")[-1] == "Emma"
    assert "Mort" not in rig.titles(said, "new")
    assert said["note"] == "I also saw a book that stands on none of these shelves."


async def test_what_somebody_called_a_book_stays_one(home, desk, tmp_path):
    box = VBook("Wooden box", None, "A-1-1", 300, w=60, h=160, kind="non_book")
    await home.scan_left(tmp_path, [*BOOKS[:3], box])
    thing = next(i for i in home.see()["items"] if i["kind"] == "prop")
    home.op("reopen", item=thing["id"])
    desk.accept(uuid.UUID(thing["id"]), home.user, BookCandidate(**KINDRED))
    for _ in range(2):
        scan = await home.scan_left(tmp_path, [*BOOKS[:3], box])
        assert report(home, scan)["entries"] == []
        assert home.titles(home.left)[-1] == "Kindred"
        assert not [i for i in home.see()["items"] if i["kind"] == "prop"]


async def test_an_ornament_that_was_moved_is_there_once_under_its_own_name(home, tmp_path):
    owl = VBook("Brass owl", None, "A-1-1", 300, w=90, h=160, kind="non_book")
    await home.scan_left(tmp_path, [*BOOKS[:3], owl])
    (old,) = (i for i in home.see()["items"] if i["kind"] == "prop")
    home.op("name_item", item=old["id"], label="Hedwig")
    await home.scan_left(tmp_path, [*BOOKS[:3], replace(owl, x=560)])
    (new,) = (i for i in home.see()["items"] if i["kind"] == "prop")
    assert (new["id"], new["label"]) == (old["id"], "Hedwig")
    assert new["box"] != old["box"]


async def test_a_spine_is_kept_without_the_bars_between_its_lines(home, tmp_path):
    router = FakeRouter()
    worn = VBook(None, "GRAHAM GREENE |  Heinemann", "A-1-1", 300, confidence=0.3)
    await home.scan_left(tmp_path, [*BOOKS[:3], worn], router)
    with home.sessions() as db:
        ours = Placement.library_id == home.library
        assert db.scalar(select(Placement.label).where(ours, Placement.copy_id.is_(None))) == (
            "Graham Greene, Heinemann"
        )
        assert db.scalar(select(Detection.id).limit(1))


# -------------------------------------------------------------------- undo after answers


def scans_of(home: Home, folder) -> ScanService:
    return ScanService(home.sessions, Storage(folder), FakeRouter(), FakeResolver())


def known(home: Home) -> list[tuple[str, str]]:
    seen = home.see()
    return [(c["work"], c["status"]) for c in seen["copies"]]


@pytest.mark.parametrize("missing", [False, True])
async def test_undo_takes_the_answers_along(home, desk, tmp_path, missing):
    if missing:  # it was in the house, and nobody knew where
        home.op("add_book", book=KINDRED, shelf=home.left)
        await home.scan_left(tmp_path, BOOKS[:3])
        assert home.copy("Kindred")["status"] == "missing"
    before = known(home)
    spine = VBook(None, None, "A-1-1", 300, look="leather")
    scan = await home.scan_left(tmp_path, [*BOOKS[:3], spine])
    (item,) = (i for i in home.see()["items"] if "copy" not in i)
    desk.accept(uuid.UUID(item["id"]), home.user, BookCandidate(**KINDRED))
    assert home.titles(home.left)[-1] == "Kindred"
    scans_of(home, tmp_path).undo(scan, home.user)
    assert home.titles(home.left) == [b.title for b in BOOKS[:3]]
    assert known(home) == before
