"""Looking something up on the web: the service that does it, and who gets to use it when."""

import json
from pathlib import Path

import httpx
import pytest
from pydantic import ValidationError
from pydantic_ai import ModelResponse, TextPart, ToolCallPart
from pydantic_ai.models.function import AgentInfo, FunctionModel

from shelf.ai.lens import search_isbn
from shelf.ai.librarian import LibrarianDeps, librarian
from shelf.ai.models import (
    LocalModelUnavailable,
    ModelRouter,
    ModelsConfig,
    Role,
    WebSearchConfig,
    WhenLocalDown,
)
from shelf.ai.personas import PERSONAS
from shelf.ai.popups import Asked, look_up
from shelf.ai.web import ENOUGH, NO_WEB, NOTHING, PAGE, SNIPPET, STRANGERS, Web, WebSilent, public
from shelf.services.library_view import LibraryView

EMMA = '{"books": [{"title": "Emma", "confidence": 1}]}'
BLOG = "https://books.example.com/the-quiet-tram"
EXAMPLE = Path(__file__).resolve().parents[2] / "config" / "models.example.yaml"
CONFIG = WebSearchConfig(url="http://search.test:8091/", token_env="WEB_TOKEN")
HOME = LibraryView(json.loads(Path(__file__).with_name("pointers.json").read_text())["snapshot"])


class Service:
    """The search service, with one page about one book."""

    def __init__(self, status: int = 200, text: str = "A tram driver stops talking. " * 40) -> None:
        self.status, self.text, self.asked = status, text, []
        self.results = [{"link": BLOG, "title": "The  Quiet Tram", "snippet": text}]

    def answer(self, request: httpx.Request) -> httpx.Response:
        if self.status == 0:
            raise httpx.ConnectError("refused", request=request)
        assert request.headers["authorization"] == "Bearer secret"
        self.asked.append((request.url.path, json.loads(request.content)))
        if request.url.path == "/search":
            return httpx.Response(self.status, json=self.results)
        page = {"page_content": self.text, "metadata": {"source": BLOG, "title": ""}}
        return httpx.Response(self.status, json=[page] if self.text else [])

    def web(self) -> Web:
        http = httpx.AsyncClient(transport=httpx.MockTransport(self.answer))
        web = Web.of(CONFIG, http, {"WEB_TOKEN": "secret"})
        assert web
        return web


class Looker:
    """A model that takes these steps, one after the other, and then says something."""

    def __init__(self, *steps: tuple[str, dict], says: str = "It is about a tram driver.") -> None:
        self.steps, self.says = list(steps), says
        self.offered: dict[str, str] = {}
        self.told: list[str] = []

    def model(self) -> FunctionModel:
        def answer(messages, info: AgentInfo) -> ModelResponse:
            self.offered = {t.name: t.description or "" for t in info.function_tools}
            self.told += [p.content for p in messages[-1].parts if p.part_kind == "tool-return"]
            if self.steps:
                name, args = self.steps.pop(0)
                return ModelResponse(parts=[ToolCallPart(name, args)])
            return ModelResponse(parts=[TextPart(self.says)])

        return FunctionModel(answer)


async def ask(looker: Looker, web: Web | None, asked: str = "Any good?", **more) -> str:
    deps = LibrarianDeps(view=HOME, web=web, asked=asked, **more)
    return (await librarian.run(asked, model=looker.model(), deps=deps)).output


SEARCH = ("search_web", {"query": "The Quiet Tram novel"})
READ = ("read_web_page", {"link": BLOG})


async def test_a_librarian_looks_up_a_book_and_hears_that_strangers_wrote_it():
    service, looker = Service(), Looker(SEARCH, READ)
    assert await ask(looker, service.web()) == "It is about a tram driver."
    assert service.asked == [
        ("/search", {"query": "The Quiet Tram novel", "count": 5}),
        ("/fetch", {"urls": [BLOG]}),
    ]
    found, page = looker.told
    assert found.startswith(f"{STRANGERS}\n\nThe Quiet Tram\n{BLOG}\nA tram driver stops talking.")
    assert len(found) < len(STRANGERS) + SNIPPET + 100
    assert page.startswith(STRANGERS)


async def test_a_long_page_is_cut_for_a_model_that_can_not_read_much():
    looker = Looker(SEARCH, READ)
    await ask(looker, Service(text="word " * 9000).web())
    assert PAGE < len(looker.told[1]) < PAGE + len(STRANGERS) + 10


async def test_the_web_is_only_offered_where_there_is_one():
    looker = Looker()
    await ask(looker, None)
    assert "look_up_book" in looker.offered and "search_web" not in looker.offered
    await ask(looker, Service().web())
    assert "look_up_book" not in looker.offered
    assert {"search_web", "read_web_page", "book_details"} <= looker.offered.keys()
    assert "Not for books you know well" in looker.offered["search_web"]
    assert "news about a writer" in looker.offered["search_web"]


@pytest.mark.parametrize("quick", [{"voice": True}, {"club": (PERSONAS["vimes"],)}])
async def test_somebody_who_waits_for_it_does_not_wait_for_pages(quick):
    looker = Looker(SEARCH, SEARCH, SEARCH)
    await ask(looker, Service().web(), **quick)
    assert "search_web" in looker.offered and "read_web_page" not in looker.offered
    assert looker.told[2] == ENOUGH


async def test_it_stops_looking_after_a_few_times():
    service, looker = Service(), Looker(*[SEARCH] * 4, *[READ] * 3)
    await ask(looker, service.web())
    assert [path for path, _ in service.asked] == ["/search"] * 3 + ["/fetch"] * 2
    assert looker.told[3] == looker.told[6] == ENOUGH


@pytest.mark.parametrize("status", [0, 401, 500])
async def test_without_an_answer_they_go_by_what_they_know(status):
    service, looker = Service(status), Looker(SEARCH, SEARCH, says="I don't know that one.")
    assert await ask(looker, service.web()) == "I don't know that one."
    assert looker.told == [NO_WEB, ENOUGH]  # and nobody waits for it twice


async def test_nothing_found_is_said_too():
    service, looker = Service(text=""), Looker(SEARCH)
    service.results = []
    await ask(looker, service.web())
    assert looker.told == [NOTHING]


async def test_only_a_page_that_was_found_or_given_is_read():
    theirs = "https://shop.example.com/a?b=1"
    service = Service()
    service.results += [{"link": "http://192.168.1.1/", "title": "Router", "snippet": ""}]
    looker = Looker(
        SEARCH,
        *[
            ("read_web_page", {"link": link})
            for link in (f"{BLOG}?told=their-name", "http://192.168.1.1/", f"{theirs}/")
        ],
    )
    await ask(looker, service.web(), f"What do you make of {theirs}?")
    assert "192.168" not in looker.told[0]
    assert all(told.startswith("Only a page") for told in looker.told[1:3])
    assert [asked for path, asked in service.asked if path == "/fetch"] == [
        {"urls": [f"{theirs}/"]}
    ]


@pytest.mark.parametrize(
    ("link", "is_public"),
    [
        (BLOG, True),
        ("http://example.co.za:80/x", True),
        ("https://xn--bcher-kva.example/", True),
        ("ftp://example.com/x", False),
        ("file:///etc/passwd", False),
        ("javascript:alert(1)", False),
        ("http://localhost:8000/", False),
        ("http://db/", False),
        ("http://127.0.0.1/", False),
        ("http://2130706433/", False),
        ("http://127.1/", False),
        ("http://0x7f.0x1/", False),
        ("http://[::1]/", False),
        ("http://printer.local/", False),
        ("http://machine.some-net.ts.net/", False),
        ("https://example.com:8443/", False),
        ("https://name:word@example.com/", False),
        ("https://example.com:port/", False),
        ("", False),
    ],
)
def test_only_ordinary_sites(link, is_public):
    assert public(link) is is_public


async def test_a_link_with_brackets_is_read_whole():
    theirs = "https://site.example.com/wiki/Dune_(novel)"
    service, looker = Service(), Looker(("read_web_page", {"link": theirs}))
    await ask(looker, service.web(), f"Is this right (see {theirs})?")
    assert service.asked == [("/fetch", {"urls": [theirs]})]


@pytest.mark.parametrize("token", ["secret\nOTHER=word", "secret word", "s\u00e9cret"])
async def test_a_token_is_never_in_the_log(token, caplog):
    def answer(request: httpx.Request) -> httpx.Response:
        assert "authorization" not in request.headers
        return httpx.Response(401)

    http = httpx.AsyncClient(transport=httpx.MockTransport(answer))
    with pytest.raises(WebSilent):
        await Web.of(CONFIG, http, {"WEB_TOKEN": token}).search("x")
    assert "WEB_TOKEN" in caplog.text and "401" in caplog.text
    assert "cret" not in caplog.text


async def test_a_token_with_a_line_end_behind_it_is_fine():
    http = httpx.AsyncClient(transport=httpx.MockTransport(Service().answer))
    assert await Web.of(CONFIG, http, {"WEB_TOKEN": "secret\n"}).search("x")


async def test_an_answer_that_makes_no_sense_is_no_answer():
    def web(answer: httpx.Response) -> Web:
        http = httpx.AsyncClient(transport=httpx.MockTransport(lambda _: answer))
        return Web("http://search.test", http)

    assert await web(httpx.Response(200, json={"error": "no"})).search("x") == []
    assert await web(httpx.Response(200, json=[None, {"link": None}])).search("x") == []
    assert await web(httpx.Response(200, json=[])).read(BLOG) == ""
    with pytest.raises(WebSilent):
        await web(httpx.Response(200, text="<html>")).search("x")


async def test_a_number_and_a_popup_book_are_looked_up_with_the_service_too():
    service, looker = (
        Service(),
        Looker(SEARCH, says=EMMA),
    )
    found = await search_isbn("9781485701156", looker.model(), "Pearson", service.web())
    assert [b.title for b in found.books] == ["Emma"]
    looker = Looker(SEARCH, READ, says="Yuri treats Lara's mother.")
    notes = await look_up(Asked("The Quiet Tram"), looker.model(), service.web())
    assert notes == "Yuri treats Lara's mother."
    assert set(looker.offered) == {"search_web", "read_web_page"}


def settings(**web_search) -> ModelsConfig:
    config = ModelsConfig.load(EXAMPLE)
    return ModelsConfig.model_validate({**config.model_dump(), "web_search": web_search or None})


def test_there_is_no_web_until_somebody_fills_in_where_it_is():
    assert ModelsConfig.load(EXAMPLE).web_search is None
    assert settings(url="", token_env="WEB_TOKEN").web_search is None  # as in docker-compose.yml
    assert Web.of(None, httpx.AsyncClient()) is None
    with pytest.raises(ValidationError):
        settings(url="search-host:8091")


async def test_with_the_service_the_model_at_home_searches_as_well():
    up = httpx.MockTransport(lambda _: httpx.Response(200, json={"data": []}))
    config = settings(url="http://search.test:8091")
    router = ModelRouter(config, env={}, http_client=httpx.AsyncClient(transport=up))
    model = await router.searcher_for(Role.LIBRARIAN)
    assert model and model.model_name == config.endpoints["local-qwen"].model
    down = httpx.MockTransport(lambda _: httpx.Response(500))
    config.roles[Role.LIBRARIAN].when_local_down = WhenLocalDown.WAIT
    router = ModelRouter(config, env={}, http_client=httpx.AsyncClient(transport=down))
    with pytest.raises(LocalModelUnavailable):
        await router.model_for(Role.LIBRARIAN)
    assert await router.searcher_for(Role.LIBRARIAN) is None


async def test_what_only_the_web_can_tell_is_not_guessed():
    with pytest.raises(WebSilent):
        await search_isbn(
            "9781485701156", Looker(SEARCH, says=EMMA).model(), web=Service(500).web()
        )
    with pytest.raises(WebSilent):
        await look_up(Asked("The Quiet Tram"), Looker(SEARCH).model(), Service(0).web())
