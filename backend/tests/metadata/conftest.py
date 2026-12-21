"""Shared fixtures for the metadata adapter tests.

No test here touches the network except those marked ``live`` (skipped unless
``SHELF_LIVE_TESTS=1``). Everything else goes through ``httpx.MockTransport`` with the
JSON in ``fixtures/``, written to match each API's documented response shape. Ids and
ISBNs in the fixtures are illustrative (ISBN checksums are valid), not copied from the
live services.
"""

from __future__ import annotations

import json
import os
from collections.abc import AsyncIterator, Callable
from pathlib import Path
from typing import Any

import httpx
import pytest

from shelf.metadata.base import RetryPolicy, create_http_client

FIXTURES = Path(__file__).parent / "fixtures"

type Responder = Callable[[httpx.Request], httpx.Response]


class Router:
    """Fake HTTP server for ``httpx.MockTransport``, routing on method + URL without query.

    Several responders for one route are served in order; the last one then repeats.
    Unknown routes get a 404. Every request is recorded in :attr:`requests`.
    """

    def __init__(self) -> None:
        self._routes: dict[tuple[str, str], list[Responder]] = {}
        self.requests: list[httpx.Request] = []

    @staticmethod
    def reply(
        payload: Any = None, status: int = 200, headers: dict[str, str] | None = None
    ) -> Responder:
        """A responder returning ``payload`` as JSON with ``status``."""

        def respond(request: httpx.Request) -> httpx.Response:
            return httpx.Response(status, json=payload, headers=headers)

        return respond

    def on(self, method: str, url: str, *responders: Responder) -> None:
        """Register responders for ``method url`` (URL without query string)."""
        self._routes[(method, url)] = list(responders)

    def json(self, method: str, url: str, payload: Any, status: int = 200) -> None:
        """Shortcut: always answer ``method url`` with ``payload``."""
        self.on(method, url, self.reply(payload, status))

    def calls(self, url: str) -> list[httpx.Request]:
        """Recorded requests to ``url`` (any method, any query string)."""
        return [r for r in self.requests if _bare_url(r) == url]

    async def __call__(self, request: httpx.Request) -> httpx.Response:
        self.requests.append(request)
        responders = self._routes.get((request.method, _bare_url(request)))
        if not responders:
            return httpx.Response(404, json={"error": "no route"})
        responder = responders.pop(0) if len(responders) > 1 else responders[0]
        return responder(request)


def _bare_url(request: httpx.Request) -> str:
    url = request.url
    port = f":{url.port}" if url.port else ""
    return f"{url.scheme}://{url.host}{port}{url.path}"


@pytest.fixture
def load_fixture() -> Callable[[str], Any]:
    """Load ``fixtures/<name>.json``."""

    def load(name: str) -> Any:
        return json.loads((FIXTURES / f"{name}.json").read_text(encoding="utf-8"))

    return load


@pytest.fixture
def router() -> Router:
    return Router()


@pytest.fixture
async def client(router: Router) -> AsyncIterator[httpx.AsyncClient]:
    """Metadata HTTP client whose transport is the fake :class:`Router`."""
    async with create_http_client(transport=httpx.MockTransport(router)) as http:
        yield http


@pytest.fixture
def no_wait() -> RetryPolicy:
    """Retry policy without backoff delays, for tests of retry behaviour."""
    return RetryPolicy(attempts=3, backoff_base=0.0, jitter=0.0)


@pytest.fixture
async def live_client() -> AsyncIterator[httpx.AsyncClient]:
    """A real client, for ``live`` tests only."""
    async with create_http_client(timeout=30.0) as http:
        yield http


@pytest.fixture(autouse=True)
def _skip_live_unless_enabled(request: pytest.FixtureRequest) -> None:
    if request.node.get_closest_marker("live") and os.environ.get("SHELF_LIVE_TESTS") != "1":
        pytest.skip("calls a real external service; set SHELF_LIVE_TESTS=1 to run")
