"""Pop-up books: made once for each book, kept, and the same for every phone."""

from __future__ import annotations

import asyncio
import json
import uuid
from pathlib import Path
from types import SimpleNamespace
from typing import Any

import httpx
import pytest
from fastapi.testclient import TestClient
from pydantic_ai import ModelHTTPError
from pydantic_ai.messages import ModelResponse, TextPart
from pydantic_ai.models.function import FunctionModel
from pydantic_ai.native_tools import WebSearchTool
from sqlalchemy.orm import Session, sessionmaker
from typer.testing import CliRunner

from shelf.ai.models import MODEL_TROUBLE, LocalModelUnavailable, Role
from shelf.ai.popups import EXAMPLE, Recipe
from shelf.ai.web import Web
from shelf.cli import app
from shelf.db.models import Work
from shelf.services.popups import PopupWriter, put_in
from tests.services.test_ops import BOOKS, Home, server, signed_in

pytestmark = pytest.mark.db

GOOD: dict[str, Any] = json.loads(EXAMPLE)
OTHER = {"openings": GOOD["openings"][:2]}
NOBODY: dict[str, Any] = {"openings": []}
TITLES = [b.title for b in BOOKS]


@pytest.fixture
def home(sessions: sessionmaker[Session]) -> Home:
    return Home(sessions)


def work(home: Home, title: str) -> uuid.UUID:
    copy = home.copy(title)
    assert copy
    return uuid.UUID(copy["work"])


def stored(home: Home, title: str) -> dict[str, Any] | None:
    with home.sessions() as db:
        return db.get_one(Work, work(home, title)).popup


def written(home: Home, recipes: dict[uuid.UUID, dict[str, Any]]) -> tuple[int, int]:
    with home.sessions.begin() as db:
        return put_in(db, {key: Recipe.model_validate(r) for key, r in recipes.items()})


class Scissors:
    """A model that gives these answers one after the other. What isn't an answer goes wrong."""

    def __init__(self, *answers: Any, role: bool = True) -> None:
        self.answers, self.asked = list(answers), []
        self.config = SimpleNamespace(roles={Role.POPUPS: None} if role else {})

    async def model_for(self, role: Role, pace: Any = None) -> FunctionModel:
        assert role == Role.POPUPS
        return FunctionModel(self._answer)

    async def searcher_for(self, role: Role, pace: Any = None) -> FunctionModel | None:
        return None

    async def _answer(self, messages: Any, info: Any) -> ModelResponse:
        self.asked.append(str(messages[0].parts[0].content))
        await asyncio.sleep(0.01)
        said = self.answers.pop(0)
        if isinstance(said, Exception):
            raise said
        return ModelResponse([TextPart(json.dumps(said))])


def writer(home: Home, scissors: Scissors) -> PopupWriter:
    return PopupWriter(home.sessions, scissors)  # type: ignore[arg-type]


async def test_two_phones_that_open_a_book_wait_for_the_same_answer(home: Home) -> None:
    scissors = Scissors(GOOD)
    popups, book = writer(home, scissors), work(home, TITLES[0])
    assert await asyncio.gather(popups.of(book), popups.of(book)) == [GOOD, GOOD]
    assert await popups.of(book) == GOOD
    [asked] = scissors.asked
    assert f"{TITLES[0]}, by {BOOKS[0].author}" in asked
    assert stored(home, TITLES[0]) == GOOD


async def test_it_is_kept_when_nobody_waits_for_it_any_more(home: Home) -> None:
    popups, book = writer(home, Scissors(GOOD)), work(home, TITLES[0])
    phone = asyncio.create_task(popups.of(book))
    while not popups._busy:
        await asyncio.sleep(0)
    phone.cancel()
    await asyncio.gather(*popups._busy.values())
    assert stored(home, TITLES[0]) == GOOD


async def test_a_model_that_is_away_is_asked_again_the_next_time(home: Home) -> None:
    popups = writer(home, Scissors(ModelHTTPError(503, "scissors"), NOBODY))
    book = work(home, TITLES[0])
    with pytest.raises(MODEL_TROUBLE):
        await popups.of(book)
    assert stored(home, TITLES[0]) is None
    assert await popups.of(book) == NOBODY  # that is an answer, and it isn't asked again
    assert await popups.of(book) == stored(home, TITLES[0]) == NOBODY


async def test_what_is_known_about_the_book_goes_along(home: Home) -> None:
    with home.sessions.begin() as db:
        there = db.get_one(Work, work(home, TITLES[0]))
        there.kinds, there.description = ["past", "love"], "A doctor marries the wrong woman."
        db.get_one(Work, work(home, TITLES[1])).subjects = ["Slavery -- Fiction", "Ohio"]
    scissors = Scissors(GOOD, GOOD)
    for title in TITLES[:2]:
        await writer(home, scissors).of(work(home, title))
    assert "Kind: historical novel, love\n" in scissors.asked[0]
    assert "A doctor marries the wrong woman." in scissors.asked[0]
    assert "Kind: Slavery, Ohio\nWhat is known about it: nothing\n" in scissors.asked[1]


class Readers(Scissors):
    """Somebody who can search the web as well, and says this about every book."""

    def __init__(self, found: str | Exception, *answers: Any) -> None:
        super().__init__(*answers)
        self.found, self.searched = found, []

    async def searcher_for(self, role: Role, pace: Any = None) -> FunctionModel:
        assert role == Role.POPUPS

        async def answer(messages: Any, info: Any) -> ModelResponse:
            self.searched.append(str(messages[0].parts[0].content))
            if isinstance(self.found, Exception):
                raise self.found
            return ModelResponse([TextPart(self.found)])

        return FunctionModel(answer, profile={"supported_native_tools": {WebSearchTool}})


async def test_the_book_is_looked_up_first_if_somebody_can(home: Home) -> None:
    book = work(home, TITLES[0])
    readers = Readers("Yuri treats Lara's mother after she takes iodine.", GOOD)
    await writer(home, readers).of(book)
    assert f"{TITLES[0]}, by {BOOKS[0].author}" in readers.searched[0]
    assert "after she takes iodine" in readers.asked[0]


async def test_with_a_search_service_any_model_looks_the_book_up(home: Home) -> None:
    class AtHome(Readers):
        async def searcher_for(self, role: Role, pace: Any = None) -> FunctionModel:
            async def answer(messages: Any, info: Any) -> ModelResponse:
                self.searched += [t.name for t in info.function_tools]
                return ModelResponse([TextPart("Yuri treats Lara's mother.")])

            return FunctionModel(answer)

    readers = AtHome("", GOOD)
    web = Web("http://search.test", httpx.AsyncClient())
    await PopupWriter(home.sessions, readers, web).of(work(home, TITLES[0]))  # type: ignore[arg-type]
    assert readers.searched == ["search_web", "read_web_page"]
    assert "Yuri treats Lara's mother." in readers.asked[0]


async def test_a_book_nobody_knows_is_asked_about_again_when_the_search_failed(home: Home) -> None:
    book = work(home, TITLES[0])
    assert await writer(home, Readers(ModelHTTPError(503, "readers"), NOBODY)).of(book) == NOBODY
    assert stored(home, TITLES[0]) is None
    assert await writer(home, Readers("Yuri is a doctor.", GOOD)).of(book) == GOOD
    assert stored(home, TITLES[0]) == GOOD


@pytest.mark.parametrize("found", ["Nothing.", ModelHTTPError(503, "readers")])
async def test_a_search_that_finds_nothing_or_fails_is_no_matter(home: Home, found: Any) -> None:
    readers = Readers(found, GOOD)
    assert await writer(home, readers).of(work(home, TITLES[0])) == GOOD
    assert "What is known about it: nothing\n" in readers.asked[0]


async def test_at_night_a_few_that_have_none_and_a_mess_doesnt_come_back(home: Home) -> None:
    written(home, {work(home, TITLES[0]): OTHER})
    home.op("remove", copy=home.id(TITLES[1]))
    popups = writer(home, Scissors(*["What a book."] * 3, GOOD))
    assert await popups.write(home.library, most=1) == 0
    assert await popups.write(home.library) == 1
    assert await popups.write(home.library) == 0
    assert stored(home, TITLES[0]) == OTHER
    assert sorted(len(stored(home, title)["openings"]) for title in TITLES[2:4]) == [0, 3]


async def test_without_a_model_nobody_makes_any_and_nothing_is_kept(home: Home) -> None:
    popups = writer(home, Scissors(role=False))
    assert not popups.on_duty
    assert await popups.of(work(home, TITLES[0])) == NOBODY
    assert stored(home, TITLES[0]) is None


async def test_one_from_elsewhere_that_came_in_meanwhile_stays(home: Home) -> None:
    book = work(home, TITLES[0])
    popups = writer(home, Scissors(GOOD))
    phone = asyncio.create_task(popups.of(book))
    while not popups._busy:
        await asyncio.sleep(0)
    written(home, {book: OTHER})
    assert await phone == OTHER == stored(home, TITLES[0])


def test_the_command(
    home: Home, database_url: str, tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setenv("SHELF_DATABASE_URL", database_url)
    monkeypatch.setenv("SHELF_STORAGE_DIR", str(tmp_path / "pictures"))
    models = Path(__file__).parents[2] / "config" / "models.example.yaml"  # nobody has the role
    monkeypatch.setenv("SHELF_MODELS_CONFIG", str(models))
    file = tmp_path / "popups.json"
    file.write_text(json.dumps({str(work(home, TITLES[0])): GOOD, str(uuid.uuid4()): OTHER}))
    for changed in (1, 0):
        done = CliRunner().invoke(app, ["popups", "--import", str(file)])
        assert done.exit_code == 0, done.output
        assert f"{changed} of 2 books changed\n1 aren't here" in done.output
    assert stored(home, TITLES[0]) == GOOD
    assert CliRunner().invoke(app, ["popups"]).exit_code == 2


# ---------------------------------------------------------------------------- the phones


@pytest.fixture
def phone(home: Home, database_url: str, tmp_path: Path) -> Any:
    with server(database_url, tmp_path) as client:
        yield signed_in(client, home)


def test_a_phone_gets_it_and_only_of_a_book_that_is_here(home: Home, phone: TestClient) -> None:
    services = phone.app.state.services  # type: ignore[attr-defined]
    address = f"/api/works/{work(home, TITLES[0])}/popup"
    answer = phone.get(address)  # there is no model for it
    assert (answer.status_code, answer.json()) == (200, NOBODY)
    assert stored(home, TITLES[0]) is None

    services.popups.router = Scissors(LocalModelUnavailable("asleep"), GOOD)
    assert phone.get(address).status_code == 409
    assert phone.get(address).json() == GOOD == stored(home, TITLES[0])

    elsewhere = Home(home.sessions, BOOKS[:1])
    for stranger in (uuid.uuid4(), work(elsewhere, TITLES[0])):
        assert phone.get(f"/api/works/{stranger}/popup").status_code == 404
    phone.cookies.clear()
    assert phone.get(address).status_code == 401


def test_the_phone_hears_which_books_have_one(home: Home):
    first, second = (work(home, title) for title in TITLES[:2])
    written(home, {first: GOOD, second: NOBODY})
    writer = PopupWriter(home.sessions, Scissors(role=False))  # type: ignore[arg-type]
    assert writer.made(home.library) == [first]
    assert writer.made(uuid.uuid4()) == []
