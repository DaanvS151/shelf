""" "Do I have this?" For one book in the hand or a whole shop shelf at once.

The model only reads the picture. Whether a book is owned, sits inside a collected edition,
or fills a gap in a series is worked out here, from the library itself.
"""

from __future__ import annotations

import asyncio
import logging
import re
from collections.abc import Sequence
from typing import Any

import httpx

from shelf.ai.lens import LensBook, read_lens
from shelf.ai.models import ModelRouter, Role
from shelf.domain.types import BookCandidate
from shelf.imaging import encode_jpeg, load_image
from shelf.metadata.base import AsyncCache, BookQuery, MetadataSourceError, RetryPolicy
from shelf.metadata.isbn import to_isbn13
from shelf.metadata.matching import author_similarity, authors_similarity, title_similarity
from shelf.metadata.wikidata import WikidataSource, ordinal_number
from shelf.pipeline.identify import Resolver
from shelf.services.enrich import series_name_key
from shelf.services.library_view import LibraryView

logger = logging.getLogger(__name__)

PHOTO_MAX_SIDE = 1600
SAME_BOOK = 0.86
CATALOGUE_PATIENCE = 8.0  # seconds; the answer about owning it doesn't wait for more


class LensService:
    def __init__(
        self,
        router: ModelRouter,
        resolver: Resolver,
        client: httpx.AsyncClient,
        cache: AsyncCache | None = None,
    ) -> None:
        self.router = router
        self.resolver = resolver
        self.wikidata = WikidataSource(
            client, cache=cache, retry=RetryPolicy(attempts=2, backoff_max=2)
        )

    async def look(self, photo: bytes, view: LibraryView) -> list[dict[str, Any]]:
        """Every book in a photo, each with a verdict."""
        image = await asyncio.to_thread(load_image, photo, max_side=PHOTO_MAX_SIDE)
        model = await self.router.model_for(Role.LIBRARIAN)
        reading = await read_lens(encode_jpeg(image, 85), model)
        return await self.check(reading.books, view)

    async def check_isbn(self, isbn: str, view: LibraryView) -> list[dict[str, Any]]:
        """A scanned barcode."""
        isbn13 = to_isbn13(isbn)
        if isbn13 is None:
            return []
        for copy in view.snapshot["copies"]:
            if copy.get("isbn") == isbn13:
                work = view.works[copy["work"]]
                book = LensBook(
                    title=work["title"], authors=view.author_names(work["id"]), confidence=1
                )
                return await self.check([book], view)
        found = await self.resolver.resolve(BookQuery(isbn=isbn13), limit=1)
        if not found:
            return []
        top = found[0]
        book = LensBook(title=top.title, authors=top.authors, isbn=isbn13, confidence=1)
        return await self.check([book], view, known=[top])

    async def check(
        self,
        books: Sequence[LensBook],
        view: LibraryView,
        known: Sequence[BookCandidate | None] = (),
    ) -> list[dict[str, Any]]:
        answers = [self._own(b, view) for b in books]
        try:
            async with asyncio.timeout(CATALOGUE_PATIENCE):
                await self._catalogue(books, answers, view, known)
        except (TimeoutError, MetadataSourceError) as exc:
            logger.info("lens answered without the catalogue: %r", exc)
        return answers

    # ----------------------------------------------------------- what the library says

    @staticmethod
    def _own(book: LensBook, view: LibraryView) -> dict[str, Any]:
        author = "; ".join(book.authors)
        best, best_score = None, 0.0
        for work_id, work in view.works.items():
            score = title_similarity(book.title, work["title"], work.get("subtitle"))
            if score < 0.75:
                continue
            names = view.author_names(work_id)
            agreement = authors_similarity(author, names) if author and names else None
            score = score * 0.96 if agreement is None else 0.65 * score + 0.35 * agreement
            if score > best_score:
                best, best_score = work_id, score
        answer: dict[str, Any] = {
            "title": book.title,
            "authors": book.authors,
            "confidence": book.confidence,
            "verdict": "new",
        }
        if book.box:
            answer["box"] = [book.box.x0, book.box.y0, book.box.x1, book.box.y1]
        if best is not None and best_score >= SAME_BOOK:
            work = view.works[best]
            answer |= {"work": best, "title": work["title"], "authors": view.author_names(best)}
            if copies := view.copies.get(best):
                answer |= {"verdict": "have", "copies": [c["id"] for c in copies]}
            elif inside := view.inside.get(best):
                answer |= {"verdict": "inside", "copies": [c["id"] for c in inside]}
            else:
                answer["verdict"] = "wished"
            for series, volume in view.series_of.get(best, []):
                answer["series"] = _series_line(series, volume.get("number"))
        return answer

    # --------------------------------------------------------- what the catalogue says

    async def _catalogue(
        self,
        books: Sequence[LensBook],
        answers: list[dict[str, Any]],
        view: LibraryView,
        known: Sequence[BookCandidate | None],
    ) -> None:
        """For books we don't have: the proper title and cover, and gaps they would fill."""
        new = [n for n, a in enumerate(answers) if a["verdict"] in ("new", "wished")]
        if not new:
            return

        async def one(n: int) -> BookCandidate | None:
            if n < len(known) and known[n] is not None:
                return known[n]
            book = books[n]
            query = BookQuery(
                title=book.title, author="; ".join(book.authors) or None, isbn=book.isbn
            )
            found = await self.resolver.resolve(query, limit=1)
            return found[0] if found and (found[0].score or 0) >= 0.8 else None

        found = await asyncio.gather(*(one(n) for n in new))
        titles = [c.title if c else books[n].title for n, c in zip(new, found, strict=True)]
        series = await self.wikidata.by_titles(titles)
        for n, candidate, title in zip(new, found, titles, strict=True):
            answer, book = answers[n], books[n]
            if candidate is not None:
                answer |= {
                    "title": bare_title(candidate.title),
                    "authors": candidate.authors or book.authors,
                    "book": candidate.model_dump(mode="json", exclude_defaults=True),
                }
                if candidate.publish_year:
                    answer["year"] = candidate.publish_year
                if candidate.cover_url:
                    answer["coverUrl"] = candidate.cover_url
            names = [*answer["authors"], *book.authors]
            match = next(
                (
                    c
                    for c in series.get(title, [])
                    if c.series
                    and any(author_similarity(a, b) >= 0.8 for a in names for b in c.authors)
                ),
                None,
            )
            refs = [(s.name, s.position) for s in match.series] if match else []
            if not refs and book.series:
                refs = [(book.series, book.volume)]
            self._fill_series(answer, refs, view)

    @staticmethod
    def _fill_series(
        answer: dict[str, Any], refs: Sequence[tuple[str, str | None]], view: LibraryView
    ) -> None:
        for name, position in refs:
            ours = next(
                (
                    s
                    for s in view.snapshot["series"]
                    if series_name_key(s["name"]) == series_name_key(name)
                ),
                None,
            )
            if ours is None:
                answer.setdefault("series", {"name": name, "position": position, "have": []})
                continue
            line = _series_line(ours, ordinal_number(position))
            answer["series"] = line
            volume = next((v for v in ours["volumes"] if v.get("number") == line["number"]), None)
            if volume and title_similarity(answer["title"], volume["title"]) >= 0.8:
                answer["title"] = volume["title"]  # as it is called next to the ones we have
                answer["year"] = volume.get("year") or answer.get("year")
            if line["have"]:
                answer["verdict"] = "missing"  # we collect this series and lack this one
                return


IN_A_SERIES = re.compile(r"\s*\((?=[^()]*(\bbook\b|\bvol|\bseries\b|#))[^()]*\)\s*$", re.IGNORECASE)


def bare_title(title: str) -> str:
    """'Midnight Tides (Malazan Book of the Fallen, Book 5)' is called 'Midnight Tides'."""
    return IN_A_SERIES.sub("", title) or title


def _series_line(series: dict[str, Any], number: float | None) -> dict[str, Any]:
    main = [v for v in series["volumes"] if not v.get("extra")]
    return {
        "id": series["id"],
        "name": series["name"],
        "number": number,
        "have": [v.get("number") for v in main if v.get("work") or v.get("inside")],
        "missing": [v.get("number") for v in main if not (v.get("work") or v.get("inside"))],
        "of": len(main),
    }
