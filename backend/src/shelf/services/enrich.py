"""Filling in what a spine can't tell: synopsis, author, cover, and the series around a book.

Runs in the background after a scan. Open Library supplies synopses, subjects, authors and
covers; Wikidata supplies series and reading order, with Open Library's own series lists as a
second opinion. Whatever is missing stays missing, except the synopsis: when no open source
has one, a model may write a short note, marked as such.
"""

from __future__ import annotations

import asyncio
import contextlib
import logging
import re
import uuid
from collections import defaultdict
from collections.abc import Iterable, Sequence
from dataclasses import dataclass, field
from datetime import UTC, datetime, timedelta
from typing import Any

import httpx
import numpy as np
from sqlalchemy import func, or_, select
from sqlalchemy.dialects.postgresql import distinct_on
from sqlalchemy.orm import Session, selectinload, sessionmaker

from shelf.ai.librarian_notes import describe_book
from shelf.ai.models import ModelRouter, Role
from shelf.db.models import (
    Author,
    Copy,
    CopyStatus,
    Edition,
    EditionContent,
    Origin,
    Series,
    SeriesEntry,
    WishlistItem,
    Work,
    WorkAuthor,
)
from shelf.domain.types import BookCandidate, SeriesRef
from shelf.imaging import load_image
from shelf.metadata.base import AsyncCache, BookQuery, MetadataSourceError, RetryPolicy
from shelf.metadata.blurb import synopsis
from shelf.metadata.matching import author_similarity, same_title, same_work, title_similarity
from shelf.metadata.openlibrary import (
    COVERS_URL,
    AuthorRecord,
    EditionRecord,
    OpenLibrarySource,
    WorkRecord,
    cover_url_for_id,
)
from shelf.metadata.text import about_in, fold, is_about_the_book, ordinal_number, parse_year
from shelf.metadata.wikidata import WikidataSource
from shelf.services.catalog import bump
from shelf.storage import FileKind, Storage

logger = logging.getLogger(__name__)

BATCH = 25
PARALLEL = 6
COVER_MAX_SIDE = 900
COVER_WIDTHS = (96, 200, 400)
SERIES_MAX_AGE = timedelta(days=60)
# "Part of the series" also covers publishers' catalogues; those aren't something to complete.
MAX_SERIES_VOLUMES = 80
_NOT_A_SERIES = re.compile(r"list of |category:", re.IGNORECASE)


@dataclass
class _Book:
    work_id: uuid.UUID
    title: str
    authors: list[str]
    author_ids: list[uuid.UUID]
    year: int | None
    ol_key: str | None
    language: str | None
    publisher: str | None
    has_description: bool
    has_cover: bool
    cover_url: str | None


@dataclass
class _Found:
    record: WorkRecord | None = None
    authors: list[AuthorRecord] = field(default_factory=list)
    series: list[SeriesRef] = field(default_factory=list)
    wikidata_id: str | None = None
    year: int | None = None  # when it first appeared, according to Wikidata
    description: str | None = None
    description_source: str | None = None
    cover: str | None = None
    failed: bool = False  # a source was unreachable; try again another time


class Enricher:
    def __init__(
        self,
        sessions: sessionmaker[Session],
        storage: Storage,
        client: httpx.AsyncClient,
        *,
        router: ModelRouter | None = None,
        cache: AsyncCache | None = None,
    ) -> None:
        self.sessions, self.storage, self.client, self.router = sessions, storage, client, router
        self.openlibrary = OpenLibrarySource(
            client, cache=cache, max_concurrency=PARALLEL, retry=RetryPolicy(attempts=5)
        )
        self.wikidata = WikidataSource(client, cache=cache, retry=RetryPolicy(attempts=4))

    async def run(self, library_id: uuid.UUID) -> int:
        """Enrich every book that needs it. Returns how many were done."""
        done = 0
        tried: set[uuid.UUID] = set()
        while books := await asyncio.to_thread(self._pending, library_id, tried):
            tried |= {b.work_id for b in books}
            found = await self._look_up(books)
            await asyncio.to_thread(self._save, library_id, books, found)
            done += len(books)
        await self.refresh_series(library_id)
        await asyncio.to_thread(self._link, library_id)
        return done

    def _link(self, library_id: uuid.UUID) -> None:
        with self.sessions.begin() as db:
            if link_series(db, library_id):
                bump(db, library_id)

    # ------------------------------------------------------------------ what to do

    def _pending(self, library_id: uuid.UUID, tried: set[uuid.UUID]) -> list[_Book]:
        owned = select(Copy.work_id).where(
            Copy.library_id == library_id, Copy.status != CopyStatus.REMOVED
        )
        inside = (
            select(EditionContent.work_id)
            .join(Copy, Copy.edition_id == EditionContent.edition_id)
            .where(Copy.library_id == library_id, Copy.status != CopyStatus.REMOVED)
        )
        wanted = select(WishlistItem.work_id).where(WishlistItem.library_id == library_id)
        with self.sessions() as db:
            works = db.scalars(
                select(Work)
                .where(
                    Work.enriched_at.is_(None),
                    or_(Work.id.in_(owned), Work.id.in_(inside), Work.id.in_(wanted)),
                    Work.id.not_in(tried),
                )
                .order_by(Work.created_at, Work.id)
                .limit(BATCH)
            ).all()
            printings = {
                work_id: (language, publisher)
                for work_id, language, publisher in db.execute(
                    select(Edition.work_id, func.max(Edition.language), func.max(Edition.publisher))
                    .where(Edition.work_id.in_([w.id for w in works]))
                    .group_by(Edition.work_id)
                )
            }
            unknown = (None, None)
            return [
                _Book(
                    work_id=w.id,
                    title=w.title,
                    authors=[a.author.name for a in w.authors],
                    author_ids=[a.author_id for a in w.authors],
                    year=w.first_publish_year,
                    ol_key=w.source_ids.get("openlibrary"),
                    language=printings.get(w.id, unknown)[0] or w.original_language,
                    publisher=printings.get(w.id, unknown)[1],
                    has_description=about_in(w.description, [printings.get(w.id, unknown)[0]])
                    is not None,
                    has_cover=bool(w.cover_image),
                    cover_url=w.cover_url,
                )
                for w in works
            ]

    # ------------------------------------------------------------------- looking up

    async def _look_up(self, books: Sequence[_Book]) -> dict[uuid.UUID, _Found]:
        series = await self._wikidata(books)
        slots = asyncio.Semaphore(PARALLEL)

        async def look_up(book: _Book) -> _Found:
            if not book.ol_key and (record := await self._find(book)):
                book.ol_key = record.work_id
                book.cover_url = book.cover_url or record.cover_url
            found = await self._open_library(book)
            if series is None:
                found.failed = True  # come back for the series; the rest is cached by then
            ref = (series or {}).get(book.work_id)
            if ref is not None:
                found.wikidata_id = ref.source_id
                found.year = ref.publish_year
                found.series = [*ref.series, *found.series]
            if not book.has_cover:
                found.cover = await self._cover(book, found.record)
            if not book.has_description and not found.description and not found.failed:
                found.description = await self._note(book)
                found.description_source = "model" if found.description else None
            return found

        async def one(book: _Book) -> _Found:
            async with slots:
                try:
                    return await look_up(book)
                except Exception:  # one odd record must not keep the others from their details
                    logger.exception("no details for %s", book.title)
                    return _Found(failed=True)

        results = await asyncio.gather(*(one(b) for b in books))
        return {b.work_id: r for b, r in zip(books, results, strict=True)}

    async def _find(self, book: _Book) -> BookCandidate | None:
        """The catalogue's record of a book that came in without one: typed in, or read while
        the catalogue was away. Only when title and author both fit."""
        if not book.authors:
            return None
        query = BookQuery(title=book.title, author=book.authors[0])
        try:
            found = await self.openlibrary.search(query)
        except MetadataSourceError as exc:
            logger.warning("%s: %s", book.title, exc)
            return None
        ours = BookCandidate(source="ours", title=book.title, authors=book.authors)
        return next((c for c in found if c.work_id and same_work(ours, c)), None)

    async def _wikidata(self, books: Sequence[_Book]) -> dict[uuid.UUID, BookCandidate] | None:
        """The Wikidata work for each book, when title and author both fit.

        None when Wikidata didn't answer.
        """
        languages = sorted({b.language for b in books if b.language and b.language != "en"})[:3]
        try:
            by_title = await self.wikidata.by_titles([b.title for b in books], languages=languages)
        except MetadataSourceError as exc:
            logger.warning("no series this time: %s", exc)
            return None
        out = {}
        for book in books:
            fitting = [
                c
                for c in by_title.get(book.title, [])
                if any(author_similarity(a, b) >= 0.8 for a in book.authors for b in c.authors)
            ]
            # Several items can share a name (novel, film tie-in); prefer the one with a series.
            fitting.sort(key=lambda c: (not c.series, not any(s.position for s in c.series)))
            if fitting:
                out[book.work_id] = fitting[0]
        return out

    async def _open_library(self, book: _Book) -> _Found:
        found = _Found()
        if not book.ol_key:
            return found
        try:
            found.record = await self.openlibrary.work_record(book.ol_key)
            if found.record:
                found.description, found.description_source = synopsis(
                    found.record.description,
                    "openlibrary",
                    book.title,
                    book.authors,
                    [book.language],
                )
                found.series = list(found.record.series)
                found.authors = [
                    a
                    for a in await asyncio.gather(
                        *(self.openlibrary.author_record(k) for k in found.record.author_keys[:3])
                    )
                    if a is not None
                ]
        except MetadataSourceError as exc:
            logger.warning("%s: %s", book.title, exc)
            found.failed = True
        return found

    async def _cover(self, book: _Book, record: WorkRecord | None) -> str | None:
        """Our own copy of a cover: of a printing like ours if possible, as large as we can get."""
        editions: list[EditionRecord] = []
        if book.ol_key:
            with contextlib.suppress(MetadataSourceError):
                editions = await self.openlibrary.editions(book.ol_key)
        ids = covers_like_ours(editions, book.title, book.language, book.publisher)[:4]
        urls = [cover_url_for_id(cover_id, size) for cover_id in ids for size in ("L", "M")]
        if book.cover_url and book.cover_url.startswith(f"{COVERS_URL}/"):  # it came from the app
            urls += [book.cover_url.replace("-M.jpg", f"-{size}.jpg") for size in "LM"]
        for cover_id in record.cover_ids[:3] if record else []:
            urls += [cover_url_for_id(cover_id, size) for size in ("L", "M")]
        for candidate in dict.fromkeys(urls):
            try:
                response = await self.client.get(candidate, timeout=20)
            except httpx.HTTPError:
                continue
            if response.status_code != 200 or len(response.content) < 2000:
                continue
            image = await asyncio.to_thread(_as_cover, response.content)
            if image is not None:
                return await asyncio.to_thread(self._keep_cover, image)
        return None

    def _keep_cover(self, image: np.ndarray) -> str:
        key = self.storage.put_image(FileKind.COVER, image)
        for width in COVER_WIDTHS:  # ready before anyone asks
            self.storage.scaled(key, width)
        return key

    async def _note(self, book: _Book) -> str | None:
        if self.router is None or not book.authors:
            return None
        try:
            model = await self.router.model_for(Role.LIBRARIAN)
            note = await describe_book(book.title, book.authors, book.year, model)
            return note if note and is_about_the_book(note) else None
        except Exception as exc:  # a nicety; never worth failing a job over
            logger.warning("no note for %s: %s", book.title, exc)
            return None

    # -------------------------------------------------------------------- storing it

    def _save(
        self, library_id: uuid.UUID, books: Sequence[_Book], found: dict[uuid.UUID, _Found]
    ) -> None:
        with self.sessions.begin() as db:
            for book in books:
                result = found[book.work_id]
                work = db.get_one(Work, book.work_id)
                if result.description and not about_in(work.description, [book.language]):
                    work.description = result.description
                    work.description_source = result.description_source
                if result.record and result.record.subjects:
                    work.subjects = result.record.subjects
                if result.cover:
                    work.cover_image = result.cover
                if book.ol_key and "openlibrary" not in work.source_ids:
                    work.source_ids = {**work.source_ids, "openlibrary": book.ol_key}
                if result.wikidata_id and "wikidata" not in work.source_ids:
                    work.source_ids = {**work.source_ids, "wikidata": result.wikidata_id}
                self._save_authors(db, work, result.authors)
                lives = [
                    (a.author.source_ids.get("born"), a.author.source_ids.get("died"))
                    for a in work.authors
                ]
                work.first_publish_year = first_year(work.first_publish_year, result.year, lives)
                for ref in result.series:
                    if not _NOT_A_SERIES.match(ref.name):
                        attach_series(db, work, ref)
                if not result.failed:
                    work.enriched_at = datetime.now(UTC)
            bump(db, library_id)

    @staticmethod
    def _save_authors(db: Session, work: Work, records: Sequence[AuthorRecord]) -> None:
        for link in db.scalars(select(WorkAuthor).where(WorkAuthor.work_id == work.id)):
            author = db.get_one(Author, link.author_id)
            if "openlibrary" in author.source_ids:
                continue
            record = max(
                records, key=lambda r: author_similarity(r.name, author.name), default=None
            )
            if record is None or author_similarity(record.name, author.name) < 0.8:
                continue
            author.bio = author.bio or record.bio
            facts = {"openlibrary": record.key, "born": record.born, "died": record.died}
            author.source_ids = {**author.source_ids, **{k: v for k, v in facts.items() if v}}

    # ------------------------------------------------------------------------ series

    async def refresh_series(self, library_id: uuid.UUID) -> int:
        """Fetch the full list of volumes for series we own something of."""
        stale = datetime.now(UTC) - SERIES_MAX_AGE
        with self.sessions() as db:
            wanted = db.execute(
                select(Series.id, Series.source_ids)
                .join(SeriesEntry, SeriesEntry.series_id == Series.id)
                .where(or_(Series.members_fetched_at.is_(None), Series.members_fetched_at < stale))
                .ext(distinct_on(Series.id))
            ).all()
        slots = asyncio.Semaphore(4)

        async def one(series_id: uuid.UUID, ids: dict[str, Any]) -> None:
            async with slots:
                try:
                    members = await self._members(ids)
                except MetadataSourceError as exc:
                    logger.warning("series %s: %s", series_id, exc)
                    return
            await asyncio.to_thread(self._save_members, library_id, series_id, members)

        await asyncio.gather(*(one(*row) for row in wanted))
        return len(wanted)

    async def _members(self, ids: dict[str, Any]) -> list[dict[str, Any]]:
        lists: list[tuple[str, list[BookCandidate]]] = []
        if qid := ids.get("wikidata"):
            lists.append(("wikidata", await self.wikidata.series_members(qid)))
        if key := ids.get("openlibrary"):
            lists.append(("openlibrary", await self.openlibrary.series_members(key)))
        return merge_members(lists)

    def _save_members(
        self, library_id: uuid.UUID, series_id: uuid.UUID, members: list[dict[str, Any]]
    ) -> None:
        with self.sessions.begin() as db:
            series = db.get_one(Series, series_id)
            listed = {*_listed(series), *(m["title"] for m in members)}
            members = renewed(series, members)
            series.members, series.members_fetched_at = members, datetime.now(UTC)
            series.source_ids = {**series.source_ids, LISTED: sorted(listed)}
            # A position learned from the full list fills gaps in what single books said.
            for entry in db.scalars(select(SeriesEntry).where(SeriesEntry.series_id == series_id)):
                if entry.position_sort is None:
                    work = db.get_one(Work, entry.work_id)
                    match = next(
                        (m for m in members if same_title(m["title"], work.title)),
                        None,
                    )
                    if match and match.get("position"):
                        entry.position_text = match["position"]
                        entry.position_sort = ordinal_number(match["position"])
            bump(db, library_id)


def link_series(db: Session, library_id: uuid.UUID) -> int:
    """Books of ours that are on a list of volumes belong to that series, also when their own
    record doesn't say so. Otherwise "Angels & Demons" would be missing while it stands there."""
    mine = Copy.library_id == library_id
    inside = select(EditionContent.work_id).join(Copy, Copy.edition_id == EditionContent.edition_id)
    ours = db.scalars(
        select(Work)
        .where(or_(Work.id.in_(select(Copy.work_id).where(mine)), Work.id.in_(inside.where(mine))))
        .options(selectinload(Work.authors).joinedload(WorkAuthor.author))
    ).all()
    everybody = {name for w in ours for name in _names(w)}
    linked: dict[uuid.UUID, set[uuid.UUID]] = defaultdict(set)
    for entry in db.scalars(select(SeriesEntry)):
        linked[entry.series_id].add(entry.work_id)
    added = 0
    for series in db.scalars(select(Series).where(Series.id.in_(linked))):
        here = linked[series.id]
        writers = {name for w in ours if w.id in here for name in _names(w)}
        if not writers:
            continue  # nobody in this house has anything of it
        # Few in this house wrote anything like it, and comparing all titles takes seconds.
        theirs = writers.union(*(m.get("authors") or () for m in series.members))
        likely = {n for n in everybody if any(author_similarity(n, t) >= 0.85 for t in theirs)}
        for work in ours:
            if work.id in here or likely.isdisjoint(_names(work)):
                continue
            volume = next((m for m in series.members if _is_member(work, m, writers)), None)
            if volume is not None:
                position = volume.get("position")
                db.add(
                    SeriesEntry(
                        series_id=series.id,
                        work_id=work.id,
                        position_text=position,
                        position_sort=ordinal_number(position),
                    )
                )
                added += 1
    db.flush()
    return added


def _is_member(work: Work, volume: dict[str, Any], writers: Iterable[str]) -> bool:
    if not same_title(work.title, volume["title"]):
        return False
    theirs = volume.get("authors") or writers
    return any(author_similarity(a, b) >= 0.85 for a in _names(work) for b in theirs)


def _names(work: Work) -> list[str]:
    return [a.author.name for a in work.authors]


def first_year(
    catalogued: int | None, wikidata: int | None, lives: Sequence[tuple[Any, Any]]
) -> int | None:
    """When a book first appeared, or None when nobody trustworthy says so.

    Open Library takes the oldest date typed in for any printing, so a slip ("1656" for Lorna
    Doone) or the first printing it happens to know (1997 for The Taming of the Shrew) ends
    up as the year of the book. Wikidata is checked by hand; the author's life rules out the rest.
    """
    if wikidata is not None:
        return wikidata
    if catalogued is None or catalogued in (1800, 1900):  # "sometime in that century"
        return None
    born, died = (parse_year(str(v)) if v else None for v in (lives[0] if lives else (None, None)))
    if born and catalogued < born + 12:
        return None
    return None if died and catalogued > died + 10 else catalogued


def covers_like_ours(
    editions: Sequence[EditionRecord], title: str, language: str | None, publisher: str | None
) -> list[int]:
    """Cover ids, best first: printings with our title, in our language, from our publisher.

    Left out are translations, which have another title or another language.
    """
    ranked = []
    for edition in editions:
        our_title = title_similarity(title, edition.title) >= 0.85
        same_language = language in edition.languages if language and edition.languages else None
        if same_language is False or not (our_title or same_language):
            continue
        ours = fold(publisher or "")
        same_publisher = bool(ours) and any(
            ours in fold(p) or fold(p) in ours for p in edition.publishers if fold(p)
        )
        ranked.append((same_publisher, bool(same_language), our_title, edition.cover_ids[0]))
    ranked.sort(key=lambda r: r[:3], reverse=True)
    return list(dict.fromkeys(r[3] for r in ranked))


def _as_cover(data: bytes) -> np.ndarray | None:
    try:
        image = load_image(data, max_side=COVER_MAX_SIDE)
    except ValueError:
        return None
    height, width = image.shape[:2]
    spread = float(image.std())
    blank = spread < 6 or (spread < 12 and float(image.mean()) > 235)  # a title page, or nothing
    return None if height < 120 or width < 60 or blank else image


_SERIES_WORDS = {"series", "sequence", "saga", "trilogy", "cycle", "the", "books", "novels"}


def series_name_key(name: str) -> str:
    return " ".join(w for w in fold(name).split() if w not in _SERIES_WORDS)


def attach_series(db: Session, work: Work, ref: SeriesRef) -> Series:
    """Link a work to a series, recognising the same series under another source's name."""
    series = None
    if ref.source and ref.source_id:
        series = db.scalar(
            select(Series).where(Series.source_ids[ref.source].astext == ref.source_id).limit(1)
        )
    if series is None:
        # Another source may call it by a slightly different name; the same book links them.
        mine = db.scalars(
            select(Series)
            .join(SeriesEntry, SeriesEntry.series_id == Series.id)
            .where(SeriesEntry.work_id == work.id)
        ).all()
        everywhere = db.scalars(
            select(Series).where(func.lower(Series.name).contains(series_name_key(ref.name)[:40]))
        ).all()
        for known in [*mine, *everywhere]:
            if series_name_key(known.name) == series_name_key(ref.name):
                series = known
                break
        if series is not None and ref.source and ref.source_id:
            series.source_ids = {ref.source: ref.source_id, **series.source_ids}
            series.members_fetched_at = None
    if series is None:
        series = Series(
            name=ref.name[:300],
            origin=Origin(ref.source) if ref.source in set(Origin) else Origin.MODEL,
            source_ids={ref.source: ref.source_id} if ref.source and ref.source_id else {},
        )
        db.add(series)
        db.flush()
    entry = db.get(SeriesEntry, (series.id, work.id))
    if entry is None:
        entry = SeriesEntry(series_id=series.id, work_id=work.id)
        db.add(entry)
    if ref.position and not entry.position_text:
        entry.position_text = ref.position[:40]
        entry.position_sort = ordinal_number(ref.position)
    db.flush()
    return series


LISTED = "listed"  # beside the ids of the sources: every volume they ever listed


def _listed(series: Series) -> list[str]:
    return (series.source_ids or {}).get(LISTED, [])


def renewed(series: Series, fetched: list[dict[str, Any]]) -> list[dict[str, Any]]:
    """A list of volumes that we have stays as it is, since somebody may have put it right: a wrong
    number, a volume that was none. All that a new one brings is what wasn't listed before."""
    if not series.members:
        return fetched
    if listed := _listed(series):
        fresh = [m for m in fetched if not any(same_title(title, m["title"]) for title in listed)]
        return _with(series.members, fresh)
    # From before we kept what was listed. What came out since the last time is new for certain.
    by_hand = any(not m.get("ids") for m in series.members)  # no source knows this volume
    since = series.members_fetched_at or (datetime.now(UTC) if by_hand else None)
    return _with(
        series.members, [m for m in fetched if since is None or (m["year"] or 0) >= since.year]
    )


def _with(members: list[dict[str, Any]], more: list[dict[str, Any]]) -> list[dict[str, Any]]:
    fresh = [m for m in more if not any(_same_volume(k, m["number"], m["title"]) for k in members)]
    # In their own order, unless there is something to put in between.
    return sorted([*members, *fresh], key=_in_order) if fresh else members


def _same_volume(known: dict[str, Any], number: float | None, title: str) -> bool:
    same_number = number is not None and known.get("number") == number
    return same_number or same_title(known["title"], title)


def _in_order(m: dict[str, Any]) -> tuple[bool, float, int, str]:
    number = m.get("number")
    return (number is None, number or 0, m.get("year") or 9999, m["title"])


def merge_members(lists: Sequence[tuple[str, list[BookCandidate]]]) -> list[dict[str, Any]]:
    """One list of volumes from several sources: same number or same title is the same book."""
    merged: list[dict[str, Any]] = []
    for source, members in lists:
        for m in members:
            position = next((s.position for s in m.series if s.position), None)
            number = ordinal_number(position)
            same = next((k for k in merged if _same_volume(k, number, m.title)), None)
            if same is not None:
                same["ids"].setdefault(source, m.work_id)
                if same["number"] is None and number is not None:
                    same["position"], same["number"] = position, number
                same["year"] = same["year"] or m.publish_year
                same["cover"] = same["cover"] or m.cover_url
                continue
            merged.append(
                {
                    "title": m.title,
                    "position": position,
                    "number": number,
                    "year": m.publish_year,
                    "authors": m.authors[:3],
                    "cover": m.cover_url,
                    "ids": {source: m.work_id},
                }
            )
    merged.sort(key=_in_order)
    numbered = [m for m in merged if m["number"] is not None]
    return merged if len(numbered) <= MAX_SERIES_VOLUMES else []
