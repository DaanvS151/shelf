"""Look again at spines nobody could name, with everything we have (ai/detective.py).

Runs in the background after a scan, shelf by shelf, for spines that still have no name or were
only seen in a wide photo. It works on the photo a spine was last seen in, whichever that is, so
a better photo automatically makes for a better second look. It never touches what a person said
or what was read from close by.

What it is sure enough of becomes a book, marked as not confirmed. The rest keeps its best guess
as a label. Every photo from closer by, and every person, knows better than the detective.
"""

from __future__ import annotations

import asyncio
import logging
import uuid
from collections.abc import Sequence
from dataclasses import dataclass, field
from datetime import UTC, datetime
from typing import Any

import numpy as np
from sqlalchemy import select
from sqlalchemy.orm import Session, sessionmaker

from shelf.ai.detective import (
    DETECTIVE_VERSION,
    Case,
    Clue,
    Finding,
    Idea,
    OnShelf,
    Overlooked,
    ShelfFindings,
    Suspect,
    investigate,
    line_up,
    rivals_for,
    weigh,
)
from shelf.ai.models import ModelRouter, Role
from shelf.ai.schemas import SpineReading
from shelf.db.models import (
    Capture,
    CaptureKind,
    CaptureStatus,
    Compartment,
    Copy,
    Detection,
    DetectionStatus,
    EventKind,
    LocationEvent,
    Placement,
    ReviewItem,
    Work,
)
from shelf.domain.types import BookCandidate, Box, ItemKind, Orientation, TextDirection
from shelf.imaging.closer import Line, ShelfPicture, line_of, snug
from shelf.imaging.io import load_image
from shelf.imaging.spines import Spine, cut_spine
from shelf.metadata.base import BookQuery
from shelf.metadata.matching import authors_similarity, title_similarity
from shelf.metadata.text import fold
from shelf.pipeline.identify import Resolver, ResolverLookup, volume_number
from shelf.pipeline.vision import SPINE_MAX_SIDE, typical_colour
from shelf.services.catalog import (
    bump,
    identify_copy,
    library_index,
    one_at_a_time,
    save_copy,
    work_authors,
)
from shelf.services.reviews import update_report
from shelf.storage import FileKind, Storage

logger = logging.getLogger(__name__)

# On 23 spines whose titles were known, all 21 ideas from here up were right, and one of the two
# below it. From a wide photo such a book still only counts as "probably".
SURE = 0.85
ASKING = 0.5  # from close by: worth a person's time
WORTH_NAMING = 0.4  # below this a guess isn't shown at all
SOFT = 3.0  # photo pixels per mm: under this the outlines are worth another look
SLANTS_FROM = 1.5  # degrees; less is perspective


@dataclass
class Standing:
    """One numbered item, with what it takes to change it."""

    n: int
    placement: uuid.UUID
    detection: uuid.UUID | None
    line: Line
    wanted: bool
    on: OnShelf


@dataclass
class Scene:
    """One shelf in one photo."""

    library: uuid.UUID
    shelf: uuid.UUID
    shelf_box: Box
    capture: uuid.UUID
    image: str
    to_face: np.ndarray
    items: dict[int, Standing] = field(default_factory=dict)

    @property
    def wanted(self) -> list[int]:
        return [n for n, i in self.items.items() if i.wanted]


def _corners(p: Placement, d: Detection | None, to_face: np.ndarray, same: bool) -> np.ndarray:
    """The outline of an item on the bookcase: as it was cut from this photo, or else its box."""
    quad = (d.box_image or {}).get("quad") if d and same else None
    if quad:
        flat = np.array(quad, dtype=np.float64).reshape(-1, 1, 2)
        return _through(flat, to_face)
    b = p.box or {}
    return np.array(
        [[b["x0"], b["y0"]], [b["x1"], b["y0"]], [b["x1"], b["y1"]], [b["x0"], b["y1"]]]
    )


def _through(points: np.ndarray, h: np.ndarray) -> np.ndarray:
    points = np.asarray(points, dtype=float).reshape(-1, 2)
    moved = np.c_[points, np.ones(len(points))] @ np.asarray(h, dtype=float).T
    return moved[:, :2] / moved[:, 2:]


def scenes(
    db: Session, library_id: uuid.UUID, shelf_id: uuid.UUID, *, again: bool = False
) -> list[Scene]:
    """The shelf, once for each photo in which some of its books are still without a name."""
    shelf = db.get_one(Compartment, shelf_id)
    points = np.array(shelf.polygon, dtype=float)
    (x0, y0), (x1, y1) = points.min(axis=0), points.max(axis=0)
    rows = db.execute(
        select(Placement, Detection, Capture, Copy, Work)
        .outerjoin(Detection, Detection.id == Placement.detection_id)
        .outerjoin(Capture, Capture.id == Detection.capture_id)
        .outerjoin(Copy, Copy.id == Placement.copy_id)
        .outerjoin(Work, Work.id == Copy.work_id)
        .where(Placement.library_id == library_id, Placement.compartment_id == shelf_id)
        .order_by(Placement.reading_order, Placement.id)
    ).all()
    asked = set(
        db.scalars(
            select(ReviewItem.detection_id).where(
                ReviewItem.detection_id.in_([d.id for _, d, *_ in rows if d is not None])
            )
        )
    )

    def is_open(p: Placement, d: Detection | None, copy: Copy | None) -> bool:
        if d is None or d.id in asked or p.kind == ItemKind.NON_BOOK:
            return False  # a person has the word
        if copy is not None and (copy.confirmed or not p.provisional):
            return False
        looked = (d.decision or {}).get("looked")
        return again or looked != DETECTIVE_VERSION

    photos = {
        c.id: c
        for p, d, c, copy, _ in rows
        if c is not None and c.homography and p.box and is_open(p, d, copy)
    }
    out = []
    for capture in photos.values():
        to_face = np.array(capture.homography, dtype=float)
        scene = Scene(
            library=library_id,
            shelf=shelf_id,
            shelf_box=Box(x0=x0, y0=y0, x1=x1, y1=y1),
            capture=capture.id,
            image=capture.image,
            to_face=to_face,
        )
        origin = ShelfPicture(np.zeros((4, 4, 3), np.uint8), to_face, scene.shelf_box).region
        for p, d, c, copy, work in rows:
            if not p.box:
                continue
            same = c is not None and c.id == capture.id
            corners = _corners(p, d, to_face, same) - [origin.x0, origin.y0]
            flat = p.orientation == Orientation.FLAT
            line = line_of(corners.tolist(), flat=flat)
            n = len(scene.items) + 1
            title = None
            if work is not None:
                writers = work_authors(db, work.id)
                title = f"{work.title} by {', '.join(writers)}" if writers else work.title
            elif p.kind == ItemKind.NON_BOOK:
                title = f"{p.label or 'an ornament'} (no book)"
            certain = p.kind == ItemKind.NON_BOOK or (
                copy is not None and (copy.confirmed or not p.provisional)
            )
            scene.items[n] = Standing(
                n=n,
                placement=p.id,
                detection=d.id if d else None,
                line=line,
                wanted=same and is_open(p, d, copy),
                on=OnShelf(
                    n=n,
                    line=line,
                    how=p.orientation.value,
                    known=title if certain else None,
                    guess=None if certain else (title or p.label),
                    colour=p.colour,
                ),
            )
        out.append(scene)
    return out


class DetectiveService:
    def __init__(
        self,
        sessions: sessionmaker[Session],
        storage: Storage,
        router: ModelRouter,
        resolver: Resolver,
    ) -> None:
        self.sessions = sessions
        self.storage = storage
        self.router = router
        self.resolver = resolver

    @property
    def on_duty(self) -> bool:
        """Only when a model was chosen for it; it is thorough, and that costs time."""
        config = getattr(self.router, "config", None)
        return config is not None and Role.DETECTIVE in config.roles

    def shelves(self, library_id: uuid.UUID, *, again: bool = False) -> list[uuid.UUID]:
        """Shelves where there is something to find out, the most promising first."""
        with self.sessions() as db:
            ids = db.scalars(
                select(Placement.compartment_id)
                .where(Placement.library_id == library_id)
                .distinct()
            ).all()
            counts = {
                i: sum(len(s.wanted) for s in scenes(db, library_id, i, again=again)) for i in ids
            }
        return sorted((i for i, n in counts.items() if n), key=lambda i: -counts[i])

    async def look_into(
        self, library_id: uuid.UUID, shelf_id: uuid.UUID, *, again: bool = False
    ) -> dict[str, int]:
        """Investigate one shelf and put what was found on it."""
        model = await self.router.model_for(Role.DETECTIVE)

        def look() -> tuple[list[Scene], Any]:
            with self.sessions() as db:
                return scenes(db, library_id, shelf_id, again=again), library_index(db, library_id)

        found, index = await asyncio.to_thread(look)
        total: dict[str, int] = {}
        for scene in found:
            photo = await asyncio.to_thread(load_image, self.storage.path(scene.image))
            picture = ShelfPicture(photo, scene.to_face, scene.shelf_box)
            case = Case(
                picture=picture,
                items={n: i.on for n, i in scene.items.items()},
                books=ResolverLookup(self.resolver),
                catalog=index,
            )
            findings = await investigate(case, scene.wanted, model)
            by_number = {f.n: f for f in findings.items}
            suspects = [
                Suspect(
                    n=f.n,
                    line=f.place() or scene.items[f.n].line,
                    idea=_idea(f),
                    rivals=await rivals_for(f, case, findings.items),
                )
                for f in findings.items
                if f.title and f.confidence >= WORTH_NAMING and f.kind != ItemKind.NON_BOOK
            ]
            verdicts = await line_up(picture, suspects, model, seed=str(shelf_id))
            for s in suspects:
                f = by_number[s.n]
                f.confidence = weigh(f.confidence, verdicts.get(s.n))
            for name, count in (await self.settle(scene, findings, picture)).items():
                total[name] = total.get(name, 0) + count
        return total

    # ------------------------------------------------------------------- putting it down

    async def settle(
        self, scene: Scene, findings: ShelfFindings, picture: ShelfPicture | None = None
    ) -> dict[str, int]:
        """Store what was found. Also for findings from elsewhere, such as an import."""
        if picture is None:
            photo = await asyncio.to_thread(load_image, self.storage.path(scene.image))
            picture = ShelfPicture(photo, scene.to_face, scene.shelf_box)
        clues: list[Clue] = [*findings.items, *findings.missed]
        books = await asyncio.gather(*(self._record(c) for c in clues))
        known = {id(c): b for c, b in zip(clues, books, strict=True)}
        return await asyncio.to_thread(self._store, scene, findings, picture, known)

    async def _record(self, clue: Clue) -> BookCandidate | None:
        """The book as the databases know it, or as the spine says when they don't."""
        if not clue.title or clue.kind == ItemKind.NON_BOOK or clue.confidence < WORTH_NAMING:
            return None
        author = "; ".join(clue.authors) or None
        try:
            found = await self.resolver.resolve(
                BookQuery(
                    title=clue.title,
                    author=author,
                    languages=[clue.language] if clue.language else [],
                ),
                limit=5,
            )
        except Exception:  # without a connection the words on the spine will do
            logger.info("could not look up %r", clue.title, exc_info=True)
            found = []
        for book in found:
            alike = title_similarity(clue.title, book.title, book.subtitle)
            writers = authors_similarity(author, book.authors) if author else None
            if alike >= 0.9 and (writers is None or writers >= 0.75) and (author or alike >= 0.97):
                more: dict[str, Any] = {
                    "contents": clue.contents,
                    "set_name": clue.set_name,
                    "volume": clue.volume,
                }
                if _is_clearer(clue.title, book.title):
                    more["title"] = clue.title
                    if book.subtitle and fold(book.subtitle) in fold(clue.title):
                        book = book.model_copy(update={"subtitle": None})
                return book.model_copy(update={k: v for k, v in more.items() if v})
        return BookCandidate(
            source="model",
            title=clue.title,
            subtitle=clue.subtitle,
            authors=clue.authors,
            publisher=clue.publisher,
            languages=[clue.language] if clue.language else [],
            contents=clue.contents,
            set_name=clue.set_name,
            volume=clue.volume,
            score=clue.confidence,
        )

    def _store(
        self,
        scene: Scene,
        findings: ShelfFindings,
        picture: ShelfPicture,
        books: dict[int, BookCandidate | None],
    ) -> dict[str, int]:
        with self.sessions.begin() as db:
            one_at_a_time(db, scene.library)
            done = _Settling(db, self.storage, scene, picture).run(findings, books)
            if any(done.values()):
                bump(db, scene.library)
            return done


def _idea(f: Finding) -> Idea:
    return Idea(title=f.title or "", authors=f.authors)


def _is_clearer(ours: str, theirs: str) -> bool:
    """Databases have "TRIOMF" and "die uur van die engel", "El plan infinito" for The Infinite Plan
    and "Jules Verne" for a book of his. But "Da Vinci Code" on a spine is The Da Vinci Code."""
    if theirs.isupper() or (theirs[:1].islower() and ours[:1].isupper()):
        return True
    return bool(set(fold(ours).split()) - set(fold(theirs).split()))


class _Settling:
    """One shelf being updated, inside a single transaction."""

    def __init__(self, db: Session, storage: Storage, scene: Scene, picture: ShelfPicture) -> None:
        self.db, self.storage, self.scene, self.picture = db, storage, scene, picture
        self.done = {"named": 0, "guessed": 0, "corrected": 0, "outlined": 0, "added": 0}

    def run(
        self, findings: ShelfFindings, books: dict[int, BookCandidate | None]
    ) -> dict[str, int]:
        capture = self.db.get(Capture, self.scene.capture)
        if capture is None or capture.status != CaptureStatus.DONE:
            return self.done
        self.far = capture.kind == CaptureKind.OVERVIEW
        for f in findings.items:
            standing = self.scene.items.get(f.n)
            if standing is None or not standing.wanted:
                continue
            found = self._still_there(standing)
            if found is None:
                continue
            p, d = found
            self._outline(p, d, f.place(), standing.line)
            self._write_down(d, f, books.get(id(f)))
            self._name(p, d, f, books.get(id(f)))
        self._looked_at({f.n for f in findings.items})
        for pair in findings.same_book:
            self._one_of(pair)
        for m in findings.missed:
            self._add(m, books.get(id(m)))
        self._in_order()
        return self.done

    def _looked_at(self, told: set[int]) -> None:
        """Nothing was said about the rest either; no use asking again about the same photo."""
        for n in set(self.scene.wanted) - told:
            if found := self._still_there(self.scene.items[n]):
                d = found[1]
                d.decision = {**(d.decision or {}), "looked": DETECTIVE_VERSION}

    def _still_there(self, s: Standing) -> tuple[Placement, Detection] | None:
        """Nothing happened to it while we were looking: no newer photo, and no person."""
        p = self.db.get(Placement, s.placement, with_for_update=True)
        if p is None or p.detection_id != s.detection or p.detection_id is None:
            return None
        if p.compartment_id != self.scene.shelf or p.kind == ItemKind.NON_BOOK:
            return None
        copy = self.db.get(Copy, p.copy_id) if p.copy_id else None
        if copy is not None and copy.confirmed:
            return None
        asked = select(ReviewItem.id).where(ReviewItem.detection_id == p.detection_id).limit(1)
        if self.db.scalar(asked) is not None:
            return None
        return p, self.db.get_one(Detection, p.detection_id)

    # -- where it is

    def _outline(self, p: Placement, d: Detection, pointed: Line | None, was: Line) -> None:
        """Put the outline on the edges of the book, along its slant, and cut it out again."""
        start = pointed or was
        soft = self.picture.detail(start) < SOFT
        line = snug(self.picture, start) if pointed or soft else start
        if pointed is None and _moved(line, was) < 1.0 and d.detail is not None:
            return
        self._draw(d, line, flat=self._lies(line, p.orientation))
        p.box, p.lean_deg, p.orientation = d.box_face, d.lean_deg, d.orientation
        p.size, p.detail = d.size, d.detail
        p.image, p.colour = d.image or p.image, d.colour or p.colour
        copy = self.db.get(Copy, p.copy_id) if p.copy_id else None
        if copy is not None and p.provisional:
            copy.spine_image = p.image or copy.spine_image
        self.done["outlined"] += 1

    @staticmethod
    def _lies(line: Line, before: Orientation) -> bool:
        """A line that runs more across than down is a lying book, whatever was thought before."""
        across, down = abs(line.x1 - line.x0), abs(line.y1 - line.y0)
        if min(across, down) > 0.75 * max(across, down):
            return before == Orientation.FLAT
        return across > down

    def _draw(self, d: Detection, line: Line, *, flat: bool) -> None:
        if (line.x1 < line.x0) if flat else (line.y1 < line.y0):
            line = Line(line.x1, line.y1, line.x0, line.y0, line.thick)
        quad = line.quad()
        if not flat:
            # Along a line that runs down, "above" is its right side: TL, TR, BR, BL as we see it.
            quad = quad[[3, 0, 1, 2]]
        on_face = self.picture.on_the_bookcase(quad)
        in_photo = self.picture.in_the_photo(quad)
        slope = np.degrees(
            np.arctan2(line.y1 - line.y0, line.x1 - line.x0)
            if flat
            else np.arctan2(line.x0 - line.x1, line.y1 - line.y0)
        )
        lean = float(slope) if abs(slope) >= SLANTS_FROM else 0.0
        (fx0, fy0), (fx1, fy1) = on_face.min(axis=0), on_face.max(axis=0)
        (x0, y0), (x1, y1) = in_photo.min(axis=0), in_photo.max(axis=0)
        d.box_face = Box(x0=fx0, y0=fy0, x1=fx1, y1=fy1).model_dump()
        d.box_image = {
            **Box(x0=x0, y0=y0, x1=x1, y1=y1).model_dump(),
            "quad": in_photo.round(1).tolist(),
        }
        d.lean_deg = round(lean, 1)
        d.size = [round(line.thick), round(line.length)]
        d.detail = round(self.picture.detail(line), 2)
        if flat:
            d.orientation = Orientation.FLAT
        else:
            d.orientation = Orientation.LEANING if abs(lean) >= 4 else Orientation.UPRIGHT
        sides = [np.linalg.norm(in_photo[a] - in_photo[b]) for a, b in ((0, 1), (1, 2))]
        spine = Spine(in_photo.astype(np.float32), lean, float(sides[0]), float(sides[1]))
        cut = cut_spine(self.picture.photo, spine, max_long_side=SPINE_MAX_SIDE)
        d.image = self.storage.put_image(FileKind.SPINE, cut)
        d.colour = typical_colour(cut)

    # -- what it is

    def _write_down(self, d: Detection, f: Clue, book: BookCandidate | None) -> None:
        earlier = [r for r in d.readings if r.get("look") not in ("final", "detective")]
        first = next((r for r in d.readings if r.get("look") == "final"), {})
        reading = SpineReading(
            item_kind=f.kind,
            orientation=d.orientation,
            text_direction=TextDirection(first.get("text_direction", "unknown")),
            visible_text=f.seen or first.get("visible_text", ""),
            title=f.title,
            subtitle=f.subtitle,
            authors=f.authors,
            publisher=f.publisher,
            set_name=f.set_name,
            volume=f.volume,
            language=f.language,
            contents=f.contents,
            inferred=f.confidence < 0.93,
            confidence=f.confidence,
            notes=f.why or None,
        )
        said = reading.model_dump(mode="json", exclude_none=True)
        d.readings = [{"look": "final", **said}, *earlier]
        others = [
            BookCandidate(source="model", title=o.title, authors=o.authors).model_dump(
                mode="json", exclude_defaults=True
            )
            for o in f.others
        ]
        mine = [book.model_dump(mode="json", exclude_defaults=True)] if book else []
        d.candidates = [*mine, *others] or d.candidates
        d.decision = {
            "outcome": "identified" if f.title and f.confidence >= SURE else "unreadable",
            "confidence": f.confidence,
            "decided_by": "detective",
            "candidate": mine[0] if mine else None,
            "rationale": f.why,
            "looked": DETECTIVE_VERSION,
            "at": datetime.now(UTC).isoformat(timespec="seconds"),
        }

    def _name(self, p: Placement, d: Detection, f: Clue, book: BookCandidate | None) -> None:
        copy = self.db.get(Copy, p.copy_id) if p.copy_id else None
        if f.kind == ItemKind.NON_BOOK:
            if f.confidence >= SURE and copy is None:
                p.kind, p.label = ItemKind.NON_BOOK, (f.title or f.seen)[:200] or p.label
                d.status = DetectionStatus.NOT_A_BOOK
            return
        if copy is not None:
            self._judge(copy, f, book)
            return
        if book is not None and f.confidence >= SURE:
            self._becomes(p, d, f, book)
            return
        if book is not None and not self.far and f.confidence >= ASKING:
            self._ask(p, d, f, book)
        guess = book.title if book and f.confidence >= WORTH_NAMING else None
        label = guess or (f.authors[0] if f.authors else None)
        if label:
            p.label, p.confidence = label[:200], f.confidence
            self.done["guessed"] += 1
        elif p.confidence is None or p.confidence < WORTH_NAMING:
            p.label = None  # the first look saw something there that isn't

    def _ask(self, p: Placement, d: Detection, f: Clue, book: BookCandidate) -> None:
        """From close by there is no better photo to wait for, so a person decides."""
        d.status = DetectionStatus.NEEDS_REVIEW
        review = ReviewItem(
            library_id=self.scene.library,
            detection_id=d.id,
            question={
                "candidate": book.model_dump(mode="json", exclude_defaults=True),
                "shortlist": d.candidates,
                "confidence": f.confidence,
                "rationale": f.why,
            },
            agent_state={},
        )
        self.db.add(review)
        self.db.flush()
        update_report(self.db, p, {"type": "to_review", "review": str(review.id)})

    def _judge(self, copy: Copy, f: Clue, book: BookCandidate | None) -> None:
        """A name that came from a wide photo, looked at once more."""
        work = self.db.get_one(Work, copy.work_id)
        if book is None or not f.title:
            return
        same = max(
            title_similarity(f.title, work.title, work.subtitle),
            title_similarity(book.title, work.title, work.subtitle),
        )
        if same >= 0.86 and volume_number(f.volume) in (None, volume_number(work.title)):
            copy.confidence = max(copy.confidence, f.confidence)
        elif f.confidence >= SURE:
            identify_copy(self.db, copy, book, confirmed=False)
            copy.confidence, copy.spine_text = f.confidence, f.seen or copy.spine_text
            self.done["corrected"] += 1

    def _becomes(self, p: Placement, d: Detection, f: Clue, book: BookCandidate) -> None:
        reading = SpineReading.model_validate(
            {k: v for k, v in d.readings[0].items() if k != "look"}
        )
        copy = save_copy(
            self.db,
            self.scene.library,
            book,
            reading,
            confidence=f.confidence,
            spine_image=p.image,
        )
        p.copy_id, p.label, p.confidence = copy.id, None, None
        d.copy_id, d.status = copy.id, DetectionStatus.CONFIRMED
        self.db.add(
            LocationEvent(
                library_id=self.scene.library,
                copy_id=copy.id,
                kind=EventKind.PLACED,
                compartment_id=p.compartment_id,
                box=p.box,
                orientation=p.orientation,
                reading_order=p.reading_order,
                scan_session_id=p.scan_session_id,
                note="found on a second look",
            )
        )
        self.db.flush()
        update_report(self.db, p, {"type": "new", "copy": str(copy.id), "title": book.title})
        self.done["named"] += 1

    # -- what else is there

    def _one_of(self, numbers: Sequence[int]) -> None:
        """Two outlines round one book: the one with a name stays, or else the first."""
        there = [
            found
            for n in numbers
            if (s := self.scene.items.get(n)) and s.wanted and (found := self._still_there(s))
        ]
        if len(there) < 2:
            return
        there.sort(key=lambda pd: (pd[0].copy_id is None, pd[0].label is None))
        for p, _ in there[1:]:
            if p.copy_id is None:
                self.db.delete(p)

    def _add(self, m: Overlooked, book: BookCandidate | None) -> None:
        """A book the first reader passed over."""
        line = m.place()
        if line is None or m.kind == ItemKind.NON_BOOK:
            return
        line = snug(self.picture, line)
        d = Detection(
            capture_id=self.scene.capture,
            compartment_id=self.scene.shelf,
            orientation=Orientation.UPRIGHT,
            item_kind=ItemKind.BOOK,
            readings=[],
            candidates=[],
            status=DetectionStatus.NEEDS_PHOTO,
        )
        self._draw(d, line, flat=self._lies(line, Orientation.UPRIGHT))
        self.db.add(d)
        self.db.flush()
        self._write_down(d, m, book)
        before = self.scene.items.get(m.after_n or 0)
        neighbour = self.db.get(Placement, before.placement) if before else None
        first = next(iter(self.scene.items.values()), None)
        beside = neighbour or (self.db.get(Placement, first.placement) if first else None)
        p = Placement(
            library_id=self.scene.library,
            compartment_id=self.scene.shelf,
            kind=ItemKind.BOOK,
            box=d.box_face,
            size=d.size,
            lean_deg=d.lean_deg,
            orientation=d.orientation,
            reading_order=neighbour.reading_order if neighbour else -1,
            image=d.image,
            colour=d.colour,
            provisional=self.far,
            detail=d.detail,
            detection_id=d.id,
            scan_session_id=beside.scan_session_id if beside else None,
            placed_at=datetime.now(UTC),
        )
        self.db.add(p)
        self.db.flush()
        self.done["added"] += 1
        self._name(p, d, m, book)

    def _in_order(self) -> None:
        """Number them again: a book that was added stands right after its neighbour."""
        self.db.flush()
        rows = self.db.scalars(
            select(Placement).where(
                Placement.library_id == self.scene.library,
                Placement.compartment_id == self.scene.shelf,
                Placement.kind != ItemKind.NON_BOOK,
            )
        ).all()
        old = {i.placement for i in self.scene.items.values()}
        rows = sorted(rows, key=lambda p: (p.reading_order, p.id not in old, str(p.id)))
        for n, p in enumerate(rows):
            p.reading_order = n


def _moved(a: Line, b: Line) -> float:
    ends = (np.hypot(a.x0 - b.x0, a.y0 - b.y0), np.hypot(a.x1 - b.x1, a.y1 - b.y1))
    return float(max(*ends, abs(a.thick - b.thick)))
