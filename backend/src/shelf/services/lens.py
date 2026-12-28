""" "Do I have this?" For one book in the hand or a whole shop shelf at once.

The model only reads the picture. Whether a book is owned, sits inside a collected edition,
or fills a gap in a series is worked out here, from the library itself. Two mistakes cost
money in a shop: "you have it" about a volume that is missing, and "you don't" about a book
that stands at home. When the two are close, the best fitting title decides.
"""

from __future__ import annotations

import asyncio
import logging
import re
from collections.abc import Sequence
from typing import Any

import httpx

from shelf.ai.lens import LensBook, read_barcode_side, read_lens, search_isbn
from shelf.ai.models import MODEL_TROUBLE, ModelRouter, Pace, Role
from shelf.ai.web import Web, WebSilent
from shelf.domain.types import BookCandidate
from shelf.imaging import encode_jpeg, load_image
from shelf.metadata.base import AsyncCache, BookQuery, MetadataSourceError, RetryPolicy
from shelf.metadata.covers import cover_link
from shelf.metadata.isbn import publisher_of, to_isbn13
from shelf.metadata.matching import (
    DERIVATIVE,
    author_similarity,
    parts_of_title,
    split_authors,
    subtitles_differ,
    title_similarity,
)
from shelf.metadata.text import fold
from shelf.metadata.wikidata import WikidataSource, ordinal_number
from shelf.pipeline.identify import Resolver
from shelf.services.enrich import series_name_key
from shelf.services.library_view import LibraryView

logger = logging.getLogger(__name__)

PHOTO_MAX_SIDE = 1600
SAME_BOOK = 0.86
SAME_WRITER = 0.75
CATALOGUE_PATIENCE = 8.0  # seconds; the answer about owning it doesn't wait for more
SEARCH_PATIENCE = 45.0  # for a number that is looked up on the web
SAME_EDITION_TITLE = 0.93  # "Home Language, Grade 1" isn't "Additional Language, Grade 1"

Series = dict[str, Any]
Volume = dict[str, Any]


class LensService:
    def __init__(
        self,
        router: ModelRouter,
        resolver: Resolver,
        client: httpx.AsyncClient,
        cache: AsyncCache | None = None,
        web: Web | None = None,
    ) -> None:
        self.router = router
        self.web = web
        self.resolver = resolver
        self.wikidata = WikidataSource(
            client, cache=cache, retry=RetryPolicy(attempts=2, backoff_max=2)
        )

    async def look(
        self, photo: bytes, view: LibraryView, wanted: str | None = None
    ) -> list[dict[str, Any]]:
        """Every book in a photo, each with a verdict.

        ``wanted`` is the book of ours (its id) that somebody is looking for. Then only our own
        shelves matter, and no catalogue is asked.

        Raises:
            ValueError: If the photo can't be opened.
        """
        image = await asyncio.to_thread(load_image, photo, max_side=PHOTO_MAX_SIDE)
        model = await self.router.model_for(Role.LIBRARIAN, Pace.BRISK)
        if wanted in view.works:
            name = " by ".join(
                filter(None, [view.works[wanted]["title"], ", ".join(view.author_names(wanted))])
            )
            reading = await read_lens(encode_jpeg(image, 85), model, wanted=name)
            return await asyncio.to_thread(lambda: [own(b, view, wanted) for b in reading.books])
        reading = await read_lens(encode_jpeg(image, 85), model)
        answers = await self.check(reading.books, view)
        if len(answers) == 1:
            # The app may still have the number of its barcode, and keeps it with the record.
            answers[0].setdefault("book", _as_read(answers[0]))
        return answers

    async def check_isbn(
        self,
        isbn: str,
        view: LibraryView,
        photo: bytes | None = None,
        before: dict[str, Any] | None = None,
    ) -> list[dict[str, Any]]:
        """A scanned barcode, and perhaps the photo it was in. Empty when nobody knows it.

        ``before`` is what was found behind this number an earlier time (``looks.by_number``).
        A number that is in no catalogue is looked for in the photo first, and then on the web,
        if there is a model that can. The number stays with the book, also when the record that
        was found is of another edition.

        Raises:
            ValueError: If the photo is needed and can't be opened.
            One of MODEL_TROUBLE: If the photo couldn't be read and nothing else was found.
        """
        isbn13 = to_isbn13(isbn)
        if isbn13 is None:
            return [] if photo is None else await self.look(photo, view)
        known = await self._known_isbn(isbn13, view, before)
        if known:
            return [_numbered(answer, isbn13) for answer in known]
        return await self._unknown_isbn(isbn13, view, photo)

    async def _known_isbn(
        self, isbn13: str, view: LibraryView, before: dict[str, Any] | None = None
    ) -> list[dict[str, Any]]:
        """From our own shelves, from an earlier time or from the catalogues."""
        for copy in view.snapshot["copies"]:
            if copy.get("isbn") == isbn13:
                work = view.works[copy["work"]]
                book = LensBook(
                    title=work["title"], authors=view.author_names(work["id"]), confidence=1
                )
                return await self.check([book], view)
        if before:
            book = LensBook(title=before["title"], authors=before["authors"], confidence=1)
            record = {**_as_read(before), **before.get("book", {}), "isbn": None}
            return await self.check([book], view, known=[BookCandidate.model_validate(record)])
        try:
            async with asyncio.timeout(CATALOGUE_PATIENCE):
                found = await self.resolver.resolve(BookQuery(isbn=isbn13), limit=5)
        except TimeoutError:
            found = []
        if not found:
            return []
        its = [c for c in found if isbn13 in c.isbn13]
        if any(_is_another(its[0], c) for c in its[1:]):
            logger.info("the catalogues don't agree about ISBN %s", isbn13)
            return []  # a wrong book is worse than none
        top = found[0]
        book = LensBook(title=top.title, authors=top.authors, isbn=isbn13, confidence=1)
        return await self.check([book], view, known=[top])

    async def _unknown_isbn(
        self, isbn13: str, view: LibraryView, photo: bytes | None
    ) -> list[dict[str, Any]]:
        seen: list[LensBook] = []  # in the photo
        beside, trouble = None, None
        if photo is not None:
            image = await asyncio.to_thread(load_image, photo, max_side=PHOTO_MAX_SIDE)
            try:
                model = await self.router.model_for(Role.LIBRARIAN, Pace.BRISK)
                side = await read_barcode_side(encode_jpeg(image, 85), isbn13, model)
                seen, beside = side.books, side.beside
            except MODEL_TROUBLE as exc:
                logger.warning("the lens could not read beside a barcode: %r", exc)
                trouble = exc
        its = [b for b in seen if _may_have(b, isbn13)]
        if len(its) != 1:
            its = await self._on_the_web(isbn13, beside or publisher_of(isbn13))
        if its:
            # That number leads nowhere in the catalogue, but the title may.
            book = its[0].model_copy(update={"isbn": None})
            (answer,) = await self.check([book], view, known=[await self._by_title(book)])
            return [_numbered(answer, isbn13)]
        if trouble:
            raise trouble
        return await self.check(seen, view)  # which one the number is of, nobody knows

    async def _on_the_web(self, isbn13: str, beside: str | None) -> list[LensBook]:
        try:
            async with asyncio.timeout(SEARCH_PATIENCE):
                model = await self.router.searcher_for(Role.LIBRARIAN, Pace.BRISK)
                if model is None:
                    return []
                found = (await search_isbn(isbn13, model, beside, self.web)).books
        except (*MODEL_TROUBLE, WebSilent, TimeoutError) as exc:
            logger.warning("ISBN %s could not be looked up on the web: %r", isbn13, exc)
            return []
        return [b for b in found if _may_have(b, isbn13)][:1]

    async def _by_title(self, book: LensBook) -> BookCandidate:
        """The catalogue's record of this title, or else the book as it was read."""
        title = bare_title(book.title)
        query = BookQuery(title=title, author="; ".join(book.authors) or None)
        try:
            async with asyncio.timeout(CATALOGUE_PATIENCE):
                found = await self.resolver.resolve(query, limit=1)
        except TimeoutError:
            found = []
        for c in found:
            alike = title_similarity(title, c.title, c.subtitle)
            if (c.score or 0) >= 0.8 and alike >= SAME_EDITION_TITLE:
                return c
        languages = [book.language] if book.language else []
        return BookCandidate(
            source="manual", title=title, authors=book.authors, languages=languages
        )

    async def check(
        self,
        books: Sequence[LensBook],
        view: LibraryView,
        known: Sequence[BookCandidate | None] = (),
    ) -> list[dict[str, Any]]:
        answers = await asyncio.to_thread(lambda: [own(b, view) for b in books])
        try:
            async with asyncio.timeout(CATALOGUE_PATIENCE):
                await self._catalogue(books, answers, view, known)
        except TimeoutError:
            logger.info("the lens answered before the catalogue did")
        return answers

    async def _catalogue(
        self,
        books: Sequence[LensBook],
        answers: list[dict[str, Any]],
        view: LibraryView,
        known: Sequence[BookCandidate | None],
    ) -> None:
        """For books we don't have: the proper title and cover, and gaps they would fill.

        Each answer is filled in as soon as something is known, so what is there stays when
        the rest takes too long.
        """
        absent = [n for n, a in enumerate(answers) if a["verdict"] not in ("have", "inside")]
        printed = {n: bare_title(books[n].title) for n in absent}

        async def look_up(n: int) -> None:
            if n < len(known) and known[n] is not None:
                candidate = known[n]
            else:
                book = books[n]
                author = "; ".join(book.authors) or None
                query = BookQuery(title=printed[n], author=author, isbn=book.isbn)
                found = await self.resolver.resolve(query, limit=1)
                if book.isbn and found:
                    title = found[0].title
                    if title_similarity(printed[n], title, found[0].subtitle) < 0.5:
                        # One misread digit makes another book's ISBN; the title says so.
                        query = query.model_copy(update={"isbn": None})
                        found = await self.resolver.resolve(query, limit=1)
                candidate = found[0] if found and (found[0].score or 0) >= 0.8 else None
            if candidate is not None:
                answers[n] = _catalogued(answers[n], books[n], candidate, view)

        by_title: dict[str, list[Any]] = {}

        async def find_series(titles: dict[int, str]) -> None:
            try:
                if titles:
                    by_title.update(await self.wikidata.by_titles(list(titles.values())))
            except MetadataSourceError as exc:
                logger.info("the lens answered without Wikidata: %r", exc)
                return
            tell_series(titles)

        def tell_series(titles: dict[int, str]) -> None:
            for n, title in titles.items():
                writers = [*answers[n]["authors"], *books[n].authors]
                match = next(
                    (
                        c
                        for c in by_title.get(title, [])
                        if c.series and _same_writer(writers, c.authors)
                    ),
                    None,
                )
                for ref in match.series if match else []:
                    if _without_series(answers[n]):
                        _part_of(answers[n], ref.name, ref.position, view)

        # One question to Wikidata covers a whole shelf, and doesn't wait for the slow part.
        first = {n: title for n, title in printed.items() if _without_series(answers[n])}
        await asyncio.gather(find_series(first), *(look_up(n) for n in absent))
        tell_series(first)  # by now it may be known who wrote it
        renamed = {n: bare_title(answers[n]["title"]) for n in first if _without_series(answers[n])}
        await find_series({n: title for n, title in renamed.items() if title != printed[n]})


# --------------------------------------------------------------- what the library says


def own(book: LensBook, view: LibraryView, wanted: str | None = None) -> dict[str, Any]:
    """Do we have it? Decided by our own library alone, so it is there at once.

    The title is compared with every book we have and also with every volume we *lack* of
    the series we collect. Whatever fits best is what it is: "The Black Company: Shadows
    Linger" is the gap, not the first volume that is called The Black Company. Of two books
    with the same title it is the one that is ``wanted``, if that is one of them.
    """
    answer: dict[str, Any] = {
        "title": book.title,
        "authors": book.authors,
        "confidence": book.confidence,
        "verdict": "new",
    }
    if book.box:
        answer["box"] = [book.box.x0, book.box.y0, book.box.x1, book.box.y1]
    names = {_series_key(s["name"]) for s in view.snapshot["series"]}
    if book.series:
        names.add(_series_key(book.series))
    called = _names_of(book, names)
    numbered = NUMBERED.search(book.title)
    number = ordinal_number(numbered.group()) if numbered else None

    def is_other(title: str, numbers: Sequence[float | None]) -> bool:
        """ "Dune: Book 2 of Dune" says which one it is by its number alone."""
        return (
            bool(number and any(numbers)) and number not in numbers and _series_key(title) in names
        )

    # As alike, a book in the house goes before a gap, and a gap before what is only known by name.
    best: tuple[tuple[float, int], str | None, Series | None, Volume | None]
    best = ((SAME_BOOK, -1), None, None, None)
    for work_id, work in view.works.items():
        if is_other(work["title"], [v.get("number") for _, v in view.series_of.get(work_id, [])]):
            continue
        writers = view.author_names(work_id)
        score = _likeness(book, called, work["title"], work.get("subtitle"), writers, names)
        fit = score, 3 if work_id == wanted else 2 if _held(work_id, view) else 0
        if fit > best[0]:
            best = (fit, work_id, None, None)
    for series in view.snapshot["series"]:
        writers = _writers(series, view)
        for volume in series["volumes"]:
            if volume.get("work"):
                continue
            for title in (volume["title"], f"{series['name']}: {volume['title']}"):
                score = _likeness(book, called, title, None, writers, names)
                fit = score, 2 if volume.get("inside") else 1
                if fit > best[0]:
                    best = (fit, None, series, volume)

    _, work_id, series, volume = best
    titles = _titles_on(book, view)
    if work_id and _is_all_of(book.title, view.works[work_id]["title"]):
        titles = []
    at_home = all(any(_held(w, view) for w in _called(t, view)) for t in titles)
    whole = _collection(titles, book.authors, view) if titles else None
    if not at_home:
        work_id = series = None  # we may have one of the books in it, but not all
    if whole is not None:
        _is_work(answer, whole["work"], view)
        answer |= {"title": book.title, "as": answer["title"], "copies": [whole["id"]]}
    elif work_id is not None:
        _is_work(answer, work_id, view)
    elif series is not None and volume is not None:
        _is_volume(answer, series, volume, view)
    elif book.series:
        _part_of(answer, book.series, book.volume, view)
    if answer["verdict"] in ("new", "missing") and _wished(book, called, view, names):
        answer["verdict"] = "wished"
    return answer


def _held(work_id: str, view: LibraryView) -> bool:
    return bool(view.copies.get(work_id) or view.inside.get(work_id))


def _titles_on(book: LensBook, view: LibraryView) -> list[str]:
    """On a cover or spine that names several books: "Emma; Persuasion", "Emma and Persuasion".
    A single title may have "and" in it too, and a subtitle may come after the semicolon ("Emma; A
    Novel"), so then we have to know two of them."""

    series = {  # but Dune is a book as well
        _series_key(s["name"])
        for s in view.snapshot["series"]
        if not any(title_similarity(v["title"], s["name"]) >= SAME_BOOK for v in s["volumes"])
    }

    def is_title(part: str) -> bool:
        other = re.match(r"or\b", part, re.IGNORECASE)  # "Frankenstein; or, The Modern Prometheus"
        return not other and _series_key(part) not in series and part not in book.authors

    for sign, enough in (("[/|]", 1), (";", 2), (",| and | & ", 2)):
        parts = [t for t in re.split(rf"\s*(?:{sign})\s*", book.title) if t]
        if len(parts) > 1:
            titles = [t for t in parts if is_title(t)]
            known = sum(bool(_called(t, view)) for t in titles)
            return titles if len(titles) > 1 and known >= enough else []
    return []


def _called(title: str, view: LibraryView) -> list[str]:
    """The books we know by this title."""
    said = {title, in_words(title)}
    return [
        w
        for w, work in view.works.items()
        if any(title_similarity(t, work["title"], work.get("subtitle")) >= SAME_BOOK for t in said)
    ]


def _is_all_of(title: str, ours: str) -> bool:
    """Ours has the same words, and not just those of the first title."""
    return title_similarity(fold(title), fold(ours)) >= SAME_BOOK


def _collection(
    titles: Sequence[str], authors: Sequence[str], view: LibraryView
) -> dict[str, Any] | None:
    """The collection of ours with all of these books in it, whatever we call it."""
    wanted = [_called(t, view) for t in titles]

    def is_it(copy: dict[str, Any]) -> bool:
        writers = view.author_names(copy["work"])
        by_them = not authors or not writers or _same_writer(authors, writers)
        return by_them and all(any(w in copy["contents"] for w in works) for works in wanted)

    return next((c for c in view.snapshot["copies"] if c.get("contents") and is_it(c)), None)


ONES = "x one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen \
sixteen seventeen eighteen nineteen"
TENS = "twenty thirty forty fifty sixty seventy eighty ninety"


def in_words(title: str) -> str:
    """1984 is on the shelf as "Nineteen Eighty-Four"."""
    if not re.fullmatch(r"1[1-9]\d\d", title):
        return title
    ones, tens = ONES.split(), TENS.split()
    century, rest = divmod(int(title), 100)
    if rest == 0:
        said = "hundred"
    elif rest < 20:
        said = ones[rest]
    else:
        said = tens[rest // 10 - 2] + (f"-{ones[rest % 10]}" if rest % 10 else "")
    return f"{ones[century]} {said}"


NUMBERED = re.compile(
    rf"\b(?:book|volume|vol\.?|part|number|no\.?)\s*#?(?:\d+|{'|'.join(ONES.split()[1:11])})\b|#\s*\d+",
    re.IGNORECASE,
)
BESIDE = r"[:;]\s+|\s[-\u2013\u2014]\s+"  # what stands between the name of a series and a title
LOOSE = {"a", "of", "book", "chronicle", "chronicles"}


def _series_key(name: str) -> str:
    """ "The Dune Chronicles" are "Dune"."""
    key = series_name_key(name)
    return " ".join(w for w in key.split() if w not in LOOSE) or key


def _names_of(book: LensBook, names: set[str]) -> list[str]:
    """What a book may be called, as names of series are printed before and after titles. "Midnight
    Tides: Malazan Book of the Fallen" is "Midnight Tides". "Dune: Dune Messiah" can be that, or
    "Dune Messiah", and "Mark Twain: Novels" can be "Novels"."""

    def is_series(name: str) -> bool:
        return bool({_series_key(name), _series_key(NUMBERED.sub("", name))} & names)

    def unlisted(name: str) -> str:
        *_, last = re.split(BESIDE, name)
        before = re.sub(rf"(?:{BESIDE})$", "", name.removesuffix(last))
        return before if before and is_series(last) else name

    bare = bare_title(book.title)
    first, *rest = re.split(BESIDE, bare, maxsplit=1)
    by_name = any(author_similarity(first, a) > 0.9 for a in book.authors)
    more = rest if is_series(first) or by_name else []
    return [unlisted(name) for name in (bare, *more)]


def _likeness(
    book: LensBook,
    called: Sequence[str],
    title: str,
    subtitle: str | None,
    writers: Sequence[str],
    names: set[str],
) -> float:
    """How sure we are that this is that book, 0..1. ``called``: see ``_names_of``. ``names``: the
    series we collect."""
    fits = [
        (max(title_similarity(t, title, subtitle) for t in {name, in_words(name)}), name)
        for name in called
    ]
    score, said = max(fits, key=lambda fit: fit[0])
    if score < 0.75 or subtitles_differ(said, title):
        return 0.0
    if DERIVATIVE.search(said) and not DERIVATIVE.search(f"{title} {subtitle or ''}"):
        return 0.0  # the graphic novel or the study guide, not the book
    (main, more), (ours, more_of_ours) = parts_of_title(said), parts_of_title(title)
    if more and (AN_EDITION.search(more) or more == parts_of_title(subtitle or "")[0]):
        more = more_of_ours
    if bool(more) != bool(more_of_ours) and _series_key(main if more else ours) in names:
        return 0.0  # "Dune: House Atreides" is not Dune; The Two Towers is not all of it
    if not book.authors or not writers:
        return score * 0.96
    alike = max(
        author_similarity(a, b)
        for name in book.authors
        for a in split_authors(name) or [name]
        for b in writers
    )
    return 0.65 * score + 0.35 * alike if alike >= SAME_WRITER else 0.0


def _writers(series: Series, view: LibraryView) -> list[str]:
    """Who wrote the volumes we have; the lists of volumes don't say."""
    ours = (v.get("work") or v.get("inside") for v in series["volumes"])
    return list(dict.fromkeys(n for w in ours if w for n in view.author_names(w)))


def _same_writer(some: Sequence[str], others: Sequence[str]) -> bool:
    return any(author_similarity(a, b) >= 0.8 for a in some for b in others)


def _without_series(answer: dict[str, Any]) -> bool:
    """Whether the catalogue can still tell something about the series."""
    return answer["verdict"] in ("new", "wished") and "id" not in answer.get("series", {})


def _wished(book: LensBook, called: Sequence[str], view: LibraryView, names: set[str]) -> bool:
    return any(
        _likeness(book, called, w["title"], None, w.get("authors", []), names) >= SAME_BOOK
        for w in view.snapshot.get("wishlist", [])
    )


def _is_work(answer: dict[str, Any], work_id: str, view: LibraryView) -> None:
    work = view.works[work_id]
    answer |= {"work": work_id, "title": work["title"], "authors": view.author_names(work_id)}
    if copies := view.copies.get(work_id):
        answer |= {"verdict": "have", "copies": [c["id"] for c in copies]}
    elif inside := view.inside.get(work_id):
        answer |= {"verdict": "inside", "copies": [c["id"] for c in inside]}
    else:
        answer["verdict"] = "wished"
    for series, volume in view.series_of.get(work_id, []):
        answer["series"] = _series_line(series, volume.get("number"))


def _is_volume(answer: dict[str, Any], series: Series, volume: Volume, view: LibraryView) -> None:
    """It is this volume of a series we collect: ours under another title, inside a
    one-volume edition, or a gap."""
    answer["series"] = _series_line(series, volume.get("number"))
    if work := volume.get("work"):
        title = answer["title"]
        _is_work(answer, work, view)
        if title_similarity(title, answer["title"]) < SAME_BOOK:
            answer |= {"title": title, "as": answer["title"]}  # The Golden Compass
    elif whole := volume.get("inside"):
        answer |= {"verdict": "inside", "copies": [c["id"] for c in view.copies.get(whole, [])]}
    else:
        if title_similarity(answer["title"], volume["title"]) >= 0.8:
            answer["title"] = volume["title"]  # as it is called next to the ones we have
        if volume.get("year"):
            answer["year"] = volume["year"]
        collected = answer["series"]["have"] and not volume.get("extra")
        if collected and answer["verdict"] != "wished":
            answer["verdict"] = "missing"  # we collect this series and lack this one


def _part_of(answer: dict[str, Any], name: str, position: str | None, view: LibraryView) -> None:
    """The cover or the catalogue says which series it belongs to."""
    key = _series_key(name)
    ours = next((s for s in view.snapshot["series"] if _series_key(s["name"]) == key), None)
    if ours is None:
        answer.setdefault("series", {"name": name, "position": position, "have": []})
        return
    number = ordinal_number(position)
    volume = next((v for v in ours["volumes"] if number and v.get("number") == number), None)
    if volume and (volume.get("work") or volume.get("inside")):
        # Number 1 of ours under another title? Only if the same person wrote it.
        writers = _writers(ours, view)
        if writers and answer["authors"] and not _same_writer(answer["authors"], writers):
            number = volume = None
    if volume is None:  # newer than our list, or a companion without a number
        volume = {"title": answer["title"], "number": number, "extra": number is None}
    _is_volume(answer, ours, volume, view)


def _catalogued(
    answer: dict[str, Any], book: LensBook, candidate: BookCandidate, view: LibraryView
) -> dict[str, Any]:
    """The answer, now that the catalogue says what the book is properly called."""
    title, authors = bare_title(candidate.title), candidate.authors or book.authors
    if answer["verdict"] in ("new", "wished"):
        proper = book.model_copy(update={"title": title, "authors": authors})
        again = own(proper, view)
        if again["verdict"] in ("have", "inside"):
            return again
        if again["verdict"] != "new":
            answer = {**answer, **again, "title": title}
    if answer["verdict"] != "missing":
        answer["title"] = title
    answer |= {
        "authors": authors,
        "book": candidate.model_dump(mode="json", exclude_defaults=True),
    }
    if candidate.publish_year:
        answer.setdefault("year", candidate.publish_year)
    if cover := cover_link(candidate):
        answer["coverUrl"] = cover
    return answer


def _as_read(answer: dict[str, Any]) -> dict[str, Any]:
    """What it takes to add a book that is in no catalogue."""
    return {"source": "manual", "title": answer["title"], "authors": answer["authors"]}


def _numbered(answer: dict[str, Any], isbn13: str) -> dict[str, Any]:
    """The scanned number goes along with the book, and so into the library."""
    book = {**answer.get("book", _as_read(answer)), "isbn": isbn13}
    return {**answer, "book": book, "coverUrl": cover_link(BookCandidate(**book), isbn13)}


def _may_have(book: LensBook, isbn13: str) -> bool:
    """With another number it is another book. One that was misread says nothing."""
    return to_isbn13(book.isbn) in (None, isbn13)


def _is_another(a: BookCandidate, b: BookCandidate) -> bool:
    """Two records of one number that can't be of the same book. By the same writer, it may be a
    title in another language."""
    return title_similarity(a.title, b.title) < 0.5 and not _same_writer(a.authors, b.authors)


AN_EDITION = re.compile(
    r"\b(edition|novel|anniversary|classics?|bestseller|deluxe|illustrated|collector|hardcover|paperback)\b"
)
IN_A_SERIES = re.compile(
    r"\s*\((?=[^()]*(\bbook\b|\bbk\b|\bvol|\bseries\b|#|, *\d+ *\)))[^()]*\)\s*$", re.IGNORECASE
)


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
