"""A book that is read a little differently, in the spot where a book of ours stood."""

import uuid
from collections import Counter
from dataclasses import replace

import pytest

from shelf.db.models import (
    CopyStatus,
    EventKind,
    LocationEvent,
    Placement,
    ReviewItem,
    ScanSession,
)
from shelf.domain.types import BookCandidate
from tests.services.test_scans import START, Rig
from tests.virtual_shelf import VBook, VirtualShelf, adds_up

pytestmark = pytest.mark.db


@pytest.fixture
def rig(database_url, tmp_path):
    rig = Rig(database_url, tmp_path)
    yield rig
    rig.engine.dispose()


def read_as(title: str, author: str | None, *, same_look: bool = True) -> VirtualShelf:
    """The shelf as it was, but The Hobbit is taken for something else."""
    look = "The HobbitJ. R. R. Tolkien" if same_look else None
    return VirtualShelf(
        [
            replace(b, title=title, author=author, look=look) if b.title == "The Hobbit" else b
            for b in START.books
        ]
    )


def changes(report) -> dict[str, int]:
    return {kind: n for kind, n in report["counts"].items() if n and kind != "unchanged"}


@pytest.mark.parametrize(
    ("title", "author"),
    [
        ("The Hobbits", "Alan Lee"),  # the name of the artist
        ("Hobbit or There and Back", "J. R. R. Tolkien"),
        ("The Hobit", "Tolkein"),
    ],
)
async def test_a_slightly_different_reading_is_the_same_book(rig, title, author):
    await rig.overview(START)
    await rig.scan(START)
    _, report = await rig.scan(read_as(title, author))
    assert changes(report) == {}
    assert "The Hobbit" in rig.shelf_titles("A-1-1")
    assert rig.status_of("The Hobbit") == [CopyStatus.ON_SHELF]


async def test_another_title_on_a_spine_that_looks_the_same_is_one_question(rig):
    await rig.overview(START)
    await rig.scan(START)
    _, report = await rig.scan(read_as("Farmer Giles of Ham", "J. R. R. Tolkien"))
    assert changes(report) == {"to_review": 1}
    (entry,) = [e for e in report["entries"] if e["type"] == "to_review"]
    with rig.sessions() as db:
        item = db.get_one(Placement, entry["placement"])
        review = db.get_one(ReviewItem, entry["review"])
    ours = next(c for c in review.question["shortlist"] if c["title"] == "The Hobbit")
    assert "The Hobbit" in review.question["rationale"]
    rig.reviews.accept(item.id, rig.house.user, BookCandidate.model_validate(ours))
    assert rig.status_of("The Hobbit") == [CopyStatus.ON_SHELF]
    assert rig.status_of("Farmer Giles of Ham") == []


async def test_another_book_in_its_place_is_another_book(rig):
    await rig.overview(START)
    await rig.scan(START)
    _, report = await rig.scan(read_as("Piranesi", "Susanna Clarke", same_look=False))
    assert changes(report) == {"new": 1, "not_seen": 1}
    with rig.sessions() as db:
        kinds = [e.kind for e in db.query(LocationEvent).filter_by(library_id=rig.house.library)]
    assert kinds.count(EventKind.NOT_SEEN) == 1


async def test_a_doubt_that_was_another_book_says_that_ours_is_gone(rig):
    await rig.overview(START)
    await rig.scan(START)
    scan, report = await rig.scan(read_as("Farmer Giles of Ham", "J. R. R. Tolkien"))
    (entry,) = [e for e in report["entries"] if e["type"] == "to_review"]

    def told() -> dict[str, list[str]]:
        with rig.sessions() as db:
            report = db.get_one(ScanSession, scan).change_report
        assert changes(report) == dict(Counter(e["type"] for e in report["entries"]))
        return {kind: rig.titles(report, kind) for kind in changes(report)}

    item = uuid.UUID(entry["placement"])
    rig.reviews.skip(item, rig.house.user)
    assert told()["not_seen"] == ["The Hobbit"]
    book = BookCandidate(source="manual", title="Farmer Giles of Ham")
    rig.reviews.accept(item, rig.house.user, book)
    assert told() == {"new": ["Farmer Giles of Ham"], "not_seen": ["The Hobbit"]}


async def test_a_doubt_that_was_our_book_after_all_leaves_nothing_missing(rig):
    await rig.overview(START)
    await rig.scan(START)
    scan, report = await rig.scan(read_as("Farmer Giles of Ham", "J. R. R. Tolkien"))
    (entry,) = [e for e in report["entries"] if e["type"] == "to_review"]
    item = uuid.UUID(entry["placement"])
    with rig.sessions() as db:
        review = db.get_one(ReviewItem, entry["review"])
    ours = next(c for c in review.question["shortlist"] if c["title"] == "The Hobbit")
    rig.reviews.skip(item, rig.house.user)
    rig.reviews.accept(item, rig.house.user, BookCandidate.model_validate(ours))
    with rig.sessions() as db:
        report = adds_up(db.get_one(ScanSession, scan).change_report)
    assert changes(report) == {"moved_within": 1}  # it was there already, so it isn't new


# ------------------------------------------------------------- a series in one livery


def livery(first: str | None, *, neighbour: VBook | None = None, w: float = 30) -> VirtualShelf:
    """Dune, readable or not, with an unreadable volume of the same series next to it."""
    return VirtualShelf(
        [
            VBook(first, "Frank Herbert" if first else None, "A-1-1", 20, w=w, look="livery"),
            neighbour or VBook(None, None, "A-1-1", 24 + w, w=w, look="livery"),
            VBook("Emma", "Jane Austen", "A-1-1", 200),
        ]
    )


@pytest.mark.parametrize("title", ["Dune", None], ids=["still readable", "not readable now"])
async def test_an_unread_neighbour_that_looks_the_same_is_no_second_copy(rig, title):
    await rig.overview(livery("Dune"))
    await rig.scan(livery("Dune"))
    _, report = await rig.scan(livery(title))
    assert report["counts"] == {"needs_photo": 1, "unchanged": 2}
    assert [t for t in rig.shelf_titles("A-1-1") if t in ("Dune", "Emma")] == ["Dune", "Emma"]
    assert rig.shelf_titles("A-1-1")[0] == "Dune"  # the nearest of the two
    assert rig.status_of("Dune") == [CopyStatus.ON_SHELF]


async def test_two_unread_spines_where_two_books_stood(rig):
    """One of them now looks like its neighbour. That is no reason for the scan to fail."""
    other = VBook("Middlemarch", "George Eliot", "A-1-1", 48, w=24, look="jacket")
    first = livery("Dune", neighbour=other, w=24)
    await rig.overview(first)
    await rig.scan(first)
    # Which of the two came first was a matter of chance.
    for _ in range(5):
        scan, report = await rig.scan(livery(None, w=24))
        assert "new" not in report["counts"]
        assert rig.status_of("Dune") == [CopyStatus.ON_SHELF]
        rig.scans.undo(scan)
