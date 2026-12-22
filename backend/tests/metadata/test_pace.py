"""How hard each book site is asked when many requests start at the same moment.

Nothing leaves the machine and nobody waits: every request has its own clock, which only moves
when it is held back, and notes how many seconds after the start it goes out.
"""

import asyncio
from collections import defaultdict
from contextvars import ContextVar
from functools import partial

import httpx
import pytest

from shelf.metadata import base
from shelf.metadata.base import create_http_client
from shelf.metadata.openlibrary import OpenLibrarySource

OPEN_LIBRARY = "openlibrary.org"


@pytest.fixture
def departures(monkeypatch):
    left: dict[str, list[float]] = defaultdict(list)
    clock = ContextVar("clock", default=0.0)

    async def sleep(seconds: float) -> None:
        await asyncio.sleep(0)  # the other requests go on meanwhile
        clock.set(clock.get() + seconds)

    async def depart(self, request: httpx.Request) -> httpx.Response:
        left[request.url.host].append(round(clock.get(), 2))
        if request.url.path.startswith("/isbn/"):
            return httpx.Response(302, headers={"Location": "/books/OL1M.json"}, request=request)
        return httpx.Response(200, json={"title": "Dune"}, request=request)

    monkeypatch.setattr(httpx.AsyncHTTPTransport, "handle_async_request", depart)
    monkeypatch.setattr(base, "Pace", partial(base.Pace, clock=clock.get, sleep=sleep))
    return left


def synopses(source: OpenLibrarySource, count: int) -> list:
    return [source.work_description(f"/works/OL{n}W") for n in range(count)]


@pytest.mark.parametrize(
    ("contact", "expected"),
    [
        (None, [0, 0, 0, 0, 0, 1, 2, 3, 4, 5]),
        ("library@example.org", [0, 0, 0, 0, 0, 0.33, 0.67, 1, 1.33, 1.67]),
    ],
    ids=["nameless", "with an address"],
)
async def test_open_library_gets_a_short_burst_and_then_its_own_pace(departures, contact, expected):
    async with create_http_client(contact=contact) as http:
        # A scan and the background work each have their own source, but share what is allowed.
        scan, background = OpenLibrarySource(http), OpenLibrarySource(http)
        await asyncio.gather(*synopses(scan, 5), *synopses(background, 5))
    assert sorted(departures[OPEN_LIBRARY]) == expected


async def test_a_record_behind_a_redirect_counts_twice(departures):
    async with create_http_client() as http:
        await asyncio.gather(*(OpenLibrarySource(http).by_isbn("9780441013593") for _ in range(4)))
    assert sorted(departures[OPEN_LIBRARY]) == [0, 0, 0, 0, 0, 1, 2, 3]


async def test_the_other_sites_do_not_wait_for_open_library(departures):
    async with create_http_client() as http:
        others = [f"https://{host}/x" for host in ("query.wikidata.org", "covers.openlibrary.org")]
        await asyncio.gather(
            *synopses(OpenLibrarySource(http), 20), *(http.get(url) for url in others * 6)
        )
    assert max(departures[OPEN_LIBRARY]) == 15
    assert departures["query.wikidata.org"] == [0] * 6
    assert departures["covers.openlibrary.org"] == [0] * 6


async def test_somebody_in_a_shop_goes_first_and_the_background_makes_up_for_it(departures):
    async with create_http_client() as http:
        background = OpenLibrarySource(http)
        await asyncio.gather(*synopses(background, 10))
        await OpenLibrarySource(http, urgent=True).work_description("/works/OL100W")
        assert departures[OPEN_LIBRARY][-1] == 0
        await background.work_description("/works/OL101W")
    assert departures[OPEN_LIBRARY][-1] == 7  # its own turn, and one more
