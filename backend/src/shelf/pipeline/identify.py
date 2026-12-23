"""Which book is this? From a spine reading to a decision.

In order of trust and cost:

1. **Our own library.** On a rescan almost everything is already known, so the first
   question is "which of our books is this?". Position helps: a book that was here last
   time needs less proof than one from another room. Worn spines nobody can read are
   recognised by place, size and colour.
2. **Open book data.** An ISBN on the spine settles it; otherwise title and author must
   match well, and namesakes ("Dust", "The Chosen") are not accepted on the title alone.
3. **The verifier agent** for everything in between. It searches with other words, looks at
   the neighbours, and either decides or asks a person.
4. **A person**, through the review queue.

A clear reading of a book that no database knows is accepted as it is: Afrikaans books and
old sets are first-class here.
"""

from __future__ import annotations

import asyncio
import logging
import re
from collections.abc import Sequence
from dataclasses import dataclass, field
from enum import StrEnum
from typing import Any, Protocol

import cv2
import numpy as np
from pydantic import BaseModel, Field
from pydantic_ai import ModelMessagesTypeAdapter
from pydantic_ai.models import Model

from shelf.ai.schemas import OutcomeStatus, SpineReading
from shelf.ai.verifier import (
    DetectionContext,
    Neighbour,
    VerifierDeps,
    VerifyResult,
    committed_book,
    verify_detection,
    without_pictures,
)
from shelf.domain.types import BookCandidate, Box, ItemKind
from shelf.imaging.io import encode_jpeg
from shelf.metadata.base import BookQuery
from shelf.metadata.isbn import extract_isbns, to_isbn13
from shelf.metadata.matching import authors_similarity, parts_of_title, title_similarity
from shelf.metadata.text import fold

logger = logging.getLogger(__name__)

READER_SURE = 0.8  # a reading this confident stands on its own
OWNED = 0.86  # match score for "this is our copy"
FOUND = 0.9  # match score for a database hit, title and author
CLEARLY_MORE_POPULAR = 5  # times as many editions as the next namesake
GUESS_WORTH_CHECKING = 0.45  # below this a closer photo beats an agent run
SAME_SPOT_MM = 45.0  # how far a book that nobody touched may seem to have moved


class Outcome(StrEnum):
    OWNED = "owned"  # one of our books
    IDENTIFIED = "identified"  # known title, new to the library
    REVIEW = "review"  # a person should look
    UNREADABLE = "unreadable"  # needs a closer photo
    NOT_A_BOOK = "not_a_book"


class Decision(BaseModel):
    outcome: Outcome
    confidence: float = 0.0
    decided_by: str = "reader"  # library, look, isbn, search, reader, verifier, person
    copy_id: str | None = None  # recognised by place and look
    work_id: str | None = None  # our own work id
    edition_id: str | None = None
    candidate: BookCandidate | None = None
    shortlist: list[BookCandidate] = Field(default_factory=list)
    rationale: str = ""
    needs_check: bool = False  # worth a run of the verifier agent
    agent_state: dict[str, Any] | None = None  # paused verifier run, waiting for a person


# ----------------------------------------------------------------------- our library


@dataclass
class LibraryBook:
    """One owned copy, as the matcher sees it."""

    copy_id: str
    work_id: str | None
    edition_id: str | None
    title: str
    subtitle: str | None = None
    authors: list[str] = field(default_factory=list)
    volume: str | None = None
    spine_text: str | None = None
    isbn13: str | None = None
    compartment_id: str | None = None
    box: Box | None = None
    colour: str | None = None


class LibraryMatch(BaseModel):
    copy_id: str
    work_id: str | None
    edition_id: str | None
    title: str
    authors: list[str]
    score: float


def volume_number(text: str | None) -> str | None:
    digits = "".join(ch for ch in text or "" if ch.isdigit())
    return digits.lstrip("0") or None


def names_a_sequel(title: str, other: str) -> bool:
    """ "Dune: Dune Messiah" isn't "Dune": after the colon that name comes back, and goes on."""
    (first, rest), (name, more) = parts_of_title(title), parts_of_title(other)
    word = next(iter(rest.removeprefix(f"{first} ").split()), "")
    goes_on = word and not word.isdigit() and word not in {"or", "novel", "book", "series"}
    return bool(first == name and not more and rest.startswith(f"{first} ") and goes_on)


class LibraryIndex:
    """Fuzzy lookup over the owned copies. 1,300 books take a few milliseconds."""

    def __init__(self, books: Sequence[LibraryBook]) -> None:
        self.books = list(books)
        self._by_isbn = {b.isbn13: b for b in self.books if b.isbn13}

    def match(
        self,
        title: str | None,
        authors: Sequence[str] = (),
        *,
        volume: str | None = None,
        isbn: str | None = None,
        spine_text: str | None = None,
        compartment_id: str | None = None,
        box: Box | None = None,
        limit: int = 5,
    ) -> list[LibraryMatch]:
        if isbn and (book := self._by_isbn.get(to_isbn13(isbn) or "")):
            return [self._as_match(book, 1.0)]
        if not title:
            return []
        author = "; ".join(authors)
        scored = []
        for book in self.books:
            if names_a_sequel(title, book.title) or names_a_sequel(book.title, title):
                continue
            score = title_similarity(title, book.title, book.subtitle)
            if spine_text and book.spine_text:
                score = max(score, 0.98 * title_similarity(spine_text, book.spine_text))
            if score < 0.6:
                continue
            agreement = authors_similarity(author, book.authors) if author else None
            score = score * 0.97 if agreement is None else 0.7 * score + 0.3 * agreement
            ours, theirs = volume_number(book.volume), volume_number(volume)
            if ours and theirs and ours != theirs:
                continue
            if bool(ours) != bool(theirs):
                score *= 0.93
            if compartment_id and compartment_id == book.compartment_id:
                score += 0.04
                if box and book.box and abs(box.center[0] - book.box.center[0]) < 100:
                    score += 0.06
            scored.append((score, book))
        scored.sort(key=lambda pair: -pair[0])
        return [self._as_match(book, min(1.0, score)) for score, book in scored[:limit]]

    @staticmethod
    def _as_match(book: LibraryBook, score: float) -> LibraryMatch:
        return LibraryMatch(
            copy_id=book.copy_id,
            work_id=book.work_id,
            edition_id=book.edition_id,
            title=book.title,
            authors=book.authors,
            score=round(score, 3),
        )

    def by_look(
        self, compartment_id: str | None, box: Box | None, colour: str | None
    ) -> LibraryBook | None:
        """The copy that stood in exactly this spot, with this size and colour."""
        if compartment_id is None:
            return None
        here = [
            (distance, n)
            for n, book in enumerate(self.books)
            if book.compartment_id == compartment_id
            and (distance := same_look(box, colour, book.box, book.colour)) is not None
        ]
        return self.books[min(here)[1]] if here else None

    async def search(self, query: str) -> list[BookCandidate]:
        """The verifier's view of the library (``CatalogLookup``)."""
        return [
            BookCandidate(
                source="catalog",
                source_id=m.work_id,
                title=m.title,
                authors=m.authors,
                work_id=m.work_id,
                edition_id=m.edition_id,
                score=m.score,
            )
            for m in self.match(query, limit=5)
        ]


def same_look(
    box: Box | None, colour: str | None, other_box: Box | None, other_colour: str | None
) -> float | None:
    """How many millimetres apart two spines stand that could be one book: as large, of the same
    colour and in the same spot. None when they can't be."""
    if box is None or colour is None or other_box is None or other_colour is None:
        return None
    if _off(box.width, other_box.width) > 0.25 or _off(box.height, other_box.height) > 0.1:
        return None
    if _colour_distance(colour, other_colour) > 70:
        return None
    (ax, ay), (bx, by) = box.center, other_box.center
    distance = max(abs(ax - bx), abs(ay - by))
    return distance if distance < SAME_SPOT_MM else None


def _off(a: float, b: float) -> float:
    return abs(a - b) / max(a, b, 1e-9)


def _colour_distance(a: str, b: str) -> float:
    pa, pb = (tuple(int(c[i : i + 2], 16) for i in (1, 3, 5)) for c in (a, b))
    return sum((x - y) ** 2 for x, y in zip(pa, pb, strict=True)) ** 0.5


# ------------------------------------------------------------------------- book data


class Resolver(Protocol):
    async def resolve(
        self, query: BookQuery, *, limit: int | None = None
    ) -> list[BookCandidate]: ...


class ResolverLookup:
    """Adapts the metadata resolver to the verifier's search tool."""

    def __init__(self, resolver: Resolver) -> None:
        self._resolver = resolver

    async def search(
        self, *, title: str | None, author: str | None, isbn: str | None
    ) -> list[BookCandidate]:
        return await self._resolver.resolve(BookQuery(title=title, author=author, isbn=isbn))


def query_for(reading: SpineReading) -> BookQuery:
    return BookQuery(
        title=reading.title,
        author="; ".join(reading.authors) or None,
        isbn=reading.isbn or next(iter(extract_isbns(reading.visible_text or "")), None),
        publisher=reading.publisher,
        languages=[reading.language] if reading.language else [],
    )


def from_reading(reading: SpineReading) -> BookCandidate:
    """The reading itself as a book, for titles no database knows."""
    title = reading.title
    if not title and reading.authors:  # collected works often show nothing but the name
        title = f"{reading.set_name or 'Collected works'}: {', '.join(reading.authors)}"
    return BookCandidate(
        source="model",
        title=title or reading.set_name or "Untitled",
        subtitle=reading.subtitle,
        authors=reading.authors,
        publisher=reading.publisher,
        languages=[reading.language] if reading.language else [],
        contents=reading.contents,
        set_name=reading.set_name,
        volume=reading.volume,
        score=reading.confidence,
    )


def _namesakes(candidates: Sequence[BookCandidate]) -> bool:
    """Several different books fit the title equally well and none stands out."""
    top = candidates[0]
    rivals = [
        c
        for c in candidates[1:]
        if (c.score or 0) >= (top.score or 0) - 0.05
        and not (authors_similarity("; ".join(top.authors), c.authors) or 0) >= 0.85
    ]
    if not rivals:
        return False
    most = max(c.popularity or 1 for c in rivals)
    return (top.popularity or 1) < CLEARLY_MORE_POPULAR * most


def _other_title(reading: SpineReading, book: BookCandidate) -> bool:
    if not reading.title or reading.confidence < 0.6:
        return False
    return title_similarity(reading.title, book.title, book.subtitle) < 0.5


def _unexplained(reading: SpineReading, book: BookCandidate) -> bool:
    """The spine names somebody this book doesn't know: "INHERITANCE | SHARON MOALEM MD"."""
    known = set(
        fold(
            " ".join(
                filter(
                    None,
                    [
                        *(book.title, book.subtitle, book.publisher, book.set_name),
                        *(book.authors + book.contents),
                        *(reading.title, reading.subtitle, reading.publisher, reading.set_name),
                        *(s.name for s in book.series),
                    ],
                )
            )
        ).split()
    )
    for part in re.split(r"[|\n]", reading.visible_text or ""):
        words = [w for w in fold(part).split() if len(w) > 2 and w.isalpha()]
        if len(words) >= 2 and sum(w in known for w in words) < len(words) / 2:
            return True
    return False


def decide(reading: SpineReading, candidates: Sequence[BookCandidate]) -> Decision:
    """The part that needs no model: accept what is clear, name what is not."""
    shortlist = list(candidates[:4])
    sure_reading = reading.confidence >= READER_SURE and not reading.inferred
    top = candidates[0] if candidates else None
    score = (top.score or 0.0) if top else 0.0

    def identified(by: str, confidence: float, why: str) -> Decision:
        return Decision(
            outcome=Outcome.IDENTIFIED,
            confidence=round(confidence, 2),
            decided_by=by,
            candidate=top,
            shortlist=shortlist,
            rationale=why,
        )

    if top is not None:
        isbn = query_for(reading).isbn13
        if isbn and isbn in {to_isbn13(i) for i in top.isbn13 + top.isbn10} and score >= 0.93:
            return identified("isbn", 0.98, f"ISBN {isbn} is printed on the spine")
        if score >= FOUND and reading.confidence >= 0.6:
            if reading.authors and top.authors:
                return identified(
                    "search",
                    min(0.97, max(reading.confidence, score)),
                    "Title and author on the spine match",
                )
            if sure_reading and not _namesakes(candidates) and not _unexplained(reading, top):
                return identified(
                    "search", 0.85, "The title matches, and no other well-known book shares it"
                )
    if sure_reading and reading.title and reading.authors:
        # Clear, yet no database agrees: a local book, or a slip (the neighbour's author, a
        # translated title). Worth a check; without a checker the reading stands.
        return Decision(
            outcome=Outcome.IDENTIFIED,
            confidence=min(reading.confidence, 0.8),
            candidate=from_reading(reading),
            shortlist=shortlist,
            rationale="I can read the spine, but I couldn't find this book in any catalogue",
            needs_check=True,
        )
    readable = reading.title or reading.authors or reading.set_name
    if reading.confidence < GUESS_WORTH_CHECKING or not readable:
        return Decision(
            outcome=Outcome.UNREADABLE,
            confidence=reading.confidence,
            shortlist=shortlist,
            rationale="I can't read enough of the spine. Take a closer photo",
        )
    return Decision(
        outcome=Outcome.REVIEW,
        confidence=reading.confidence,
        candidate=shortlist[0] if shortlist else from_reading(reading),
        shortlist=shortlist,
        rationale="I found a book that looks like it, but not everything on the spine fits",
        needs_check=True,
    )


# --------------------------------------------------------------------------- together


@dataclass
class Spot:
    """One item to identify, with what surrounds it."""

    id: str
    reading: SpineReading
    compartment_id: str | None = None
    compartment_label: str = ""
    box: Box | None = None
    colour: str | None = None
    neighbours: list[tuple[str, SpineReading]] = field(default_factory=list)
    picture: np.ndarray | None = None  # the spine, cut out of the photo
    earlier: BookCandidate | None = None  # what it was taken for from afar


class Identifier:
    """Runs the whole ladder for a batch of items."""

    def __init__(
        self,
        library: LibraryIndex,
        resolver: Resolver,
        verifier_model: Model | None = None,
        *,
        concurrency: int = 12,
    ) -> None:
        self.library = library
        self.resolver = resolver
        self.verifier_model = verifier_model
        self._slots = asyncio.Semaphore(concurrency)

    async def identify_all(self, spots: Sequence[Spot]) -> dict[str, Decision]:
        results = await asyncio.gather(*(self._guarded(s) for s in spots))
        return {spot.id: decision for spot, decision in zip(spots, results, strict=True)}

    async def _guarded(self, spot: Spot) -> Decision:
        async with self._slots:
            return await self.identify(spot)

    def from_library(self, spot: Spot) -> Decision | None:
        """Decide without leaving the house."""
        reading = spot.reading
        matches = self.library.match(
            reading.title,
            reading.authors,
            volume=reading.volume,
            isbn=reading.isbn,
            spine_text=reading.visible_text,
            compartment_id=spot.compartment_id,
            box=spot.box,
        )
        if matches and matches[0].score >= OWNED:
            best = matches[0]
            here_before = any(
                b.copy_id == best.copy_id and b.compartment_id == spot.compartment_id
                for b in self.library.books
            )
            if reading.confidence >= 0.6 or here_before:
                return Decision(
                    outcome=Outcome.OWNED,
                    confidence=max(best.score, reading.confidence),
                    decided_by="library",
                    work_id=best.work_id,
                    edition_id=best.edition_id,
                    rationale="Matches a book in the library",
                )
        if not reading.title or reading.confidence < GUESS_WORTH_CHECKING:
            twin = self.library.by_look(spot.compartment_id, spot.box, spot.colour)
            number = volume_number(reading.volume)
            if twin is not None and number and number != volume_number(twin.volume):
                twin = None  # volume 13 moved up into the place of 12
            if twin is not None:
                return Decision(
                    outcome=Outcome.OWNED,
                    confidence=0.8,
                    decided_by="look",
                    copy_id=twin.copy_id,
                    work_id=twin.work_id,
                    edition_id=twin.edition_id,
                    rationale="Same place, size and colour as last time",
                )
        return None

    async def identify(self, spot: Spot) -> Decision:
        reading = spot.reading
        if reading.item_kind == ItemKind.NON_BOOK:
            return Decision(outcome=Outcome.NOT_A_BOOK, confidence=reading.confidence)
        owned = self.from_library(spot)
        if owned is not None:
            return owned
        candidates: list[BookCandidate] = []
        if reading.title or query_for(reading).isbn13:
            query = query_for(reading)
            candidates = await self.resolver.resolve(query, limit=6)
            if query.isbn13 and reading.title:
                # One misread digit makes another book's ISBN; a clearly read title says so.
                fitting = [c for c in candidates if not _other_title(reading, c)]
                if candidates and not fitting:
                    query = query.model_copy(update={"isbn": None})
                    candidates = await self.resolver.resolve(query, limit=6)
                else:
                    candidates = fitting
        decision = decide(reading, candidates)
        if decision.needs_check and self.verifier_model is not None:
            return await self._ask_verifier(spot, decision)
        return decision

    async def _ask_verifier(self, spot: Spot, so_far: Decision) -> Decision:
        deps = self.verifier_deps(spot)
        try:
            result = await verify_detection(deps, self.verifier_model)
        except Exception:  # the model or a tool gave up: a person can still decide
            logger.warning("%s could not be checked", spot.id, exc_info=True)
            return so_far
        return decision_from(result, so_far, deps)

    def verifier_deps(self, spot: Spot) -> VerifierDeps:
        return VerifierDeps(
            detection=DetectionContext(
                detection_id=spot.id,
                compartment_label=spot.compartment_label,
                reading=spot.reading,
                neighbours=[
                    Neighbour(detection_id=f"{spot.id}-{n}", position=where, reading=r)
                    for n, (where, r) in enumerate(spot.neighbours)
                ],
                previous_identity=spot.earlier,
            ),
            picture=_for_the_checker(spot.picture),
            books=ResolverLookup(self.resolver),
            catalog=self.library,
        )


def _for_the_checker(cut: np.ndarray | None) -> bytes | None:
    """A spine lying down, the way most of them are read."""
    if cut is None or min(cut.shape[:2]) < 6:
        return None
    if cut.shape[0] > cut.shape[1]:
        cut = cv2.rotate(cut, cv2.ROTATE_90_COUNTERCLOCKWISE)
    return encode_jpeg(cut, 88)


def decision_from(result: VerifyResult, so_far: Decision, deps: VerifierDeps) -> Decision:
    """Turn a verifier run into a decision: committed, unreadable, or paused for a person."""
    if result.commits:
        commit = result.commits[-1]
        if commit.status == OutcomeStatus.NOT_A_BOOK or commit.candidate is None:
            return Decision(
                outcome=Outcome.NOT_A_BOOK,
                confidence=commit.confidence,
                decided_by="verifier",
                rationale=commit.rationale,
            )
        return Decision(
            outcome=Outcome.IDENTIFIED,
            confidence=commit.confidence,
            decided_by="verifier",
            candidate=commit.candidate,
            work_id=commit.candidate.work_id if commit.candidate.source == "catalog" else None,
            shortlist=so_far.shortlist,
            rationale=commit.rationale,
        )
    if result.pending is not None:
        proposal = _proposal(result, deps)
        return Decision(
            outcome=Outcome.REVIEW,
            confidence=proposal.get("confidence", so_far.confidence),
            decided_by="verifier",
            candidate=proposal.get("candidate") or so_far.candidate,
            shortlist=so_far.shortlist,
            rationale=proposal.get("rationale") or so_far.rationale,
            agent_state={
                "messages": ModelMessagesTypeAdapter.dump_python(
                    without_pictures(result.messages), mode="json"
                ),
                "approvals": [
                    {"id": c.tool_call_id, "tool": c.tool_name} for c in result.pending.approvals
                ],
                "records": {
                    ref: c.model_dump(mode="json", exclude_defaults=True)
                    for ref, c in deps.records.items()
                },
            },
        )
    rationale = result.outcome.rationale if result.outcome else so_far.rationale
    return so_far.model_copy(
        update={"outcome": Outcome.REVIEW, "decided_by": "verifier", "rationale": rationale}
    )


def _proposal(result: VerifyResult, deps: VerifierDeps) -> dict[str, Any]:
    """What the paused agent wants to save, for the review card."""
    assert result.pending is not None
    for call in result.pending.approvals:
        args = call.args_as_dict()
        proposal: dict[str, Any] = {
            "confidence": float(args.get("confidence") or 0.0),
            "rationale": args.get("rationale"),
        }
        if call.tool_name == "commit_identification":
            keys = ("title", "authors", "contents", "set_name", "volume")
            proposal["candidate"] = committed_book(
                deps.records.get(args.get("ref") or ""), *(args.get(k) for k in keys)
            )
        return proposal
    return {}
