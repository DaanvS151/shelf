"""What the model is told about who it is when somebody asks the librarian something."""

import asyncio
import io
import json
import re
import uuid
from contextlib import nullcontext
from pathlib import Path
from types import SimpleNamespace

import httpx
import pytest
from fastapi import FastAPI
from PIL import Image
from pydantic_ai.messages import ModelResponse, TextPart
from pydantic_ai.models.function import DeltaToolCall, FunctionModel

from shelf.ai import librarian as librarian_module
from shelf.ai.lives import CHATS, LIVES
from shelf.ai.personas import (
    DEFAULT,
    GUESTS,
    LIFE,
    MANNERS,
    MOST,
    NOTES,
    OWN,
    PERSONAS,
    briefing,
    company,
    life,
    manner,
    on_their_mind,
    persona,
    told,
)
from shelf.ai.web import Web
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

LONG = ("Sand, spice and a boy who sees too much. " * 6).strip()  # enough to be the answer itself


class Phone:
    """Asks through the API, and remembers what the model was told each time."""

    def __init__(self) -> None:
        self.told: list[str] = []
        self.tools: list[set[str]] = []
        self.heard: list[str] = []
        self.name: str | None = None  # of the person asking
        self.answer = ["In the loft."]
        self.calls: list[tuple[str, dict]] = []  # of tools, before the answer
        self.user = uuid.uuid4()
        model = FunctionModel(self._whole, stream_function=self._model)
        person = SimpleNamespace(get_one=lambda table, id: SimpleNamespace(display_name=self.name))
        services = SimpleNamespace(
            router=SimpleNamespace(model_for=self._always(model)),
            resolver=SimpleNamespace(resolve=None),
            sessions=lambda: nullcontext(person),
            web=None,
        )
        self.services = services
        edition = SimpleNamespace(view=LibraryView(LIBRARY))
        app = FastAPI()
        app.include_router(assistant.router)
        app.dependency_overrides = {
            get_services: lambda: services,
            get_reading_room: lambda: SimpleNamespace(current=lambda library, user: edition),
            get_visitor: lambda: SimpleNamespace(library_id=uuid.uuid4(), user_id=self.user),
        }
        self.app = app
        self.http = httpx.AsyncClient(
            transport=httpx.ASGITransport(app=app), base_url="https://shelf.test"
        )

    @staticmethod
    def _always(model: FunctionModel):
        async def model_for(role, pace=None) -> FunctionModel:
            return model

        return model_for

    async def _whole(self, messages, info) -> ModelResponse:
        return ModelResponse([TextPart("".join([t async for t in self._model(messages, info)]))])

    async def _model(self, messages, info):
        self.told.append(info.instructions)
        self.tools.append({t.name for t in info.function_tools})
        self.heard.append(str([getattr(p, "content", "") for m in messages for p in m.parts]))
        if self.calls:
            name, args = self.calls.pop(0)
            yield {0: DeltaToolCall(name=name, json_args=json.dumps(args))}
            return
        for text in self.answer:
            yield text
            await asyncio.sleep(0)

    async def ask(self, text: str = "Where is Dune?", **form) -> str:
        answer = await self.http.post("/api/ask", data={"text": text, **form})
        events = [json.loads(line) for line in answer.text.splitlines()]
        assert events[-1].get("done"), events
        return "".join(e.get("text", "") for e in events)

    async def hang_up_on(self, text: str, **form) -> None:
        """Asks, and is gone as soon as something of the answer has come."""
        request = self.http.build_request("POST", "/api/ask", data={"text": text, **form})
        heard = asyncio.Event()
        coming = [{"type": "http.request", "body": request.read(), "more_body": False}]

        async def receive():
            if coming:
                return coming.pop()
            await heard.wait()
            return {"type": "http.disconnect"}

        async def send(message):
            if b'"text"' in message.get("body", b""):
                heard.set()
                await asyncio.sleep(3600)  # nobody takes the rest

        scope = {
            "type": "http",
            "method": "POST",
            "path": "/api/ask",
            "raw_path": b"/api/ask",
            "query_string": b"",
            "headers": [(k.lower(), v) for k, v in request.headers.raw],
        }
        await asyncio.wait_for(self.app(scope, receive, send), 5)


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
    assert "Manners:" in phone.told[0]
    assert "Frank Herbert" in phone.told[0]  # they all know the same books


@pytest.mark.parametrize("who", ["", "somebody-we-dropped"])
async def test_there_is_always_a_librarian(phone, who):
    await phone.ask(persona=who)
    assert characters_in(phone.told[0]) == ["nell"]


async def test_in_the_book_club_one_of_them_answers_and_knows_who_else_is_there(phone):
    more = {"thought": "loves the worms.", "since": "- Sam and Nell, yesterday: made up."}
    await phone.ask(persona="nell", others="sam,vimes", **more)
    assert characters_in(phone.told[0]) == ["nell"]
    assert "You are with Sam and Vimes" in phone.told[0]
    assert "loves the worms." in phone.told[0] and "made up." in phone.told[0]
    await phone.ask(persona="nell")
    assert "You are with" not in phone.told[1]


async def test_the_others_are_asked_by_themselves(phone):
    phone.answer = ['{"say": "Not to me.", "wants": 4}']
    asked = {"what": "reply", "who": "granny", "others": "vimes", "talk": "They: Any good?"}
    answer = await phone.http.post("/api/club", json={**asked, "last": "Vimes", "remark": "No."})
    assert answer.json() == {"say": "Not to me.", "wants": 4}
    assert characters_in(phone.heard[0].replace("\\n", "\n").replace("\\'", "'")) == ["granny"]
    phone.answer = ["Nothing to say."]
    answer = await phone.http.post("/api/club", json={**asked, "last": "Vimes", "remark": "No."})
    assert answer.status_code == 409


async def test_one_of_them_says_what_they_make_of_your_taste(phone):
    phone.answer = ['{"say": "Sand suits you.", "remember": ["Likes deserts"]}']
    answer = await phone.http.post("/api/taste", json={"who": "granny"})
    assert answer.json() == {"say": "Sand suits you.", "remember": ["Likes deserts"]}
    assert characters_in(phone.heard[0].replace("\\n", "\n").replace("\\'", "'")) == ["granny"]
    phone.answer = ["Nothing to say."]
    assert (await phone.http.post("/api/taste", json={"who": "granny"})).status_code == 409


async def test_somebody_else_can_take_over_halfway_a_conversation(phone):
    await phone.ask(persona="nell", conversation="tonight")
    await phone.ask("And who wrote it?", persona="sam", conversation="tonight")
    assert [characters_in(t) for t in phone.told] == [["nell"], ["sam"]]
    assert "Where is Dune?" in phone.heard[1]  # Sam knows what was asked before


async def test_what_the_phone_remembers_counts_for_a_server_that_doesnt(phone):
    """It began with a slip of paper in the book, or the server has started again since."""
    slip = [{"who": "vimes", "text": "Write the name down, man."}]
    slip.append({"who": "poirot", "to": "vimes", "text": "He had his reasons."})
    before = json.dumps([{"front": "It is about Dune", "heard": "(On a slip:)", "said": slip}])
    room = {"persona": "vimes", "conversation": "tonight", "before": before}
    await phone.ask("Why?", **room)
    assert "(It is about Dune)" in phone.heard[0]
    assert "Vimes: Write the name down, man." in phone.heard[0]
    assert "Poirot to Vimes: He had his reasons." in phone.heard[0]
    await phone.ask("Go on.", **room)
    assert phone.heard[1].count("Write the name down") == 1  # it knows by now

    await phone.ask("Why?", persona="nell", conversation="another", before=before)
    assert "others were talking with them" in phone.heard[2]
    await phone.ask("Why?", persona="nell", conversation="a third", before="not what it should be")


async def test_an_answer_that_was_stopped_halfway_still_counts(phone):
    """Somebody hangs up while it is being written, and asks on."""
    phone.answer = [LONG, "This is never heard."]
    await phone.hang_up_on("What is Dune about?", conversation="tonight")
    phone.answer = ["In the loft."]
    await phone.ask("And where is it?", conversation="tonight")
    assert "What is Dune about?" in phone.heard[1]
    assert LONG in phone.heard[1] and "never heard" not in phone.heard[1]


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


async def test_this_is_what_they_have_open(phone):
    """Nobody says the title of the book that is on their screen."""
    dune = next(w["id"] for w in LIBRARY["works"] if w["title"] == "Dune")
    screen = f"On their screen: the book Dune [book:{dune}] by Frank Herbert.\nA desert planet."
    await phone.ask("Did you like this?", screen=screen, conversation="tonight")
    await phone.ask("Who wrote it?", screen=screen, conversation="tonight")
    await phone.ask("And this?", screen="On their screen: the series Discworld.")
    first, second, third = phone.heard
    assert re.search(r"the book Dune \[b\d+\] by Frank Herbert\.\\+nA desert planet", first)
    assert second.count("the book Dune") == 2 and second.count("A desert planet") == 1
    assert "the series Discworld" in third and "Dune [b" not in third
    assert "[book:" not in first + second + third


async def test_the_wish_list_is_mentioned_right_beside_the_question_and_only_the_last(phone):
    await phone.ask("Put Emma on my wish list", conversation="tonight")
    await phone.ask("And another?", conversation="tonight")
    for heard in phone.heard:
        assert heard.count("[+Title | Author]") == 1
    assert phone.heard[1].index("Put Emma") < phone.heard[1].index("[+Title | Author]")


async def test_a_spine_they_may_mean_is_pointed_out_beside_the_question(phone, monkeypatch):
    spine = {"id": "i1", "kind": "book", "shelf": "s1", "label": "The Lost Symbol"}
    spine["where"] = {"room": "Study", "unit": "Oak bookcase", "shelf": "top"}
    monkeypatch.setitem(LIBRARY, "items", [spine])
    await phone.ask("Put the lost symbol on my wish list", conversation="tonight")
    await phone.ask("And another?", conversation="tonight")
    assert re.search(r"probably here: The Lost Symbol \[s\d+\]", phone.heard[0])
    assert phone.heard[1].count("probably here: The Lost Symbol") == 1


async def test_a_wish_goes_off_the_list_when_they_ask_for_that(phone):
    phone.answer = ["Dune Messiah [-Dune Messiah | Frank Herbert] is off your list."]
    answer = await phone.http.post("/api/ask", data={"text": "Take Dune Messiah off my list"})
    events = [json.loads(line) for line in answer.text.splitlines()]
    assert {"wish": {"title": "Dune Messiah", "author": "Frank Herbert", "off": True}} in events
    assert "[-" not in "".join(e.get("text", "") for e in events)


async def test_what_they_told_about_themselves_is_known_and_can_be_added_to(phone, monkeypatch):
    await phone.ask()
    assert "# What you know about them" in phone.told[0] and "Nothing yet." in phone.told[0]
    monkeypatch.setitem(LIBRARY, "memories", [{"id": "m-1", "text": "Reads in bed", "at": ""}])
    phone.answer = ["Good. [remember Likes ", "sand] [forget m1]"]
    answer = await phone.http.post("/api/ask", data={"text": "I like sand", "conversation": "a"})
    events = [json.loads(line) for line in answer.text.splitlines()]
    assert events[:-1] == [{"text": "Good."}, {"remember": "Likes sand"}, {"forget": "m-1"}]
    assert "\nm1 Reads in bed" in phone.told[1]
    monkeypatch.setitem(LIBRARY, "memories", [{"id": "m-2", "text": "Likes sand", "at": ""}])
    await phone.ask(conversation="a")
    assert "\nm2 Likes sand" in phone.told[2]  # m1 was the one that is gone


async def test_a_question_that_overtook_another_can_bring_its_photo_too(phone):
    file = io.BytesIO()
    Image.new("RGB", (40, 40)).save(file, "JPEG")
    photo = ("photo", ("photo.jpg", file.getvalue(), "image/jpeg"))
    for photos in ([], [photo], [photo, photo]):
        answer = await phone.http.post("/api/ask", data={"text": "Is it long?"}, files=photos)
        assert answer.status_code == 200
        assert phone.heard[-1].count("BinaryContent(") == len(photos)


async def test_a_large_library_knows_its_ornaments_as_well(phone, monkeypatch):
    monkeypatch.setitem(
        LIBRARY,
        "items",
        [
            {
                "id": "p1",
                "kind": "prop",
                "label": "Owl",
                "shelf": "s1",
                "where": {"room": "Loft", "unit": "Pine"},
            }
        ],
    )
    context = SimpleNamespace(deps=librarian_module.LibrarianDeps(view=LibraryView(LIBRARY)))
    found = librarian_module.search_library(context, "owl")
    assert found == [{"ornament": "o1", "name": "Owl", "where": "Loft, Pine", "how_many": 1}]
    assert context.deps.numbers == {"item:p1": 1}


async def test_a_library_too_large_to_know_by_heart_is_searched(phone, monkeypatch):
    await phone.ask()
    monkeypatch.setattr(librarian_module, "BY_HEART", 0)
    await phone.ask()
    by_heart, searching = phone.told
    assert "Frank Herbert" in by_heart and "Frank Herbert" not in searching
    assert "search_library" not in phone.tools[0]
    assert "search_library" in phone.tools[1]  # it would have nothing to go on otherwise


async def test_who_looks_something_up_says_so_and_the_page_is_not_read_again(phone):
    link = "https://books.example.com/tram"
    found = [{"link": link, "title": "The Quiet Tram", "snippet": "By nobody we know."}]
    page = [{"page_content": "A tram driver stops talking."}]
    http = httpx.MockTransport(
        lambda r: httpx.Response(200, json=found if r.url.path == "/search" else page)
    )
    phone.services.web = Web("http://search.test", httpx.AsyncClient(transport=http))
    phone.calls = [("search_web", {"query": "The Quiet Tram"}), ("read_web_page", {"link": link})]
    asked = {"text": "Is The Quiet Tram any good?", "conversation": "tram"}
    answer = await phone.http.post("/api/ask", data=asked)
    events = [json.loads(line) for line in answer.text.splitlines()]
    assert [e["doing"] for e in events if "doing" in e] == [
        "Looking on the web",
        "Reading about it on the web",
    ]
    (told,) = [e["found"] for e in events if "found" in e]
    assert told["pages"] == [{"url": link, "title": "The Quiet Tram"}]
    assert "By nobody we know." in told["notes"]
    assert "A tram driver stops talking." in phone.heard[-1]
    await phone.ask("And who wrote it?", conversation="tram")
    assert "By nobody we know." in phone.heard[-1]
    assert "A tram driver stops talking." not in phone.heard[-1]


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
    assert persona("sam").name == "Sam"
    assert persona("nobody") is persona(None) is DEFAULT
    assert [p.key for p in company("vimes, granny,vimes,nobody")] == ["vimes", "granny"]
    assert company("") == company(None) == company("nobody") == (DEFAULT,)
    assert len(company(",".join(PERSONAS))) == MOST


def test_with_every_question_they_have_other_things_on_their_mind():
    for guest in GUESTS:
        fresh = [[n for n in guest.notes if n in told(guest, turn)] for turn in range(9)]
        assert all(len(notes) == NOTES for notes in fresh), guest.key
        assert {n for notes in fresh for n in notes} >= set(guest.notes[:9])


@pytest.mark.parametrize(
    ("asked", "turn", "notes"),
    json.loads(Path(__file__).with_name("own_notes.json").read_text()),
)
def test_what_the_question_is_about_comes_to_mind_first(asked, turn, notes):
    own = [
        "The tower: a prisoner.",
        "The doors: half the evening.",
        "The eagles: nobody's servants.",
        "The films: the hat came out well.",
    ]
    assert on_their_mind(own, turn, asked) == notes


async def test_the_note_about_the_question_reaches_the_model_however_it_is_put(phone):
    for more in ["", "?", " then", " tho", "??"]:  # another turn each time
        await phone.ask(f"why didnt the eagles fly the ring there{more}", persona="gandalf")
    assert all("The eagles are nobody's servants" in told for told in phone.told)


def test_what_they_are_told_doesnt_teach_them_dashes():
    """A model writes the way it is written to, and nobody says a dash."""
    for p in PERSONAS.values():
        assert not re.search(r"\N{EM DASH}|\N{EN DASH}", briefing(p)), p.key


@pytest.mark.parametrize("key", ["nell", "vimes"])
def test_the_character_stands_closest_to_the_question(key):
    text = briefing(PERSONAS[key])
    assert text.index("Manners:") < text.index(PERSONAS[key].character)


def test_nobody_denies_that_it_is_an_ai():
    for p in PERSONAS.values():
        text = " ".join(briefing(p).split())
        assert "gets a plain and true answer: you are an AI" in text, p.key
        assert "never deny that you are an AI" in text, p.key


def test_everybody_has_a_life_except_the_plain_one():
    assert set(LIVES) == set(CHATS) == set(PERSONAS) - {"plain"}
    for p in PERSONAS.values():
        text = briefing(p)
        assert (LIFE in text) == (p.key != "plain")
        assert "—" not in life(p)


def test_everybody_with_a_character_has_books_they_do_not_like() -> None:
    for who in PERSONAS.values():
        assert bool(who.against) == (who.key != "plain")
        assert ("can't stand" in manner(who)) == bool(who.against)
    assert "Lolita" in manner(PERSONAS["vimes"])


def test_what_they_are_told_about_themselves_is_said_to_them() -> None:
    """Notes that speak of "Vimes" and "him" come back as "Vimes likes that", said by Vimes."""
    for who in PERSONAS.values():
        told_so = f"{manner(who)} {' '.join(who.notes)}"
        assert not re.search(rf"\b{who.called}\b(?! is Latin|\")", told_so), who.key
