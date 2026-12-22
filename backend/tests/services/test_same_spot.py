"""A book that is read a little differently, in the spot where a book of ours stood."""

from dataclasses import replace

import pytest

from shelf.db.models import CopyStatus, EventKind, LocationEvent, Placement, ReviewItem
from shelf.domain.types import BookCandidate
from tests.services.test_scans import START, Rig
from tests.virtual_shelf import VirtualShelf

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
