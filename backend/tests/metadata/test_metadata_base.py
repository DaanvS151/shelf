import asyncio
from datetime import UTC, datetime

import httpx
import pytest

from shelf.metadata.base import (
    USER_AGENT,
    BookQuery,
    DescriptionSource,
    InMemoryCache,
    MetadataSource,
    MetadataSourceError,
    Pace,
    RetryPolicy,
    SourceHttp,
    create_http_client,
    make_cache_key,
    parse_retry_after,
)
from shelf.metadata.googlebooks import GoogleBooksSource
from shelf.metadata.openlibrary import OpenLibrarySource
from shelf.metadata.text import fold, normalize_language, parse_year, strip_html
from shelf.metadata.wikidata import WikidataSource

URL = "https://api.example.test/thing"


# --------------------------------------------------------------------------- text helpers


def test_fold_strips_accents_case_and_punctuation() -> None:
    assert fold("Saša Stanišić") == "sasa stanisic"
    assert fold("Émile ZOLA") == "emile zola"
    assert fold("L\u2019Assommoir!") == "l assommoir"
    assert fold("Pride & Prejudice") == "pride and prejudice"
    assert fold("Søren Kierkegaard, Straße") == "soren kierkegaard strasse"
    # Non-Latin letters survive (accents are still folded, symmetrically on both sides).
    assert fold("Война и мир") == fold("ВОИНА И МИР") == "воина и мир"


@pytest.mark.parametrize(
    ("code", "expected"),
    [
        ("eng", "en"),
        ("/languages/ger", "de"),
        ("afr", "af"),
        ("en-GB", "en"),
        ("NL", "nl"),
        ("xyz", "xyz"),
        ("", None),
        ("english", None),
        (None, None),
    ],
)
def test_normalize_language(code: str | None, expected: str | None) -> None:
    assert normalize_language(code) == expected


@pytest.mark.parametrize(
    ("value", "expected"),
    [
        ("October 1, 1988", 1988),
        ("2005-05-01", 2005),
        ("c1975", 1975),
        ("1983-11-24T00:00:00Z", 1983),
        ("-0800-01-01T00:00:00Z", -800),
        (1999, 1999),
        ("unknown", None),
        (None, None),
    ],
)
def test_parse_year(value: str | int | None, expected: int | None) -> None:
    assert parse_year(value) == expected


def test_strip_html() -> None:
    text = "<p>First <b>bold</b> &amp; more.</p><p>Second<br/>line</p>"
    assert strip_html(text) == "First bold & more.\nSecond\nline"


# --------------------------------------------------------------------------- BookQuery


def test_book_query_normalises_inputs() -> None:
    query = BookQuery(
        title="  The   Hobbit ", author="", isbn="0-14-003094-8", languages=["eng", "en", "afr"]
    )
    assert query.title == "The Hobbit"
    assert query.author is None
    assert query.isbn13 == "9780140030945"
    assert query.languages == ["en", "af"]
    assert query.has_text()


def test_book_query_invalid_isbn_and_no_text() -> None:
    query = BookQuery(isbn="0140030947")
    assert query.isbn13 is None
    assert not query.has_text()


def test_sources_satisfy_protocols() -> None:
    client = httpx.AsyncClient()
    sources = [OpenLibrarySource(client), WikidataSource(client), GoogleBooksSource(client)]
    assert all(isinstance(s, MetadataSource) for s in sources)
    assert isinstance(sources[0], DescriptionSource)
    assert not isinstance(sources[1], DescriptionSource)


# --------------------------------------------------------------------------- cache


class FakeClock:
    def __init__(self) -> None:
        self.now = 1000.0

    def __call__(self) -> float:
        return self.now


async def test_in_memory_cache_expiry() -> None:
    clock = FakeClock()
    cache = InMemoryCache(default_ttl=10, clock=clock)
    await cache.set("a", {"x": 1})
    await cache.set("b", [1], ttl=100)
    assert await cache.get("a") == {"x": 1}
    clock.now += 11
    assert await cache.get("a") is None
    assert await cache.get("b") == [1]
    assert await cache.get("missing") is None


async def test_in_memory_cache_evicts_least_recently_used() -> None:
    cache = InMemoryCache(max_entries=2)
    await cache.set("a", 1)
    await cache.set("b", 2)
    await cache.get("a")  # "b" is now least recently used
    await cache.set("c", 3)
    assert len(cache) == 2
    assert await cache.get("b") is None
    assert await cache.get("a") == 1
    await cache.clear()
    assert len(cache) == 0


def test_cache_key_is_stable_and_hides_secrets() -> None:
    a = make_cache_key("gb", "get", URL, params={"q": "x", "key": "secret1"}, exclude={"key"})
    b = make_cache_key("gb", "GET", URL, params={"key": "secret2", "q": "x"}, exclude={"key"})
    c = make_cache_key("gb", "GET", URL, params={"q": "y"})
    assert a == b != c
    assert "secret" not in a
    assert a.startswith("metadata:gb:")


# --------------------------------------------------------------------------- retry


def test_retry_policy_delays() -> None:
    policy = RetryPolicy(backoff_base=1.0, backoff_max=8.0, jitter=0.0)
    assert policy.delay(1) == 1.0
    assert policy.delay(3) == 4.0
    assert policy.delay(10) == 8.0
    assert policy.delay(1, retry_after=3.0) == 3.0
    assert policy.delay(1, retry_after=60.0) is None  # too long: give up


def test_parse_retry_after() -> None:
    now = datetime(2026, 1, 1, 12, 0, 0, tzinfo=UTC)
    assert parse_retry_after("5") == 5.0
    assert parse_retry_after("Thu, 01 Jan 2026 12:00:30 GMT", now=now) == 30.0
    assert parse_retry_after("soon") is None
    assert parse_retry_after(None) is None


# --------------------------------------------------------------------------- SourceHttp


async def test_client_sends_generic_user_agent(router, client) -> None:
    router.json("GET", URL, {"ok": True})
    http = SourceHttp(client, "test")
    assert await http.get_json(URL) == {"ok": True}
    user_agent = router.requests[0].headers["User-Agent"]
    assert user_agent == USER_AGENT
    assert "@" not in user_agent


async def test_retries_on_5xx_then_succeeds(router, client) -> None:
    sleeps: list[float] = []

    async def fake_sleep(seconds: float) -> None:
        sleeps.append(seconds)

    router.on("GET", URL, router.reply(status=503), router.reply(status=502), router.reply([1]))
    http = SourceHttp(client, "test", retry=RetryPolicy(jitter=0.0), sleep=fake_sleep)
    assert await http.get_json(URL) == [1]
    assert len(router.requests) == 3
    assert sleeps == [0.5, 1.0]


async def test_honours_retry_after_on_429(router, client) -> None:
    sleeps: list[float] = []

    async def fake_sleep(seconds: float) -> None:
        sleeps.append(seconds)

    router.on("GET", URL, router.reply(status=429, headers={"Retry-After": "2"}), router.reply({}))
    http = SourceHttp(client, "test", retry=RetryPolicy(jitter=0.0), sleep=fake_sleep)
    assert await http.get_json(URL) == {}
    assert sleeps == [2.0]


async def test_gives_up_after_attempts(router, client, no_wait) -> None:
    router.json("GET", URL, {"error": "down"}, status=500)
    http = SourceHttp(client, "test", retry=no_wait)
    with pytest.raises(MetadataSourceError) as info:
        await http.get_json(URL)
    assert info.value.status_code == 500
    assert info.value.source == "test"
    assert len(router.requests) == 3


async def test_does_not_retry_client_errors(router, client, no_wait) -> None:
    router.json("GET", URL, {"error": "bad"}, status=400)
    http = SourceHttp(client, "test", retry=no_wait)
    with pytest.raises(MetadataSourceError):
        await http.get_json(URL)
    assert len(router.requests) == 1


async def test_not_found_allowed(router, client) -> None:
    http = SourceHttp(client, "test")
    assert await http.get_json(URL, allow_not_found=True) is None
    with pytest.raises(MetadataSourceError):
        await http.get_json(URL)


async def test_transport_errors_are_retried_then_wrapped(no_wait) -> None:
    calls = 0

    def handler(request: httpx.Request) -> httpx.Response:
        nonlocal calls
        calls += 1
        raise httpx.ConnectError("no route to host", request=request)

    async with httpx.AsyncClient(transport=httpx.MockTransport(handler)) as client:
        http = SourceHttp(client, "test", retry=no_wait)
        with pytest.raises(MetadataSourceError):
            await http.get_json(URL)
    assert calls == 3


async def test_invalid_json_is_an_error(router, client) -> None:
    router.on("GET", URL, lambda request: httpx.Response(200, text="<html>oops</html>"))
    with pytest.raises(MetadataSourceError, match="invalid JSON"):
        await SourceHttp(client, "test").get_json(URL)


async def test_responses_are_cached_without_secret_params(router, client) -> None:
    router.json("GET", URL, {"n": 1})
    cache = InMemoryCache()
    http = SourceHttp(client, "test", cache=cache, secret_params=("key",))
    assert await http.get_json(URL, params={"q": "a", "key": "one"}) == {"n": 1}
    assert await http.get_json(URL, params={"q": "a", "key": "two"}) == {"n": 1}
    assert len(router.requests) == 1
    await http.get_json(URL, params={"q": "b"})
    assert len(router.requests) == 2


async def test_post_form_json(router, client) -> None:
    router.json("POST", URL, {"posted": True})
    http = SourceHttp(client, "test")
    assert await http.post_form_json(URL, data={"query": "SELECT 1"}) == {"posted": True}
    request = router.requests[0]
    assert request.headers["Content-Type"] == "application/x-www-form-urlencoded"
    assert request.content == b"query=SELECT+1"


async def test_concurrency_limit_per_source() -> None:
    active = 0
    peak = 0

    async def handler(request: httpx.Request) -> httpx.Response:
        nonlocal active, peak
        active += 1
        peak = max(peak, active)
        await asyncio.sleep(0.01)
        active -= 1
        return httpx.Response(200, json={})

    async with httpx.AsyncClient(transport=httpx.MockTransport(handler)) as client:
        http = SourceHttp(client, "test", max_concurrency=2)
        await asyncio.gather(*(http.get_json(URL, params={"i": i}) for i in range(6)))
    assert peak == 2


async def test_pace_allows_a_burst_then_keeps_the_average() -> None:
    now = 0.0
    waits: list[float] = []

    async def sleep(seconds: float) -> None:
        nonlocal now
        waits.append(seconds)
        now += seconds

    pace = Pace(2, burst=3, clock=lambda: now, sleep=sleep)
    for _ in range(3):
        await pace.wait()
    assert waits == []
    for _ in range(4):
        await pace.wait()
    assert now == pytest.approx(2.0)  # four more at two a second

    await pace.wait(urgent=True)
    assert now == pytest.approx(2.0)  # goes at once...
    await pace.wait()
    assert now == pytest.approx(3.0)  # ...and the next one makes up for it


async def test_contact_is_only_sent_when_given() -> None:
    async with create_http_client(contact="reader@example.org") as named:
        assert named.headers["User-Agent"] == f"{USER_AGENT} (reader@example.org)"
    async with create_http_client() as anonymous:
        assert anonymous.headers["User-Agent"] == USER_AGENT
