"""Small decisions about details: years, one-volume series, doubles, names, colours."""

import pytest

from shelf.ai.schemas import SpineReading
from shelf.domain.colour import colour_name
from shelf.domain.types import BookCandidate, Box
from shelf.metadata.matching import tidy_author
from shelf.metadata.text import (
    about_in,
    bio_in,
    is_about_the_book,
    language_of,
    plain_text,
)
from shelf.pipeline.compartment import Seen, merge_overlapping
from shelf.pipeline.identify import Identifier, LibraryIndex, Outcome, Spot, decide
from shelf.services.enrich import first_year
from shelf.services.snapshot import series_volumes


@pytest.mark.parametrize(
    ("catalogued", "wikidata", "life", "year"),
    [
        (1656, None, ("1825", "1900"), None),  # Lorna Doone, before its author was born
        (1656, 1869, ("1825", "1900"), 1869),
        (1997, None, ("1564", "1616"), None),  # a reprint of Shakespeare
        (1977, None, ("1892", "1973"), 1977),  # The Silmarillion came out after Tolkien died
        (1800, None, (None, None), None),
        (2008, None, (None, None), 2008),
        (None, None, (None, None), None),
    ],
)
def test_year_of_first_appearance(catalogued, wikidata, life, year):
    assert first_year(catalogued, wikidata, [life]) == year


class Entry:
    def __init__(self, work_id, number):
        self.work_id, self.position_sort, self.position_text = work_id, number, str(number)


def members(*titles):
    return [{"title": t, "number": float(n), "position": str(n)} for n, t in enumerate(titles, 1)]


def test_one_volume_edition_holds_the_whole_series():
    rings = members("The Fellowship of the Ring", "The Two Towers", "The Return of the King")
    volumes = series_volumes(
        rings, [Entry("w1", 1.0)], {"w1": "The Lord of the Rings"}, "The Lord of the Rings"
    )
    assert [v["title"] for v in volumes] == [m["title"] for m in rings]
    assert {v["inside"] for v in volumes} == {"w1"}
    assert not any("work" in v for v in volumes)


def test_first_volume_named_like_its_series_is_one_volume():
    dune = members("Dune", "Dune Messiah", "Children of Dune")
    volumes = series_volumes(dune, [Entry("w1", 1.0)], {"w1": "Dune"}, "Dune")
    assert [v.get("work") for v in volumes] == ["w1", None, None]
    assert not any("inside" in v for v in volumes)


def test_volumes_named_after_their_series_keep_their_own_place():
    wars = members("Star Wars: Heir to the Empire", "Star Wars: Dark Force Rising")
    ours = {"w2": "Star Wars: Dark Force Rising"}
    volumes = series_volumes(wars, [Entry("w2", 2.0)], ours, "Star Wars")
    assert [v.get("work") for v in volumes] == [None, "w2"]


def seen(id, title, box, confidence=0.9):
    return Seen(
        id=id,
        capture_id="p",
        title=title,
        box=Box(x0=box[0], y0=box[1], x1=box[2], y1=box[3]),
        confidence=confidence,
    )


def test_back_and_spine_of_one_book_are_one_book():
    items = [
        seen("back", "Going Postal", (698, 794, 774, 951), 0.8),
        seen("spine", "Going Postal", (720, 758, 795, 954)),
    ]
    merged = merge_overlapping(items)
    assert [m.id for m in merged] == ["spine"]
    assert merged[0].merged_from == ["back"]


def test_two_copies_in_a_stack_stay_two():
    items = [
        seen("a", "Die Uile en die rampokkers", (444, 916, 633, 931)),
        seen("b", "Die Uile en die rampokkers", (446, 929, 633, 955)),
    ]
    assert len(merge_overlapping(items)) == 2


def reading(**fields):
    return SpineReading(**{"confidence": 0.9, "item_kind": "book", **fields})


def test_a_name_the_book_does_not_know_needs_a_check():
    paolini = BookCandidate(
        source="openlibrary", title="Inheritance", authors=["Christopher Paolini"], score=1.0
    )
    named = reading(title="Inheritance", visible_text="INHERITANCE | SHARON MOALEM MD PhD")
    assert decide(named, [paolini]).outcome == Outcome.REVIEW
    bare = reading(title="Inheritance", visible_text="INHERITANCE")
    assert decide(bare, [paolini]).outcome == Outcome.IDENTIFIED


async def test_isbn_that_contradicts_the_title_does_not_win():
    othello = BookCandidate(
        source="openlibrary",
        title="Othello",
        authors=["William Shakespeare"],
        isbn10=["0486290972"],
        score=1.0,
    )
    comedy = othello.model_copy(update={"title": "Much Ado About Nothing", "isbn10": []})
    much_ado = reading(
        title="Much Ado About Nothing",
        authors=["Shakespeare"],
        visible_text="SHAKESPEARE | MUCH ADO ABOUT NOTHING | DOVER 0-486-29097-2",
    )
    asked = []

    class Books:
        async def resolve(self, query, *, limit=None):
            asked.append(query.isbn13)
            return [othello] if query.isbn13 else [comedy]

    decision = await Identifier(LibraryIndex([]), Books()).identify(Spot("s", much_ado))
    assert decision.candidate.title == "Much Ado About Nothing"
    assert asked == ["9780486290973", None]


def test_shouted_surnames():
    assert tidy_author("Cor DIRKS") == "Cor Dirks"
    assert tidy_author("P. D. JAMES") == "P. D. James"
    assert tidy_author("J.R.R. Tolkien") == "J.R.R. Tolkien"


@pytest.mark.parametrize(
    ("colour", "name"),
    [
        ("#c8102e", "red"),
        ("#7a2e2b", "dark red"),
        ("#1d3f8a", "dark blue"),
        ("#191214", "black"),
        ("#ffffff", "white"),
        ("#eed7c6", "cream"),
        ("#6c7376", "grey"),
        ("#f2c300", "yellow"),
        ("#2e7d32", "green"),
        ("#8e6e56", "brown"),
    ],
)
def test_colours_have_names(colour, name):
    assert colour_name(colour) == name


@pytest.mark.parametrize(
    ("raw", "shown"),
    [
        (
            "Bilbo goes on a journey with thirteen dwarves. He surprises even himself by his re",
            "Bilbo goes on a journey with thirteen dwarves.",
        ),
        ("David person", None),
        ("It lands on all the", None),
        (
            "Four girls, one summer. Come grow with them",
            "Four girls, one summer. Come grow with them",
        ),
        (
            "\u201cA book that can change a life.\u201d",
            "\u201cA book that can change a life.\u201d",
        ),
        (
            "**Bold** words about a [man](http://x.y) and his dog.\n\n----\nAlso in: x",
            "Bold words about a man and his dog.",
        ),
        (
            "A golden era comes to an end.Taking us there.",
            "A golden era comes to an end. Taking us there.",
        ),
        ("Try me...Test me...Taste me.", "Try me... Test me... Taste me."),
        (
            "By J.R.R. Tolkien, of the U.S.A. and Ph.D fame.",
            "By J.R.R. Tolkien, of the U.S.A. and Ph.D fame.",
        ),
        (
            "Her gift is a source of tension, and she is resourceful.\n\n([source][1])",
            "Her gift is a source of tension, and she is resourceful.",
        ),
        ("He keeps his family alive.From the Hardcover edition.", "He keeps his family alive."),
        (
            "It won the Nebula Award\\[3\\] and the Hugo[4].",
            "It won the Nebula Award and the Hugo.",
        ),
        (
            "A comet cuts across the sky.\n\nThe Wheel\n#1 The Eye\n#2 The Hunt",
            "A comet cuts across the sky.",
        ),
    ],
)
def test_descriptions_read_as_sentences(raw, shown):
    assert plain_text(raw) == shown


ENGLISH = "The boy who was found in the forest is claimed by a woman who says that he is her son."
SPANISH = (
    "Un hombre que huye de los guardias llega a Bombay con una mujer que lo espera para salvarlo."
)
AFRIKAANS = (
    "Die kind wat in die bos gevind is, het nie geweet dat sy ma hom vir jare gesoek het nie."
)


def test_a_description_is_one_the_people_here_can_read():
    """Open Library had the Spanish one for three of their English books."""
    assert [language_of(t) for t in (ENGLISH, SPANISH, AFRIKAANS)] == ["en", "es", "af"]
    assert language_of("Dune. Arrakis. A novel.") is None
    assert about_in(SPANISH, ["en"]) is None
    assert about_in(SPANISH, ["es"]) == SPANISH
    assert about_in(AFRIKAANS, ["af"]) == AFRIKAANS
    assert about_in(ENGLISH, ["af"]) == ENGLISH


@pytest.mark.parametrize(
    "text",
    [
        "This eBook contains all the stories, with a table of contents.",
        "A boy finds a dragon's egg. Paperback, £7.99.",
        "A boy finds a dragon's egg. Also contained in the Inheritance Omnibus.",
        "The orphans are sent to a school. \u5976 It is a bad one.",
    ],
)
def test_an_advertisement_is_not_about_the_book(text):
    assert not is_about_the_book(text)


def test_money_and_accents_in_a_story_are_fine():
    assert is_about_the_book("Zoë inherits $25,000 and a house in Višegrad.")
    assert is_about_the_book("Вторая мировая война")  # a Russian book, for people who read that


@pytest.mark.parametrize(
    ("raw", "shown"),
    [
        ("http://viaf.org/viaf/57675618\n\nhttps://en.wikipedia.org/wiki/Henry_Gray", None),
        ("The date was ignored for matching purposes, so this is a mishmash of works.", None),
        ("Un novelista que vive en la ciudad con su familia y que escribe para los niños.", None),
        (
            "He wrote plays, poems and historical novels.1",
            "He wrote plays, poems and historical novels.",
        ),
        (
            "She lives in Dublin and wrote her first novel in 2004.",
            "She lives in Dublin and wrote her first novel in 2004.",
        ),
        (
            '"William "Bill" Bryson is an author of books on travel." - Wikipedia',
            'William "Bill" Bryson is an author of books on travel.',
        ),
        (
            "He is a statistician who writes about elections. *--Wikipedia*",
            "He is a statistician who writes about elections.",
        ),
        (
            'Woolf called her "the most perfect artist among women.',
            'Woolf called her "the most perfect artist among women."',
        ),
    ],
)
def test_only_what_is_told_about_an_author_is_shown(raw, shown):
    assert bio_in(raw, {"en", "af"}) == shown
