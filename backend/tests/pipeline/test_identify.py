"""From what is readable on a spine to a book, also when that is only an author or a number."""

import json

import numpy as np
import pytest
from pydantic_ai import BinaryContent, ModelHTTPError, ModelResponse, ToolCallPart
from pydantic_ai.models.function import FunctionModel

from shelf.ai.schemas import SpineReading
from shelf.domain.types import BookCandidate, Box, ItemKind
from shelf.metadata import MetadataResolver
from shelf.metadata.text import fold
from shelf.pipeline.identify import Decision, Identifier, LibraryBook, LibraryIndex, Outcome, Spot

DUNE_ISBN, EMMA_ISBN = "9780441013593", "9780141439587"
GREEN, WHITE = "#205030", "#f0f0f0"


def known(title: str, author: str, editions: int = 50, isbn: str | None = None) -> BookCandidate:
    return BookCandidate(
        source="openlibrary",
        source_id=f"{title} {author}",
        title=title,
        authors=[author],
        popularity=editions,
        isbn13=[isbn] if isbn else [],
    )


class OpenDatabase:
    """The book databases on the web, and what they were asked."""

    name = "openlibrary"
    books = (
        known("Dune", "Frank Herbert", 300, DUNE_ISBN),
        known("Emma", "Jane Austen", 900, EMMA_ISBN),
        known("Emma", "Alexander McCall Smith", 20),
        known("Dust", "Hugh Howey", 30),
        known("Dust", "Patricia Cornwell", 25),
        known("Inheritance", "Christopher Paolini", 60),
    )

    def __init__(self) -> None:
        self.asked: list[str | None] = []

    async def search(self, query) -> list[BookCandidate]:
        self.asked.append(query.title)
        return [b for b in self.books if fold(b.title) == fold(query.title or "")]

    async def by_isbn(self, isbn: str) -> list[BookCandidate]:
        self.asked.append(isbn)
        return [b for b in self.books if isbn in b.isbn13]


def stood(copy: str, title: str, x: float, **more) -> LibraryBook:
    """A green book of ours, 40 mm wide, and where it was the last time somebody looked."""
    place = {"compartment_id": "A", "box": Box(x0=x, y0=0, x1=x + 40, y1=220)}
    return LibraryBook(copy, f"work-{copy}", None, title, colour=GREEN, **place, **more)


OURS = [
    stood("greene", "Collected works: Graham Greene", 100, authors=["Graham Greene"]),
    stood("emma", "Emma", 300, authors=["Jane Austen"]),
    stood("wb12", "The World Book Encyclopedia", 500, volume="12"),
    stood("wb13", "The World Book Encyclopedia", 540, volume="13"),
]


def spine(
    text: str, confidence: float = 0.9, *, at: float | None = None, colour: str = GREEN, **read
) -> Spot:
    """What the reader made of one spine; ``at`` is where it stands on shelf A, in mm."""
    reading = SpineReading(
        item_kind=read.pop("kind", ItemKind.BOOK), visible_text=text, confidence=confidence, **read
    )
    if at is None:
        return Spot("s", reading)
    box = Box(x0=at, y0=0, x1=at + 40, y1=220)
    return Spot("s", reading, compartment_id="A", box=box, colour=colour)


@pytest.fixture
def web():
    return OpenDatabase()


@pytest.fixture
def identify(web):
    async def run(spot: Spot, checker: FunctionModel | None = None) -> Decision:
        resolver = MetadataResolver([web])
        return await Identifier(LibraryIndex(OURS), resolver, checker).identify(spot)

    return run


# ------------------------------------------------------------------------ hardly anything to read


@pytest.mark.parametrize(
    ("printed", "proposal"),
    [
        ({"authors": ["Dean Koontz"]}, "Collected works: Dean Koontz"),
        (
            {"authors": ["Dean Koontz"], "set_name": "Heinemann Octopus"},
            "Heinemann Octopus: Dean Koontz",
        ),
    ],
    ids=["author", "author and set"],
)
async def test_only_an_author_is_a_question_for_a_person(identify, web, printed, proposal):
    decision = await identify(spine("DEAN KOONTZ", **printed))
    assert decision.outcome == Outcome.REVIEW
    assert (decision.candidate.title, decision.candidate.authors) == (proposal, ["Dean Koontz"])
    assert decision.needs_check
    assert web.asked == []  # he wrote a hundred books, any of them would be a guess


@pytest.mark.parametrize(
    ("printed", "text", "at", "copy"),
    [
        ({"authors": ["Graham Greene"]}, "GRAHAM GREENE", 103, "greene"),
        ({"volume": "12"}, "12", 498, "wb12"),
        ({}, "", 502, "wb12"),
    ],
    ids=["author", "number", "nothing"],
)
async def test_what_stands_where_it_stood_is_the_same_book(identify, printed, text, at, copy):
    decision = await identify(spine(text, at=at, **printed))
    assert (decision.outcome, decision.copy_id) == (Outcome.OWNED, copy)


@pytest.mark.parametrize(
    "elsewhere", [{"at": 200}, {"at": 103, "colour": WHITE}], ids=["place", "colour"]
)
async def test_another_place_or_another_colour_is_no_proof(identify, elsewhere):
    greene = spine("GRAHAM GREENE", authors=["Graham Greene"], **elsewhere)
    assert (await identify(greene)).outcome == Outcome.REVIEW


async def test_only_a_number_needs_a_closer_photo_and_nothing_is_made_up(identify, web):
    decision = await identify(spine("4", volume="4"))
    assert (decision.outcome, decision.candidate) == (Outcome.UNREADABLE, None)
    assert web.asked == []


async def test_a_number_on_the_spine_is_stronger_than_the_place(identify):
    # Volume 12 is lent out and 13 moved up into its place.
    decision = await identify(spine("13", volume="13", at=500))
    assert decision.copy_id != "wb12"


@pytest.mark.parametrize("number", [None, "4"])
async def test_a_set_name_is_worth_a_check_and_not_another_photo(identify, number):
    text = f"GROLIER CLASSICS {number or ''}"
    decision = await identify(spine(text, set_name="Grolier Classics", volume=number))
    assert decision.outcome == Outcome.REVIEW
    assert decision.candidate.set_name == "Grolier Classics"


async def test_an_ornament_is_not_a_book_and_nobody_is_asked(identify, web):
    decision = await identify(spine("", kind=ItemKind.NON_BOOK))
    assert (decision.outcome, web.asked) == (Outcome.NOT_A_BOOK, [])


# ------------------------------------------------------------------------ our own books


async def test_a_book_of_ours_is_known_without_the_internet(identify, web):
    decision = await identify(spine("AUSTEN | EMMA", title="Emma", authors=["Austen"]))
    assert (decision.outcome, decision.work_id) == (Outcome.OWNED, "work-emma")
    assert web.asked == []


async def test_a_namesake_by_another_writer_is_not_our_book(identify):
    spot = spine("EMMA | McCALL SMITH", title="Emma", authors=["Alexander McCall Smith"])
    decision = await identify(spot)
    assert decision.outcome == Outcome.IDENTIFIED
    assert decision.candidate.authors == ["Alexander McCall Smith"]


@pytest.mark.parametrize(
    ("ours", "read", "is_it"),
    [
        ("Dune", "Dune: Dune Messiah", False),
        ("Dune: Dune Messiah", "Dune", False),
        ("Dune Messiah", "Dune: Dune Messiah", True),
        ("Dune", "Dune: A Dune Novel", True),
        ("Dune", "Dune (Dune, 1)", True),
        ("The Hobbit", "The Hobbit: The Hobbit, or There and Back Again", True),
    ],
)
def test_a_volume_with_the_name_of_the_first_one_on_it_is_not_the_first(ours, read, is_it):
    library = LibraryIndex([stood("a", ours, 100, authors=["Frank Herbert"])])
    assert bool(library.match(read, ["Frank Herbert"])) is is_it


async def test_the_volumes_of_a_set_are_told_apart_by_their_number(identify):
    def volume(number: str) -> Spot:
        title = "World Book Encyclopedia"
        return spine(f"WORLD BOOK {number}", title=title, volume=number)

    assert (await identify(volume("13"))).work_id == "work-wb13"
    unknown = await identify(volume("14"))
    assert unknown.outcome == Outcome.REVIEW
    assert (unknown.work_id, unknown.candidate.volume) == (None, "14")


# ------------------------------------------------------------------------ the open databases


async def test_only_a_title_is_enough_when_no_other_book_could_be_meant(identify):
    dune = await identify(spine("DUNE", title="Dune"))
    assert (dune.outcome, dune.candidate.authors) == (Outcome.IDENTIFIED, ["Frank Herbert"])


async def test_only_a_title_that_two_known_writers_used_is_a_question(identify):
    dust = await identify(spine("DUST", title="Dust"))
    assert dust.outcome == Outcome.REVIEW
    assert {b.authors[0] for b in dust.shortlist} == {"Hugh Howey", "Patricia Cornwell"}


async def test_a_name_that_does_not_fit_the_book_stops_it(identify):
    # The reader took the title for the whole spine; the name on it is not the novelist's.
    decision = await identify(spine("INHERITANCE | SHARON MOALEM MD", title="Inheritance"))
    assert decision.outcome != Outcome.IDENTIFIED


async def test_an_isbn_on_the_spine_is_enough(identify):
    decision = await identify(spine(f"ISBN {DUNE_ISBN}"))
    assert (decision.outcome, decision.decided_by) == (Outcome.IDENTIFIED, "isbn")
    assert decision.candidate.title == "Dune"


async def test_a_misread_isbn_does_not_make_it_another_book(identify):
    text = f"FRANK HERBERT | DUNE | {EMMA_ISBN}"
    decision = await identify(spine(text, title="Dune", authors=["Frank Herbert"], isbn=EMMA_ISBN))
    assert (decision.outcome, decision.candidate.title) == (Outcome.IDENTIFIED, "Dune")
    assert decision.candidate.source == "openlibrary"  # found by its title instead


async def test_a_clear_spine_that_no_database_knows_stands_as_it_was_read(identify):
    text = "DALENE MATTHEE | FIELA SE KIND"
    spot = spine(text, title="Fiela se Kind", authors=["Dalene Matthee"], language="af")
    decision = await identify(spot)
    assert decision.outcome == Outcome.IDENTIFIED
    assert (decision.candidate.title, decision.candidate.source) == ("Fiela se Kind", "model")
    assert decision.needs_check and decision.confidence <= 0.8


# ------------------------------------------------------------------------ the checker


class Checker:
    """A model that names the book and says how sure it is."""

    def __init__(self, title: str, confidence: float) -> None:
        self.book = {"title": title, "authors": ["Graham Greene"], "confidence": confidence}
        self.told = ""
        self.saw: list[BinaryContent] = []
        self.model = FunctionModel(self._answer)

    def _answer(self, messages, info) -> ModelResponse:
        if len(messages) == 1:
            self.told, *rest = messages[0].parts[-1].content
            self.saw = [c for c in rest if isinstance(c, BinaryContent)]
            args = {**self.book, "rationale": "Same binding as the book beside it."}
            return ModelResponse(parts=[ToolCallPart("commit_identification", args)])
        done = {"status": "confirmed", "confidence": 0.9, "rationale": "Settled."}
        return ModelResponse(parts=[ToolCallPart(info.output_tools[0].name, done)])


def greene_beside_orwell() -> Spot:
    orwell = SpineReading(
        item_kind=ItemKind.BOOK,
        visible_text="GEORGE ORWELL | HEINEMANN OCTOPUS",
        authors=["George Orwell"],
        confidence=0.9,
    )
    spot = spine("GRAHAM GREENE", authors=["Graham Greene"])
    spot.neighbours = [("left", orwell)]
    return spot


async def test_a_checker_that_is_sure_settles_a_spine_with_only_an_author(identify):
    checker = Checker("Graham Greene: Collected Novels", 0.92)
    decision = await identify(greene_beside_orwell(), checker.model)
    assert (decision.outcome, decision.decided_by) == (Outcome.IDENTIFIED, "verifier")
    assert decision.candidate.title == "Graham Greene: Collected Novels"
    assert "Neighbour left" in checker.told and "HEINEMANN OCTOPUS" in checker.told


async def test_the_checker_sees_the_spine_and_what_it_was_taken_for(identify):
    checker = Checker("Graham Greene: Collected Novels", 0.6)
    spot = greene_beside_orwell()
    spot.picture = np.zeros((400, 40, 3), np.uint8)
    spot.earlier = BookCandidate(source="earlier", title="Brighton Rock", authors=["Graham Greene"])
    decision = await identify(spot, checker.model)
    assert "taken for: Brighton Rock by Graham Greene" in checker.told
    assert [c.media_type for c in checker.saw] == ["image/jpeg"]
    # The question waits in the database, the picture is in the storage already.
    assert "image/jpeg" not in json.dumps(decision.agent_state)


async def test_a_checker_in_doubt_asks_a_person_with_its_proposal(identify):
    checker = Checker("Graham Greene: Collected Novels", 0.6)
    decision = await identify(greene_beside_orwell(), checker.model)
    assert decision.outcome == Outcome.REVIEW
    assert decision.candidate.title == "Graham Greene: Collected Novels"
    assert decision.agent_state["approvals"]  # it goes on from here once somebody has answered


async def test_a_checker_that_is_down_leaves_the_question_to_a_person(identify):
    def down(messages, info):
        raise ModelHTTPError(503, "checker", "overloaded")

    decision = await identify(greene_beside_orwell(), FunctionModel(down))
    assert decision.outcome == Outcome.REVIEW
    assert decision.candidate.title == "Collected works: Graham Greene"


async def test_a_clear_book_does_not_bother_the_checker(identify):
    checker = Checker("Something else", 0.99)
    dune = spine("FRANK HERBERT | DUNE", title="Dune", authors=["Frank Herbert"])
    assert (await identify(dune, checker.model)).candidate.title == "Dune"
    assert checker.told == ""
