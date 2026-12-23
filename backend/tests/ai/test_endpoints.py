"""Model servers that hang, drop the line or talk nonsense, as seen by somebody with a question.

Two real servers on this machine stand in for the model at home and the one in the cloud.
"""

import asyncio
import json
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

import pytest

from shelf.ai.lens import read_lens, search_isbn
from shelf.ai.librarian import LibrarianDeps, librarian
from shelf.ai.models import ModelRouter, ModelsConfig, Role, build_endpoint_model
from shelf.services.library_view import LibraryView

EXAMPLE = Path(__file__).resolve().parents[2] / "config" / "models.example.yaml"
PHOTO = b"\xff\xd8\xff\xe0 a photo"
HANGS, HANGS_UP = "hangs", "hangs up"
SOON = 10  # seconds, far less than a server that hangs keeps the line open


class ModelServer:
    """Gives its answers one by one, and the last one from then on."""

    def __init__(self, *answers) -> None:
        self.answers = list(answers)
        self.asked: list[dict] = []
        self.closing = threading.Event()
        server = self

        class Handler(BaseHTTPRequestHandler):
            def log_message(self, *args) -> None:
                pass

            def do_GET(self) -> None:
                self.send(200, "application/json", json.dumps({"data": []}))

            def do_POST(self) -> None:
                question = json.loads(self.rfile.read(int(self.headers["Content-Length"])))
                server.asked.append(question)
                answers = server.answers
                answer = answers.pop(0) if len(answers) > 1 else answers[0]
                if answer == HANGS:
                    server.closing.wait(60)
                elif answer != HANGS_UP:
                    self.send(*(answer(question) if callable(answer) else answer))

            def send(self, status: int, kind: str, body: str) -> None:
                self.send_response(status)
                self.send_header("Content-Type", kind)
                self.send_header("Content-Length", str(len(body.encode())))
                self.end_headers()
                self.wfile.write(body.encode())

        self.http = ThreadingHTTPServer(("127.0.0.1", 0), Handler)
        self.url = f"http://127.0.0.1:{self.http.server_port}/v1"

    def __enter__(self) -> "ModelServer":
        threading.Thread(target=self.http.serve_forever, args=(0.01,), daemon=True).start()
        return self

    def __exit__(self, *exc) -> None:
        self.closing.set()
        self.http.shutdown()
        self.http.server_close()


def completion(question: dict, message: dict, finish: str) -> tuple[int, str, str]:
    choice = {"index": 0, "finish_reason": finish}
    shared = {"id": "x", "created": 1, "model": question["model"], "provider": "Somewhere"}
    if question.get("stream"):
        chunk = {**shared, "object": "chat.completion.chunk"}
        chunk["choices"] = [{**choice, "delta": message}]
        return 200, "text/event-stream", f"data: {json.dumps(chunk)}\n\ndata: [DONE]\n\n"
    answer = {**shared, "object": "chat.completion", "choices": [{**choice, "message": message}]}
    return 200, "application/json", json.dumps(answer)


def says(text: str, finish: str = "stop"):
    """The model writes plain text."""
    return lambda q: completion(q, {"role": "assistant", "content": text}, finish)


def fills_in(arguments: str, finish: str = "tool_calls"):
    """The model fills in the form it was given; ``arguments`` is what arrives of it."""

    def answer(question: dict) -> tuple[int, str, str]:
        name = question["tools"][0]["function"]["name"]
        call = {"id": "c1", "type": "function", "index": 0}
        call["function"] = {"name": name, "arguments": arguments}
        return completion(question, {"role": "assistant", "tool_calls": [call]}, finish)

    return answer


def books(*titles: str) -> str:
    return json.dumps({"books": [{"title": t, "authors": [], "confidence": 0.9} for t in titles]})


def failure(status: int) -> tuple[int, str, str]:
    return status, "application/json", json.dumps({"error": {"message": "out of memory"}})


HALF_AN_ANSWER = '{"books": [{"title": "Du'


def router_with(
    home: ModelServer, cloud: ModelServer, key: str | None = "k", **settings
) -> ModelRouter:
    config = ModelsConfig.model_validate(
        {
            "allowed_cloud_models": ["cloud/model"],
            "endpoints": {
                "home": {
                    "kind": "openai_compatible",
                    "base_url": home.url,
                    "model": "home-model",
                    "local": True,
                    "settings": {"max_retries": 0, **settings},
                },
                "cloud": {
                    "kind": "openrouter",
                    "web_search": True,
                    "base_url": cloud.url,
                    "model": "cloud/model",
                    "api_key_env": "CLOUD_KEY",
                },
            },
            "roles": {"librarian": {"chain": ["home", "cloud"]}},
        }
    )
    return ModelRouter(config, env={"CLOUD_KEY": key} if key else {})


async def model_with(home: ModelServer, cloud: ModelServer, key: str | None = "k", **settings):
    return await router_with(home, cloud, key, **settings).model_for(Role.LIBRARIAN)


async def titles_seen(home: ModelServer, cloud: ModelServer, **more) -> list[str]:
    reading = await read_lens(PHOTO, await model_with(home, cloud, **more))
    return [b.title for b in reading.books]


async def test_the_cloud_is_left_alone_while_the_model_at_home_answers():
    with ModelServer(fills_in(books("Dune"))) as home, ModelServer(failure(500)) as cloud:
        assert await titles_seen(home, cloud) == ["Dune"]
        assert cloud.asked == []
        assert "data:image/jpeg;base64,/9j/4CBh" in json.dumps(home.asked)  # it got the photo


@pytest.mark.parametrize(
    "trouble",
    [
        HANGS_UP,
        failure(500),
        failure(400),
        (200, "text/html", "<html>Bad gateway</html>"),
        (200, "application/json", '{"id": "x", "object": "chat.completion", "choi'),
        (200, "application/json", json.dumps({"error": {"message": "all slots are busy"}})),
    ],
    ids=["hangs up", "crashes", "refuses", "talks HTML", "stops halfway", "answers an error"],
)
async def test_the_next_model_takes_over_from_one_that_fails(trouble):
    with ModelServer(trouble) as home, ModelServer(fills_in(books("Dune"))) as cloud:
        assert await titles_seen(home, cloud) == ["Dune"]
        assert (len(home.asked), len(cloud.asked)) == (1, 1)


async def test_the_next_model_takes_over_from_one_that_never_answers():
    with ModelServer(HANGS) as home, ModelServer(fills_in(books("Dune"))) as cloud:
        async with asyncio.timeout(SOON):
            assert await titles_seen(home, cloud, request_timeout=0.3) == ["Dune"]


async def test_the_librarian_answers_too_when_the_first_model_hangs():
    empty = {"works": [], "authors": [], "copies": [], "items": [], "series": [], "states": []}
    deps = LibrarianDeps(view=LibraryView({**empty, "rooms": [], "units": []}))
    with ModelServer(HANGS) as home, ModelServer(says("No, it isn't here.")) as cloud:
        model = await model_with(home, cloud, first_event_timeout=0.3)
        async with (
            asyncio.timeout(SOON),
            librarian.run_stream("Do we have Dune?", deps=deps, model=model) as answer,
        ):
            assert await answer.get_output() == "No, it isn't here."


@pytest.mark.parametrize(
    "slip",
    [
        fills_in(HALF_AN_ANSWER),
        fills_in('{"books": [{"name": "Dune"}]}'),
        fills_in('{"books": [{"title": "Dune", "confidence": "very"}]}'),
        says("I can see a book called Dune."),
        says(""),
    ],
    ids=["breaks off", "other words", "no number", "prose", "silence"],
)
async def test_an_answer_that_makes_no_sense_is_asked_for_again(slip):
    with ModelServer(slip, fills_in(books("Dune"))) as home, ModelServer(failure(500)) as cloud:
        assert await titles_seen(home, cloud) == ["Dune"]
        assert len(home.asked) == 2


async def test_the_answer_may_come_as_text_instead_of_a_filled_in_form():
    with ModelServer(says(books("Dune", "Emma"))) as home, ModelServer(failure(500)) as cloud:
        assert await titles_seen(home, cloud) == ["Dune", "Emma"]


async def test_the_next_model_takes_over_when_an_answer_runs_into_the_token_limit():
    cut_off = fills_in(HALF_AN_ANSWER, finish="length")
    with ModelServer(cut_off) as home, ModelServer(fills_in(books("Dune"))) as cloud:
        assert await titles_seen(home, cloud) == ["Dune"]


async def test_the_model_at_home_works_without_a_key_for_the_cloud():
    with ModelServer(fills_in(books("Dune"))) as home, ModelServer(failure(401)) as cloud:
        assert await titles_seen(home, cloud, key=None) == ["Dune"]


async def test_a_number_goes_to_the_web_with_the_model_that_can_search():
    with ModelServer(failure(500)) as home, ModelServer(says(books("Emma"))) as cloud:
        model = await router_with(home, cloud).searcher_for(Role.LIBRARIAN)
        found = await search_isbn("9781485701156", model, "Pearson")
        assert [b.title for b in found.books] == ["Emma"]
        assert home.asked == []
        (question,) = cloud.asked
        (tool,) = question["tools"]
        assert "web_search" in tool["type"]
        # Made to fill in a form, it would answer before it has searched.
        assert question.get("tool_choice") in (None, "auto")


def test_the_example_settings_give_up_on_a_model_at_home_that_hangs():
    config = ModelsConfig.load(EXAMPLE)
    settings = build_endpoint_model(config, "local-qwen", env={}).settings
    # A full shelf takes a slow model a few minutes, never ten.
    assert settings.get("request_timeout", settings.get("timeout", 600)) <= 300
