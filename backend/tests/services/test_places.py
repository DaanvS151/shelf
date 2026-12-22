"""Adding and removing bookcases: where the shelves are, and what a description may say."""

import uuid

import pytest
from pydantic import ValidationError

from shelf.services.history import copy_history
from shelf.services.house import NewUnit, add_unit, grid, remove_unit
from shelf.services.scans import ScanError, ScanService
from shelf.storage import Storage
from tests.services.test_ops import BOOKS, Home
from tests.virtual_shelf import FakeResolver, FakeRouter, VBook


@pytest.fixture
def home(sessions):
    return Home(sessions)


def remove(home: Home) -> None:
    with home.sessions.begin() as db:
        remove_unit(db, home.library, home.unit)


def test_the_books_of_a_bookcase_that_goes_stay_in_the_library(home):
    home.op("lend", copy=home.id("Beloved"), to="Anna")
    remove(home)
    seen = home.see()
    assert (seen["units"], seen["rooms"], seen["items"]) == ([], [], [])
    assert len(seen["copies"]) == len(BOOKS)
    assert home.copy("Beloved")["loan"]["to"] == "Anna"
    with home.sessions.begin() as db:
        unit, _ = add_unit(db, home.library, NewUnit(name="New", room="Loft", rows=[1]))
        shelf = str(unit.compartments[0].id)
    home.op("put_back", copy=home.id("Beloved"), shelf=shelf)
    home.op("move", copy=home.id("Stoner"), shelf=shelf)
    assert sorted(home.titles(shelf)) == ["Beloved", "Stoner"]


async def test_a_book_does_not_go_back_to_a_bookcase_that_is_gone(home, tmp_path):
    """A scan saw it here, it came from there, and there was removed since."""
    with home.sessions.begin() as db:
        unit, _ = add_unit(db, home.library, NewUnit(name="Old", room="Loft", rows=[1]))
        old, shelf = unit.id, str(unit.compartments[0].id)
    await home.scan_left(tmp_path, BOOKS[:3])
    home.op("move", copy=home.id("Beloved"), shelf=shelf)
    scan = await home.scan_left(tmp_path, BOOKS[:3])
    assert home.item("Beloved")["shelf"] == home.left
    with home.sessions.begin() as db:
        remove_unit(db, home.library, old)
    ScanService(home.sessions, Storage(tmp_path), FakeRouter(), FakeResolver()).undo(scan)
    assert home.copy("Beloved") and home.item("Beloved") is None


async def test_an_empty_bookcase_goes_and_the_story_of_its_books_stays(home, tmp_path):
    ornament = VBook("Brass owl", None, "A-1-1", 500, kind="non_book")
    await home.scan_left(tmp_path, [*BOOKS[:3], ornament])
    with home.sessions.begin() as db:
        new = NewUnit(name="New bookcase", room="Loft", rows=[1])
        unit, _ = add_unit(db, home.library, new)
        shelf = str(unit.compartments[0].id)
    for b in BOOKS:
        home.op("move", copy=home.id(b.title), shelf=shelf)
    home.op("move", copy=home.id("Stoner"), shelf=home.right)
    home.op("move", copy=home.id("Stoner"), shelf=shelf)
    remove(home)
    seen = home.see()
    assert [u["name"] for u in seen["units"]] == ["New bookcase"]
    assert [r["name"] for r in seen["rooms"]] == ["Loft"]
    assert {i["shelf"] for i in seen["items"]} == {shelf}
    with home.sessions() as db:
        now, back, _ = copy_history(db, home.library, uuid.UUID(home.id("Stoner")))
    assert (now["unit"], back["unit"], back["shelf"]) == (
        "New bookcase",
        "Test bookcase",
        "right section",
    )


async def test_a_scan_of_a_bookcase_that_is_gone_can_not_be_undone(home, tmp_path):
    scan = await home.scan_left(tmp_path, BOOKS[:3])
    for b in BOOKS:
        home.op("remove", copy=home.id(b.title))
    remove(home)
    scans = ScanService(home.sessions, Storage(tmp_path), FakeRouter(), FakeResolver())
    with pytest.raises(ScanError, match="removed since"):
        scans.undo(scan)


def heights(compartments):
    return [round(c.polygon[2][1] - c.polygon[0][1]) for c in compartments]


def test_equal_shelves_fill_the_height():
    shelves = grid("C", [1, 2, 1], 800, 1000)
    assert [c.label for c in shelves] == ["C-1", "C-2-1", "C-2-2", "C-3"]
    assert len(set(heights(shelves))) == 1
    assert shelves[0].polygon[0] == [18, 18]
    assert shelves[-1].polygon[2] == [782, 982]
    # Boards of 18 mm lie between them.
    assert shelves[1].polygon[0][1] - shelves[0].polygon[2][1] == pytest.approx(18)
    assert shelves[2].polygon[0][0] - shelves[1].polygon[1][0] == pytest.approx(18)


def test_shelves_follow_the_boards_in_the_photo():
    shelves = grid("C", [1, 1, 1], 800, 1000, [0.5, 0.8])
    top, middle, bottom = heights(shelves)
    assert top == pytest.approx(473, abs=1) and middle > bottom
    assert sum(heights(shelves)) == pytest.approx(1000 - 4 * 18, abs=2)


@pytest.mark.parametrize(
    "boards", [[0.5], [0.8, 0.5], [0.5, 0.5], [0.5, 1.0], [0.3, 0.6, 0.9], [0.001, 0.5]]
)
def test_boards_that_make_no_sense_are_refused(boards):
    with pytest.raises(ValidationError):
        NewUnit(name="Pine", room="Loft", rows=[1, 1, 1], boards=boards)


@pytest.mark.parametrize("rows", [[], [0], [13], [1] * 21])
def test_shelves_that_make_no_sense_are_refused(rows):
    with pytest.raises(ValidationError):
        NewUnit(name="Pine", room="Loft", rows=rows)


def test_a_place_and_its_room_have_a_name():
    with pytest.raises(ValidationError):
        NewUnit(name="Pine", room="  ", rows=[1])
    assert NewUnit(name=" Pine ", room="Loft ", rows=[1]).room == "Loft"
