"""The story of a book, as its page tells it: what happened, where, and by whom."""

from __future__ import annotations

from typing import Any

import pytest

from shelf.services.history import copy_history
from shelf.services.house import NewUnit, add_unit
from tests.services.test_ops import BOOKS, KINDRED, Home

pytestmark = pytest.mark.db


@pytest.fixture
def home(sessions):
    return Home(sessions)


def add_place(home: Home, name: str, rows: list[int]) -> list[str]:
    """Another place for books. Returns its shelves, from the top and from the left."""
    with home.sessions.begin() as db:
        unit, _ = add_unit(db, home.library, NewUnit(name=name, room="Loft", rows=rows))
        return [str(c.id) for c in sorted(unit.compartments, key=lambda c: c.label)]


def story(home: Home, copy: str, **limit: int) -> list[dict[str, Any]]:
    with home.sessions() as db:
        return copy_history(db, home.library, copy, **limit)


def test_the_story_of_a_book_is_told_in_words_people_use(home):
    top, _, right, _ = add_place(home, "Pine bookcase", [1, 2, 1])
    (box,) = add_place(home, "Box", [1])
    guest = home.guest()
    book = home.op("add_book", book=KINDRED, shelf=top)["copy"]
    home.op("move", copy=book, shelf=right)
    home.op("lend", by=guest, copy=book, to="The neighbours")
    home.op("put_back", copy=book, shelf=box)
    home.op("remove", copy=book)
    home.op("restore", copy=book)

    told = [[e[k] for k in ("kind", "unit", "shelf", "by", "note")] for e in story(home, book)]
    on_the_right = ["Pine bookcase", "second shelf from the top, right half"]
    assert told == [
        ["undone", "Box", "", "Tester", "removed by mistake"],  # a box has only one shelf
        ["removed", None, None, "Tester", None],
        ["returned", "Box", "", "Tester", None],
        ["lent", *on_the_right, "Guest", "The neighbours"],
        ["moved", *on_the_right, "Tester", None],
        ["placed", "Pine bookcase", "top shelf", "Tester", None],
    ]
    assert [e["kind"] for e in story(home, book, limit=2)] == ["undone", "removed"]


def test_old_entries_use_the_name_a_bookcase_has_now(home):
    beloved = home.id("Beloved")
    home.op("take_out", copy=beloved)
    home.op("rename_unit", unit=str(home.unit), name="Oak bookcase")
    (entry,) = story(home, beloved)
    assert (entry["unit"], entry["shelf"]) == ("Oak bookcase", "left section")


async def test_what_scans_noticed_is_part_of_the_story(home, tmp_path):
    beloved = home.id("Beloved")
    await home.scan_left(tmp_path, [b for b in BOOKS if b.title != "Beloved"])
    await home.scan_left(tmp_path, BOOKS)
    told = [(e["kind"], e["shelf"], e["by"]) for e in story(home, beloved)]
    assert told == [("found", "left section", "Tester"), ("not_seen", None, "Tester")]


@pytest.mark.parametrize("away", ["take_out", "lend"])
async def test_a_scan_does_not_miss_a_book_that_is_away(home, tmp_path, away):
    """Its place is kept while somebody reads it, so an empty spot there is no news."""
    beloved = home.id("Beloved")
    home.op(away, copy=beloved, **({"to": "The neighbours"} if away == "lend" else {}))
    before = home.copy("Beloved")
    await home.scan_left(tmp_path, [b for b in BOOKS if b.title != "Beloved"])
    assert home.copy("Beloved") == before
    assert len(story(home, beloved)) == 1


async def test_a_photo_of_one_shelf_says_nothing_about_the_next(home, tmp_path):
    """There is no photo of the whole bookcase here, so the person says which shelf it is."""
    await home.scan_left(tmp_path, BOOKS)
    assert home.copy("Stoner")["status"] == "on_shelf"
    assert story(home, home.id("Stoner")) == []


def test_a_book_of_another_library_has_no_story_here(home, sessions):
    others = Home(sessions)
    theirs = others.id("Beloved")
    others.op("lend", copy=theirs, to="The plumber")
    assert story(others, theirs) and not story(home, theirs)
