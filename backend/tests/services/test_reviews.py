"""Answers to what a scan wasn't sure about: right, late, twice, or with a hint."""

from __future__ import annotations

import uuid
from collections.abc import Callable
from concurrent.futures import ThreadPoolExecutor
from dataclasses import replace
from pathlib import Path
from typing import Any

import pytest
from pydantic_ai import ModelResponse, ToolCallPart, ToolReturnPart
from pydantic_ai.models.function import FunctionModel

from shelf.db.models import Copy, Placement, ScanSession
from shelf.domain.types import BookCandidate
from shelf.services.catalog import one_at_a_time
from shelf.services.reviews import ReviewService, attach
from shelf.services.scans import ScanError, ScanService
from shelf.storage import Storage
from tests.services.test_ops import BOOKS, KINDRED, Home, server, signed_in
from tests.virtual_shelf import FakeResolver, FakeRouter, VBook

pytestmark = pytest.mark.db

LEFT = BOOKS[:3]
SPINE = VBook("Das Schlo", "Kafka", "A-1-1", 300, confidence=0.6)  # the last letters are gone
type Answer = tuple[str, dict[str, Any]]


def it_is(title: str, confidence: float) -> Answer:
    book = {"title": title, "authors": ["Franz Kafka"]}
    return "commit_identification", {**book, "confidence": confidence, "rationale": "Worn letters"}


def unsure(told: str) -> Answer:
    return it_is("The Castle", 0.6)


class Desk:
    """A scan of the left shelf met one spine that is hard to read, and somebody sits down to it.

    The checker answers by what it was told so far; below 0.85 it asks a person first.
    """

    def __init__(self, home: Home, folder: Path) -> None:
        self.home, self.folder = home, folder
        self.router = FakeRouter()
        self.reviews = ReviewService(home.sessions, self.router, FakeResolver())
        self.scan_id = self.item = uuid.UUID(int=0)

    async def scan(self, checker: Callable[[str], Answer] = unsure, books: list[VBook] = LEFT):
        def respond(messages, info):
            last = messages[-1].parts
            if any(isinstance(p, ToolReturnPart) and p.content == "Saved." for p in last):
                done = {"status": "confirmed", "confidence": 0.9, "rationale": "Saved"}
                return ModelResponse(parts=[ToolCallPart(info.output_tools[0].name, done)])
            return ModelResponse(parts=[ToolCallPart(*checker(str(messages)))])

        self.router.verifier = FunctionModel(respond)
        resolver = FakeResolver(unknown={SPINE.title or ""})
        self.scan_id = await self.home.scan_left(
            self.folder, [*books, SPINE], self.router, resolver
        )
        for item in self.asked():
            self.item = uuid.UUID(item["id"])
        return self

    def asked(self) -> list[dict[str, Any]]:
        return [i for i in self.home.see()["items"] if "question" in i]

    def shown(self) -> dict[str, Any]:
        return next(i for i in self.home.see()["items"] if i["id"] == str(self.item))

    def counts(self) -> dict[str, int]:
        with self.home.sessions() as db:
            report = db.get_one(ScanSession, self.scan_id).change_report or {}
        return {kind: n for kind, n in report["counts"].items() if n}


@pytest.fixture
def home(sessions):
    return Home(sessions, LEFT)


@pytest.fixture
def desk(home, tmp_path):
    return Desk(home, tmp_path)


# ---------------------------------------------------------------------------- it is a book


async def test_the_person_knows_better_than_the_machine(desk, home):
    await desk.scan()
    assert desk.counts() == {"to_review": 1, "unchanged": 3}
    desk.reviews.accept(desk.item, home.user, BookCandidate(**KINDRED))
    assert home.titles(home.left) == ["Middlemarch", "Beloved", "The Trial", "Kindred"]
    assert desk.shown()["copy"] == home.id("Kindred")
    assert not {"Das Schlo", "The Castle"} & {w["title"] for w in home.see()["works"]}
    assert not desk.asked()
    assert desk.counts() == {"new": 1, "unchanged": 3}


async def test_a_suggestion_can_be_accepted_the_way_the_phone_got_it(database_url, desk, home):
    await desk.scan()
    with server(database_url, desk.folder) as client:
        phone = signed_in(client, home)
        (item,) = (i for i in phone.get("/api/snapshot").json()["items"] if "question" in i)
        suggestion = item["question"]["candidate"]
        assert (suggestion["title"], item["question"]["why"]) == ("The Castle", "Worn letters")
        answer = phone.post(f"/api/items/{item['id']}/accept", json={"book": suggestion["raw"]})
        assert answer.json() == {"copy": home.id("The Castle")}


async def test_only_the_first_answer_counts(desk, home):
    """The other phone still shows the question, until it hears from the server again."""
    await desk.scan()
    desk.reviews.accept(desk.item, home.user)
    answered, guest = home.see(), home.guest()
    for late in (
        lambda: desk.reviews.accept(desk.item, guest),
        lambda: desk.reviews.accept(desk.item, guest, BookCandidate(**KINDRED)),
        lambda: desk.reviews.not_a_book(desk.item, guest),
        lambda: desk.reviews.skip(desk.item, guest),
    ):
        with pytest.raises(ScanError, match="already been identified"):
            late()
    with pytest.raises(ScanError, match="already been identified"):
        await desk.reviews.hint(desk.item, guest, "By Kafka")
    assert {**home.see(), "people": []} == {**answered, "people": []}


async def test_two_answers_at_the_same_moment_make_one_book(desk, home):
    await desk.scan()
    guest, before = home.guest(), len(home.see()["copies"])
    with home.sessions() as first, ThreadPoolExecutor(1) as other_phone:
        one_at_a_time(first, home.library)
        item = first.get_one(Placement, desk.item)
        attach(first, item, None, BookCandidate(**KINDRED), home.user)
        second = other_phone.submit(desk.reviews.accept, desk.item, guest)
        home.until_waiting(second)
        first.commit()
        with pytest.raises(ScanError, match="already been identified"):
            second.result()
    assert len(home.see()["copies"]) == before + 1


async def test_a_missing_book_is_found_again(desk, home):
    beloved = home.copy("Beloved")
    await desk.scan(books=[b for b in LEFT if b.title != "Beloved"])
    assert home.copy("Beloved")["status"] == "missing"
    ours = BookCandidate(source="catalog", work_id=beloved["work"], title="Beloved")
    assert str(desk.reviews.accept(desk.item, home.user, ours)) == beloved["id"]
    assert home.copy("Beloved")["status"] == "on_shelf"
    assert home.titles(home.left) == ["Middlemarch", "The Trial", "Beloved"]


async def test_a_missing_volume_is_not_another_one_of_its_set(desk, home):
    await desk.scan()
    copies = []
    for number in ("7", "3", "7"):
        volume = BookCandidate(source="manual", title="Works", set_name="Works", volume=number)
        copies.append(desk.reviews.accept(desk.item, home.user, volume))
        with home.sessions() as db:  # it isn't there any more, and the spine has no name again
            db.get_one(Copy, copies[-1]).status = "missing"
            db.get_one(Placement, desk.item).copy_id = None
            db.commit()
    assert copies[0] == copies[2] != copies[1]


@pytest.mark.parametrize("away", ["take_out", "lend"])
async def test_a_book_that_was_away_is_back(desk, home, away):
    beloved = home.copy("Beloved")
    home.op(away, copy=beloved["id"], **({"to": "The neighbours"} if away == "lend" else {}))
    await desk.scan(books=[b for b in LEFT if b.title != "Beloved"])
    ours = BookCandidate(source="catalog", work_id=beloved["work"], title="Beloved")
    assert str(desk.reviews.accept(desk.item, home.user, ours)) == beloved["id"]
    book = home.copy("Beloved")
    assert book["status"] == "on_shelf" and "loan" not in book


async def test_a_second_copy_of_a_book_stands_next_to_the_first(desk, home):
    first = home.copy("Beloved")
    await desk.scan()
    ours = BookCandidate(source="catalog", work_id=first["work"], title="Beloved")
    assert str(desk.reviews.accept(desk.item, home.user, ours)) != first["id"]
    assert home.titles(home.left) == ["Middlemarch", "Beloved", "The Trial", "Beloved"]


# ------------------------------------------------------------------- not a book, or no idea


async def test_an_ornament_is_not_a_question_any_more(desk, home):
    await desk.scan()
    desk.reviews.not_a_book(desk.item, home.user, "Biscuit tin")
    desk.reviews.not_a_book(desk.item, home.guest())  # and again, on the other phone
    assert (desk.shown()["kind"], desk.shown()["label"]) == ("prop", "Biscuit tin")
    assert not desk.asked()
    assert desk.counts() == {"prop": 1, "unchanged": 3}

    desk.reviews.accept(desk.item, home.user, BookCandidate(**KINDRED))  # it opens like a book!
    assert desk.shown()["kind"] == "book" and home.titles(home.left)[-1] == "Kindred"


async def test_nobody_knows_until_somebody_does(desk, home):
    await desk.scan()
    desk.reviews.skip(desk.item, home.user)
    desk.reviews.skip(desk.item, home.guest())
    assert not desk.asked()
    assert desk.shown()["label"] == "The Castle"  # the best guess stays with it
    assert desk.counts() == {"needs_photo": 1, "unchanged": 3}
    with pytest.raises(ScanError, match="search for the book"):
        desk.reviews.accept(desk.item, home.user)
    desk.reviews.accept(desk.item, home.user, BookCandidate(**KINDRED))
    assert home.titles(home.left)[-1] == "Kindred"


@pytest.mark.parametrize("answer", ["skip", "not_a_book"])
async def test_the_next_scan_does_not_ask_again(desk, home, answer):
    await desk.scan()
    getattr(desk.reviews, answer)(desk.item, home.user)
    await desk.scan()
    assert not desk.asked()


async def test_what_somebody_said_is_remembered_for_good(desk, home):
    await desk.scan()
    desk.reviews.not_a_book(desk.item, home.user, "Biscuit tin")
    for _ in range(2):
        await desk.scan()
        assert (desk.shown()["kind"], desk.shown()["label"]) == ("prop", "Biscuit tin")
        assert not desk.asked()


async def test_another_idea_is_worth_another_question(desk, home):
    await desk.scan()
    desk.reviews.skip(desk.item, home.user)
    await desk.scan(lambda told: it_is("Amerika", 0.6))
    (item,) = desk.asked()
    assert item["question"]["candidate"]["title"] == "Amerika"


async def test_an_ornament_keeps_the_name_the_family_gave_it(desk, home):
    owl = VBook("Brass owl", None, "A-1-1", 300, w=90, h=160, kind="non_book")

    async def seen(*items: VBook) -> list[tuple[str, str]]:
        await home.scan_left(desk.folder, [*LEFT, *items])
        return [(i["id"], i["label"]) for i in home.see()["items"] if i["kind"] == "prop"]

    ((address, name),) = await seen(owl)
    assert name == "Brass owl"
    desk.reviews.not_a_book(uuid.UUID(address), home.user, "Oom Uil")
    assert await seen(replace(owl, x=315)) == [(address, "Oom Uil")]  # dusted, and put back
    assert await seen() == []


async def test_undoing_a_scan_brings_back_the_question_it_took_away(desk, home):
    await desk.scan()
    before = desk.asked()
    await desk.scan()
    scans = ScanService(home.sessions, Storage(desk.folder), desk.router, FakeResolver())
    scans.undo(desk.scan_id)
    assert desk.asked() == before


async def test_a_newer_scan_takes_the_question_away(desk, home):
    await desk.scan()
    old = desk.item
    await desk.scan()
    assert desk.item != old
    with pytest.raises(ScanError, match="newer scan"):
        desk.reviews.accept(old, home.user)


# ------------------------------------------------------------------ the answer was a mistake


ANSWERS = {
    "the suggestion": lambda desk, user: desk.reviews.accept(desk.item, user),
    "another book": lambda desk, user: desk.reviews.accept(
        desk.item, user, BookCandidate(**KINDRED)
    ),
    "not a book": lambda desk, user: desk.reviews.not_a_book(desk.item, user),
    "a tin": lambda desk, user: desk.reviews.not_a_book(desk.item, user, "Biscuit tin"),
    "nobody knows": lambda desk, user: desk.reviews.skip(desk.item, user),
}


def the_same(seen: dict[str, Any]) -> dict[str, Any]:
    return {**seen, "revision": 0}


@pytest.mark.parametrize("answer", ANSWERS)
async def test_everything_is_as_it_was_before_the_answer(desk, home, answer):
    await desk.scan()
    before, counts = the_same(home.see()), desk.counts()
    ANSWERS[answer](desk, home.user)
    assert the_same(home.see()) != before
    for _ in range(2):  # the other phone does it too
        home.op("reopen", item=str(desk.item))
        assert the_same(home.see()) == before
        assert desk.counts() == counts
    desk.reviews.accept(desk.item, home.user)  # and it can be answered again
    assert home.titles(home.left)[-1] == "The Castle"


@pytest.mark.parametrize("away", ["take_out", "lend", None])
async def test_a_book_that_was_not_found_after_all_is_where_it_was(desk, home, away):
    beloved = home.copy("Beloved")
    if away:
        home.op(away, copy=beloved["id"], **({"to": "Anna"} if away == "lend" else {}))
    await desk.scan(books=[b for b in LEFT if b.title != "Beloved"])
    before, counts = the_same(home.see()), desk.counts()
    ours = BookCandidate(source="catalog", work_id=beloved["work"], title="Beloved")
    desk.reviews.accept(desk.item, home.user, ours)
    home.op("reopen", item=str(desk.item))
    assert the_same(home.see()) == before
    assert desk.counts() == counts


async def test_a_spine_nobody_had_an_idea_about(desk, home):
    await desk.scan()
    desk.reviews.skip(desk.item, home.user)
    before = the_same(home.see())
    desk.reviews.accept(desk.item, home.user, BookCandidate(**KINDRED))
    home.op("reopen", item=str(desk.item))
    assert the_same(home.see()) == before and not desk.asked()


async def test_a_thing_with_a_name_is_a_book_after_all(desk, home):
    await desk.scan()
    before = desk.asked()
    desk.reviews.not_a_book(desk.item, home.user)
    assert (desk.shown()["label"], desk.shown()["is"]) == ("The Castle", "object")
    home.op("name_item", item=str(desk.item), label="Oom Koos", **{"is": "Cigar box"})
    assert (desk.shown()["label"], desk.shown()["is"]) == ("Oom Koos", "Cigar box")
    home.op("reopen", item=str(desk.item))
    assert desk.asked() == before


async def test_an_owl_by_another_name_is_still_an_owl(desk, home):
    owl = VBook("Brass owl", None, "A-1-1", 300, w=90, h=160, kind="non_book")

    async def seen() -> dict[str, Any]:
        await home.scan_left(desk.folder, [*LEFT, owl])
        return thing()

    def thing() -> dict[str, Any]:
        return next(i for i in home.see()["items"] if i.get("label") in ("Brass owl", "Hedwig"))

    address = (await seen())["id"]
    assert "is" not in thing()
    home.op("name_item", item=address, label="Hedwig", **{"is": "Brass owl"})
    assert (thing()["label"], thing()["is"]) == ("Hedwig", "Brass owl")
    assert ((await seen())["label"], thing()["is"]) == ("Hedwig", "Brass owl")
    desk.reviews.not_a_book(uuid.UUID(address), home.user, "Hedwig")  # an older app
    assert thing()["is"] == "Brass owl"


async def test_a_real_ornament_can_be_called_a_book(desk, home):
    owl = VBook("Brass owl", None, "A-1-1", 300, w=90, h=160, kind="non_book")
    await home.scan_left(desk.folder, [*LEFT, owl])
    address = next(i["id"] for i in home.see()["items"] if i["kind"] == "prop")
    home.op("reopen", item=address)
    (item,) = (i for i in home.see()["items"] if i["id"] == address)
    assert item["kind"] == "book" and "label" not in item
    with pytest.raises(ScanError, match="isn't an ornament"):
        home.op("name_item", item=address, label="Hedwig")


@pytest.mark.parametrize("named", [False, True])
@pytest.mark.parametrize("identified", [False, True])
async def test_an_ornament_that_was_called_a_book_gets_its_name_back(desk, home, named, identified):
    owl = VBook("Brass owl", None, "A-1-1", 300, w=90, h=160, kind="non_book")
    await home.scan_left(desk.folder, [*LEFT, owl])
    address = next(i["id"] for i in home.see()["items"] if i["kind"] == "prop")
    if named:
        home.op("name_item", item=address, label="Hedwig")
    before = the_same(home.see())
    home.op("reopen", item=address)
    if identified:
        desk.reviews.accept(uuid.UUID(address), home.user, BookCandidate(**KINDRED))
        home.op("reopen", item=address)
    desk.reviews.not_a_book(uuid.UUID(address), home.user)
    assert the_same(home.see()) == before
    home.op("reopen", item=address)
    desk.reviews.not_a_book(uuid.UUID(address), home.user, "Archimedes")
    thing = next(i for i in home.see()["items"] if i["id"] == address)
    assert (thing["label"], thing["is"]) == ("Archimedes", "Brass owl")


# ------------------------------------------------------------------------------- hints


async def test_every_hint_adds_to_what_the_checker_knows(desk, home):
    def checker(told: str) -> Answer:
        if "a land surveyor" in told and "not finished" in told:
            return it_is("The Castle", 0.95)
        return it_is("Amerika" if "not finished" in told else "The Trial", 0.6)

    await desk.scan(checker)
    answer = await desk.reviews.hint(desk.item, home.user, "It was not finished")
    assert answer["candidate"]["title"] == "Amerika"
    assert desk.shown()["question"]["candidate"]["title"] == "Amerika"
    answer = await desk.reviews.hint(desk.item, home.guest(), "It's about a land surveyor")
    assert answer == {"copy": home.id("The Castle"), "title": "The Castle"}
    assert home.titles(home.left)[-1] == "The Castle"


async def test_a_question_waits_while_the_checker_is_away(desk, home):
    await desk.scan(lambda told: it_is("The Castle", 0.95 if "surveyor" in told else 0.6))
    before, checker = desk.asked(), desk.router.verifier
    desk.router.verifier = None
    with pytest.raises(RuntimeError):
        await desk.reviews.hint(desk.item, home.user, "It's about a land surveyor")
    assert desk.asked() == before
    desk.router.verifier = checker
    assert "copy" in await desk.reviews.hint(desk.item, home.user, "It's about a land surveyor")


async def test_a_hint_that_it_is_an_ornament(desk, home):
    def checker(told: str) -> Answer:
        tin = {"what": "Biscuit tin", "confidence": 0.95, "rationale": "The owner knows it"}
        return ("mark_not_a_book", tin) if "biscuits" in told else unsure(told)

    await desk.scan(checker)
    await desk.reviews.hint(desk.item, home.user, "We keep biscuits in it")
    assert desk.shown()["kind"] == "prop" and not desk.asked()


# ------------------------------------------------------------------------ somebody else's


async def test_questions_of_another_library_are_not_ours_to_answer(database_url, desk, sessions):
    await desk.scan()
    before = desk.home.see()
    answers = {"accept": {"book": KINDRED}, "not-a-book": {}, "skip": {}, "hint": {"text": "Red"}}
    with server(database_url, desk.folder) as client:
        phone = signed_in(client, Home(sessions))
        for answer, body in answers.items():
            response = phone.post(f"/api/items/{desk.item}/{answer}", json=body)
            assert response.status_code == 409, answer
    assert desk.home.see() == before
