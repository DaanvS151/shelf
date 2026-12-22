"""Open Library adapter (https://openlibrary.org/developers/api).

Endpoints used:

- ``GET /search.json`` with ``title``/``author`` (or ``q``), ``fields`` and ``limit``;
  each doc is a *work* (``key`` like ``/works/OL45804W``).
- ``GET /isbn/{isbn}.json``: redirects to the *edition* record ``/books/OL...M.json``.
- ``GET /works/{id}.json``: work record; ``description`` is a string or
  ``{"type": "/type/text", "value": "..."}``.
- ``GET /authors/{id}.json``: author record (``name``).
- Covers: ``https://covers.openlibrary.org/b/id/{cover_i}-{S|M|L}.jpg`` and
  ``/b/isbn/{isbn}-{size}.jpg``. Covers by id are not rate limited; covers by ISBN are
  (about 100 per IP per 5 minutes), so ids are preferred.

Mapping: work key -> ``work_id`` (``"/works/OL...W"``), edition key -> ``edition_id``
(``"/books/OL...M"``). Search results use the work key as ``source_id``; ISBN lookups use
the edition key. Languages (MARC codes like ``eng``) are normalised to ISO 639-1.

Checked against the live service in December 2026 (search, ISBN, works, authors, series).
Covers redirect to archive.org, so a network that only allows openlibrary.org gets few.
"""

from __future__ import annotations

import asyncio
import re
from dataclasses import dataclass
from typing import Any, Literal

import httpx

from shelf.domain.types import BookCandidate, SeriesRef
from shelf.metadata.base import (
    AsyncCache,
    BookQuery,
    RetryPolicy,
    SourceHttp,
)
from shelf.metadata.isbn import split_isbns, to_isbn10, to_isbn13
from shelf.metadata.text import fold, normalize_language, parse_year, unique

OPENLIBRARY_URL = "https://openlibrary.org"
COVERS_URL = "https://covers.openlibrary.org"
SEARCH_FIELDS: tuple[str, ...] = (
    "key",
    "title",
    "subtitle",
    "author_name",
    "first_publish_year",
    "publisher",
    "isbn",
    "language",
    "edition_key",
    "cover_edition_key",
    "cover_i",
    "edition_count",
)
MAX_AUTHORS = 5

type CoverSize = Literal["S", "M", "L"]

_WORK_KEY = re.compile(r"^/works/OL\d+W$")
_EDITION_KEY = re.compile(r"^/books/OL\d+M$")
_AUTHOR_KEY = re.compile(r"^/authors/OL\d+A$")
_SERIES_KEY = re.compile(r"^/series/OL\d+L$")
_LANGUAGE_KEY = re.compile(r"^/languages/[a-z]{2,3}$")


def cover_url_for_id(cover_id: int, size: CoverSize = "M", *, base: str = COVERS_URL) -> str:
    """Cover image URL for an Open Library cover id (``cover_i`` / ``covers[0]``)."""
    return f"{base}/b/id/{cover_id}-{size}.jpg"


def cover_url_for_isbn(isbn: str, size: CoverSize = "M", *, base: str = COVERS_URL) -> str:
    """Cover image URL by ISBN; ``default=false`` makes a missing cover a 404, not a blank."""
    return f"{base}/b/isbn/{isbn}-{size}.jpg?default=false"


def search_params(query: BookQuery, limit: int) -> dict[str, str] | None:
    """Build ``/search.json`` parameters, or ``None`` if the query has no searchable text."""
    params = {"fields": ",".join(SEARCH_FIELDS), "limit": str(limit)}
    if query.title or query.author:
        if query.title:
            params["title"] = query.title
        if query.author:
            params["author"] = query.author
    elif query.free_text:
        params["q"] = query.free_text
    else:
        return None
    return params


def description_text(value: Any) -> str | None:
    """Read Open Library's ``description``/``notes``: a string or a ``/type/text`` object."""
    if isinstance(value, dict):
        value = value.get("value")
    if isinstance(value, str) and value.strip():
        return value.strip()
    return None


def _pick_publisher(publishers: list[str], hint: str | None) -> str | None:
    """A work lists every edition's publisher; prefer the one matching the query hint."""
    if not publishers:
        return None
    if hint:
        wanted = fold(hint)
        for publisher in publishers:
            folded = fold(publisher)
            if wanted in folded or folded in wanted:
                return publisher
    return publishers[0]


def _str_list(value: Any) -> list[str]:
    if not isinstance(value, list):
        return []
    return [item for item in value if isinstance(item, str) and item]


def _cover_ids(value: Any) -> list[int]:
    return [c for c in value if isinstance(c, int) and c > 0] if isinstance(value, list) else []


def _refs(value: Any) -> list[dict[str, Any]]:
    """``[{"key": "/languages/eng"}]``, without anything malformed."""
    items = value if isinstance(value, list) else []
    return [r for r in items if isinstance(r, dict) and isinstance(r.get("key"), str)]


def _first_cover_id(value: Any) -> int | None:
    """Open Library uses ``-1`` for deleted covers."""
    if isinstance(value, int) and value > 0:
        return value
    if isinstance(value, list):
        return next((c for c in value if isinstance(c, int) and c > 0), None)
    return None


def candidate_from_search_doc(
    doc: dict[str, Any], *, publisher_hint: str | None = None, covers_url: str = COVERS_URL
) -> BookCandidate | None:
    """Map one ``/search.json`` doc (a work) to a candidate; ``None`` if it lacks a title."""
    title = doc.get("title")
    if not isinstance(title, str) or not title.strip():
        return None
    work_key = doc.get("key") if isinstance(doc.get("key"), str) else None
    edition_keys = _str_list(doc.get("edition_key"))
    cover_edition = doc.get("cover_edition_key")
    edition = cover_edition if isinstance(cover_edition, str) else next(iter(edition_keys), None)
    isbn13, isbn10 = split_isbns(_str_list(doc.get("isbn")))
    cover_id = _first_cover_id(doc.get("cover_i"))
    year = doc.get("first_publish_year")
    return BookCandidate(
        source="openlibrary",
        source_id=work_key,
        title=title.strip(),
        # A search result does carry a subtitle, but of any edition: "Ein Drehbuch" for Lolita.
        authors=unique(_str_list(doc.get("author_name"))),
        publisher=_pick_publisher(_str_list(doc.get("publisher")), publisher_hint),
        publish_year=year if isinstance(year, int) else None,
        isbn13=isbn13,
        isbn10=isbn10,
        work_id=work_key,
        edition_id=f"/books/{edition}" if edition else None,
        languages=unique(
            [c for raw in _str_list(doc.get("language")) if (c := normalize_language(raw))]
        ),
        cover_url=cover_url_for_id(cover_id, base=covers_url) if cover_id else None,
        popularity=doc.get("edition_count") if isinstance(doc.get("edition_count"), int) else None,
    )


def _ref_keys(refs: Any, pattern: re.Pattern[str], *, nested: str | None = None) -> list[str]:
    """Pull ``key`` values out of ``[{"key": ...}]`` (or ``[{nested: {"key": ...}}]``)."""
    keys: list[str] = []
    for ref in refs if isinstance(refs, list) else []:
        if nested and isinstance(ref, dict):
            ref = ref.get(nested)
        key = ref.get("key") if isinstance(ref, dict) else None
        if isinstance(key, str) and pattern.match(key) and key not in keys:
            keys.append(key)
    return keys


def candidate_from_edition(
    edition: dict[str, Any],
    *,
    isbn: str,
    authors: list[str],
    work: dict[str, Any] | None = None,
    covers_url: str = COVERS_URL,
) -> BookCandidate | None:
    """Map an edition record (from ``/isbn/{isbn}.json``) plus its work to a candidate."""
    title = edition.get("title")
    if not isinstance(title, str) or not title.strip():
        return None
    key = edition.get("key")
    edition_key = key if isinstance(key, str) and _EDITION_KEY.match(key) else None
    work_key = next(iter(_ref_keys(edition.get("works"), _WORK_KEY)), None)
    isbn13, isbn10 = split_isbns(
        _str_list(edition.get("isbn_13")) + _str_list(edition.get("isbn_10"))
    )
    isbn13 = unique([*isbn13, to_isbn13(isbn) or ""])
    isbn10 = unique([*isbn10, to_isbn10(isbn) or ""])
    languages = [normalize_language(k) for k in _ref_keys(edition.get("languages"), _LANGUAGE_KEY)]
    cover_id = _first_cover_id(edition.get("covers"))
    work = work or {}
    year = parse_year(edition.get("publish_date")) or parse_year(work.get("first_publish_date"))
    return BookCandidate(
        source="openlibrary",
        source_id=edition_key,
        title=title.strip(),
        subtitle=edition.get("subtitle") or None,
        authors=authors,
        publisher=next(iter(_str_list(edition.get("publishers"))), None),
        publish_year=year,
        isbn13=isbn13,
        isbn10=isbn10,
        work_id=work_key,
        edition_id=edition_key,
        languages=unique([c for c in languages if c]),
        cover_url=(
            cover_url_for_id(cover_id, base=covers_url)
            if cover_id
            else cover_url_for_isbn(isbn13[0], base=covers_url)
        ),
        description=description_text(edition.get("description"))
        or description_text(work.get("description")),
    )


@dataclass(frozen=True)
class AuthorRecord:
    key: str
    name: str
    bio: str | None = None
    born: str | None = None
    died: str | None = None


@dataclass(frozen=True)
class WorkRecord:
    """Everything a work page adds to a search result."""

    description: str | None
    subjects: list[str]
    cover_ids: list[int]
    author_keys: list[str]
    series: list[SeriesRef]


@dataclass(frozen=True, slots=True)
class EditionRecord:
    """One printing of a work, as far as choosing a cover needs it."""

    title: str
    publishers: list[str]
    languages: list[str]
    cover_ids: list[int]


class OpenLibrarySource:
    """:class:`~shelf.metadata.base.MetadataSource` backed by Open Library."""

    name: str = "openlibrary"

    def __init__(
        self,
        client: httpx.AsyncClient,
        *,
        cache: AsyncCache | None = None,
        base_url: str = OPENLIBRARY_URL,
        covers_url: str = COVERS_URL,
        search_limit: int = 10,
        fetch_descriptions: bool = True,
        max_concurrency: int = 2,
        retry: RetryPolicy | None = None,
        urgent: bool = False,
    ) -> None:
        self._http = SourceHttp(
            client,
            self.name,
            max_concurrency=max_concurrency,
            retry=retry,
            cache=cache,
            urgent=urgent,
        )
        self._base = base_url.rstrip("/")
        self._covers = covers_url.rstrip("/")
        self._limit = search_limit
        self._fetch_descriptions = fetch_descriptions

    async def search(self, query: BookQuery) -> list[BookCandidate]:
        """Search works by title/author (or free text). Falls back to the ISBN if that is all."""
        params = search_params(query, self._limit)
        if params is None:
            return await self.by_isbn(query.isbn) if query.isbn else []
        docs = await self._search_docs(params)
        if not docs and "title" in params:
            # Strict field search found nothing (OCR noise?); retry as a plain query.
            terms = " ".join(t for t in (query.title, query.author) if t)
            docs = await self._search_docs({**_without(params, "title", "author"), "q": terms})
        candidates = (
            candidate_from_search_doc(d, publisher_hint=query.publisher, covers_url=self._covers)
            for d in docs
        )
        return [c for c in candidates if c is not None]

    async def by_isbn(self, isbn: str) -> list[BookCandidate]:
        """Look up one edition by ISBN, with its authors and (optionally) work description."""
        isbn13 = to_isbn13(isbn)
        if isbn13 is None:
            return []
        edition = await self._http.get_json(
            f"{self._base}/isbn/{isbn13}.json", allow_not_found=True
        )
        if not isinstance(edition, dict):
            return []
        author_keys = _ref_keys(edition.get("authors"), _AUTHOR_KEY)
        work_key = next(iter(_ref_keys(edition.get("works"), _WORK_KEY)), None)
        work = None
        if work_key and (self._fetch_descriptions or not author_keys):
            work = await self._get_record(work_key)
        if not author_keys and work:
            author_keys = _ref_keys(work.get("authors"), _AUTHOR_KEY, nested="author")
        names = await asyncio.gather(*(self._author_name(k) for k in author_keys[:MAX_AUTHORS]))
        candidate = candidate_from_edition(
            edition,
            isbn=isbn13,
            authors=unique([n for n in names if n]),
            work=work,
            covers_url=self._covers,
        )
        return [candidate] if candidate else []

    async def work_description(self, work_id: str) -> str | None:
        """Fetch the description (synopsis) of a work, e.g. ``"/works/OL45804W"``."""
        work = await self._get_record(work_id) if _WORK_KEY.match(work_id) else None
        return description_text(work.get("description")) if work else None

    async def describe(self, candidate: BookCandidate) -> str | None:
        """:class:`~shelf.metadata.base.DescriptionSource` hook: work description by id."""
        if candidate.work_id and _WORK_KEY.match(candidate.work_id):
            return await self.work_description(candidate.work_id)
        return None

    async def work_record(self, work_id: str) -> WorkRecord | None:
        """The full record of a work: synopsis, subjects, covers, authors and series."""
        work = await self._get_record(work_id) if _WORK_KEY.match(work_id) else None
        if work is None:
            return None
        refs = [r for r in work.get("series") or [] if isinstance(r, dict)]
        series = []
        for ref in refs[:3]:
            key = next(iter(_ref_keys([ref], _SERIES_KEY, nested="series")), None)
            record = await self._get_record(key) if key else None
            name = record.get("name") if record else None
            if isinstance(name, str) and name.strip():
                position = ref.get("position")
                series.append(
                    SeriesRef(
                        name=name.strip(),
                        position=str(position) if position else None,
                        source=self.name,
                        source_id=key,
                    )
                )
        return WorkRecord(
            description=description_text(work.get("description")),
            subjects=unique(_str_list(work.get("subjects")))[:40],
            cover_ids=_cover_ids(work.get("covers")),
            author_keys=_ref_keys(work.get("authors"), _AUTHOR_KEY, nested="author"),
            series=series,
        )

    async def editions(self, work_id: str, limit: int = 80) -> list[EditionRecord]:
        """The printings of a work that have a cover."""
        if not _WORK_KEY.match(work_id):
            return []
        page = await self._http.get_json(
            f"{self._base}{work_id}/editions.json",
            params={"limit": str(limit)},
            allow_not_found=True,
        )
        entries = page.get("entries") if isinstance(page, dict) else None
        out = []
        for entry in entries if isinstance(entries, list) else []:
            covers = _cover_ids(entry.get("covers"))
            title = entry.get("title")
            if covers and isinstance(title, str):
                codes = [r["key"].rsplit("/", 1)[-1] for r in _refs(entry.get("languages"))]
                out.append(
                    EditionRecord(
                        title=title,
                        publishers=_str_list(entry.get("publishers")),
                        languages=[c for c in map(normalize_language, codes) if c],
                        cover_ids=covers,
                    )
                )
        return out

    async def author_record(self, key: str) -> AuthorRecord | None:
        record = await self._get_record(key) if _AUTHOR_KEY.match(key) else None
        name = (record or {}).get("name") or (record or {}).get("personal_name")
        if record is None or not isinstance(name, str) or not name.strip():
            return None
        born, died = record.get("birth_date"), record.get("death_date")
        return AuthorRecord(
            key=key,
            name=name.strip(),
            bio=description_text(record.get("bio")),
            born=born if isinstance(born, str) else None,
            died=died if isinstance(died, str) else None,
        )

    async def series_members(self, series_key: str) -> list[BookCandidate]:
        """Every work Open Library lists in a series, with its position."""
        if not _SERIES_KEY.match(series_key):
            return []
        short = series_key.removeprefix("/series/")
        fields = "key,title,author_name,first_publish_year,series_key,series_position,edition_count"
        docs = await self._search_docs(
            {"q": f"series_key:{short}", "fields": fields, "limit": "200"}
        )
        members = []
        for doc in docs:
            candidate = candidate_from_search_doc(doc, covers_url=self._covers)
            keys, positions = _str_list(doc.get("series_key")), doc.get("series_position") or []
            if candidate is None or short not in keys:
                continue
            at = keys.index(short)
            position = str(positions[at]) if at < len(positions) and positions[at] else None
            candidate.series = [
                SeriesRef(name="", position=position, source=self.name, source_id=series_key)
            ]
            members.append(candidate)
        return members

    async def _search_docs(self, params: dict[str, str]) -> list[dict[str, Any]]:
        payload = await self._http.get_json(f"{self._base}/search.json", params=params)
        docs = payload.get("docs") if isinstance(payload, dict) else None
        return [d for d in docs if isinstance(d, dict)] if isinstance(docs, list) else []

    async def _get_record(self, key: str) -> dict[str, Any] | None:
        record = await self._http.get_json(f"{self._base}{key}.json", allow_not_found=True)
        return record if isinstance(record, dict) else None

    async def _author_name(self, key: str) -> str | None:
        record = await self._get_record(key)
        if not record:
            return None
        name = record.get("name") or record.get("personal_name")
        return name.strip() if isinstance(name, str) and name.strip() else None


def _without(params: dict[str, str], *keys: str) -> dict[str, str]:
    return {k: v for k, v in params.items() if k not in keys}
