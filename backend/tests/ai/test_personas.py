"""What the model is told about who it is when somebody asks the librarian something."""

import json
import re
import uuid
from contextlib import nullcontext
from pathlib import Path
from types import SimpleNamespace

import httpx
import pytest
from fastapi import FastAPI
from pydantic_ai.models.function import FunctionModel

from shelf.ai import librarian as librarian_module
from shelf.ai.personas import (
    DEFAULT,
    GUESTS,
    MANNERS,
    MOST,
    OWN,
    PERSONAS,
    briefing,
    company,
    persona,
    told,
)
from shelf.api import assistant
from shelf.api.deps import get_reading_room, get_services, get_visitor
from shelf.services.library_view import LibraryView

LIBRARY = {
    "rooms": [],
    "units": [],
    "authors": [{"id": "a1", "name": "Frank Herbert"}],
    "works": [{"id": "w1", "title": "Dune", "authors": ["a1"]}],
    "copies": [{"id": "c1", "work": "w1", "status": "on_shelf"}],
    "items": [],
    "series": [],
    "states": [],
}


class Phone:
    """Asks through the API, and remembers what the model was told each time."""

    def __init__(self) -> None:
        self.told: list[str] = []
        self.tools: list[set[str]] = []
        self.heard: list[str] = []
        self.name: str | None = None  # of the person asking
        self.user = uuid.uuid4()
        model = FunctionModel(stream_function=self._model)
        person = SimpleNamespace(get_one=lambda table, id: SimpleNamespace(display_name=self.name))
        services = SimpleNamespace(
            router=SimpleNamespace(model_for=self._always(model)),
            resolver=SimpleNamespace(resolve=None),
            sessions=lambda: nullcontext(person),
        )
        edition = SimpleNamespace(view=LibraryView(LIBRARY))
        app = FastAPI()
        app.include_router(assistant.router)
        app.dependency_overrides = {
            get_services: lambda: services,
            get_reading_room: lambda: SimpleNamespace(current=lambda library, user: edition),
            get_visitor: lambda: SimpleNamespace(library_id=uuid.uuid4(), user_id=self.user),
        }
        self.http = httpx.AsyncClient(
            transport=httpx.ASGITransport(app=app), base_url="https://shelf.test"
        )

    @staticmethod
    def _always(model: FunctionModel):
        async def model_for(role, pace=None) -> FunctionModel:
            return model

        return model_for

    async def _model(self, messages, info):
        self.told.append(info.instructions)
        self.tools.append({t.name for t in info.function_tools})
        self.heard.append(str([p.content for m in messages for p in m.parts]))
        yield "In the loft."

    async def ask(self, text: str = "Where is Dune?", **form) -> str:
        answer = await self.http.post("/api/ask", data={"text": text, **form})
        events = [json.loads(line) for line in answer.text.splitlines()]
        assert events[-1].get("done"), events
        return "".join(e.get("text", "") for e in events)


@pytest.fixture
async def phone():
    asking = Phone()
    async with asking.http:
        yield asking


def characters_in(told: str) -> list[str]:
    return [p.key for p in PERSONAS.values() if p.character in told]


@pytest.mark.parametrize("who", PERSONAS)
async def test_whoever_was_picked_reaches_the_model_whole_and_alone(phone, who):
    assert await phone.ask(persona=who) == "In the loft."
    assert characters_in(phone.told[0]) == [who]
    assert "Manners, whoever you are" in phone.told[0]
    assert "Frank Herbert" in phone.told[0]  # they all know the same books


@pytest.mark.parametrize("who", ["", "somebody-we-dropped"])
async def test_there_is_always_a_librarian(phone, who):
    await phone.ask(persona=who)
    assert characters_in(phone.told[0]) == ["nell"]


async def test_a_room_of_librarians_is_told_about_each_of_them_and_nobody_else(phone):
    await phone.ask(persona="theo,nell,somebody-we-dropped")
    assert characters_in(phone.told[0]) == ["nell", "theo"]


async def test_in_a_room_it_is_not_always_the_same_one_who_comes_first(phone):
    for n in range(6):
        await phone.ask(f"What shall I read in week {n}?", persona="nell,theo")
    nell, theo = (PERSONAS[k].character for k in ("nell", "theo"))
    assert {told.index(nell) < told.index(theo) for told in phone.told} == {True, False}


async def test_somebody_else_can_take_over_halfway_a_conversation(phone):
    await phone.ask(persona="nell", conversation="tonight")
    await phone.ask("And who wrote it?", persona="theo", conversation="tonight")
    assert [characters_in(t) for t in phone.told] == [["nell"], ["theo"]]
    assert "Where is Dune?" in phone.heard[1]  # Theo knows what was asked before


async def test_reading_aloud_and_reading_on_a_phone_need_other_answers(phone):
    await phone.ask(voice="true")
    await phone.ask()
    aloud, on_screen = phone.told
    assert "read aloud" in aloud and "read on a phone" not in aloud
    assert "read on a phone" in on_screen and "read aloud" not in on_screen


async def test_the_librarian_knows_who_is_asking(phone):
    phone.name = "Wilhelmina"
    await phone.ask()
    phone.name = None
    await phone.ask()
    named, nameless = phone.told
    assert "You're talking to Wilhelmina" in named
    assert "You're talking to" not in nameless


async def test_a_library_too_large_to_know_by_heart_is_searched(phone, monkeypatch):
    await phone.ask()
    monkeypatch.setattr(librarian_module, "BY_HEART", 0)
    await phone.ask()
    by_heart, searching = phone.told
    assert "Frank Herbert" in by_heart and "Frank Herbert" not in searching
    assert "search_library" not in phone.tools[0]
    assert "search_library" in phone.tools[1]  # it would have nothing to go on otherwise


# --------------------------------------------------------------------------- who there is

APP = Path(__file__).parents[3] / "app"


def test_everybody_the_app_shows_can_answer_and_the_other_way_round():
    """The app draws the faces and the names; the server has to know the same people."""
    source = (APP / "src/lib/persona.ts").read_text()
    shown = dict(re.findall(r"key: '(\w+)',.*?called: '([^']+)'", source, flags=re.DOTALL))
    assert shown == {p.key: p.called for p in PERSONAS.values()}


@pytest.mark.parametrize("key", list(PERSONAS))
def test_everybody_has_a_face_and_a_voice(key):
    for name in (f"{key}.webp", f"{key}-s.webp", f"{key}.mp3"):
        assert (APP / "public/people" / name).stat().st_size > 1000


def test_the_guests_know_their_own_book_and_the_others_have_none():
    assert all(p.book and len(p.notes) >= 3 for p in GUESTS)
    assert not any(p.book or p.notes for p in OWN)


def test_nobody_shouts():
    for p in PERSONAS.values():
        assert "!" not in p.character + MANNERS, p.key


def test_who_is_asked():
    assert persona("theo").name == "Theo"
    assert persona("nobody") is persona(None) is DEFAULT
    assert [p.key for p in company("vimes, granny,vimes,nobody")] == ["vimes", "granny"]
    assert company("") == company(None) == company("nobody") == (DEFAULT,)
    assert len(company(",".join(PERSONAS))) == MOST


def test_another_note_comes_first_with_every_question():
    gandalf = PERSONAS["gandalf"]
    first = [told(gandalf, n).split("Notes about your own book:\n- ")[1] for n in (0, 1)]
    assert first[0].startswith(gandalf.notes[0]) and first[1].startswith(gandalf.notes[1])
    assert all(note in told(gandalf, 5) for note in gandalf.notes)


def test_in_a_room_everybody_is_introduced_and_somebody_else_comes_first():
    people = company("vimes,granny,poirot")
    for turn, first in enumerate(people):
        text = briefing(people, turn)
        assert all(p.character in text for p in people)
        assert min(people, key=lambda p: text.index(f"## {p.called}\n")) is first
