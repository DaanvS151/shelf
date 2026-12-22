"""Shared building blocks for the book metadata adapters.

- :class:`BookQuery`: what we know about a book we want to identify.
- :class:`MetadataSource`: the protocol every adapter (Open Library, Wikidata, Google
  Books, ...) implements; :class:`DescriptionSource` is an optional extra.
- :class:`AsyncCache` and :class:`InMemoryCache`: a pluggable response cache. Values must
  be JSON-serialisable so a persistent backend (SQLite, Redis) can be dropped in later.
- :func:`create_http_client` and :class:`SourceHttp`: one shared ``httpx.AsyncClient``
  with a generic User-Agent, plus per-source concurrency limits, retry with backoff on
  429/5xx and transport errors, and caching of parsed JSON responses.
"""

from __future__ import annotations

import asyncio
import email.utils
import hashlib
import json
import logging
import random
import time
from collections import OrderedDict
from collections.abc import Awaitable, Callable, Collection, Mapping
from dataclasses import dataclass
from datetime import UTC, datetime
from typing import Any, Protocol, runtime_checkable

import httpx
from pydantic import BaseModel, Field, field_validator

from shelf.domain.types import BookCandidate
from shelf.metadata.isbn import to_isbn13
from shelf.metadata.text import normalize_language, unique

logger = logging.getLogger(__name__)

USER_AGENT = "ShelfHomeLibrary/0.1"
DEFAULT_TIMEOUT = httpx.Timeout(10.0, connect=5.0)
DEFAULT_CACHE_TTL = 7 * 24 * 3600.0  # book metadata changes rarely

type QueryParams = Mapping[str, str | int]
type SleepFn = Callable[[float], Awaitable[None]]


class BookQuery(BaseModel):
    """What we know about a book we are trying to identify. Every field is optional.

    ``languages`` are hints (ISO 639-1 preferred; other codes are normalised) used for
    ranking and for picking label languages, never as hard filters. ``free_text`` is
    unstructured text such as everything read off a spine.
    """

    title: str | None = None
    author: str | None = None
    isbn: str | None = None
    publisher: str | None = None
    languages: list[str] = Field(default_factory=list)
    free_text: str | None = None

    @field_validator("title", "author", "isbn", "publisher", "free_text", mode="before")
    @classmethod
    def _blank_to_none(cls, value: object) -> object:
        if isinstance(value, str):
            stripped = " ".join(value.split())
            return stripped or None
        return value

    @field_validator("languages", mode="after")
    @classmethod
    def _normalise_languages(cls, value: list[str]) -> list[str]:
        return unique([code for raw in value if (code := normalize_language(raw))])

    @property
    def isbn13(self) -> str | None:
        """The query ISBN as a canonical ISBN-13, or ``None`` if absent or invalid."""
        return to_isbn13(self.isbn)

    def has_text(self) -> bool:
        """True if there is anything to run a text search with."""
        return bool(self.title or self.author or self.free_text)


@runtime_checkable
class MetadataSource(Protocol):
    """A book metadata provider. Implementations must not raise for "not found"."""

    name: str

    async def search(self, query: BookQuery) -> list[BookCandidate]:
        """Find candidates matching a (partial) description of a book."""
        ...

    async def by_isbn(self, isbn: str) -> list[BookCandidate]:
        """Find candidates for an exact ISBN (10 or 13 digits)."""
        ...


@runtime_checkable
class DescriptionSource(Protocol):
    """Optional extra: a source that can fetch a synopsis for a candidate on demand."""

    name: str

    async def describe(self, candidate: BookCandidate) -> str | None:
        """Return a description for ``candidate``, or ``None`` if this source has none."""
        ...


class MetadataSourceError(Exception):
    """A metadata source could not answer (network failure, bad status, bad payload)."""

    def __init__(self, source: str, message: str, *, status_code: int | None = None) -> None:
        super().__init__(f"{source}: {message}")
        self.source = source
        self.status_code = status_code


# --------------------------------------------------------------------------- cache


class AsyncCache(Protocol):
    """Minimal async key-value cache. ``get`` returns ``None`` on a miss."""

    async def get(self, key: str) -> Any | None:
        """Return the cached value, or ``None`` if missing or expired."""
        ...

    async def set(self, key: str, value: Any, ttl: float | None = None) -> None:
        """Store a JSON-serialisable value; ``ttl`` in seconds (``None``: cache default)."""
        ...


class InMemoryCache:
    """Process-local LRU cache with per-entry expiry. The default :class:`AsyncCache`."""

    def __init__(
        self,
        *,
        max_entries: int = 4096,
        default_ttl: float | None = DEFAULT_CACHE_TTL,
        clock: Callable[[], float] = time.monotonic,
    ) -> None:
        self._entries: OrderedDict[str, tuple[float | None, Any]] = OrderedDict()
        self._max_entries = max_entries
        self._default_ttl = default_ttl
        self._clock = clock

    def __len__(self) -> int:
        return len(self._entries)

    async def get(self, key: str) -> Any | None:
        """Return the cached value, or ``None`` if missing or expired."""
        entry = self._entries.get(key)
        if entry is None:
            return None
        expires_at, value = entry
        if expires_at is not None and self._clock() >= expires_at:
            del self._entries[key]
            return None
        self._entries.move_to_end(key)
        return value

    async def set(self, key: str, value: Any, ttl: float | None = None) -> None:
        """Store a value, evicting the least recently used entries when full."""
        ttl = self._default_ttl if ttl is None else ttl
        expires_at = None if ttl is None else self._clock() + ttl
        self._entries[key] = (expires_at, value)
        self._entries.move_to_end(key)
        while len(self._entries) > self._max_entries:
            self._entries.popitem(last=False)

    async def clear(self) -> None:
        """Drop every entry."""
        self._entries.clear()


def make_cache_key(
    source: str,
    method: str,
    url: str,
    *,
    params: QueryParams | None = None,
    data: QueryParams | None = None,
    exclude: Collection[str] = (),
) -> str:
    """Stable cache key for a request. Parameters named in ``exclude`` (API keys) are left out."""
    payload = json.dumps(
        {
            "method": method.upper(),
            "url": url,
            "params": _sorted_items(params, exclude),
            "data": _sorted_items(data, exclude),
        },
        ensure_ascii=False,
        separators=(",", ":"),
    )
    return f"metadata:{source}:{hashlib.sha256(payload.encode()).hexdigest()}"


def _sorted_items(values: QueryParams | None, exclude: Collection[str]) -> list[list[str]]:
    return sorted([k, str(v)] for k, v in (values or {}).items() if k not in exclude)


# --------------------------------------------------------------------------- http


class Pace:
    """At most ``rate`` requests a second on average, with room for a short burst.

    An urgent request (somebody is standing in a bookshop) never waits; the ones after it
    wait a little longer, so the average stays the same.
    """

    def __init__(
        self,
        rate: float,
        *,
        burst: int = 5,
        clock: Callable[[], float] = time.monotonic,
        sleep: SleepFn = asyncio.sleep,
    ) -> None:
        self._gap = 1 / rate
        self._slack = (burst - 1) * self._gap
        self._clock = clock
        self._sleep = sleep
        self._due = 0.0

    async def wait(self, *, urgent: bool = False) -> None:
        now = self._clock()
        delay = self._due - self._slack - now
        self._due = max(self._due, now) + self._gap
        if delay > 0 and not urgent:
            await self._sleep(delay)


def create_http_client(
    *,
    transport: httpx.AsyncBaseTransport | None = None,
    timeout: httpx.Timeout | float = DEFAULT_TIMEOUT,
    contact: str | None = None,
    max_connections: int = 20,
) -> httpx.AsyncClient:
    """Create the ``httpx.AsyncClient`` shared by all metadata sources.

    Open Library allows one request a second, or three with a contact address in the
    User-Agent (https://openlibrary.org/developers/api). Everything that shares this client
    shares that allowance. Pass ``transport=httpx.MockTransport(handler)`` in tests; those
    are not held back. The caller owns the client and must close it.
    """
    paces = {} if transport else {"openlibrary.org": Pace(3 if contact else 1)}

    async def keep_pace(request: httpx.Request) -> None:
        if pace := paces.get(request.url.host):
            await pace.wait(urgent=request.extensions.get("urgent", False))

    return httpx.AsyncClient(
        headers={
            "User-Agent": f"{USER_AGENT} ({contact})" if contact else USER_AGENT,
            "Accept": "application/json",
        },
        timeout=timeout,
        transport=transport,
        follow_redirects=True,
        event_hooks={"request": [keep_pace]},
        # Connecting costs far more than asking, so keep connections open for a while.
        limits=httpx.Limits(
            max_connections=max_connections, max_keepalive_connections=10, keepalive_expiry=60
        ),
    )


@dataclass(frozen=True, slots=True)
class RetryPolicy:
    """How :class:`SourceHttp` retries. ``attempts`` counts the first try."""

    attempts: int = 3
    backoff_base: float = 0.5
    backoff_max: float = 8.0
    jitter: float = 0.25
    retry_statuses: frozenset[int] = frozenset({429, 500, 502, 503, 504})

    def delay(self, attempt: int, retry_after: float | None = None) -> float | None:
        """Seconds to wait before attempt ``attempt + 1``, or ``None`` to give up.

        Exponential backoff with jitter; a server ``Retry-After`` is honoured, but if it
        asks for longer than ``backoff_max`` we give up rather than block a lookup.
        """
        backoff = min(self.backoff_max, self.backoff_base * 2 ** (attempt - 1))
        backoff += random.uniform(0, self.jitter * backoff)
        if retry_after is None:
            return backoff
        if retry_after > self.backoff_max:
            return None
        return max(backoff, retry_after)


def parse_retry_after(value: str | None, *, now: datetime | None = None) -> float | None:
    """Parse a ``Retry-After`` header (seconds or HTTP date) into seconds."""
    if not value:
        return None
    value = value.strip()
    if value.isdigit():
        return float(value)
    try:
        when = email.utils.parsedate_to_datetime(value)
    except (TypeError, ValueError):
        return None
    if when.tzinfo is None:
        when = when.replace(tzinfo=UTC)
    return max(0.0, (when - (now or datetime.now(UTC))).total_seconds())


class SourceHttp:
    """HTTP access for one metadata source on top of a shared client.

    Adds a per-source concurrency limit (be polite to free public APIs), retries with
    backoff on 429/5xx and transport errors, JSON decoding and response caching.
    Parameters listed in ``secret_params`` (API keys) are excluded from cache keys and logs.
    """

    def __init__(
        self,
        client: httpx.AsyncClient,
        source: str,
        *,
        max_concurrency: int = 4,
        retry: RetryPolicy | None = None,
        cache: AsyncCache | None = None,
        cache_ttl: float | None = DEFAULT_CACHE_TTL,
        secret_params: Collection[str] = (),
        urgent: bool = False,
        sleep: SleepFn = asyncio.sleep,
    ) -> None:
        self._client = client
        self._urgent = urgent
        self._source = source
        self._semaphore = asyncio.Semaphore(max_concurrency)
        self._retry = retry or RetryPolicy()
        self._cache = cache
        self._cache_ttl = cache_ttl
        self._secret_params = frozenset(secret_params)
        self._sleep = sleep

    async def get_json(
        self,
        url: str,
        *,
        params: QueryParams | None = None,
        headers: Mapping[str, str] | None = None,
        allow_not_found: bool = False,
    ) -> Any | None:
        """GET ``url`` and return decoded JSON (``None`` on 404 if ``allow_not_found``)."""
        return await self._request_json(
            "GET", url, params=params, headers=headers, allow_not_found=allow_not_found
        )

    async def post_form_json(
        self,
        url: str,
        *,
        data: QueryParams,
        headers: Mapping[str, str] | None = None,
    ) -> Any | None:
        """POST a form-encoded body and return decoded JSON."""
        return await self._request_json("POST", url, data=data, headers=headers)

    async def _request_json(
        self,
        method: str,
        url: str,
        *,
        params: QueryParams | None = None,
        data: QueryParams | None = None,
        headers: Mapping[str, str] | None = None,
        allow_not_found: bool = False,
    ) -> Any | None:
        key = make_cache_key(
            self._source, method, url, params=params, data=data, exclude=self._secret_params
        )
        if self._cache is not None and (cached := await self._cache.get(key)) is not None:
            return cached
        response = await self._send(method, url, params=params, data=data, headers=headers)
        if response.status_code == httpx.codes.NOT_FOUND and allow_not_found:
            return None
        if response.is_error:
            raise MetadataSourceError(
                self._source,
                f"{method} {url} returned HTTP {response.status_code}",
                status_code=response.status_code,
            )
        try:
            payload = response.json()
        except ValueError as exc:
            raise MetadataSourceError(self._source, f"{method} {url}: invalid JSON") from exc
        if self._cache is not None and payload is not None:
            await self._cache.set(key, payload, self._cache_ttl)
        return payload

    async def _send(
        self,
        method: str,
        url: str,
        *,
        params: QueryParams | None,
        data: QueryParams | None,
        headers: Mapping[str, str] | None,
    ) -> httpx.Response:
        """Send with retries. Returns the last response; raises only on transport failure."""
        attempts = max(1, self._retry.attempts)
        for attempt in range(1, attempts + 1):
            try:
                async with self._semaphore:
                    response = await self._client.request(
                        method,
                        url,
                        params=params,
                        data=data,
                        headers=headers,
                        extensions={"urgent": self._urgent},
                    )
            except httpx.TransportError as exc:
                if attempt == attempts:
                    raise MetadataSourceError(
                        self._source, f"{method} {url} failed: {exc!r}"
                    ) from exc
                delay = self._retry.delay(attempt)
                reason = repr(exc)
            else:
                if response.status_code not in self._retry.retry_statuses or attempt == attempts:
                    return response
                retry_after = parse_retry_after(response.headers.get("Retry-After"))
                delay = self._retry.delay(attempt, retry_after)
                if delay is None:
                    return response
                reason = f"HTTP {response.status_code}"
            logger.info(
                "%s: %s %s attempt %d/%d failed (%s); retrying in %.2fs",
                self._source,
                method,
                url,
                attempt,
                attempts,
                reason,
                delay,
            )
            await self._sleep(delay)
        raise AssertionError("unreachable")  # pragma: no cover
