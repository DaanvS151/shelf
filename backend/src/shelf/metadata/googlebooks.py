"""Google Books adapter (optional; https://developers.google.com/books/docs/v1/using).

Proprietary but free to query, and often the best source of descriptions and of modern
or non-English editions. The API key is optional: without one requests share an
anonymous per-IP quota that is easily exhausted, so treat this source as a bonus.

- ``GET /volumes?q=...`` with ``intitle:``/``inauthor:`` prefixes on each word (the way
  calibre's Google source does it) or ``isbn:<isbn>``. ``totalItems: 0`` responses have
  no ``items`` key.
- Each item has ``id`` and ``volumeInfo`` (``title``, ``subtitle``, ``authors``,
  ``publisher``, ``publishedDate``, ``description``, ``industryIdentifiers``,
  ``language``, ``imageLinks``).

Volumes are edition-like, so ``id`` maps to ``source_id`` and ``edition_id``; there is no
work id. The API key is sent as the ``key`` parameter and kept out of cache keys and logs.

NOT VERIFIED AGAINST THE LIVE API YET: no key was available and the anonymous quota is
shared, so the fixtures follow the documented response shape. Run the ``live`` test to
check.
"""

from __future__ import annotations

import re
from typing import Any

import httpx

from shelf.domain.types import BookCandidate
from shelf.metadata.base import AsyncCache, BookQuery, RetryPolicy, SourceHttp
from shelf.metadata.isbn import split_isbns, to_isbn13
from shelf.metadata.matching import split_authors
from shelf.metadata.text import normalize_language, parse_year, strip_html, unique

GOOGLE_BOOKS_URL = "https://www.googleapis.com/books/v1"
MAX_RESULTS_LIMIT = 40  # API maximum for maxResults

_WORD = re.compile(r"\w+")
_SUBTITLE = re.compile(r"\s*(?::|;|\(|\s[-\u2013\u2014]\s)")


def _prefixed_words(prefix: str, text: str) -> list[str]:
    return [f"{prefix}:{word}" for word in _WORD.findall(text)]


def build_search_q(query: BookQuery) -> str | None:
    """Build the ``q`` parameter, or ``None`` if the query has nothing to search for.

    Title words (subtitle dropped) get ``intitle:``; the first author's longer name parts
    get ``inauthor:`` (initials are skipped, they rarely match as typed).
    """
    terms: list[str] = []
    if query.title:
        terms += _prefixed_words("intitle", _SUBTITLE.split(query.title, maxsplit=1)[0])
    if query.author:
        first_author = next(iter(split_authors(query.author)), "")
        words = [w for w in _WORD.findall(first_author) if len(w) > 1]
        terms += [f"inauthor:{w}" for w in words]
    if terms:
        return " ".join(terms)
    if query.free_text:
        return " ".join(_WORD.findall(query.free_text)) or None
    return None


def _https(url: Any) -> str | None:
    if not isinstance(url, str) or not url:
        return None
    return "https://" + url.removeprefix("http://") if url.startswith("http://") else url


def _identifiers(info: dict[str, Any]) -> list[str]:
    raw = info.get("industryIdentifiers")
    values: list[str] = []
    for ident in raw if isinstance(raw, list) else []:
        if isinstance(ident, dict) and ident.get("type") in ("ISBN_13", "ISBN_10"):
            value = ident.get("identifier")
            if isinstance(value, str):
                values.append(value)
    return values


def candidate_from_volume(volume: dict[str, Any]) -> BookCandidate | None:
    """Map one ``items[]`` entry to a candidate; ``None`` if it has no title."""
    info = volume.get("volumeInfo")
    if not isinstance(info, dict):
        return None
    title = info.get("title")
    if not isinstance(title, str) or not title.strip():
        return None
    isbn13, isbn10 = split_isbns(_identifiers(info))
    images = info.get("imageLinks") if isinstance(info.get("imageLinks"), dict) else {}
    description = info.get("description")
    authors = info.get("authors")
    language = normalize_language(info.get("language"))
    volume_id = volume.get("id") if isinstance(volume.get("id"), str) else None
    return BookCandidate(
        source="googlebooks",
        source_id=volume_id,
        title=title.strip(),
        subtitle=info.get("subtitle") or None,
        authors=unique([a for a in authors if isinstance(a, str)])
        if isinstance(authors, list)
        else [],
        publisher=info.get("publisher") or None,
        publish_year=parse_year(info.get("publishedDate")),
        isbn13=isbn13,
        isbn10=isbn10,
        edition_id=volume_id,
        languages=[language] if language else [],
        cover_url=_https(images.get("thumbnail") or images.get("smallThumbnail")),
        description=strip_html(description) if isinstance(description, str) else None,
    )


class GoogleBooksSource:
    """:class:`~shelf.metadata.base.MetadataSource` backed by the Google Books API."""

    name: str = "googlebooks"

    def __init__(
        self,
        client: httpx.AsyncClient,
        *,
        api_key: str | None = None,
        cache: AsyncCache | None = None,
        base_url: str = GOOGLE_BOOKS_URL,
        max_results: int = 10,
        max_concurrency: int = 4,
        retry: RetryPolicy | None = None,
    ) -> None:
        self._http = SourceHttp(
            client,
            self.name,
            max_concurrency=max_concurrency,
            retry=retry,
            cache=cache,
            secret_params=("key",),
        )
        self._base = base_url.rstrip("/")
        self._api_key = api_key
        self._max_results = max(1, min(max_results, MAX_RESULTS_LIMIT))

    async def search(self, query: BookQuery) -> list[BookCandidate]:
        """Search volumes by title/author words, or free text."""
        q = build_search_q(query)
        if q is None:
            return await self.by_isbn(query.isbn) if query.isbn else []
        return await self._volumes(q)

    async def by_isbn(self, isbn: str) -> list[BookCandidate]:
        """Find volumes carrying an ISBN."""
        isbn13 = to_isbn13(isbn)
        return await self._volumes(f"isbn:{isbn13}") if isbn13 else []

    async def _volumes(self, q: str) -> list[BookCandidate]:
        params: dict[str, str | int] = {
            "q": q,
            "maxResults": self._max_results,
            "printType": "books",
        }
        if self._api_key:
            params["key"] = self._api_key
        payload = await self._http.get_json(f"{self._base}/volumes", params=params)
        items = payload.get("items") if isinstance(payload, dict) else None
        volumes = (candidate_from_volume(v) for v in items or [] if isinstance(v, dict))
        return [c for c in volumes if c is not None]
