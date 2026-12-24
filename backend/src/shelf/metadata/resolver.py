"""Resolve a :class:`BookQuery` to ranked candidates using several metadata sources.

Flow:

1. **ISBN first.** If the query has a valid ISBN, or ISBNs can be read out of
   ``free_text`` (spine text), every source is asked ``by_isbn`` concurrently.
2. **Fill-in.** Sources that knew nothing about the ISBN are asked to ``search`` by the
   title/author the ISBN produced; their results are kept only if they describe the same
   work, so they enrich (series from Wikidata, descriptions from Google) without adding
   noise.
3. **Text search.** Without an ISBN, or if no source recognised it, every source is asked
   to ``search`` concurrently. The sources of the last resort (``last``) are only asked when
   what the others found doesn't look like it. By number they are asked with the others.
4. Results are merged across sources (:func:`dedupe_candidates`), ranked
   (:func:`rank_candidates`), cut to ``limit``, and the best few lacking a synopsis are
   described by sources that can (:class:`DescriptionSource`).

A source that raises or times out is logged and skipped; the lookup carries on with the
rest and reports the failure in :attr:`ResolveResult.failed_sources`.
"""

from __future__ import annotations

import asyncio
import logging
from collections.abc import Awaitable, Callable, Sequence
from typing import Literal

import httpx
from pydantic import BaseModel, Field

from shelf.domain.types import BookCandidate
from shelf.metadata.base import AsyncCache, BookQuery, DescriptionSource, MetadataSource
from shelf.metadata.googlebooks import GoogleBooksSource
from shelf.metadata.isbn import extract_isbns
from shelf.metadata.matching import (
    DEFAULT_SOURCE_PRIORITY,
    dedupe_candidates,
    rank_candidates,
    same_work,
)
from shelf.metadata.openlibrary import OpenLibrarySource
from shelf.metadata.wikidata import WikidataSource

logger = logging.getLogger(__name__)

GRACE = 2.0  # seconds that the others get once one source knows the number
SURE_ENOUGH = 0.6  # with a lower score the sources of the last resort are asked too
MAX_ISBNS = 2  # spine text rarely holds more than one book's ISBN (10 and 13 forms)

type SourceCall = Callable[[MetadataSource], Awaitable[list[BookCandidate]]]


class ResolveResult(BaseModel):
    """Ranked candidates plus how they were found."""

    candidates: list[BookCandidate] = Field(default_factory=list)
    strategy: Literal["isbn", "search", "none"] = "none"
    isbn: str | None = None  # ISBN-13 used for the lookup (given or read from free text)
    failed_sources: dict[str, str] = Field(default_factory=dict)  # source name -> error


class MetadataResolver:
    """Query several :class:`MetadataSource` s concurrently and return the best matches."""

    def __init__(
        self,
        sources: Sequence[MetadataSource],
        *,
        limit: int = 5,
        min_score: float = 0.0,
        source_timeout: float = 20.0,
        describe_top: int = 1,
        fill_in_search: bool = True,
        source_priority: Sequence[str] = DEFAULT_SOURCE_PRIORITY,
        last: Sequence[MetadataSource] = (),
        grace: float = GRACE,
    ) -> None:
        self._sources = list(sources)
        self._last = list(last)
        self._grace = grace
        self._limit = limit
        self._min_score = min_score
        self._source_timeout = source_timeout
        self._describe_top = describe_top
        self._fill_in_search = fill_in_search
        self._source_priority = tuple(source_priority)

    @property
    def sources(self) -> list[MetadataSource]:
        """The configured sources, in the order given."""
        return list(self._sources)

    async def resolve(self, query: BookQuery, *, limit: int | None = None) -> list[BookCandidate]:
        """Return up to ``limit`` candidates, best first, each with ``score`` in [0, 1]."""
        return (await self.resolve_detailed(query, limit=limit)).candidates

    async def resolve_detailed(
        self, query: BookQuery, *, limit: int | None = None
    ) -> ResolveResult:
        """Like :meth:`resolve`, but also report the strategy used and failed sources."""
        failures: dict[str, str] = {}
        isbns = self._query_isbns(query)
        strategy: Literal["isbn", "search", "none"] = "none"
        candidates: list[BookCandidate] = []
        if isbns:
            strategy = "isbn"
            candidates = await self._isbn_phase(isbns, failures)
        if not candidates and query.has_text():
            strategy = "search"
            candidates = await self._call_all("search", _searching(query), failures)
            if self._last and not any(
                (c.score or 0.0) >= SURE_ENOUGH for c in rank_candidates(query, candidates)
            ):
                candidates += await self._call_all(
                    "search", _searching(query), failures, self._last
                )
        ranking_query = query.model_copy(update={"isbn": isbns[0]}) if isbns else query
        merged = dedupe_candidates(candidates, source_priority=self._source_priority)
        ranked = [
            c for c in rank_candidates(ranking_query, merged) if (c.score or 0.0) >= self._min_score
        ]
        top = ranked[: self._limit if limit is None else limit]
        top = await self._describe(top, failures)
        return ResolveResult(
            candidates=top,
            strategy=strategy,
            isbn=isbns[0] if isbns else None,
            failed_sources=failures,
        )

    @staticmethod
    def _query_isbns(query: BookQuery) -> list[str]:
        if query.isbn13:
            return [query.isbn13]
        return extract_isbns(query.free_text)[:MAX_ISBNS] if query.free_text else []

    async def _isbn_phase(self, isbns: list[str], failures: dict[str, str]) -> list[BookCandidate]:
        asked = [
            asyncio.create_task(self._call_one(s, "by_isbn", _by_isbns(isbns), failures))
            for s in (*self._sources, *self._last)
        ]
        per_source = await self._first_and_more(asked)
        for source, task in zip((*self._sources, *self._last), asked, strict=True):
            if not task.done():
                failures.setdefault(source.name, "slower than another one that knows it")
        found = [c for results in per_source for c in results]
        if not found or not self._fill_in_search:
            return found
        silent = [s for s, results in zip(self._sources, per_source, strict=False) if not results]
        silent = [s for s in silent if s.name not in failures]
        best = rank_candidates(BookQuery(isbn=isbns[0]), found)[0]
        follow_up = BookQuery(title=best.title, author=next(iter(best.authors), None))
        extra = await asyncio.gather(
            *(self._call_one(s, "fill-in search", _searching(follow_up), failures) for s in silent)
        )
        enrich = [c for results in extra for c in results if any(same_work(c, f) for f in found)]
        return found + enrich

    async def _first_and_more(
        self, asked: Sequence[asyncio.Task[list[BookCandidate]]]
    ) -> list[list[BookCandidate]]:
        """What each source answered. Once one of them knows the book, a slow one isn't waited
        for much longer."""
        waiting = set(asked)
        try:
            while waiting and not any(t.done() and t.result() for t in asked):
                _, waiting = await asyncio.wait(waiting, return_when=asyncio.FIRST_COMPLETED)
            if waiting:
                await asyncio.wait(waiting, timeout=self._grace)
            return [t.result() if t.done() else [] for t in asked]
        finally:
            for task in asked:
                task.cancel()

    async def _call_all(
        self,
        label: str,
        call: SourceCall,
        failures: dict[str, str],
        sources: Sequence[MetadataSource] | None = None,
    ) -> list[BookCandidate]:
        results = await asyncio.gather(
            *(
                self._call_one(s, label, call, failures)
                for s in (self._sources if sources is None else sources)
            )
        )
        return [c for result in results for c in result]

    async def _call_one(
        self, source: MetadataSource, label: str, call: SourceCall, failures: dict[str, str]
    ) -> list[BookCandidate]:
        """Run one source call with a timeout; log and record failures instead of raising."""
        try:
            async with asyncio.timeout(self._source_timeout):
                return list(await call(source))
        except Exception as exc:
            reason = f"{type(exc).__name__}: {exc}" if str(exc) else type(exc).__name__
            logger.warning("metadata source %r failed during %s: %s", source.name, label, reason)
            failures.setdefault(source.name, reason)
            return []

    async def _describe(
        self, candidates: list[BookCandidate], failures: dict[str, str]
    ) -> list[BookCandidate]:
        describers = [s for s in self._sources if isinstance(s, DescriptionSource)]
        if not describers:
            return candidates
        result = list(candidates)
        for index, candidate in enumerate(result[: self._describe_top]):
            if candidate.description:
                continue
            for source in describers:
                text = await self._describe_one(source, candidate, failures)
                if text:
                    result[index] = candidate.model_copy(update={"description": text})
                    break
        return result

    async def _describe_one(
        self, source: DescriptionSource, candidate: BookCandidate, failures: dict[str, str]
    ) -> str | None:
        try:
            async with asyncio.timeout(self._source_timeout):
                return await source.describe(candidate)
        except Exception as exc:
            logger.warning("metadata source %r failed during describe: %s", source.name, exc)
            failures.setdefault(source.name, f"{type(exc).__name__}: {exc}")
            return None


def _searching(query: BookQuery) -> SourceCall:
    async def call(source: MetadataSource) -> list[BookCandidate]:
        return await source.search(query)

    return call


def _by_isbns(isbns: list[str]) -> SourceCall:
    async def call(source: MetadataSource) -> list[BookCandidate]:
        results: list[BookCandidate] = []
        for isbn in isbns:
            results += await source.by_isbn(isbn)
        return results

    return call


def default_sources(
    client: httpx.AsyncClient,
    *,
    cache: AsyncCache | None = None,
    google_api_key: str | None = None,
    include_google: bool = True,
) -> list[MetadataSource]:
    """Open Library, Wikidata and (optionally) Google Books sharing one client and cache.

    Typical use: ``MetadataResolver(default_sources(client, cache=InMemoryCache()))``.
    """
    sources: list[MetadataSource] = [
        OpenLibrarySource(client, cache=cache),
        WikidataSource(client, cache=cache),
    ]
    if include_google:
        sources.append(GoogleBooksSource(client, api_key=google_api_key, cache=cache))
    return sources
