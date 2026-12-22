"""What is in a collection, and who wrote it."""

from __future__ import annotations

import pytest
from sqlalchemy import select

from shelf.db.models import EditionContent, Library, Work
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
