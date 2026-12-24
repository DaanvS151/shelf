"""What is in a collection, and who wrote it."""

from __future__ import annotations

import pytest
from sqlalchemy import select

from shelf.db.models import CopyStatus, Edition, EditionContent, Library, Work
from shelf.domain.types import BookCandidate
from shelf.services.catalog import identify_copy, save_copy, save_work, work_authors

pytestmark = pytest.mark.db


@pytest.fixture
def library(session):
    library = Library(name="Home")
    session.add(library)
    session.flush()
    return library.id


def book(title, *authors, contents=()):
    return BookCandidate(
        source="manual", title=title, authors=list(authors), contents=list(contents)
    )


def inside(session, copy) -> dict[str, list[str]]:
    works = session.scalars(
        select(Work)
        .join(EditionContent, EditionContent.work_id == Work.id)
        .where(EditionContent.edition_id == copy.edition_id)
        .order_by(EditionContent.position)
    )
    return {w.title: work_authors(session, w.id) for w in works}


def test_everything_in_a_collection_by_one_writer_is_by_that_writer(session, library):
    hardy = save_copy(
        session,
        library,
        book("Three Novels", "Thomas Hardy", contents=["Jude the Obscure", "The Woodlanders"]),
    )
    assert inside(session, hardy) == {
        "Jude the Obscure": ["Thomas Hardy"],
        "The Woodlanders": ["Thomas Hardy"],
    }


def test_a_collection_by_several_writers_does_not_say_who_wrote_what(session, library):
    save_work(session, library, book("Les Misérables", "Victor Hugo"))
    save_work(session, library, book("The Divine Comedy", "Dante Alighieri"))
    classics = save_copy(
        session,
        library,
        book(
            "Condensed Classics",
            "Victor Hugo",
            "Thomas Carlyle",
            contents=["Les Misérables", "The French Revolution", "The Divine Comedy"],
        ),
    )
    assert inside(session, classics) == {
        "Les Misérables": ["Victor Hugo"],
        "The French Revolution": [],
        "The Divine Comedy": ["Dante Alighieri"],
    }


def test_the_same_collection_twice_holds_the_same_works(session, library):
    poems = book("Poems of Two Friends", "A. Ash", "B. Birch", contents=["Dawn", "Dusk"])
    for _ in range(2):
        save_copy(session, library, poems)
    titles = session.scalars(select(Work.title).where(Work.title.in_(["Dawn", "Dusk"]))).all()
    assert sorted(titles) == ["Dawn", "Dusk"]


def test_a_title_two_writers_used_stays_without_a_writer(session, library):
    save_work(session, library, book("The Promise", "Chaim Potok"))
    save_work(session, library, book("The Promise", "Damon Galgut"))
    mixed = save_copy(
        session, library, book("Condensed Books", contents=["The Promise", "Airport"])
    )
    assert inside(session, mixed) == {"The Promise": [], "Airport": []}


def test_the_book_that_gives_a_volume_its_name_is_in_it_as_well(session, library):
    orwell = save_copy(
        session,
        library,
        book(
            "Nineteen Eighty-Four",
            "George Orwell",
            contents=["Nineteen Eighty-Four", "Animal Farm"],
        ),
    )
    assert list(inside(session, orwell)) == ["Nineteen Eighty-Four", "Animal Farm"]
    alone = save_copy(
        session, library, book("Coming Up for Air", "George Orwell", contents=["Coming Up for Air"])
    )
    assert inside(session, alone) == {}


@pytest.mark.parametrize("listed", [True, False])
def test_a_scanned_number_stays_with_the_copy(session, library, listed):
    ours, other = "9781485701156", "9780141439587"
    record = BookCandidate(
        source="openlibrary",
        work_id="OL900010W",
        edition_id="OL900010M",
        title="Salt Marsh",
        authors=["D. Marrable"],
        publisher="Quill",
        publish_year=1999,
        isbn13=[ours if listed else other],
        isbn="978-1-4857-0115-6",
    )
    edition = session.get_one(Edition, save_copy(session, library, record).edition_id)
    assert edition.isbn13 == ours
    # What the record says about another edition isn't about this one.
    expected = ("Quill", 1999) if listed else (None, None)
    assert (edition.publisher, edition.publish_year) == expected
    assert bool(edition.source_ids) == listed


def called(session, copy) -> tuple[str, list[str]]:
    return session.get_one(Work, copy.work_id).title, work_authors(session, copy.work_id)


def test_what_somebody_types_is_what_the_book_is_called(session, library):
    copy = save_copy(session, library, book("The Silver Heronn", "A. B. Quillfether"))
    work = copy.work_id
    identify_copy(
        session, copy, book("the Silver Heron", "A. B. Quillfeather", "C. Quillfeather-Low")
    )
    assert called(session, copy) == (
        "the Silver Heron",
        ["A. B. Quillfeather", "C. Quillfeather-Low"],
    )
    assert copy.work_id == work
    identify_copy(session, copy, book("The Silver Heron"))  # nothing about who wrote it
    assert called(session, copy) == (
        "The Silver Heron",
        ["A. B. Quillfeather", "C. Quillfeather-Low"],
    )


def test_a_book_two_households_have_is_not_renamed_by_one(session, library):
    neighbours = Library(name="Next door")
    session.add(neighbours)
    session.flush()
    known = BookCandidate(
        source="openlibrary", work_id="OL900001W", title="Salt Meadow", authors=["D. Marrable"]
    )
    ours, theirs = (save_copy(session, owner, known) for owner in (library, neighbours.id))
    identify_copy(session, ours, book("SALT MEADOW!", "D. Marrable"))
    assert called(session, theirs) == ("Salt Meadow", ["D. Marrable"])


def test_a_correction_leaves_other_books_as_they_are(session, library):
    """The right title may lead to a book that we have already, or that is only a little alike."""
    king = BookCandidate(
        source="openlibrary",
        work_id="OL900002W",
        title="The Lord of the Rings: The Return of the King",
        authors=["J. R. R. Tolkien"],
    )
    vow = BookCandidate(
        source="openlibrary",
        work_id="OL900003W",
        title="The Quillwort Vow",
        authors=["Hester Vandermolen", "Piet Vandermolen"],
    )
    volume, good = (save_copy(session, library, known) for known in (king, vow))
    before = called(session, volume), called(session, good)
    rings = save_copy(session, library, book("The Hobit", "J. R. R. Tolkien"))
    identify_copy(session, rings, book("The Lord of the Rings", "J. R. R. Tolkien"))
    second = save_copy(session, library, book("Another", "Someone"))
    identify_copy(session, second, book("quillwort vow", "Vandermolen"))
    assert (called(session, volume), called(session, good)) == before
    assert called(session, rings) == ("The Lord of the Rings", ["J. R. R. Tolkien"])
    assert rings.work_id != volume.work_id and second.work_id == good.work_id


def test_a_volume_is_not_the_book_with_all_of_them(session, library):
    volume = book("The Ember Cycle: The Long Night", "Oda Fennimore-Quist")
    first, second = (save_copy(session, library, volume) for _ in range(2))
    assert first.work_id == second.work_id
    identify_copy(session, second, book("The Ember Cycle"))
    assert called(session, first)[0] == "The Ember Cycle: The Long Night"
    assert called(session, second) == ("The Ember Cycle", ["Oda Fennimore-Quist"])
    third = save_copy(
        session, library, book("The Ember Cycle: The Last Day", "Oda Fennimore-Quist")
    )
    assert len({c.work_id for c in (first, second, third)}) == 3


def test_a_book_that_gets_or_loses_its_subtitle_is_the_same_one(session, library):
    """What somebody thought of it goes with the work."""
    copy = save_copy(session, library, book("Fenlight", "Tess Abernathy-Kloot"))
    work = copy.work_id
    undone = save_copy(session, library, book("Fenlight", "Tess Abernathy-Kloot"))
    undone.status = CopyStatus.REMOVED  # it was added by a scan that was undone
    for title in ("Fenlight: A Natural History", "Fenlight"):
        identify_copy(session, copy, book(title, "Tess Abernathy-Kloot"))
        assert (copy.work_id, called(session, copy)[0]) == (work, title)


def test_the_second_book_is_not_the_first_with_a_longer_title(session, library):
    asimov = ["Isaac Asimov"]
    first = BookCandidate(source="openlibrary", title="Foundation", authors=asimov)
    second = BookCandidate(
        source="openlibrary", title="Foundation: Foundation and Empire", authors=asimov
    )
    one = save_work(session, library, first)
    assert save_work(session, library, second) != one


def test_one_part_is_not_another(session, library):
    one = save_copy(session, library, book("The Glass Heron: Volume One", "Ines Okonjo-Rask"))
    other = save_copy(session, library, book("Heron", "Somebody"))
    identify_copy(session, other, book("The Glass Heron: Volume Two", "Ines Okonjo-Rask"))
    assert called(session, one)[0] == "The Glass Heron: Volume One"
    assert called(session, other)[0] == "The Glass Heron: Volume Two"


def test_a_book_that_is_gone_does_not_keep_its_spelling(session, library):
    """A scan that was undone had read it wrong."""
    gone = save_copy(session, library, book("The Quagmire Barow", "Hetty Vanderloo"))
    gone.status = CopyStatus.REMOVED
    copy = save_copy(session, library, book("Quag", "Hetty Vanderloo"))
    identify_copy(session, copy, book("The Quagmire Barrow", "Hetty Vanderloo"))
    assert called(session, copy)[0] == "The Quagmire Barrow"


def test_a_surname_does_not_replace_the_full_name(session, library):
    copy = save_copy(session, library, book("Tarn and Tidde", "Hester Quackelbeen", "Piet Vos"))
    identify_copy(session, copy, book("Tarn and Tide", "Quackelbeen"))
    assert called(session, copy) == ("Tarn and Tide", ["Hester Quackelbeen", "Piet Vos"])


def test_a_subtitle_is_part_of_the_same_book(session, library):
    known = BookCandidate(
        source="openlibrary",
        work_id="OL900004W",
        title="Wrenlore",
        subtitle="A Short History of Small Birds",
        authors=["Tess Abernathy-Kloot"],
    )
    ours = save_copy(session, library, known)
    for title in ("Wrenlore", "Wrenlore: A Short History of Small Birds"):
        again = save_copy(session, library, book(title, "Tess Abernathy-Kloot"))
        assert again.work_id == ours.work_id


def test_a_synopsis_is_kept_without_what_sells_it(session, library):
    told = "Three sisters run a farm in Kent."
    listed = book("The Farm", "Jane Doe").model_copy(
        update={"source": "googlebooks", "description": f"{told} Now a major motion picture!"}
    )
    work = session.get_one(Work, save_work(session, library, listed).id)
    assert (work.description, work.description_source) == (told, "googlebooks-shortened")
