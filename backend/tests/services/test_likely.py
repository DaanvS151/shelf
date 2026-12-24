"""Spines seen from afar with a likely title: who may be asked about what."""

import pytest
from sqlalchemy import select

from shelf.db.models import Detection, Placement, ReviewItem
from shelf.domain.types import BookCandidate
from shelf.services.likely import ask_about_likely, why
from tests.services.test_detective import BLURRED, rig  # noqa: F401

pytestmark = pytest.mark.db

TRIOMF = {"source": "openlibrary", "title": "Triomf", "authors": ["Marlene van Niekerk"]}


async def ask(rig, reading, sure=0.6, **idea):  # noqa: F811
    """The third spine on the shelf may be this book. What is asked, twice in a row."""
    await rig.overview(BLURRED, read=True)
    with rig.sessions() as db:
        shelf = rig.house.shelves["A-1-1"]
        spine = db.scalars(
            select(Placement)
            .where(Placement.compartment_id == shelf, Placement.copy_id.is_(None))
            .order_by(Placement.reading_order)
        ).first()
        spine.confidence = sure
        detection = db.get_one(Detection, spine.detection_id)
        detection.readings = [{"visible_text": "", **reading}]
        detection.decision = {"candidate": TRIOMF | idea}
        db.commit()
        titles = ask_about_likely(db, rig.house.library)
        assert ask_about_likely(db, rig.house.library) == []
        db.commit()
        mine = select(ReviewItem).where(ReviewItem.detection_id == detection.id)
        return titles, db.scalars(mine).all()


async def test_a_likely_title_is_a_question_once(rig):  # noqa: F811
    read = {"visible_text": "TRI?MF niekerk", "authors": ["Marlene van Niekerk"]}
    titles, asked = await ask(rig, read, title="Triomf (Johannesburg, Book 2)", publish_year=1900)
    assert titles == ["Triomf"]
    (question,) = (item.question for item in asked)
    book = BookCandidate.model_validate(question["candidate"])
    assert [(s.name, str(s.position)) for s in book.series] == [("Johannesburg", "2")]
    assert book.publish_year is None
    assert question["rationale"] == "The photo is blurred. All I can make out is “Niekerk”."


@pytest.mark.parametrize(
    ("reading", "idea"),
    [
        ({"authors": []}, {}),  # no writer on the spine: the title alone may be of anybody
        ({"authors": ["Etienne Leroux"]}, {}),
        ({"authors": ["Marlene van Niekerk"]}, {"title": "Marlene van Niekerk"}),
        ({"authors": ["Marlene van Niekerk"]}, {"source": "model"}),  # not found in a catalogue
        ({"authors": ["Marlene van Niekerk"]}, {"sure": 0.2}),
        # Dune stands here with its name.
        ({"authors": ["Frank Herbert"]}, {"title": "Dune", "authors": ["Frank Herbert"]}),
    ],
)
async def test_what_is_too_thin_or_known_is_not_asked(rig, reading, idea):  # noqa: F811
    assert await ask(rig, reading, **idea) == ([], [])


def test_what_the_photo_shows_is_told_once():
    book = BookCandidate(source="openlibrary", title="Collins Dictionary", authors=["Collins"])
    told = why({"visible_text": "COLLINS DICT"}, book)
    assert told == "The photo is blurred. All I can make out is “Collins”."
