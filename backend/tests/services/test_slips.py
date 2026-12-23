"""Slips of paper in books: what the phones do with them, and who writes them."""

from __future__ import annotations

import asyncio
import json
import random
import uuid
from types import SimpleNamespace
from typing import Any

import pytest
from pydantic_ai.messages import ModelMessage, ModelResponse, ToolCallPart
from pydantic_ai.models.function import AgentInfo, FunctionModel
from sqlalchemy import select
from sqlalchemy.orm import Session, sessionmaker

from shelf.ai.models import Role
from shelf.ai.personas import PERSONAS
from shelf.ai.slips import _EMPTY, _SHUT, WAYS, Asked, _question, wrong_with
from shelf.db.models import Copy, Library, Slip, SlipState
from shelf.services.scans import ScanError
from shelf.services.slips import SlipWriter, Written, _left, put_in
from tests.services.test_ops import BOOKS, Home

pytestmark = pytest.mark.db

MONDAY, TUESDAY = "2026-03-02T19:00:00+02:00", "2026-03-03T08:00:00+02:00"


@pytest.fixture
def home(sessions: sessionmaker[Session]) -> Home:
    return Home(sessions)


def written(home: Home, *titles: str, **more: Any) -> int:
    slips = [
        Written(copy=home.id(title), who="nell", text=f"A line for {title}.", **more)
        for title in titles
    ]
    with home.sessions.begin() as db:
        return put_in(db, home.library, slips)


def slip(home: Home, title: str) -> dict[str, Any]:
    book = home.id(title)
    return next(s for s in home.see()["slips"] if s["copy"] == book)


TITLES = [b.title for b in BOOKS]


def test_a_slip_waits_in_its_book_comes_out_is_read_and_can_be_thrown_away(home: Home) -> None:
    under = {"who": "vimes", "text": "No."}
    assert written(home, TITLES[0], under=under) == 1
    there = slip(home, TITLES[0])
    assert (there["state"], there["who"], there["under"]) == ("waiting", "nell", under)
    assert "talk" not in there

    home.op("slip", slip=there["id"], state="out", at=MONDAY)
    assert (slip(home, TITLES[0])["state"], slip(home, TITLES[0])["out"]) == ("out", "2026-03-02")
    home.op("slip", slip=there["id"], state="read")
    home.op("slip", slip=there["id"], state="away")
    assert slip(home, TITLES[0])["state"] == "away"
    home.op("slip", slip=there["id"], state="read")  # Undo
    assert slip(home, TITLES[0])["state"] == "read"


def test_one_a_day_and_never_more_than_three_at_once(home: Home) -> None:
    written(home, *TITLES[:5])

    def pull(title: str, at: str) -> str:
        home.op("slip", slip=slip(home, title)["id"], state="out", at=at)
        return slip(home, title)["state"]

    assert pull(TITLES[0], MONDAY) == "out"
    assert pull(TITLES[1], MONDAY) == "waiting"  # the other phone was first
    assert pull(TITLES[1], TUESDAY) == "out"
    assert pull(TITLES[2], "2026-03-04T08:00:00+02:00") == "out"
    assert pull(TITLES[3], "2026-03-05T08:00:00+02:00") == "waiting"
    home.op("slip", slip=slip(home, TITLES[0])["id"], state="read")
    assert pull(TITLES[3], "2026-03-05T08:00:00+02:00") == "out"


def test_a_book_that_left_makes_room_and_what_was_read_doesnt_come_out_again(home: Home) -> None:
    written(home, *TITLES[:4])
    ids = {title: slip(home, title)["id"] for title in TITLES[:4]}
    for n, title in enumerate(TITLES[:3]):
        home.op("slip", slip=ids[title], state="out", at=f"2026-03-0{n + 1}T08:00:00+02:00")
        home.op("remove", copy=home.id(title))
    home.op("slip", slip=ids[TITLES[3]], state="out", at="2026-03-03T08:00:00+02:00")
    assert slip(home, TITLES[3])["state"] == "out"  # nobody can see the others any more

    home.op("slip", slip=ids[TITLES[3]], state="read")
    home.op("slip", slip=ids[TITLES[3]], state="out", at="2026-03-09T08:00:00+02:00")
    assert slip(home, TITLES[3])["state"] == "read"  # the other phone hadn't heard


def test_a_talk_about_a_book_stays_in_it_on_one_slip(home: Home) -> None:
    book = home.id(TITLES[0])
    talk = [{"heard": "Why?", "said": [{"who": "nell", "text": "Try page nine."}], "about": "x"}]
    first = home.op("keep_talk", copy=book, who="nell", text="Try page nine.", talk=talk)
    again = home.op("keep_talk", copy=book, who="theo", text="A better one.", talk=talk * 2)
    assert first == again
    [there] = home.see()["slips"]
    assert (there["who"], there["text"], there["state"]) == ("theo", "A better one.", "read")
    assert there["talk"] == [{k: talk[0][k] for k in ("heard", "said")}] * 2

    home.op("slip", slip=there["id"], state="away")
    home.op("keep_talk", copy=book, who="nell", text="Talked again.", talk=talk)
    assert [s["state"] for s in home.see()["slips"]] == ["away", "read"]


def test_slips_leave_with_their_book_and_come_back_with_it(home: Home) -> None:
    written(home, TITLES[0])
    book = home.id(TITLES[0])
    home.op("remove", copy=book)
    assert home.see()["slips"] == []
    home.op("restore", copy=book)
    assert len(home.see()["slips"]) == 1


def test_somebody_elses_slips_are_out_of_reach(home: Home) -> None:
    with home.sessions.begin() as db:
        other = Library(name="Next door")
        db.add(other)
        db.flush()
        elsewhere = other.id
    slips = [Written(copy=home.id(TITLES[0]), who="nell", text="A line.")]
    with home.sessions.begin() as db:
        assert put_in(db, elsewhere, slips) == 0
    written(home, TITLES[0])
    theirs = uuid.UUID(slip(home, TITLES[0])["id"])
    with home.sessions.begin() as db:
        db.get_one(Slip, theirs).library_id = elsewhere
    home.op("slip", slip=str(theirs), state="away")
    with home.sessions() as db:
        assert db.get_one(Slip, theirs).state == SlipState.WAITING
    with pytest.raises(ScanError):
        home.op("keep_talk", copy=str(uuid.uuid4()), who="nell", text="x", talk=[ONE])


ONE = {"heard": "Why?", "said": []}


def test_a_better_line_replaces_only_what_nobody_has_read(home: Home) -> None:
    written(home, *TITLES[:2])
    home.op("slip", slip=slip(home, TITLES[1])["id"], state="read")
    new = [Written(copy=home.id(t), who="jo", text="Better.") for t in TITLES[:2]]
    with home.sessions.begin() as db:
        assert put_in(db, home.library, new) == 1
    assert slip(home, TITLES[0])["who"] == "jo"
    assert slip(home, TITLES[1])["who"] == "nell"
    with home.sessions.begin() as db, pytest.raises(ValueError, match="nobody"):
        put_in(db, home.library, [Written(copy=home.id(TITLES[0]), who="bob", text="Hi.")])


class Pen:
    """A model that writes what it is told to, one answer after the other."""

    def __init__(self, *answers: dict[str, Any], role: bool = True) -> None:
        self.answers, self.asked = list(answers), []
        self.config = SimpleNamespace(roles={Role.SLIPS: None} if role else {})

    async def model_for(self, role: Role, pace: Any = None) -> FunctionModel:
        assert role == Role.SLIPS
        return FunctionModel(self._answer)

    def _answer(self, messages: list[ModelMessage], info: AgentInfo) -> ModelResponse:
        self.asked.append(json.dumps([m.parts for m in messages], default=str))
        return ModelResponse([ToolCallPart(info.output_tools[0].name, self.answers.pop(0))])


def test_the_model_writes_for_books_that_have_none_and_a_book_it_doesnt_know_stays_empty(
    home: Home, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setattr("shelf.services.slips._who_may", _nell_and_theo)
    monkeypatch.setattr("shelf.services.slips.SECOND", 1)
    line = {"known": True, "who": "nell", "text": "Mind the bus.", "under": "What bus?"}
    pen = Pen({**line, "text": "A gripping one!"}, line, {"known": False})
    writer = SlipWriter(home.sessions, pen)  # type: ignore[arg-type]
    assert writer.on_duty
    assert asyncio.run(writer.write(home.library, most=2)) == 1
    [there] = home.see()["slips"]
    assert (there["text"], there["under"]) == (
        "Mind the bus.",
        {"who": "theo", "text": "What bus?"},
    )
    assert "gives a machine away" in pen.asked[1]
    assert "Mind the bus." in pen.asked[2]  # how they go, for whoever writes next

    with home.sessions() as db:
        ours = select(Slip.state).where(Slip.library_id == home.library)
        assert sorted(db.scalars(ours)) == ["none", "waiting"]  # and that one isn't asked again


def test_what_they_wrote_in_other_books_shows_how_they_go(home: Home) -> None:
    written(home, *TITLES[:3], under={"who": "theo", "text": "What bus?"})
    home.op("slip", slip=slip(home, TITLES[1])["id"], state="away")
    with home.sessions() as db:
        work = db.get_one(Copy, uuid.UUID(home.id(TITLES[2]))).work_id
        left = _left(db, home.library, work, ["nell", "theo"], random.Random(1))
    books = [(slip.who, slip.book) for slip in left]  # not this book, nor what was thrown away
    assert books == [("nell", TITLES[0]), ("", TITLES[0])]
    assert left[1].under == 'Theo: "What bus?"'


def test_a_book_it_makes_a_mess_of_doesnt_stop_the_others(
    home: Home, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setattr("shelf.services.slips._who_may", _nell_and_theo)
    monkeypatch.setattr("shelf.services.slips.SECOND", 0)
    line = {"known": True, "who": "nell", "text": "Mind the bus."}
    pen = Pen(*[{**line, "text": "The bus was late and then I"}] * 3, line)
    writer = SlipWriter(home.sessions, pen)  # type: ignore[arg-type]
    assert asyncio.run(writer.write(home.library, most=2)) == 1
    with home.sessions() as db:
        ours = select(Slip.state).where(Slip.library_id == home.library)
        assert sorted(db.scalars(ours)) == ["none", "waiting"]


def test_who_shouts_underneath_is_left_out_and_the_line_stays(
    home: Home, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setattr("shelf.services.slips._who_may", _nell_and_theo)
    monkeypatch.setattr("shelf.services.slips.SECOND", 1)
    line = {"known": True, "who": "nell", "text": "Mind the bus.", "under": "What bus!"}
    writer = SlipWriter(home.sessions, Pen(*[line] * 3))  # type: ignore[arg-type]
    assert asyncio.run(writer.write(home.library, most=1)) == 1
    [there] = home.see()["slips"]
    assert there["text"] == "Mind the bus."
    assert "under" not in there


def test_whoever_writes_says_i_and_not_their_own_name(
    home: Home, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setattr("shelf.services.slips._who_may", _nell_and_theo)
    monkeypatch.setattr("shelf.services.slips.SECOND", 0)
    line = {"known": True, "who": "nell", "text": "Mind the bus."}
    pen = Pen({**line, "text": "Nell minds the bus."}, line)
    writer = SlipWriter(home.sessions, pen)  # type: ignore[arg-type]
    assert asyncio.run(writer.write(home.library, most=1)) == 1
    assert [slip["text"] for slip in home.see()["slips"]] == ["Mind the bus."]


def _nell_and_theo(title: str, chance: Any) -> list[Any]:
    from shelf.ai.personas import NELL, THEO

    return [NELL, THEO]


def test_without_a_model_for_it_nobody_writes(home: Home) -> None:
    assert not SlipWriter(home.sessions, Pen(role=False)).on_duty  # type: ignore[arg-type]


@pytest.mark.parametrize(
    "line", ["Read it!", "It isn't only a book, not just a book.", "This one lingers."]
)
def test_what_gives_a_machine_away_is_seen(line: str) -> None:
    assert wrong_with(line)
    assert not wrong_with("Cow fell in a lime pit, so they put her in flannel.")


def test_what_is_on_their_mind_about_their_own_book_is_only_told_in_that_book() -> None:
    jo = PERSONAS["jo"]
    assert "blood-and-thunder stories paid" not in _question(Asked("Dune by Frank Herbert", [jo]))
    assert "On your mind" in _question(Asked("Little Women by Louisa May Alcott", [jo]))


def test_a_feeling_instead_of_a_line_is_sent_back() -> None:
    for line in (
        "I'm very fond of the dog.",
        "I liked that he waits.",
        "You will recall the cow.",
        "They hold hands at the gate. That stopped me.",
        "That nephew asks him to dinner every year.",
        "Folk say she talks too much.",
        "The guide is worth ten of the man telling it.",
    ):
        assert _EMPTY.search(line)
    assert not _EMPTY.search("My sister had this before me and she'd put a tick every time.")


def test_a_long_sentence_and_then_a_shrug_is_sent_back() -> None:
    assert _SHUT.search("He asks for her hand while he is showing her a house to let. Thrifty.")
    assert not _SHUT.search("I had a Mr Norrell. He paid cash.")
    assert not _SHUT.search("They come in every spring and ask for the third. I say next year.")


def test_what_kind_of_answer_it_is_stands_at_the_end() -> None:
    asked = Asked("Dune by Frank Herbert", [PERSONAS["jo"]], way=WAYS[2])
    assert WAYS[2] in _question(asked).split("\n\n")[-1]


def test_everybody_who_may_write_has_their_own_voice_along() -> None:
    for who in PERSONAS.values():
        asked = _question(Asked("Dune by Frank Herbert", [who]))
        assert all(line in asked for line in who.lines)
        assert who.lines or who.key == "plain"
        assert not any(_EMPTY.search(line) or wrong_with(line) for line in who.lines)
