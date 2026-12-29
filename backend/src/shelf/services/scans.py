"""Scan sessions: photos in, an updated library and a change report out.

Life of a session:

    start -> add_photo (many) -> process_photo (one job per photo, in parallel)
          -> settle (once, when every photo is done) -> review questions -> maybe undo

``process_photo`` does the slow, uncertain work (alignment, reading, identification) and only
stores detections. ``settle`` is quick and exact: it merges overlapping photos, compares the
shelves with what the library knew, and applies the result in one transaction.

Two kinds of photos: close-ups of (part of) a compartment, and an overview of a whole
bookcase. An overview fills the shelves provisionally: enough for the 3D twin and for most
large titles, to be replaced as close-ups come in. A close-up that shows several shelves after
all changes nothing: it is too far away to say where things are, or that they have gone.
"""

from __future__ import annotations

import asyncio
import logging
import re
import uuid
from collections import Counter
from collections.abc import Callable, Iterable, Sequence
from dataclasses import dataclass, field
from datetime import UTC, date, datetime
from functools import lru_cache
from itertools import pairwise
from typing import Any

import numpy as np
from pydantic_ai.models import Model
from shapely.geometry import MultiPolygon, Point, Polygon
from shapely.geometry import box as rectangle
from shapely.geometry.base import BaseGeometry
from sqlalchemy import Select, and_, delete, or_, select, update
from sqlalchemy.orm import Session, sessionmaker

from shelf.ai.models import LocalModelUnavailable, ModelRouter, Role
from shelf.ai.schemas import SpineReading
from shelf.db.models import (
    Capture,
    CaptureKind,
    CaptureStatus,
    Compartment,
    Copy,
    CopyStatus,
    Detection,
    DetectionStatus,
    Edition,
    EventKind,
    Loan,
    LocationEvent,
    Placement,
    ReviewItem,
    ReviewStatus,
    ScanKind,
    ScanSession,
    ScanStatus,
    Unit,
    Work,
)
from shelf.db.queries import known_copies
from shelf.domain.diff import AssignmentKind, ChangeReport, KnownCopy, assign_copies, diff_scan
from shelf.domain.geometry import Compartment as Shape
from shelf.domain.geometry import PlacedItem, group_items, size_of
from shelf.domain.types import BookCandidate, Box, ItemKind, Orientation
from shelf.imaging import assess_quality, encode_jpeg, load_image
from shelf.imaging.align import align_to_overview, overview_features
from shelf.imaging.closer import line_of
from shelf.imaging.frontview import face_view, photo_to_face
from shelf.imaging.io import downscale_to_max_side
from shelf.imaging.rectify import map_points
from shelf.metadata.matching import spine_line, title_similarity
from shelf.metadata.text import fold
from shelf.pipeline.compartment import (
    Seen,
    merge_overlapping,
    observations,
    ordered_ids,
    sort_into_compartments,
)
from shelf.pipeline.identify import (
    Decision,
    Identifier,
    LibraryIndex,
    Outcome,
    Resolver,
    Spot,
    same_look,
    volume_number,
)
from shelf.pipeline.vision import FoundItem, compartment_fit, place_on_face, read_photo
from shelf.services.catalog import bump, library_index, one_at_a_time, save_copy, work_authors
from shelf.services.in_hand import in_hand, other_shelf
from shelf.storage import FileKind, Storage

logger = logging.getLogger(__name__)

STORED_MAX_SIDE = 4096  # originals from a 50 MP phone are kept at this size, without EXIF/GPS
# In a photo of a whole bookcase every pixel counts: at 4096 a spine is 20 of them wide.
WHOLE_MAX_SIDE = 12_000
FEATURES_SIDE = 2600  # to find a close-up inside such a photo a small one does, and is faster
WHOLE_WIDTHS = (900, 1500, 2400)  # sizes at which two photos of a bookcase are compared
WHOLE_INLIERS = 30  # points they must have in common; a few of the same spines prove nothing
SHARPER = 1.25  # so much more detail makes a photo the better one of two
OVERVIEW_CONCURRENCY = 8
COVERED_SHARE = 0.6  # a compartment counts as scanned when this much of it was in a photo
BESIDE_MM = 80.0  # a book this close to a shelf, inside its bookcase, stands on it
BEYOND_MM = 15.0  # how far outside its bookcase the middle of a book may have been measured
FAR_OFF_MM = 150.0  # how exact a place is on a photo of a whole bookcase
SAME_COLOUR, OTHER_COLOUR = 45.0, 80.0  # how far apart the colours of two spines are (0 to 441)

NAMELESS = "object"  # it is no book, and nobody said what it is (app: twin/decor/kinds.ts)

CLOSER = "Come closer, one shelf at a time, for the rest."

OVERVIEW_HINT = (
    "This is an enlarged, straightened cut-out of a wide photo of the whole bookcase, so small "
    "print is blurry. List every book you can see, also those whose title you cannot read "
    "(leave title empty, low confidence). Do not guess titles from colour alone."
)


STOPPED = "stopped"  # why a photo wasn't read: somebody stopped the scan


class ScanError(Exception):
    """Something the person can act on; the message is shown in the app."""


class UnknownPlaceError(ScanError):
    """Nobody knows where on the bookcase this is until somebody marks its corners."""


# ------------------------------------------------------------------------- plain data


@dataclass
class UnitView:
    """A bookcase as the scanner needs it."""

    id: str
    label: str
    overview: str | None  # storage key
    to_face: np.ndarray | None  # overview pixels -> face mm
    shelves: list[Shape]
    width: float | None = None  # mm


@dataclass
class PhotoJob:
    capture_id: uuid.UUID
    scan_id: uuid.UUID
    library_id: uuid.UUID
    kind: CaptureKind
    image: str
    target: str | None  # compartment the person said they were photographing
    to_face: np.ndarray | None  # known beforehand for overviews
    units: list[UnitView]


def _is_wanted(capture: Capture, job: PhotoJob) -> bool:
    """Not when its bookcase was removed, or somebody asked to read the photo again meanwhile. That
    may have begun already, for the shelf they named then."""
    shelf = capture.compartment_id
    return capture.status == CaptureStatus.READING and (shelf is None or str(shelf) == job.target)


@dataclass
class ReadItem:
    """A found item plus where it belongs."""

    found: FoundItem
    unit_id: str | None
    compartment_id: str | None
    photo_quad: np.ndarray | None  # outline in the original photo


@dataclass
class ReadResult:
    items: list[ReadItem]
    unit_id: str | None
    to_face: np.ndarray | None
    alignment: dict[str, Any]
    record: dict[str, Any] = field(default_factory=dict)


@lru_cache(maxsize=8)
def _overview_features(path: str) -> tuple[tuple[Any, Any], np.ndarray]:
    """SIFT features of an overview; a second or two to compute, reused for every close-up. They
    are taken from a smaller copy; with the way from its pixels to those of the photo."""
    photo = load_image(path)
    small = downscale_to_max_side(photo, FEATURES_SIDE)
    grown = np.diag([photo.shape[1] / small.shape[1], photo.shape[0] / small.shape[0], 1.0])
    return overview_features(small), grown


def open_photo(data: bytes, *, whole: bool = False) -> np.ndarray:
    """A photo as it is kept: upright, and no larger than we need. ``whole`` is for one of a
    whole bookcase."""
    try:
        return load_image(data, max_side=WHOLE_MAX_SIDE if whole else STORED_MAX_SIDE)
    except ValueError as exc:
        raise ScanError("That file isn't a photo I can open") from exc


class ScanService:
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
        self._reading: dict[uuid.UUID, asyncio.Task[None]] = {}  # what this process works on
        self._broken_off: set[asyncio.Task[None]] = set()  # by somebody, not by a server going down

    # ----------------------------------------------------------------- capturing

    def start(self, library_id: uuid.UUID, user_id: uuid.UUID | None) -> uuid.UUID:
        with self.sessions.begin() as db:
            scan = ScanSession(library_id=library_id, user_id=user_id, kind=ScanKind.INITIAL)
            db.add(scan)
            db.flush()
            return scan.id

    def add_photo(
        self,
        scan_id: uuid.UUID,
        photo: bytes | np.ndarray,
        *,
        compartment_id: uuid.UUID | None = None,
        unit_id: uuid.UUID | None = None,
        kind: CaptureKind = CaptureKind.CLOSEUP,
        to_face: Sequence[Sequence[float]] | None = None,
        taken_at: datetime | None = None,
    ) -> uuid.UUID:
        """Store one photo. Re-encoding also strips location data. A phone that never heard back
        sends its photo again; that is still the same one. When it comes again with another
        shelf, that is the shelf it is of, and it is read again for that.

        ``to_face`` maps the photo to the bookcase, at the size it is stored at (``open_photo``).
        """
        if isinstance(photo, bytes):
            photo = open_photo(photo, whole=kind == CaptureKind.OVERVIEW)
        quality = assess_quality(photo)
        key = self.storage.put(FileKind.CAPTURE, encode_jpeg(photo, 90))
        with self.sessions.begin() as db:
            scan = _hold(db, scan_id)
            if scan is None:
                raise ScanError("This scan doesn't exist")
            already = db.scalar(
                select(Capture)
                .where(
                    Capture.scan_session_id == scan_id, Capture.image == key, Capture.kind == kind
                )
                .limit(1)
            )
            if already and compartment_id in (None, already.compartment_id):
                return already.id
            if scan.status != ScanStatus.OPEN:
                raise ScanError("This scan is already finished; start a new one")
            if already and compartment_id is not None:
                db.refresh(already, with_for_update=True)  # it may be being read
                already.quality = {**(already.quality or {}), "shows": None}  # not a book any more
                self._queue_again(db, already, compartment_id)
                return already.id
            if compartment_id is not None:
                compartment = db.get(Compartment, compartment_id)
                unit_id = compartment.unit_id if compartment else unit_id
            capture = Capture(
                scan_session_id=scan_id,
                unit_id=unit_id,
                compartment_id=compartment_id,
                kind=kind,
                image=key,
                width=photo.shape[1],
                height=photo.shape[0],
                quality=quality.model_dump(mode="json"),
                homography=[list(map(float, row)) for row in to_face] if to_face else None,
                taken_at=taken_at,
            )
            db.add(capture)
            db.flush()
            if kind == CaptureKind.OVERVIEW and unit_id and to_face:
                db.get_one(Unit, unit_id).overview_capture_id = capture.id
            return capture.id

    def whole_again(
        self,
        library_id: uuid.UUID,
        unit_id: uuid.UUID,
        photo: np.ndarray,
        user_id: uuid.UUID | None = None,
        *,
        corners: Sequence[tuple[float, float]] | None = None,
    ) -> tuple[uuid.UUID, uuid.UUID]:
        """A newer, sharper photo of a whole bookcase. It finds its own place by comparing it with
        the one before; if it can't, somebody marks the ``corners``, in pixels. From now on it is
        the map for photos from close by. Returns the scan and the photo."""
        with self.sessions() as db:
            view = next(iter(unit_views(db, library_id, unit_id)), None)
            unit = db.get(Unit, unit_id)
            if view is None or unit is None:
                raise ScanError("That bookcase doesn't exist")
            width, height = unit.width_mm, unit.height_mm
        if corners is not None:
            to_face = photo_to_face(corners, (0, 0, width, height))
        else:
            to_face = self._as_before(view, photo)
            if to_face is None:
                raise UnknownPlaceError("I can't tell where the bookcase is in this photo")
        # A phone that never heard back sends it again.
        with self.sessions() as db:
            image = self.storage.put(FileKind.CAPTURE, encode_jpeg(photo, 90))
            for sent in db.scalars(_wide_photos(unit_id).where(Capture.image == image)):
                if corners is None or np.allclose(sent.homography, to_face, rtol=1e-4):
                    return sent.scan_session_id, sent.id
        scan = self.start(library_id, user_id)
        capture = self.add_photo(
            scan, photo, unit_id=unit_id, kind=CaptureKind.OVERVIEW, to_face=to_face.tolist()
        )
        return scan, capture

    def _as_before(self, view: UnitView, photo: np.ndarray) -> np.ndarray | None:
        """Where a wide photo stands on its bookcase, going by the wide photo before it."""
        if view.overview is None or view.to_face is None:
            return None
        features, grown = _overview_features(str(self.storage.path(view.overview)))
        found = align_to_overview(photo, overview_feats=features, widths=WHOLE_WIDTHS)
        if found is None or found.inliers < WHOLE_INLIERS:
            return None
        return view.to_face @ grown @ np.array(found.homography)

    def read_again(
        self, scan_id: uuid.UUID, capture_id: uuid.UUID, shelf: uuid.UUID | None = None
    ) -> None:
        """Read a photo once more: it failed, or the person says which shelf it shows."""
        with self.sessions.begin() as db:
            scan = _hold(db, scan_id)
            capture = db.get(Capture, capture_id, with_for_update=True)
            if scan is None or capture is None or capture.scan_session_id != scan_id:
                raise ScanError("That photo isn't part of this scan")
            if scan.status != ScanStatus.OPEN:
                raise ScanError("This scan is already finished; start a new one")
            self._queue_again(db, capture, shelf)

    @staticmethod
    def _queue_again(db: Session, capture: Capture, shelf: uuid.UUID | None) -> None:
        if shelf is not None:
            capture.compartment_id = shelf
            capture.unit_id = db.get_one(Compartment, shelf).unit_id
        capture.status, capture.homography = CaptureStatus.QUEUED, None
        capture.error = None

    # ---------------------------------------------------------------- one photo

    async def process_photo(self, capture_id: uuid.UUID, *, last_try: bool = True) -> None:
        """Read one photo. After an error the photo waits for another try, if there is one."""
        job = await asyncio.to_thread(self._begin, capture_id)
        if job is None:
            return
        work = asyncio.create_task(self._read(job, last_try))
        self._reading[capture_id] = work
        try:
            await work
        except asyncio.CancelledError:
            if work not in self._broken_off:
                raise
        finally:
            self._broken_off.discard(work)
            if self._reading.get(capture_id) is work:
                del self._reading[capture_id]

    async def _read(self, job: PhotoJob, last_try: bool) -> None:
        capture_id = job.capture_id
        try:
            photo = await asyncio.to_thread(lambda: load_image(self.storage.path(job.image)))
            model = await self.router.model_for(Role.SPINE_READER)
            if job.kind == CaptureKind.OVERVIEW:
                result = await self._read_overview(job, photo, model)
            else:
                result = await self._read_closeup(job, photo, model)
            index = await asyncio.to_thread(self._index, job.library_id)
            decisions = await self._identify(job, result, index)
            await asyncio.to_thread(self._store, job, result, decisions)
        except Exception as exc:
            waits = isinstance(exc, LocalModelUnavailable)  # until the model is back
            if waits:
                logger.info("photo %s waits for the model: %s", capture_id, exc)
            else:
                logger.exception("photo %s failed", capture_id)
            await asyncio.to_thread(self._failed, job, exc, last_try and not waits)
            raise

    def _begin(self, capture_id: uuid.UUID) -> PhotoJob | None:
        with self.sessions.begin() as db:
            capture = db.get(Capture, capture_id, with_for_update=True)
            if capture is None or capture.status == CaptureStatus.DONE:
                return None
            if capture.status == CaptureStatus.FAILED and capture.error == STOPPED:
                return None  # nobody wants it read any more
            if capture.scan_session_id is None:
                return None  # it was left out before anybody looked at it
            if capture.kind == CaptureKind.OVERVIEW and capture.unit_id is None:
                capture.status = CaptureStatus.DONE  # its bookcase was removed
                return None
            scan = db.get_one(ScanSession, capture.scan_session_id)
            capture.status, capture.error = CaptureStatus.READING, None
            return PhotoJob(
                capture_id=capture.id,
                scan_id=scan.id,
                library_id=scan.library_id,
                kind=capture.kind,
                image=capture.image,
                target=str(capture.compartment_id) if capture.compartment_id else None,
                to_face=np.array(capture.homography) if capture.homography else None,
                units=unit_views(db, scan.library_id, capture.unit_id),
            )

    def _failed(self, job: PhotoJob, exc: Exception, last_try: bool) -> None:
        with self.sessions.begin() as db:
            capture = db.get_one(Capture, job.capture_id, with_for_update=True)
            if not _is_wanted(capture, job):
                return
            capture.status = CaptureStatus.FAILED if last_try else CaptureStatus.QUEUED
            capture.error = f"{type(exc).__name__}: {exc}"[:500]

    def _index(self, library_id: uuid.UUID) -> LibraryIndex:
        with self.sessions() as db:
            return library_index(db, library_id)

    async def _read_closeup(self, job: PhotoJob, photo: np.ndarray, model: Model) -> ReadResult:
        found = await asyncio.to_thread(self._locate, job, photo)
        unit, to_face, alignment = found
        reading = await read_photo(photo, model, to_face=to_face)
        shelf = next((s for u in job.units for s in u.shelves if s.id == job.target), None)
        if to_face is None and shelf is not None:
            to_face = compartment_fit(reading.items, shelf.bounds)
            if to_face is not None:
                place_on_face(reading.items, to_face)
                alignment = {"method": "compartment_fit"}
                unit = next(u for u in job.units if shelf in u.shelves)
        return ReadResult(
            items=[
                ReadItem(
                    i, unit.id if unit else None, job.target, i.outline.quad if i.outline else None
                )
                for i in reading.items
            ],
            unit_id=unit.id if unit else None,
            to_face=to_face,
            alignment=alignment,
            record=reading.as_record(),
        )

    def _locate(
        self, job: PhotoJob, photo: np.ndarray
    ) -> tuple[UnitView | None, np.ndarray | None, dict[str, Any]]:
        """Find the photo inside a bookcase's overview: gives every book its real position."""
        best: tuple[UnitView, Any, np.ndarray] | None = None
        for unit in job.units:
            if unit.overview is None or unit.to_face is None:
                continue
            features, grown = _overview_features(str(self.storage.path(unit.overview)))
            alignment = align_to_overview(photo, overview_feats=features)
            if alignment and (best is None or alignment.inliers > best[1].inliers):
                best = (unit, alignment, grown)
        if best is None:
            return None, None, {"method": "none"}
        unit, alignment, grown = best
        to_face = unit.to_face @ grown @ np.array(alignment.homography)
        return (
            unit,
            to_face,
            {"method": alignment.method.value, "inliers": alignment.inliers, "unit": unit.label},
        )

    async def _read_overview(self, job: PhotoJob, photo: np.ndarray, model: Model) -> ReadResult:
        unit = job.units[0] if job.units else None
        if unit is None or job.to_face is None:
            raise ScanError("Mark the four corners of the bookcase first")
        to_face, back = job.to_face, np.linalg.inv(job.to_face)
        slots = asyncio.Semaphore(OVERVIEW_CONCURRENCY)

        async def one(shelf: Shape) -> tuple[list[ReadItem], dict[str, Any]]:
            bounds = shelf.bounds
            region = Box(
                x0=bounds.x0 - 8, y0=max(0, bounds.y0 - 8), x1=bounds.x1 + 8, y1=bounds.y1 + 10
            )
            view = await asyncio.to_thread(face_view, photo, to_face, region)
            async with slots:
                reading = await read_photo(
                    view.image, model, to_face=view.to_face, hints=OVERVIEW_HINT
                )
            to_photo = back @ view.to_face
            items = [
                ReadItem(
                    i,
                    unit.id,
                    shelf.id,
                    map_points(i.outline.quad, to_photo) if i.outline is not None else None,
                )
                for i in reading.items
            ]
            return items, {"compartment": shelf.label, **reading.as_record()}

        answers = await asyncio.gather(*(one(s) for s in unit.shelves), return_exceptions=True)
        failed = [
            (s, a) for s, a in zip(unit.shelves, answers, strict=True) if isinstance(a, Exception)
        ]
        results = [a for a in answers if not isinstance(a, BaseException)]
        away = next((e for _, e in failed if isinstance(e, LocalModelUnavailable)), None)
        if away or not results:
            raise away or failed[0][1]
        for shelf, exc in failed:
            # It stays as it was, and doesn't count as photographed: see _footprints.
            logger.warning("shelf %s of the overview was not read: %r", shelf.label, exc)
        return ReadResult(
            items=[item for items, _ in results for item in items],
            unit_id=unit.id,
            to_face=to_face,
            alignment={
                "method": "corners",
                "unit": unit.label,
                "unread": [shelf.id for shelf, _ in failed],
            },
            record={"compartments": [record for _, record in results]},
        )

    async def _identify(
        self, job: PhotoJob, result: ReadResult, index: LibraryIndex
    ) -> list[Decision]:
        try:
            verifier = await self.router.model_for(Role.VERIFIER)
        except Exception:
            verifier = None  # readings still go in; people answer what the agent can't
        guesses = await asyncio.to_thread(self._guesses, job.library_id)
        labels = {s.id: s.label for u in job.units for s in u.shelves}
        shelves = {u.id: u.shelves for u in job.units}
        spots = []
        for n, item in enumerate(result.items):
            home = item.compartment_id
            if item.found.face_box is not None and item.unit_id in shelves:
                probe = Seen(id="x", capture_id="x", box=item.found.face_box, compartment_id=home)
                home = next(iter(sort_into_compartments([probe], shelves[item.unit_id])), home)
            spots.append(
                Spot(
                    id=str(n),
                    reading=item.found.reading,
                    compartment_id=home,
                    compartment_label=labels.get(home or "", "?"),
                    box=item.found.face_box,
                    colour=item.found.colour,
                    neighbours=_neighbours(result.items, n),
                    picture=item.found.cut,
                    earlier=_guess_here(guesses.get(home or "", []), item.found.face_box),
                )
            )
        decisions = await Identifier(index, self.resolver, verifier).identify_all(spots)
        out = [decisions[s.id] for s in spots]
        if job.kind == CaptureKind.OVERVIEW:
            # From this far away an open question is answered by a closer photo, not a person.
            for d in out:
                if d.outcome == Outcome.REVIEW:
                    d.outcome, d.agent_state = Outcome.UNREADABLE, None
        return out

    def _guesses(self, library_id: uuid.UUID) -> dict[str, list[tuple[Box, BookCandidate]]]:
        """What the books on each shelf were taken for in a wide photo. Nobody is sure of those,
        but they are a good place to start for whoever sees the same book from closer by."""
        out: dict[str, list[tuple[Box, BookCandidate]]] = {}
        with self.sessions() as db:
            for p, work in db.execute(
                select(Placement, Work)
                .outerjoin(Copy, Copy.id == Placement.copy_id)
                .outerjoin(Work, Work.id == Copy.work_id)
                .where(
                    Placement.library_id == library_id,
                    Placement.provisional,
                    Placement.kind != ItemKind.NON_BOOK,
                    or_(Copy.id.is_(None), ~Copy.confirmed),
                )
            ):
                title = work.title if work else p.label
                if not title or not p.box:
                    continue
                writers = work_authors(db, work.id) if work else []
                guess = BookCandidate(source="earlier", title=title, authors=writers)
                spot = (Box.model_validate(p.box), guess)
                out.setdefault(str(p.compartment_id), []).append(spot)
        return out

    def _store(self, job: PhotoJob, result: ReadResult, decisions: Sequence[Decision]) -> None:
        with self.sessions.begin() as db:
            one_at_a_time(db, job.library_id)  # nobody measures or removes the bookcase meanwhile
            capture = db.get_one(Capture, job.capture_id, with_for_update=True)
            if not _is_wanted(capture, job):
                return
            for old in db.scalars(select(Detection).where(Detection.capture_id == capture.id)):
                db.delete(old)  # a retry starts clean
            capture.status = CaptureStatus.DONE
            capture.alignment, capture.reading = result.alignment, result.record
            if result.unit_id:
                capture.unit_id = uuid.UUID(result.unit_id)
            scale = _measured_since(db, job, result.unit_id)
            if result.to_face is not None:
                capture.homography = (np.diag([scale, scale, 1.0]) @ result.to_face).tolist()
            for n, (item, decision) in enumerate(zip(result.items, decisions, strict=True)):
                seen = self._detection(capture, n, item, decision)
                if seen.box_face:
                    seen.box_face = {k: v * scale for k, v in seen.box_face.items()}
                if item.photo_quad is not None and capture.homography:
                    seen.size, seen.detail = _measured(
                        item.photo_quad, capture.homography, seen.orientation, seen.lean_deg
                    )
                db.add(seen)

    def _detection(self, capture: Capture, n: int, item: ReadItem, decision: Decision) -> Detection:
        found = item.found
        reading = found.reading
        box_image = None
        if item.photo_quad is not None:
            quad = np.asarray(item.photo_quad, dtype=float)
            (x0, y0), (x1, y1) = quad.min(axis=0), quad.max(axis=0)
            box_image = {
                **Box(x0=x0, y0=y0, x1=x1, y1=y1).model_dump(),
                "quad": quad.round(1).tolist(),
            }
        return Detection(
            capture_id=capture.id,
            compartment_id=uuid.UUID(item.compartment_id) if item.compartment_id else None,
            box_image=box_image,
            box_face=found.face_box.model_dump() if found.face_box else None,
            lean_deg=round(found.lean_deg, 1),
            orientation=reading.orientation,
            item_kind=reading.item_kind,
            reading_order=n,
            readings=[
                {"look": "final", **reading.model_dump(mode="json", exclude_none=True)},
                *found.readings,
            ],
            candidates=[
                c.model_dump(mode="json", exclude_defaults=True) for c in decision.shortlist
            ],
            decision=decision.model_dump(mode="json", exclude={"shortlist"}),
            status=_STATUS[decision.outcome],
            image=self.storage.put_image(FileKind.SPINE, found.cut)
            if found.cut is not None
            else None,
            colour=found.colour,
        )

    # ------------------------------------------------------------------ settling

    def pending_photos(self, scan_id: uuid.UUID) -> int:
        with self.sessions() as db:
            return len(
                db.scalars(
                    select(Capture.id).where(
                        Capture.scan_session_id == scan_id,
                        Capture.status.in_([CaptureStatus.QUEUED, CaptureStatus.READING]),
                    )
                ).all()
            )

    def ready_to_settle(self, scan_id: uuid.UUID) -> bool:
        """The person is done taking photos and every photo has been read."""
        with self.sessions() as db:
            status = db.scalar(select(ScanSession.status).where(ScanSession.id == scan_id))
        return status == ScanStatus.PROCESSING and self.pending_photos(scan_id) == 0

    def request_finish(self, scan_id: uuid.UUID) -> bool:
        """No more photos. Returns True when everything is read and ``settle`` can run."""
        with self.sessions.begin() as db:
            scan = db.get(ScanSession, scan_id, with_for_update=True)
            if scan is None:
                raise ScanError("This scan doesn't exist")
            if scan.status in (ScanStatus.OPEN, ScanStatus.FAILED):
                scan.status, scan.error = ScanStatus.PROCESSING, None
        return self.pending_photos(scan_id) == 0

    async def stop(
        self, scan_id: uuid.UUID, *, keep: bool, user_id: uuid.UUID | None = None
    ) -> bool:
        """Nothing goes on reading for this scan. With ``keep`` what was read is still put in its
        place, and the other photos wait until somebody wants them read after all. Otherwise it
        is as if there had been no scan. Returns True when ``settle`` can run."""
        photos, settles = await asyncio.to_thread(self._stop, scan_id, keep, user_id)
        for capture_id in photos:
            if work := self._reading.get(capture_id):
                self._broken_off.add(work)
                work.cancel()
        return settles

    def _stop(
        self, scan_id: uuid.UUID, keep: bool, user_id: uuid.UUID | None
    ) -> tuple[list[uuid.UUID], bool]:
        with self.sessions.begin() as db:
            scan = _to_change(db, scan_id)
            if scan.status in (ScanStatus.DONE, ScanStatus.UNDONE):
                if scan.status == ScanStatus.DONE and not keep:  # it was finished just now
                    _undo(db, scan, user_id)
                    scan.status = ScanStatus.UNDONE
                    bump(db, scan.library_id)
                return [], False
            photos = db.scalars(
                select(Capture).where(Capture.scan_session_id == scan_id).with_for_update()
            ).all()
            waiting = [
                p for p in photos if p.status in (CaptureStatus.QUEUED, CaptureStatus.READING)
            ]
            for photo in waiting:
                photo.status, photo.error = CaptureStatus.FAILED, STOPPED
            whole = bool(photos) and all(p.kind == CaptureKind.OVERVIEW for p in photos)
            if keep and not (whole and not any(p.status == CaptureStatus.DONE for p in photos)):
                scan.status, scan.error = ScanStatus.PROCESSING, None
                return [p.id for p in waiting], True
            for photo in photos:
                photo.scan_session_id = None
            scan.status, scan.error = ScanStatus.UNDONE, None
            scan.completed_at = datetime.now(UTC)
            return [p.id for p in waiting], False

    def give_up(self, scan_id: uuid.UUID, error: str) -> None:
        """Applying it went wrong every time. The photos are kept, so it can be tried again."""
        with self.sessions.begin() as db:
            scan = db.get(ScanSession, scan_id, with_for_update=True)
            if scan is not None and scan.status == ScanStatus.PROCESSING:
                scan.status, scan.error = ScanStatus.FAILED, error[:2000]

    def settle(self, scan_id: uuid.UUID) -> dict[str, Any]:
        """Apply a finished scan to the library. Running it twice changes nothing."""
        with self.sessions.begin() as db:
            scan = _to_change(db, scan_id)
            if scan.status in (ScanStatus.DONE, ScanStatus.UNDONE):
                return scan.change_report or {}
            report = _Settlement(db, scan).run()
            scan.change_report = report
            scan.status, scan.completed_at = ScanStatus.DONE, datetime.now(UTC)
            bump(db, scan.library_id)
            return report

    def undo(self, scan_id: uuid.UUID, user_id: uuid.UUID | None = None) -> None:
        """Put the shelves back to how they were before this scan."""
        with self.sessions.begin() as db:
            scan = _to_change(db, scan_id)
            if scan.status != ScanStatus.DONE:
                raise ScanError("Only a finished scan can be undone")
            _undo(db, scan, user_id)
            scan.status = ScanStatus.UNDONE
            bump(db, scan.library_id)


def _measured_since(db: Session, job: PhotoJob, unit_id: str | None) -> float:
    """How much larger the bookcase became while the photo was being read."""
    unit = next((u for u in job.units if u.id == unit_id), None)
    now = db.scalar(select(Unit.width_mm).where(Unit.id == uuid.UUID(unit.id))) if unit else None
    return now / unit.width if unit and unit.width and now else 1.0


def _hold(db: Session, scan_id: uuid.UUID) -> ScanSession | None:
    """The scan, which nobody finishes meanwhile. Its photos can still be written to, or this and
    whoever is storing what was read on one of them may end up waiting for each other."""
    return db.get(ScanSession, scan_id, with_for_update={"key_share": True})


def _to_change(db: Session, scan_id: uuid.UUID) -> ScanSession:
    """The scan, once nobody else is changing the library it belongs to."""
    library_id = db.scalar(select(ScanSession.library_id).where(ScanSession.id == scan_id))
    if library_id is None:
        raise ScanError("This scan doesn't exist")
    one_at_a_time(db, library_id)
    return db.get_one(ScanSession, scan_id, with_for_update=True)


_STATUS = {
    Outcome.OWNED: DetectionStatus.CONFIRMED,
    Outcome.IDENTIFIED: DetectionStatus.CONFIRMED,
    Outcome.REVIEW: DetectionStatus.NEEDS_REVIEW,
    Outcome.UNREADABLE: DetectionStatus.NEEDS_PHOTO,
    Outcome.NOT_A_BOOK: DetectionStatus.NOT_A_BOOK,
}


def _short_name(description: str) -> str:
    """What to call an ornament: "Brass owl figurine, standing in front of books" is a
    "Brass owl figurine"."""
    text = " ".join(description.split())
    name = re.split(r"[,;:(]|\.\s| (?:standing|sitting|lying|placed|in front of|next to) ", text)[0]
    name = re.sub(r"^(?:an?|the) ", "", name.strip(" ."), flags=re.IGNORECASE) or text
    return (name[:1].upper() + name[1:])[:60]


def _neighbours(items: Sequence[ReadItem], n: int) -> list[tuple[str, Any]]:
    """Two items on either side, from the same row or stack."""
    me = items[n]
    before, after = (
        ("above", "below")
        if me.found.reading.orientation == Orientation.FLAT
        else ("left", "right")
    )
    out = []
    for offset, where in ((-2, before), (-1, before), (1, after), (2, after)):
        k = n + offset
        if not 0 <= k < len(items):
            continue
        other = items[k]
        same = (other.compartment_id, other.found.group) == (me.compartment_id, me.found.group)
        if same and (other.found.reading.visible_text or other.found.reading.title):
            out.append((where, other.found.reading))
    return out


def unit_views(db: Session, library_id: uuid.UUID, only: uuid.UUID | None = None) -> list[UnitView]:
    query = select(Unit).where(Unit.library_id == library_id).order_by(Unit.label)
    if only is not None:
        query = query.where(Unit.id == only)
    views = []
    for unit in db.scalars(query):
        overview = db.get(Capture, unit.overview_capture_id) if unit.overview_capture_id else None
        views.append(
            UnitView(
                id=str(unit.id),
                label=unit.label,
                overview=overview.image if overview else None,
                to_face=np.array(overview.homography) if overview and overview.homography else None,
                shelves=[
                    Shape(id=str(c.id), label=c.label, polygon=[tuple(p) for p in c.polygon])
                    for c in sorted(unit.compartments, key=lambda c: c.label)
                ],
                width=unit.width_mm,
            )
        )
    return views


# ----------------------------------------------------------------------------- settling


def _placement_state(p: Placement) -> dict[str, Any]:
    """Everything needed to put a placement back."""
    return {
        "id": str(p.id),
        "compartment_id": str(p.compartment_id),
        "copy_id": str(p.copy_id) if p.copy_id else None,
        "kind": p.kind.value,
        "label": p.label,
        "what": p.what,
        "confidence": p.confidence,
        "box": p.box,
        "size": p.size,
        "lean_deg": p.lean_deg,
        "orientation": p.orientation.value,
        "reading_order": p.reading_order,
        "image": p.image,
        "colour": p.colour,
        "provisional": p.provisional,
        "detail": p.detail,
        "detection_id": str(p.detection_id) if p.detection_id else None,
        "scan_session_id": str(p.scan_session_id) if p.scan_session_id else None,
    }


def restore_placement(library_id: uuid.UUID, state: dict[str, Any]) -> Placement:
    def key(name: str) -> uuid.UUID | None:
        return uuid.UUID(state[name]) if state.get(name) else None

    return Placement(
        library_id=library_id,
        compartment_id=key("compartment_id"),
        copy_id=key("copy_id"),
        kind=ItemKind(state["kind"]),
        label=state["label"],
        what=state.get("what"),
        confidence=state["confidence"],
        box=state["box"],
        size=state.get("size"),
        lean_deg=state["lean_deg"],
        orientation=Orientation(state["orientation"]),
        reading_order=state["reading_order"],
        image=state["image"],
        colour=state["colour"],
        provisional=state["provisional"],
        detail=state.get("detail"),
        detection_id=key("detection_id"),
        scan_session_id=key("scan_session_id"),
    )


def _guess_here(
    guesses: Sequence[tuple[Box, BookCandidate]], box: Box | None
) -> BookCandidate | None:
    if box is None or not guesses:
        return None
    best = max(guesses, key=lambda g: g[0].iou(box))
    return best[1] if best[0].iou(box) >= 0.4 else None


def _measured(
    quad: np.ndarray, to_face: Any, orientation: Orientation, lean_deg: float
) -> tuple[list[int] | None, float | None]:
    """How thick and tall a slanting book is along its own sides, and how sharply it was seen."""
    pixels = np.asarray(quad, dtype=float)
    mm = np.asarray(map_points([tuple(map(float, p)) for p in pixels], np.array(to_face)))
    line = line_of(mm.tolist(), flat=orientation == Orientation.FLAT)
    if line.thick <= 0 or line.length <= 0:
        return None, None
    a, b = Polygon(pixels), Polygon(mm)
    detail = round(float(np.sqrt(a.area / b.area)), 2) if b.area > 0 else None
    return ([round(line.thick), round(line.length)] if lean_deg else None), detail


def before_state(copy: Copy, placement: Placement | None) -> dict[str, Any]:
    return {
        "status": copy.status.value,
        "spine": copy.spine_image,
        "placement": _placement_state(placement) if placement else None,
    }


class _Settlement:
    """One scan being applied. Lives inside a single database transaction."""

    def __init__(self, db: Session, scan: ScanSession) -> None:
        self.db, self.scan, self.library_id = db, scan, scan.library_id
        self.captures = {
            c.id: c
            for c in db.scalars(
                select(Capture).where(
                    Capture.scan_session_id == scan.id, Capture.status == CaptureStatus.DONE
                )
            )
        }
        self.detections = {
            str(d.id): d
            for d in db.scalars(
                select(Detection)
                .where(Detection.capture_id.in_(self.captures))
                .order_by(Detection.capture_id, Detection.reading_order)
            )
        }
        self.decisions = {
            key: Decision.model_validate(d.decision) for key, d in self.detections.items()
        }
        self.units = unit_views(db, self.library_id)
        self.shapes = {s.id: s for u in self.units for s in u.shelves}
        self.unit_of = {s.id: u.id for u in self.units for s in u.shelves}
        seen = {
            c: [d for d in self.detections.values() if d.capture_id == c.id]
            for c in self.captures.values()
        }
        # Books in somebody's hand stand on no shelf, however much is seen behind them.
        seen = {c: on_it for c, on_it in seen.items() if in_hand(c, on_it) is None}
        self.wide = [c for c, on_it in seen.items() if self._is_wide(c, on_it)]
        self.from_afar = [d for c in self.wide for d in seen[c]]
        self.captures = {c.id: c for c in seen if c not in self.wide}
        self._set_aside(seen)
        self.detections = {
            k: d for k, d in self.detections.items() if d.capture_id in self.captures
        }
        self.homeless = 0  # books that stand on none of the shelves
        self.labels = {s.id: s.label for s in self.shapes.values()}
        self.provisional = bool(self.captures) and all(
            c.kind == CaptureKind.OVERVIEW for c in self.captures.values()
        )
        self.placed = {
            str(p.copy_id): p
            for p in db.scalars(
                select(Placement).where(
                    Placement.library_id == self.library_id, Placement.copy_id.is_not(None)
                )
            )
        }
        self.in_doubt: dict[str, Copy] = {}  # may be this book, which stood in the same spot
        self.entries: list[dict[str, Any]] = []
        self.to_review = self.need_photo = self.unchanged = self.too_far = 0

    # -- what was seen

    def _set_aside(self, seen: dict[Capture, list[Detection]]) -> None:
        """A photo that seems to show another shelf than somebody chose waits for an answer:
        compared with the wrong one, it would move every book on it."""
        stand: dict[str, list[str]] = {}
        for work, shelf in self.db.execute(
            select(Copy.work_id, Placement.compartment_id)
            .join(Placement, Placement.copy_id == Copy.id)
            .where(Placement.library_id == self.library_id)
        ):
            stand.setdefault(str(work), []).append(str(shelf))
        for c in list(self.captures.values()):
            other = other_shelf(c, seen[c], lambda work: stand.get(work, []))
            if other and c.kind == CaptureKind.CLOSEUP:
                c.quality = {**(c.quality or {}), "aside": other}
                del self.captures[c.id]

    def _is_wide(self, c: Capture, seen: Sequence[Detection]) -> bool:
        """Does it show most of a bookcase, though it was meant to show one shelf?"""
        if c.kind != CaptureKind.CLOSEUP:
            return False
        sides = [
            max(d.box_image["x1"] - d.box_image["x0"], d.box_image["y1"] - d.box_image["y0"])
            for d in seen
            if d.box_image
        ]
        if len(sides) >= 8 and np.median(sides) < 0.1 * max(c.width, c.height):
            return True  # from close by a book is a good part of the photo
        outline = _outline(c)
        shelves = [s.shape() for s in self.shapes.values() if self.unit_of[s.id] == str(c.unit_id)]
        whole = [s for s in shelves if outline and outline.intersection(s).area >= 0.8 * s.area]
        return len(whole) > 2

    def _look_from_afar(self, library: list[KnownCopy], shelves: dict[str, list[Seen]]) -> int:
        """How many more books the wide photos show. Those in their old place count as unchanged."""
        done = {
            k for items in shelves.values() for i in items for k in (i.copy_id, *i.identity_keys)
        }
        more = 0
        for d in self.from_afar:
            decision = Decision.model_validate(d.decision)
            if d.item_kind == ItemKind.NON_BOOK or decision.outcome == Outcome.NOT_A_BOOK:
                continue
            keys = {decision.copy_id, *self._keys(str(d.id), decision)} - {None}
            ours = [c for c in library if c.copy_id in keys or keys & set(c.identity_keys)]
            keys |= {k for c in ours for k in c.identity_keys}
            if keys & done:
                continue
            done |= keys
            more += 1
            unit = str(self.db.get_one(Capture, d.capture_id).unit_id)
            box = Box.model_validate(d.box_face) if d.box_face else None
            self.unchanged += any(
                box
                and c.box
                and self.unit_of.get(c.compartment_id or "") == unit
                and _apart(box, c.box) < FAR_OFF_MM
                for c in ours
            )
        return more

    def _only_a_few(self) -> set[uuid.UUID]:
        """Photos of a book or two on a shelf that somebody chose, where much more stands. They
        say that these books are there, not where exactly, and nothing about the others."""
        stand = Counter(
            self.db.scalars(
                select(Placement.compartment_id).where(Placement.library_id == self.library_id)
            )
        )
        shown = Counter(d.capture_id for d in self.detections.values())
        return {
            c.id
            for c in self.captures.values()
            if (c.alignment or {}).get("method") == "compartment_fit"
            and shown[c.id] < stand[c.compartment_id] / 2
        }

    def _seen(self, library: list[KnownCopy]) -> dict[str, list[Seen]]:
        """Items per compartment, overlaps merged. Each bookcase has its own coordinates."""
        stood = {(k, c.compartment_id) for c in library for k in (c.copy_id, *c.identity_keys)}
        by_unit: dict[str | None, list[Seen]] = {}
        for key, d in self.detections.items():
            capture = self.captures[d.capture_id]
            decision = self.decisions[key]
            reading = d.readings[0] if d.readings else {}
            title = decision.candidate.title if decision.candidate else reading.get("title")
            by_unit.setdefault(str(capture.unit_id) if capture.unit_id else None, []).append(
                Seen(
                    id=key,
                    capture_id=str(d.capture_id),
                    kind=ItemKind.NON_BOOK
                    if decision.outcome == Outcome.NOT_A_BOOK
                    else d.item_kind,
                    title=title,
                    confidence=decision.confidence,
                    orientation=d.orientation,
                    lean_deg=d.lean_deg,
                    box=Box.model_validate(d.box_face)
                    if d.box_face and d.capture_id not in self.few
                    else None,
                    at_edge=_at_edge(d.box_image, capture),
                    compartment_id=str(d.compartment_id) if d.compartment_id else None,
                    index=d.reading_order or 0,
                    identity_keys=self._keys(key, decision),
                    copy_id=decision.copy_id,
                )
            )
        shelves: dict[str, list[Seen]] = {}
        for unit_id, items in by_unit.items():
            shapes = [s for s in self.shapes.values() if self.unit_of[s.id] == unit_id]
            seen = merge_overlapping(self._each_book_once(items))
            sorted_out = sort_into_compartments(seen, shapes)
            for cid, found in sorted_out.items():
                shelves.setdefault(cid, []).extend(found)
            placed = {i.id for found in sorted_out.values() for i in found}
            # What is beside or above all shelves is on top of the bookcase, or in the next one,
            # unless it is known to stand on that very shelf.
            case = MultiPolygon([s.shape() for s in shapes]).convex_hull
            for item in (i for i in seen if i.id not in placed and i.box):
                near = min(shapes, key=lambda s: _gap(s, item.box), default=None)
                keys = (item.copy_id, *item.identity_keys)
                is_at_home = near and any((k, near.id) in stood for k in keys)
                is_inside = case.distance(Point(item.box.center)) <= BEYOND_MM
                if near and (is_inside or is_at_home) and _gap(near, item.box) <= BESIDE_MM:
                    shelves.setdefault(near.id, []).append(item)
                elif item.kind != ItemKind.NON_BOOK:
                    self.homeless += 1
        return shelves

    def _each_book_once(self, items: list[Seen]) -> list[Seen]:
        """A slipcase is not one more book, and a book with a ribbon around it is not two."""
        out = []
        for capture_id in dict.fromkeys(i.capture_id for i in items):
            here = _unbound([i for i in items if i.capture_id == capture_id])
            for item in (i for i in here if i.merged_from and i.box):
                d = self.detections[item.id]
                d.box_face, d.image = item.box.model_dump(), None  # it shows half of the book
            ours = {i.id for i in here if self.decisions[i.id].outcome == Outcome.OWNED}
            out += [i for i in here if i.id in ours or not _is_case(i, here)]
        return out

    def _people_know_better(self, shelves: dict[str, list[Seen]]) -> None:
        """What looks like an ornament, in the place of one that somebody called a book, is that
        book. Nobody has to say so twice."""
        elsewhere = {
            k for items in shelves.values() for i in items for k in (i.copy_id, *i.identity_keys)
        }
        for copy_id, p in self.placed.items():
            was = self.db.get(Detection, p.detection_id) if p.detection_id and p.box else None
            if was is None or was.item_kind != ItemKind.NON_BOOK:
                continue
            copy, box = self.db.get_one(Copy, uuid.UUID(copy_id)), Box.model_validate(p.box)
            if not copy.confirmed or {copy_id, f"work:{copy.work_id}"} & elsewhere:
                continue
            for item in shelves.get(str(p.compartment_id), []):
                if item.kind == ItemKind.NON_BOOK and item.box and item.box.iou(box) >= 0.5:
                    item.kind, item.copy_id = ItemKind.BOOK, copy_id
                    break

    def _keys(self, detection_id: str, decision: Decision) -> list[str]:
        if decision.decided_by == "look":
            return []  # it is that very copy, or we don't know
        if decision.outcome == Outcome.OWNED:
            keys = [f"edition:{decision.edition_id}"] if decision.edition_id else []
            return [*keys, f"work:{decision.work_id}"]
        if decision.outcome == Outcome.IDENTIFIED and decision.candidate:
            book = decision.candidate
            if book.source == "catalog" and book.work_id:
                return [f"work:{book.work_id}"]
            if book.work_id:
                known = self.db.scalar(
                    select(Work.id)
                    .where(Work.source_ids[book.source].astext == book.work_id)
                    .limit(1)
                )
                if known:
                    return [f"work:{known}"]
            return [f"new:{detection_id}"]
        return []

    def _by_neighbours(
        self, shelves: dict[str, list[Seen]], library: list[KnownCopy]
    ) -> dict[str, str | None]:
        """Unreadable spines, and the copies they are by what stands next to them. Between two books
        we know are as many things as before: then they are the same, unless they look different.
        With more or fewer of them, or at the end of a row, only a book that looks the same is it,
        and only when nothing else does. None when that fails and the row has moved: then a place
        says nothing either. A wrong book is worse than an unread one."""
        if self.provisional:
            return {}
        seen = [o.model_copy(update={"copy_id": None}) for o in observations(shelves)]
        known = {a.observation_id: a.copy_id for a in assign_copies(library, seen) if a.copy_id}
        stood: dict[str, list[Placement]] = {}
        for p in self.db.scalars(
            select(Placement).where(
                Placement.compartment_id.in_([uuid.UUID(c) for c in shelves]),
                Placement.kind != ItemKind.NON_BOOK,
            )
        ):
            if p.box:
                stood.setdefault(str(p.compartment_id), []).append(p)
        out: dict[str, str | None] = {}
        for cid, items in shelves.items():
            before = _rows([(p, Box.model_validate(p.box)) for p in stood.get(cid, [])])
            books = [i for i in items if i.box and i.kind != ItemKind.NON_BOOK]
            as_before = self._as_before(books, known)
            for row in _rows([(i, i.box) for i in books]):
                ends = [None, *(i for i in row if i.id in known), None]
                for first, last in pairwise(ends):
                    a = row.index(first) + 1 if first else 0
                    b = row.index(last) if last else len(row)
                    if a < b and (first or last):
                        sides = [(i, known[i.id]) if i else None for i in (first, last)]
                        out |= self._between(
                            row[a:b], sides, before, set(known.values()), as_before
                        )
        return out

    def _between(
        self,
        things: list[Seen],
        sides: list[tuple[Seen, str] | None],
        before: list[list[Placement]],
        taken: set[str],
        as_before: Callable[[Seen, Placement], tuple[bool, float | None]],
    ) -> dict[str, str | None]:
        """What the things between two books we know are, or beyond the last one: see above."""
        ids = {side[1] for side in sides if side}
        row = next((r for r in before if ids <= {str(p.copy_id) for p in r}), [])
        at = [
            next((n for n, p in enumerate(row) if s and str(p.copy_id) == s[1]), None)
            for s in sides
        ]
        free = [
            p
            for p in row[0 if at[0] is None else at[0] + 1 : at[1]]
            if p.copy_id is None
            or (
                str(p.copy_id) not in taken
                and self.db.get_one(Copy, p.copy_id).status == CopyStatus.ON_SHELF
            )
        ]
        # A photo that was stretched over the shelf only tells what is next to what.
        exact = all(
            (self.captures[uuid.UUID(i.capture_id)].alignment or {}).get("method")
            != "compartment_fit"
            for i in things
        )
        whole = all(sides) and len(things) == len(free)
        moved = not row or any(
            not _in_spot(s[0].box, row[n]) for s, n in zip(sides, at, strict=True) if s
        )

        def fits(item: Seen, p: Placement) -> bool:
            if item.title or item.identity_keys or item.at_edge or self._says_other(item, p):
                return False
            as_large, colours = as_before(item, p)
            if whole:
                return as_large and (colours is None or colours < OTHER_COLOUR)
            return exact and as_large and colours is not None and colours < SAME_COLOUR

        def in_place_of_another(item: Seen, p: Placement) -> bool:
            """Next to books that didn't move, and with none gone, a book is where it was."""
            still = not moved and len(things) >= len(free)
            others = (o for o in free if o is not p)
            return (
                still and not _in_spot(item.box, p) and any(_in_spot(item.box, o) for o in others)
            )

        found: list[tuple[int, int]] = []
        for n, item in enumerate(things):
            like = [m for m, p in enumerate(free) if (not whole or m == n) and fits(item, p)]
            if len(like) == 1 and (
                whole
                or (
                    sum(fits(other, free[like[0]]) for other in things) == 1
                    and not in_place_of_another(item, free[like[0]])
                )
            ):
                found.append((n, like[0]))
        # Books that seem to have changed places are too much alike.
        found = [(n, m) for n, m in found if all((o < n) == (q < m) for o, q in found if o != n)]
        out: dict[str, str | None] = {i.id: None for i in things if i.copy_id and moved and exact}
        for n, m in found:
            copy = self.db.get_one(Copy, free[m].copy_id) if free[m].copy_id else None
            if copy and (copy.confirmed or not free[m].provisional):  # from afar it was a guess
                out[things[n].id] = str(copy.id)
        return out

    def _as_before(
        self, books: list[Seen], known: dict[str, str]
    ) -> Callable[[Seen, Placement], tuple[bool, float | None]]:
        """Compares a spine with a book that stood here: is it as large, and how far apart are the
        colours? A photo of a row with new books in it is laid down too narrow or too wide, and in
        the evening everything is darker; the books we know on the same photo tell how much."""

        def look(box: Box, colour: str | None) -> list[float]:
            rgb = [int(colour[n : n + 2], 16) for n in (1, 3, 5)] if colour else []
            return [box.width, box.height, *rgb]

        pairs: dict[str, list[tuple[list[float], list[float]]]] = {}
        for item in books:
            p, d = self.placed.get(known.get(item.id, "")), self.detections[item.id]
            turned = p and (p.orientation != d.orientation or abs(p.lean_deg - d.lean_deg) > 3)
            if p and p.box and not turned and not item.at_edge:
                was, now = look(Box.model_validate(p.box), p.colour), look(item.box, d.colour)
                pairs.setdefault(item.capture_id, []).append((was, now))

        def change(capture: str) -> list[float]:
            out = []
            for n in range(5):
                both = [(w[n], i[n]) for w, i in pairs.get(capture, []) if min(len(w), len(i)) > n]
                total = sum(i for _, i in both)
                out.append(sum(w for w, _ in both) / total if len(both) > 1 and total else 1.0)
            return out

        changes = {i.capture_id: change(i.capture_id) for i in books}

        def compare(item: Seen, p: Placement) -> tuple[bool, float | None]:
            d, by = self.detections[item.id], changes[item.capture_id]
            was = Box.model_validate(p.box)
            box = Box(x0=0, y0=0, x1=item.box.width * by[0], y1=item.box.height * by[1])
            sizes = zip(
                d.size or size_of(box, d.lean_deg, d.orientation == Orientation.FLAT),
                p.size or size_of(was, p.lean_deg, p.orientation == Orientation.FLAT),
                strict=True,
            )
            as_large = all(abs(a - b) <= max(5, 0.15 * max(a, b)) for a, b in sizes)
            if not d.colour or not p.colour:
                return as_large, None
            now, then = look(box, d.colour)[2:], look(was, p.colour)[2:]
            return as_large, float(np.linalg.norm(np.multiply(now, by[2:]) - then))

        return compare

    def _says_other(self, item: Seen, p: Placement) -> bool:
        """A few words could be read on it, and none of them is on this book."""
        copy = self.db.get(Copy, p.copy_id) if p.copy_id else None
        reading = final_reading(self.detections[item.id])
        said = _words(reading.visible_text) if reading else set()
        if copy is None or not said:
            return False
        authors = work_authors(self.db, copy.work_id)
        ours = _words(" ".join([copy.spine_text or "", self._title(copy), *authors]))
        numbers, known = ({w for w in words if w.isdigit()} for words in (said, ours))
        return (
            not (numbers <= known or known <= numbers)
            or self._other_volume(copy, item)
            or not any(title_similarity(w, o) >= 0.8 for w in said for o in ours)
        )

    def _one_spine_each(self, shelves: dict[str, list[Seen]], library: list[KnownCopy]) -> None:
        """A spine nobody can read was recognised by its place and look, but in a series its
        neighbour looks the same. A copy goes to a spine that says so in words, or that must be it
        by its neighbours, or else to the nearest. What is left over needs a better photo."""
        copies = {c.copy_id: c for c in library}
        sure = self._by_neighbours(shelves, library)

        def elsewhere(item: Seen, box: Box | None, items: list[Seen]) -> bool:
            """From afar we don't guess that it moved over for another one in its old spot."""
            if not self.provisional or box is None or item.box is None:
                return False
            return item.box.iou(box) < 0.5 and any(i.box and i.box.iou(box) >= 0.5 for i in items)

        def distance(item: Seen) -> float:
            box = copies[item.copy_id].box if item.copy_id in copies else None
            if item.id in sure:
                return -1.0
            return abs(item.box.center[0] - box.center[0]) if item.box and box else 0.0

        for cid, items in shelves.items():
            free = Counter(k for c in library if c.compartment_id == cid for k in c.identity_keys)
            free.subtract(k for i in items for k in i.identity_keys)
            given: set[str] = set()
            unread = [i for i in items if i.copy_id or i.id in sure]
            for item in unread:
                item.copy_id = sure.get(item.id, item.copy_id)
            for item in sorted(unread, key=distance):
                ours = copies.get(item.copy_id)
                book = ours.identity_keys[-1] if ours else ""  # the work, whatever the edition
                fits = ours is not None and not elsewhere(item, ours.box, items)
                if fits and item.copy_id not in given and free[book] > 0:
                    given.add(item.copy_id)
                    free[book] -= 1
                    continue
                item.copy_id = None
                self.decisions[item.id].outcome = Outcome.UNREADABLE
                self.detections[item.id].status = DetectionStatus.NEEDS_PHOTO

    # -- which shelves the photos really showed

    def _footprints(self) -> dict[str, list[BaseGeometry]]:
        out: dict[str, list[BaseGeometry]] = {}
        for c in self.captures.values():
            if not (c.unit_id and c.homography):
                continue
            if (c.alignment or {}).get("method") == "compartment_fit":
                # Stretched to fill the shelf somebody chose, so its edges say nothing.
                if chosen := self.shapes.get(str(c.compartment_id)):
                    shown = Polygon() if c.id in self.few else chosen.shape()
                    out.setdefault(str(c.unit_id), []).append(shown)
                continue
            shape = _outline(c)
            if shape is None:
                continue
            for unread in (c.alignment or {}).get("unread", []):
                if unread in self.shapes:
                    shape = shape.difference(self.shapes[unread].shape())
            out.setdefault(str(c.unit_id), []).append(shape)
        return out

    def _scope(self, shelves: dict[str, list[Seen]]) -> set[str]:
        scope = {cid for cid, items in shelves.items() if items and cid in self.shapes}
        scope |= {str(c.compartment_id) for c in self.captures.values() if c.compartment_id}
        for unit_id, prints in self.footprints.items():
            for shape in (s for s in self.shapes.values() if self.unit_of[s.id] == unit_id):
                polygon = shape.shape()
                shown = max(p.intersection(polygon).area for p in prints) / polygon.area
                if shown >= COVERED_SHARE:
                    scope.add(shape.id)
        return scope

    def _covered(self, compartment_id: str | None, box: Box | None) -> bool:
        """Was this spot in one of the photos?"""
        if compartment_id is None:
            return False
        prints = self.footprints.get(self.unit_of.get(compartment_id, ""), [])
        if box is None or not prints:
            return True
        return any(p.covers(Point(box.center)) for p in prints)

    def _scanned_before(self) -> set[str]:
        """Shelves that were photographed from close by. A wide photo misses too much to count."""
        earlier = select(ScanSession.scope).where(
            ScanSession.library_id == self.library_id,
            ScanSession.status == ScanStatus.DONE,
            ScanSession.id.in_(
                select(Capture.scan_session_id).where(Capture.kind == CaptureKind.CLOSEUP)
            ),
        )
        return {cid for scope in self.db.scalars(earlier) for cid in scope}

    # -- applying it

    def run(self) -> dict[str, Any]:
        self.few = self._only_a_few()
        self.footprints = self._footprints()
        library = known_copies(self.db, self.library_id)
        shelves = self._seen(library)
        scope = self._scope(shelves)
        self._one_spine_each(shelves, library)
        self._people_know_better(shelves)
        more = self._look_from_afar(library, shelves)
        self.too_far = more - self.unchanged  # nobody can tell from there what became of them
        self.books = sum(i.kind != ItemKind.NON_BOOK for s in shelves.values() for i in s) + more
        first_look = scope - self._scanned_before()

        def compare() -> ChangeReport:
            return diff_scan(
                library,
                observations(shelves),
                scope,
                covered=lambda c: self._covered(c.compartment_id, c.box),
                first_look=first_look,
            )

        report = compare()
        if self._read_differently(report, shelves):
            report = compare()
        self.scan.scope = sorted(scope)
        rescan = any(c.compartment_id in scope for c in library)
        self.scan.kind = ScanKind.RESCAN if rescan else ScanKind.INITIAL
        self._clear_unidentified(scope)
        assignments = {a.observation_id: a for a in report.assignments}
        for cid in sorted(scope, key=lambda c: self.labels.get(c, c)):
            items = {i.id: i for i in shelves.get(cid, [])}
            order = {item_id: n for n, item_id in enumerate(ordered_ids(list(items.values())))}
            for item in items.values():
                self.detections[item.id].compartment_id = uuid.UUID(cid)
                if item.kind == ItemKind.NON_BOOK:
                    continue
                assignment = assignments[item.id]
                if assignment.kind == AssignmentKind.UNIDENTIFIED:
                    self._unidentified(item, cid, order[item.id])
                elif assignment.kind == AssignmentKind.EXISTING and assignment.copy_id:
                    self._known(item, cid, order[item.id], assignment.copy_id)
                else:
                    self._new(item, cid, order[item.id], again=assignment.another_copy)
            self._ornaments([i for i in items.values() if i.kind == ItemKind.NON_BOOK], cid)
            self.db.flush()
        for gone in (p for stood in self.stood.values() for p in stood):
            self.db.delete(gone)
        self._moves_and_losses(report, {c.copy_id: c for c in library})
        return self._report(report)

    def _read_differently(self, report: ChangeReport, shelves: dict[str, list[Seen]]) -> bool:
        """A book that is gone, and a new one in exactly the same spot: often it is one book, read
        in another way. When title and looks are alike it is. When only one of them is, we ask."""
        found = False
        for cid, changes in report.compartments.items():
            items = {i.id: i for i in shelves.get(cid, [])}
            new = [items[n.observation_id] for n in changes.new_items]
            for copy_id in changes.not_seen:
                stood, copy = self.placed[copy_id], self.db.get_one(Copy, uuid.UUID(copy_id))
                if not stood.box:
                    continue
                box = Box.model_validate(stood.box)
                here = [i for i in new if i.box and i.box.iou(box) >= 0.5]
                item = max(here, key=lambda i: i.box.iou(box), default=None)
                if item is None or self._other_volume(copy, item):
                    continue
                if stood.provisional and not copy.confirmed:
                    # A wide photo was only guessing. It was right when this one says about the
                    # same, and it is all we know when this one, from afar too, can't tell.
                    unnamed = self.provisional and not item.identity_keys and not item.title
                    if unnamed or self._titles_alike(copy, item) >= 0.85:
                        item.copy_id = copy_id
                        new.remove(item)
                        found = True
                    continue
                if self.provisional:
                    # From afar titles are misread. It takes a very clear one to say that another
                    # book has taken the place of one that was seen from close by.
                    reading = final_reading(self.detections[item.id])
                    clear = min(
                        self.decisions[item.id].confidence, reading.confidence if reading else 0
                    )
                    if clear < 0.93 or self._titles_alike(copy, item) >= 0.6:
                        item.copy_id = copy_id
                        new.remove(item)
                        found = True
                    continue
                colour = self.detections[item.id].colour
                looks = same_look(item.box, colour, box, stood.colour) is not None
                alike = self._titles_alike(copy, item)
                if alike >= 0.85 or (alike >= 0.6 and looks):
                    item.copy_id = copy_id
                elif alike >= 0.6 or looks:
                    item.identity_keys, self.in_doubt[item.id] = [], copy
                else:
                    continue
                new.remove(item)
                found = True
        return found

    def _titles_alike(self, copy: Copy, item: Seen) -> float:
        work, reading = self.db.get_one(Work, copy.work_id), final_reading(self.detections[item.id])
        titles = [item.title, reading.title if reading else None]
        alike = (title_similarity(t, work.title, work.subtitle) for t in titles if t)
        return max(alike, default=0.0)

    def _other_volume(self, copy: Copy, item: Seen) -> bool:
        edition = self.db.get(Edition, copy.edition_id) if copy.edition_id else None
        reading = final_reading(self.detections[item.id])
        ours = volume_number(edition.volume_label if edition else None)
        theirs = volume_number(reading.volume if reading else None)
        return bool(ours and theirs and ours != theirs)

    def _clear_unidentified(self, scope: set[str]) -> None:
        """What is no copy is seen afresh. Ornaments and what a person answered are kept aside."""
        previous = []
        self.stood: dict[str, list[Placement]] = {}
        self.near: dict[str, list[Placement]] = {}  # a wide photo has nothing to add to these
        for p in self.db.scalars(
            select(Placement).where(
                Placement.library_id == self.library_id,
                Placement.compartment_id.in_([uuid.UUID(c) for c in scope]),
            )
        ):
            box = Box.model_validate(p.box) if p.box else None
            copy = self.db.get(Copy, p.copy_id) if p.copy_id else None
            picture = {"spine": copy.spine_image} if copy else {}
            previous.append(_placement_state(p) | picture)
            if p.copy_id is not None or not self._covered(str(p.compartment_id), box):
                continue
            if box and self.provisional and not p.provisional and p.kind != ItemKind.NON_BOOK:
                self.near.setdefault(str(p.compartment_id), []).append(p)
                continue
            if box and (p.kind == ItemKind.NON_BOOK or self._answer(p)):
                self.stood.setdefault(str(p.compartment_id), []).append(p)
                continue
            if p.detection_id:
                for review in self.db.scalars(
                    select(ReviewItem).where(
                        ReviewItem.detection_id == p.detection_id,
                        ReviewItem.status == ReviewStatus.OPEN,
                    )
                ):
                    review.status = ReviewStatus.SKIPPED
                    review.resolution = {"superseded_by_scan": str(self.scan.id)}
            self.db.delete(p)
        self.scan.previous = previous
        self.db.flush()

    def _answer(self, p: Placement) -> ReviewItem | None:
        """What a person said about an item: that it is no book, or that they don't know either."""
        return self.db.scalar(
            select(ReviewItem)
            .where(ReviewItem.detection_id == p.detection_id, ReviewItem.resolved_by.is_not(None))
            .limit(1)
        )

    def _seen_nearer(self, item: Seen, cid: str) -> Placement | None:
        """The unnamed spine in this spot that was photographed from close by before."""
        here = self.near.get(cid, [])
        if item.box is None or not here:
            return None
        best = max(here, key=lambda p: item.box.iou(Box.model_validate(p.box)))
        if item.box.iou(Box.model_validate(best.box)) < 0.4:
            return None
        here.remove(best)
        return best

    def _stood_here(self, item: Seen, cid: str) -> Placement | None:
        """The same thing on an earlier scan. Spines stand close together."""
        here = self.stood.get(cid, [])
        if item.box is None or not here:
            return None
        shares = [item.box.iou(Box.model_validate(p.box)) for p in here]
        best = max(range(len(here)), key=shares.__getitem__)
        return here.pop(best) if shares[best] >= 0.5 else None

    def _ornaments(self, items: Sequence[Seen], cid: str) -> None:
        """They keep their names, which may be ones the family gave them. Which one of before each
        of them is, is decided for all together, or a new one takes the name of its neighbour."""
        here = self.stood.get(cid, [])
        names = {p.id: self._names(p) for p in here}
        pairs = [(self._is_it(item, p, names), n, p) for n, item in enumerate(items) for p in here]
        was: dict[int, Placement] = {}
        for _, n, p in sorted((pair for pair in pairs if pair[0]), key=lambda pair: pair[0]):
            if n not in was and p in here:
                was[n] = p
                here.remove(p)
        for n, item in enumerate(items):
            old = was.get(n)
            name = old.label if old and old.kind == ItemKind.NON_BOOK else None
            placement = self._place(item, cid, 0, stood=old)
            placement.label = name or placement.label

    def _names(self, p: Placement) -> list[str]:
        """What an ornament is called, and what the last photo of it showed."""
        was = self.db.get(Detection, p.detection_id) if p.detection_id else None
        return [n for n in (p.label, _thing(was) if was else None) if n and n != NAMELESS]

    def _is_it(
        self, item: Seen, p: Placement, names: dict[uuid.UUID, list[str]]
    ) -> tuple[int, float] | None:
        """Whether an ornament is the one that stood here, the surest first: it is in its old place,
        it is called the same, it is called something else but in that very place, or it has moved a
        little. With how far it is from there. A "blue vase" may be the vase, but not when another
        one is called just that."""
        if item.box is None:
            return None
        box, is_ornament = Box.model_validate(p.box), p.kind == ItemKind.NON_BOOK
        thing = _thing(self.detections[item.id])
        called = [k for k, known in names.items() if _is_called(thing, known)]
        other = bool(called) and p.id not in called
        same = _same_thing(thing, names[p.id])
        there, far = item.box.iou(box) >= 0.3, _apart(item.box, box)
        if there and same is not False and not other:
            return 1, far
        if same and is_ornament and not other:
            return 2, far
        if there:
            return 3, far
        near = far < 0.6 * max(box.width, box.height)
        if near and is_ornament and same is not False:
            return 4, far
        return (5, far) if same and is_ornament else None

    def _settled(self, item: Seen, cid: str, order: int) -> bool:
        """Somebody already said what this is, or that nobody knows. Don't ask that again."""
        d, decision = self.detections[item.id], self.decisions[item.id]
        old = self._stood_here(item, cid)
        if old is None:
            return False
        answer = self._answer(old)
        name = old.label
        asked = (answer.question.get("candidate") or {}).get("title") if answer else None
        idea = decision.candidate.title if decision.candidate else None
        ornament = old.kind == ItemKind.NON_BOOK
        if answer is None or (not ornament and idea and idea != asked):
            self.stood[cid].append(old)
            return False
        self._place(item, cid, 0 if ornament else order, stood=old)
        if ornament:
            old.kind, old.label = ItemKind.NON_BOOK, name
            self.books -= 1
        else:
            entry = {"type": "needs_photo", "compartment": cid, "placement": str(old.id)}
            self.entries.append(entry | ({"title": name} if name else {}))
            self.need_photo += 1
        self.db.add(
            ReviewItem(
                library_id=self.library_id,
                detection_id=d.id,
                status=answer.status,
                question=answer.question,
                resolution=answer.resolution,
                resolved_by=answer.resolved_by,
                resolved_at=answer.resolved_at,
            )
        )
        return True

    def _place(
        self,
        item: Seen,
        cid: str,
        order: int,
        copy: Copy | None = None,
        *,
        stood: Placement | None = None,
    ) -> Placement:
        d = self.detections[item.id]
        placement = self.placed.get(str(copy.id)) if copy else stood
        if placement is None:
            placement = Placement(library_id=self.library_id)
            self.db.add(placement)
        better_picture = not placement.image or self._is_better(d, placement)
        placement.compartment_id = uuid.UUID(cid)
        placement.copy_id = copy.id if copy else None
        placement.kind = item.kind if item.kind != ItemKind.UNKNOWN else ItemKind.BOOK
        placement.box, placement.lean_deg = d.box_face, d.lean_deg
        if placement.box:
            placement.size = d.size
        placement.orientation, placement.reading_order = d.orientation, order
        if better_picture:
            placement.image, placement.colour = d.image or placement.image, d.colour
            placement.detection_id = d.id
            placement.provisional, placement.detail = self.provisional, d.detail
        placement.scan_session_id = self.scan.id
        placement.placed_at = datetime.now(UTC)
        if copy is not None:
            d.copy_id = copy.id
            placement.label = placement.confidence = None
            self.placed[str(copy.id)] = placement
        else:
            placement.label, placement.confidence = self._label(item), item.confidence
        return placement

    def _is_better(self, d: Detection, p: Placement) -> bool:
        """Whether to keep the new picture of a book. One from close by is never given up for one
        from afar. Of two from the same distance the newest counts, unless it is less sharp."""
        if self.provisional != p.provisional:
            return not self.provisional
        return not (d.detail and p.detail and d.detail * SHARPER < p.detail)

    def _label(self, item: Seen) -> str | None:
        d, decision = self.detections[item.id], self.decisions[item.id]
        if item.kind == ItemKind.NON_BOOK:
            return _thing(d)
        reading = d.readings[0] if d.readings else {}
        guess = decision.candidate.title if decision.candidate else None
        text = guess or reading.get("title") or reading.get("visible_text")
        return spine_line(text)[:200] or None if text else None

    def _event(
        self, copy: Copy, kind: EventKind, before: dict[str, Any] | None, note: str | None = None
    ) -> None:
        p = self.placed.get(str(copy.id))
        self.db.add(
            LocationEvent(
                library_id=self.library_id,
                copy_id=copy.id,
                kind=kind,
                compartment_id=p.compartment_id if p else None,
                box=p.box if p else None,
                orientation=p.orientation if p else None,
                reading_order=p.reading_order if p else None,
                scan_session_id=self.scan.id,
                user_id=self.scan.user_id,
                before=before,
                note=note,
            )
        )

    def _known(self, item: Seen, cid: str, order: int, copy_id: str) -> None:
        copy = self.db.get_one(Copy, uuid.UUID(copy_id))
        placement = self.placed.get(copy_id)
        before = before_state(copy, placement)
        moved = placement is None or str(placement.compartment_id) != cid
        self._place(item, cid, order, copy)
        d = self.detections[item.id]
        if copy.spine_image is None or self.placed[copy_id].detection_id == d.id:
            copy.spine_image = d.image or copy.spine_image
            if d.readings and d.readings[0].get("visible_text"):
                copy.spine_text = d.readings[0]["visible_text"]
        if copy.status != CopyStatus.ON_SHELF:
            kind = EventKind.RETURNED if copy.status == CopyStatus.LENT else EventKind.FOUND
            copy.status = CopyStatus.ON_SHELF
            close_loans(self.db, copy)
            self._event(copy, kind, before)
        elif placement is None or before["placement"] is None:
            self._event(copy, EventKind.FOUND, before)
        elif moved:
            self._event(copy, EventKind.MOVED, before)

    def _new(self, item: Seen, cid: str, order: int, *, again: bool = False) -> None:
        d, decision = self.detections[item.id], self.decisions[item.id]
        reading = final_reading(d)
        book = decision.candidate or BookCandidate(
            source="catalog", title=item.title or "Untitled", work_id=decision.work_id
        )
        copy = save_copy(
            self.db,
            self.library_id,
            book,
            reading,
            confidence=decision.confidence,
            spine_image=d.image,
        )
        if near := self._seen_nearer(item, cid):
            self.db.delete(near)  # it has a name now
        self._place(item, cid, order, copy)
        self._event(copy, EventKind.PLACED, None)
        entry = {"type": "new", "compartment": cid, "copy": str(copy.id), "title": book.title}
        self.entries.append({**entry, "again": True} if again else entry)

    def _unidentified(self, item: Seen, cid: str, order: int) -> None:
        if self._settled(item, cid, order):
            return
        if near := self._seen_nearer(item, cid):
            near.reading_order = order
            self.unchanged += 1
            return
        d, decision = self.detections[item.id], self.decisions[item.id]
        placement = self._place(item, cid, order)
        self.db.flush()
        entry = {
            "type": "needs_photo",
            "compartment": cid,
            "placement": str(placement.id),
            "title": placement.label,
        }
        shortlist, rationale = d.candidates, decision.rationale
        doubted = ours = self.in_doubt.get(item.id)
        if ours is not None:
            decision.outcome, d.status = Outcome.REVIEW, DetectionStatus.NEEDS_REVIEW
            title = self._title(ours)
            ours = BookCandidate(
                source="catalog",
                title=title,
                authors=work_authors(self.db, ours.work_id),
                work_id=str(ours.work_id),
            )
            shortlist = [ours.model_dump(mode="json", exclude_defaults=True), *shortlist]
            rationale = f"{title} stood in this spot, and looked the same"
        if decision.outcome == Outcome.REVIEW and not self.provisional:
            review = ReviewItem(
                library_id=self.library_id,
                detection_id=d.id,
                question={
                    "candidate": decision.candidate.model_dump(mode="json", exclude_defaults=True)
                    if decision.candidate
                    else None,
                    "shortlist": shortlist,
                    "confidence": decision.confidence,
                    "rationale": rationale,
                },
                agent_state=decision.agent_state or {},
            )
            self.db.add(review)
            self.db.flush()
            entry |= {"type": "to_review", "review": str(review.id)}
            if doubted is not None:
                entry["stood"] = str(doubted.id)
            self.to_review += 1
        else:
            self.need_photo += 1
        self.entries.append(entry)

    def _moves_and_losses(self, report: ChangeReport, library: dict[str, KnownCopy]) -> None:
        for cid, changes in report.compartments.items():
            for copy_id in changes.not_seen:
                copy = self.db.get_one(Copy, uuid.UUID(copy_id))
                if copy.status in (CopyStatus.OUT, CopyStatus.LENT):
                    continue  # somebody has it, and its place is kept for it
                placement = self.placed.pop(copy_id, None)
                before = before_state(copy, placement)
                misread = placement is not None and placement.provisional and not copy.confirmed
                if misread and self.provisional and not self._sees_more(cid, placement):
                    self.placed[copy_id] = placement
                    continue  # two wide photos may well disagree; keep the first
                nearer = self.provisional and placement is not None and not misread
                if nearer and not self._taken(cid, placement):
                    self.placed[copy_id] = placement
                    continue  # overlooked from afar, which doesn't mean that it is gone
                if placement is not None:
                    self.db.delete(placement)
                title = self._title(copy)
                if misread:
                    # It was only ever read from a wide photo; a closer or sharper one knows better.
                    copy.status = CopyStatus.REMOVED
                    self._event(copy, EventKind.REMOVED, before, "misread from the wide photo")
                    self.entries.append({"type": "corrected", "compartment": cid, "title": title})
                else:
                    copy.status = CopyStatus.MISSING
                    self._event(copy, EventKind.NOT_SEEN, before)
                    if any(e.get("stood") == copy_id for e in self.entries):
                        continue  # the question about its spot says so; see update_report
                    self.entries.append(
                        {"type": "not_seen", "compartment": cid, "copy": copy_id, "title": title}
                    )
            for kind, moves in (("moved_in", changes.moved_in), ("found", changes.found)):
                for move in moves:
                    copy_id = move if isinstance(move, str) else move.copy_id
                    copy = self.db.get_one(Copy, uuid.UUID(copy_id))
                    entry = {
                        "type": kind,
                        "compartment": cid,
                        "copy": copy_id,
                        "title": self._title(copy),
                    }
                    if not isinstance(move, str):
                        entry["from"] = move.from_compartment_id
                    self.entries.append(entry)
            for copy_id in changes.moved_within:
                copy = self.db.get_one(Copy, uuid.UUID(copy_id))
                self.entries.append(
                    {
                        "type": "moved_within",
                        "compartment": cid,
                        "copy": copy_id,
                        "title": self._title(copy),
                    }
                )
        self.db.flush()

    def _taken(self, cid: str, p: Placement) -> bool:
        """Whether this scan found another book in this very spot."""
        if not p.box:
            return False
        box = Box.model_validate(p.box)
        return any(
            other is not p
            and str(other.compartment_id) == cid
            and other.scan_session_id == self.scan.id
            and other.box
            and Box.model_validate(other.box).iou(box) >= 0.5
            for other in self.placed.values()
        )

    def _sees_more(self, cid: str, p: Placement) -> bool:
        """Whether this scan shows the shelf clearly sharper than the photo ``p`` was seen in."""
        seen = [
            d.detail for d in self.detections.values() if d.detail and str(d.compartment_id) == cid
        ]
        return bool(seen and p.detail) and float(np.median(seen)) >= SHARPER * p.detail

    def _title(self, copy: Copy) -> str:
        work = self.db.get(Work, copy.work_id) if copy.work_id else None
        return work.title if work else "Untitled"

    def _report(self, report: ChangeReport) -> dict[str, Any]:
        counts: dict[str, int] = {}
        for entry in self.entries:
            counts[entry["type"]] = counts.get(entry["type"], 0) + 1
        counts["unchanged"] = self.unchanged + sum(
            len(c.unchanged) for c in report.compartments.values()
        )
        if self.too_far:
            counts["far"] = self.too_far
        failed = self.db.scalars(
            select(Capture.id).where(
                Capture.scan_session_id == self.scan.id, Capture.status == CaptureStatus.FAILED
            )
        ).all()
        return {
            "counts": counts,
            "entries": self.entries,
            "compartments": sorted(self.scan.scope, key=lambda c: self.labels.get(c, c)),
            "books": self.books,
            "note": self._note(),
            "failed_photos": len(failed),
            "unplaced_photos": sum(
                1 for c in self.captures.values() if not (c.homography or c.compartment_id)
            ),
        }

    def _note(self) -> str | None:
        """What somebody should know about the photos, in words for the app."""
        said = []
        if self.wide and not self.captures:
            said.append(f"This shows more than one shelf. {CLOSER}")
        elif self.wide:
            some = "One photo shows" if len(self.wide) == 1 else f"{len(self.wide)} photos show"
            said.append(f"{some} more than one shelf. {CLOSER}")
        if self.homeless:
            some = (
                "a book that stands" if self.homeless == 1 else f"{self.homeless} books that stand"
            )
            said.append(f"I also saw {some} on none of these shelves.")
        return " ".join(said) or None


def _outline(c: Capture) -> Polygon | None:
    """What a photo shows, on the front of its bookcase."""
    if not c.homography:
        return None
    corners = [(0, 0), (c.width, 0), (c.width, c.height), (0, c.height)]
    try:
        shape = Polygon(map_points(corners, np.array(c.homography)))
    except ValueError:
        return None
    return shape if shape.is_valid else None


def _apart(a: Box, b: Box) -> float:
    return float(np.hypot(a.center[0] - b.center[0], a.center[1] - b.center[1]))


def _in_spot(box: Box, p: Placement) -> bool:
    was = Box.model_validate(p.box)
    return box.iou(was) >= 0.5 or _apart(box, was) < 0.6 * min(box.width, box.height)


def _rows[T: (Seen, Placement)](items: Sequence[tuple[T, Box]]) -> list[list[T]]:
    """The books that stand next to each other, or lie on each other, in reading order."""
    by_id = {str(item.id): item for item, _ in items}
    placed = [
        PlacedItem(id=str(i.id), box=box, orientation=i.orientation, lean_deg=i.lean_deg)
        for i, box in items
    ]
    return [[by_id[i] for i in group.item_ids] for group in group_items(placed)]


def _words(text: str | None) -> set[str]:
    """What is on a spine, without the small words."""
    return {w for w in fold(text or "").split() if w.isdigit() or (len(w) > 2 and w != "and")}


def _gap(shelf: Shape, box: Box) -> float:
    return float(shelf.shape().distance(rectangle(box.x0, box.y0, box.x1, box.y1)))


def _share(a: Box, b: Box) -> float:
    """How much of ``a`` is inside ``b``."""
    across = min(a.x1, b.x1) - max(a.x0, b.x0)
    down = min(a.y1, b.y1) - max(a.y0, b.y0)
    return max(0.0, across) * max(0.0, down) / (a.width * a.height or 1)


def _is_case(item: Seen, items: Sequence[Seen]) -> bool:
    """A box around books isn't one of them."""
    if item.box is None or item.kind == ItemKind.NON_BOOK:
        return False
    size = item.box.width * item.box.height
    inside = [
        i.box.width * i.box.height
        for i in items
        if i is not item
        and i.box
        and i.kind != ItemKind.NON_BOOK
        and _share(i.box, item.box) >= 0.9
    ]
    inside = [s for s in inside if s < 0.6 * size]
    return len(inside) > 1 and sum(inside) >= 0.5 * size


def _unbound(items: list[Seen]) -> list[Seen]:
    """A ribbon around a book makes two of it, one above the other: together no taller than the
    books beside it, and never with two titles."""
    upright = [
        i
        for i in items
        if i.box and i.kind != ItemKind.NON_BOOK and i.orientation == Orientation.UPRIGHT
    ]
    for top in upright:
        for low in upright:
            a, b = top.box, low.box
            if top is low or not (a and b) or not -10 < b.y0 - a.y1 < 30:
                continue
            if top.title and low.title and title_similarity(top.title, low.title) < 0.8:
                continue
            both = Box(x0=min(a.x0, b.x0), y0=a.y0, x1=max(a.x1, b.x1), y1=b.y1)
            beside = [i.box.height for i in upright if i.box and i is not top and i is not low]
            narrow = min(a.x1, b.x1) - max(a.x0, b.x0) < 0.8 * both.width
            if narrow or both.height > 1.1 * max(beside, default=0):
                continue
            keep, drop = (
                (top, low)
                if (bool(top.title), top.confidence) >= (bool(low.title), low.confidence)
                else (low, top)
            )
            book = keep.model_copy(update={"box": both, "merged_from": [drop.id]})
            return _unbound([book, *(i for i in items if i is not top and i is not low)])
    return items


def _thing(d: Detection) -> str | None:
    """What a photo showed that is no book."""
    reading = d.readings[0] if d.readings else {}
    text = reading.get("notes") or reading.get("title") or reading.get("visible_text")
    return _short_name(text) if text else None


def _is_called(name: str | None, known: Sequence[str]) -> bool:
    return bool(name) and any(title_similarity(name, n) >= 0.8 for n in known)


def _same_thing(name: str | None, known: Sequence[str]) -> bool | None:
    """Is an ornament that is called this the one with these names? A "wooden owl" is the owl. None
    when nobody can tell: it has no name, or half of one is the same."""
    if not name or name.lower() == NAMELESS or not known:
        return None
    if _is_called(name, known):
        return True
    said, *called = ({w for w in fold(n).split() if len(w) > 2} for n in (name, *known))
    if any(said and words and (said <= words or words <= said) for words in called):
        return True
    return None if said & set().union(*called) else False


def final_reading(d: Detection) -> SpineReading | None:
    if not d.readings:
        return None
    return SpineReading.model_validate({k: v for k, v in d.readings[0].items() if k != "look"})


def _at_edge(box: dict[str, Any] | None, capture: Capture) -> bool:
    if box is None or capture.kind == CaptureKind.OVERVIEW:
        return False
    mx, my = capture.width * 0.008, capture.height * 0.008
    return (
        box["x0"] <= mx
        or box["y0"] <= my
        or box["x1"] >= capture.width - mx
        or box["y1"] >= capture.height - my
    )


def day(at: datetime | None = None) -> date:
    """The date at home. Phones send times in UTC, where it is still yesterday for a while."""
    at = at or datetime.now(UTC)
    return at.date() if at.utcoffset() else at.astimezone().date()


def close_loans(db: Session, copy: Copy) -> None:
    for loan in db.scalars(select(Loan).where(Loan.copy_id == copy.id, Loan.returned_on.is_(None))):
        loan.returned_on = day()


def reopen_loan(db: Session, copy: Copy) -> None:
    """It turns out not to be back after all."""
    loan = db.scalar(
        select(Loan).where(Loan.copy_id == copy.id).order_by(Loan.created_at.desc()).limit(1)
    )
    if loan is not None:
        loan.returned_on = None


def _changed_since(
    db: Session, scan: ScanSession, copies: Iterable[uuid.UUID]
) -> Sequence[uuid.UUID]:
    """Which of these books were moved, lent or seen elsewhere after this scan."""
    return db.scalars(
        select(LocationEvent.copy_id)
        .distinct()
        .outerjoin(ScanSession, ScanSession.id == LocationEvent.scan_session_id)
        .where(
            LocationEvent.copy_id.in_(copies),
            LocationEvent.created_at > scan.completed_at,
            LocationEvent.kind != EventKind.UNDONE,
            or_(
                LocationEvent.scan_session_id.is_(None),
                and_(ScanSession.id != scan.id, ScanSession.status == ScanStatus.DONE),
            ),
        )
    ).all()


def _seen_by_others(db: Session, scan: ScanSession, copies: Iterable[uuid.UUID]) -> set[uuid.UUID]:
    """Which of these books are in the photos of another scan that still counts."""
    return set(
        db.scalars(
            select(Detection.copy_id)
            .join(Capture, Capture.id == Detection.capture_id)
            .join(ScanSession, ScanSession.id == Capture.scan_session_id)
            .where(
                Detection.copy_id.in_(copies),
                ScanSession.id != scan.id,
                ScanSession.status == ScanStatus.DONE,
            )
        )
    )


def what_stops_undo(db: Session, scans: Sequence[ScanSession]) -> dict[uuid.UUID, str]:
    """Which of these finished scans of one library can't be undone any more, and why."""
    scans = [s for s in scans if s.status == ScanStatus.DONE]
    if not scans:
        return {}
    named = {uuid.UUID(c) for s in scans for c in s.scope}
    there = {str(c) for c in db.scalars(select(Compartment.id).where(Compartment.id.in_(named)))}
    later = db.execute(
        select(ScanSession.completed_at, ScanSession.scope).where(
            ScanSession.library_id == scans[0].library_id,
            ScanSession.status == ScanStatus.DONE,
            ScanSession.completed_at > min(s.completed_at for s in scans),
        )
    ).all()
    out = {}
    for scan in scans:
        scope = set(scan.scope)
        if stays := (scan.change_report or {}).get("stays"):
            out[scan.id] = stays
        elif scope - there:
            out[scan.id] = "One of these shelves was removed since, so this scan has to stay"
        elif any(at > scan.completed_at and scope & set(other) for at, other in later):
            out[scan.id] = "A newer scan covers the same shelves; undo that one first"
    return out


def _wide_photos(unit_id: uuid.UUID) -> Select[tuple[Capture]]:
    """Photos of a whole bookcase that still count, the newest first."""
    return (
        select(Capture)
        .outerjoin(ScanSession, ScanSession.id == Capture.scan_session_id)
        .where(
            Capture.unit_id == unit_id,
            Capture.kind == CaptureKind.OVERVIEW,
            Capture.homography.is_not(None),
            or_(ScanSession.id.is_(None), ScanSession.status != ScanStatus.UNDONE),
        )
        .order_by(Capture.created_at.desc())
    )


def _undo(db: Session, scan: ScanSession, user_id: uuid.UUID | None) -> None:
    if why := what_stops_undo(db, [scan]).get(scan.id):
        raise ScanError(why)
    events = db.scalars(
        select(LocationEvent)
        .where(LocationEvent.scan_session_id == scan.id, LocationEvent.kind != EventKind.UNDONE)
        .order_by(LocationEvent.created_at.desc())
    ).all()
    restored = {s["copy_id"]: s for s in scan.previous if s["copy_id"]}
    touched: dict[uuid.UUID, dict[str, Any] | None] = {}
    for event in events:
        touched[event.copy_id] = event.before
    # Somebody lent it, moved it or took it along since: what they said goes for that book. One that
    # this scan added goes along with it all the same, unless a later scan saw it too.
    added = {copy_id for copy_id, before in touched.items() if before is None}
    changed = set(_changed_since(db, scan, {*touched, *map(uuid.UUID, restored)}))
    for copy_id in (changed - added) | _seen_by_others(db, scan, added):
        touched.pop(copy_id, None)
        restored.pop(str(copy_id), None)
        db.execute(
            update(Placement)
            .where(Placement.copy_id == copy_id, Placement.scan_session_id == scan.id)
            .values(scan_session_id=None)
        )
    for p in db.scalars(select(Placement).where(Placement.scan_session_id == scan.id)):
        db.delete(p)
    db.flush()
    for copy_id, before in touched.items():
        copy = db.get_one(Copy, copy_id)
        if before is None:  # this scan added it
            copy.status = CopyStatus.REMOVED
            db.execute(delete(Placement).where(Placement.copy_id == copy_id))
            close_loans(db, copy)
        else:
            copy.status = CopyStatus(before["status"])
            copy.spine_image = before.get("spine", copy.spine_image)
            if copy.status == CopyStatus.LENT:
                reopen_loan(db, copy)
            if before["placement"]:
                restored[str(copy_id)] = before["placement"]
        db.add(
            LocationEvent(
                library_id=scan.library_id,
                copy_id=copy_id,
                kind=EventKind.UNDONE,
                scan_session_id=scan.id,
                user_id=user_id,
                note="scan undone",
            )
        )
    still_there = {
        str(c)
        for c in db.scalars(
            select(Placement.copy_id).where(
                Placement.library_id == scan.library_id, Placement.copy_id.is_not(None)
            )
        )
    }
    for copy_id, state in restored.items():
        if "spine" in state:
            db.get_one(Copy, uuid.UUID(copy_id)).spine_image = state["spine"]
        # The bookcase it came from may have been removed since.
        if copy_id not in still_there and db.get(Compartment, uuid.UUID(state["compartment_id"])):
            db.add(restore_placement(scan.library_id, state))
    present = {
        str(d)
        for d in db.scalars(
            select(Placement.detection_id).where(Placement.library_id == scan.library_id)
        )
    }
    for state in scan.previous:
        if state["copy_id"] is None and state["detection_id"] not in present:
            item = restore_placement(scan.library_id, state)
            if state.get("id") and db.get(Placement, uuid.UUID(state["id"])) is None:
                item.id = uuid.UUID(state["id"])
            db.add(item)
    for review in db.scalars(
        select(ReviewItem).where(
            ReviewItem.library_id == scan.library_id,
            ReviewItem.resolution["superseded_by_scan"].astext == str(scan.id),
        )
    ):
        review.status, review.resolution = ReviewStatus.OPEN, None
    for review in db.scalars(
        select(ReviewItem)
        .join(Detection, Detection.id == ReviewItem.detection_id)
        .join(Capture, Capture.id == Detection.capture_id)
        .where(Capture.scan_session_id == scan.id, ReviewItem.status == ReviewStatus.OPEN)
    ):
        review.status, review.resolution = ReviewStatus.SKIPPED, {"scan_undone": True}
    # The photo before it is the map of the bookcase again.
    for unit in db.scalars(
        select(Unit)
        .join(Capture, Capture.id == Unit.overview_capture_id)
        .where(Capture.scan_session_id == scan.id)
    ):
        before = _wide_photos(unit.id).where(Capture.scan_session_id != scan.id)
        if earlier := db.scalar(before.limit(1)):
            unit.overview_capture_id = earlier.id
