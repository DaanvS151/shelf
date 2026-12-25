"""Scanning shelves, answering the questions that come out of it, and adding places."""

from __future__ import annotations

import asyncio
import json
import logging
import uuid
from collections.abc import Container, Sequence
from typing import Annotated, Any, Literal

from fastapi import APIRouter, File, Form, HTTPException, UploadFile
from pydantic import BaseModel, Field, TypeAdapter, ValidationError
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from shelf.ai.lens import LensBook
from shelf.ai.models import MODEL_TROUBLE
from shelf.api.deps import DbDep, RoomDep, ServicesDep, VisitorDep
from shelf.db.models import (
    Capture,
    CaptureKind,
    CaptureStatus,
    Compartment,
    Detection,
    DetectionStatus,
    Placement,
    ScanSession,
    ScanStatus,
    Unit,
)
from shelf.domain.types import BookCandidate, ItemKind
from shelf.imaging.frontview import photo_to_face
from shelf.imaging.io import load_image
from shelf.services.house import NewUnit, add_unit, keep_view, remove_unit
from shelf.services.in_hand import book_of, in_hand, is_placed, other_shelf
from shelf.services.lens import own
from shelf.services.library_view import LibraryView
from shelf.services.scans import (
    STOPPED,
    ScanError,
    UnknownPlaceError,
    open_photo,
    what_stops_undo,
)
from shelf.services.snapshot import question_for_the_app
from shelf.storage import FileKind

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/api", tags=["scanning"])

MAX_PHOTO_BYTES = 40 * 1024 * 1024
VIEW_MAX_SIDE, VIEW_QUALITY = 1600, 80  # it fills the top of a phone, and has to be there at once
CORNERS = TypeAdapter(list[tuple[float, float]])


def _is_a_front(corners: Sequence[tuple[float, float]]) -> bool:
    """Whether these can be the corners of something rectangular: four turns to the right."""
    if len(corners) != 4:
        return False
    turns = []
    for n, (x, y) in enumerate(corners):
        (x1, y1), (x2, y2) = corners[(n + 1) % 4], corners[(n + 2) % 4]
        turns.append((x1 - x) * (y2 - y1) - (y1 - y) * (x2 - x1))
    return all(turn > 1e-4 for turn in turns)


async def photo_bytes(file: UploadFile) -> bytes:
    data = await file.read(MAX_PHOTO_BYTES + 1)
    if len(data) > MAX_PHOTO_BYTES:
        raise HTTPException(413, "That photo is too large")
    return data


def _scan(db: Session, visitor: VisitorDep, scan_id: uuid.UUID) -> ScanSession:
    scan = db.get(ScanSession, scan_id)
    if scan is None or scan.library_id != visitor.library_id:
        raise HTTPException(404, "That scan doesn't exist")
    return scan


def _summary(
    db: Session, scan: ScanSession, photos: Sequence[Capture], stuck: Container[uuid.UUID]
) -> dict[str, Any]:
    """``stuck``: the scans that can't be undone any more."""
    report = scan.change_report or {}
    overview = bool(photos) and all(p.kind == CaptureKind.OVERVIEW for p in photos)
    lost = report.get("failed_photos", 0) + report.get("unplaced_photos", 0)
    if scan.status == ScanStatus.DONE and not overview:
        waiting = [p for p in photos if not _is_used(p)]  # some may have been left out since
        seen = _seen(db, waiting)
        lost = sum(not in_hand(p, seen[p.id]) for p in waiting)
    entries = report.get("entries", [])
    again = sum(e["type"] == "new" and bool(e.get("again")) for e in entries)
    return {
        "id": str(scan.id),
        "status": scan.status.value,
        "kind": scan.kind.value,
        "started": scan.created_at.isoformat(),
        "finished": scan.completed_at.isoformat() if scan.completed_at else None,
        "photos": len(photos),
        "counts": report.get("counts", {}) | ({"again": again} if again else {}),
        "shelves": report.get("compartments", []),
        "lost": lost,
        "books": report.get("books"),
        "note": report.get("note"),
        "overview": overview,
        "undoable": scan.status == ScanStatus.DONE and scan.id not in stuck,
    }


def _seen(db: Session, photos: Sequence[Capture]) -> dict[uuid.UUID, list[Detection]]:
    """What was seen on each of these photos."""
    seen: dict[uuid.UUID, list[Detection]] = {p.id: [] for p in photos}
    if seen:
        rows = select(Detection).where(Detection.capture_id.in_(seen))
        for d in db.scalars(rows.order_by(Detection.reading_order, Detection.id)):
            seen[d.capture_id].append(d)
    return seen


def _is_used(p: Capture) -> bool:
    """When its scan is over: a shelf was compared with it, so it belongs to that scan for good."""
    return p.status == CaptureStatus.DONE and is_placed(p) and not (p.quality or {}).get("aside")


def scan_card(db: Session, scan: ScanSession, view: LibraryView | None = None) -> dict[str, Any]:
    """A scan with its photos, what was seen in them, and what it changed. With the library also
    whether we have the books in somebody's hand."""
    photos = db.scalars(
        select(Capture).where(Capture.scan_session_id == scan.id).order_by(Capture.created_at)
    ).all()
    seen = _seen(db, photos)
    captures = [_capture_card(p, seen[p.id]) for p in photos]
    for p, photo in zip(photos, captures, strict=True):
        held = in_hand(p, seen[p.id])
        if held is not None and view is not None:
            photo["loose"] = [_verdict(d, view) for d in held]
        if scan.status == ScanStatus.DONE:
            photo["left"] = (not held and not _is_used(p)) or None
            photo["elsewhere"] = (p.quality or {}).get("aside")
        elif held is None and view is not None:
            photo["elsewhere"] = _elsewhere(p, seen[p.id], view)
    return {
        **_summary(db, scan, photos, what_stops_undo(db, [scan])),
        "captures": captures,
        "entries": (scan.change_report or {}).get("entries", []),
    }


def _capture_card(p: Capture, seen: Sequence[Detection] = ()) -> dict[str, Any]:
    waits = p.status == CaptureStatus.QUEUED and (p.error or "").startswith("LocalModelUnavailable")
    stopped = p.status == CaptureStatus.FAILED and p.error == STOPPED
    error = None
    if p.status == CaptureStatus.FAILED:
        error = "Something went wrong at home while I was reading it"
    if stopped:
        error = "You stopped before it was read"
    return {
        "id": str(p.id),
        "status": p.status.value,
        "error": error,
        "stopped": stopped or None,
        "waiting": waits or None,  # for the model at home
        "image": p.image,
        "width": p.width,
        "height": p.height,
        "unit": str(p.unit_id) if p.unit_id else None,
        "shelf": str(p.compartment_id) if p.compartment_id else None,
        "quality": p.quality,
        "placed": p.status == CaptureStatus.DONE and is_placed(p),
        "found": sum(d.item_kind != ItemKind.NON_BOOK for d in seen) or None,
        "spines": [s for d in seen if (s := _outline(p, d))] or None,
    }


_SURENESS = {
    DetectionStatus.CONFIRMED: "sure",
    DetectionStatus.READ: "sure",
    DetectionStatus.NEEDS_REVIEW: "unsure",
    DetectionStatus.NOT_A_BOOK: "object",
}


def _outline(photo: Capture, d: Detection) -> dict[str, Any] | None:
    """Where something is in the photo, as parts of its size, and what it was read as."""
    if not d.box_image:
        return None
    x0, y0, x1, y1 = (d.box_image[k] for k in ("x0", "y0", "x1", "y1"))
    quad = d.box_image.get("quad") or [(x0, y0), (x1, y0), (x1, y1), (x0, y1)]
    state = "object" if d.item_kind == ItemKind.NON_BOOK else _SURENESS.get(d.status, "unread")
    reading = d.readings[0] if d.readings else {}
    known = book_of(d) if state == "sure" else reading
    return {
        "quad": [[round(x / photo.width, 4), round(y / photo.height, 4)] for x, y in quad],
        "title": known.get("title"),
        "state": state,
    }


@router.get("/scans")
def scans(visitor: VisitorDep, db: DbDep) -> list[dict[str, Any]]:
    """Recent scans, newest first. Empty ones that were never used are left out."""
    used = select(Capture.scan_session_id).where(Capture.scan_session_id.is_not(None))
    rows = db.scalars(
        select(ScanSession)
        .where(ScanSession.library_id == visitor.library_id, ScanSession.id.in_(used))
        .order_by(ScanSession.created_at.desc())
        .limit(30)
    ).all()
    photos: dict[uuid.UUID, list[Capture]] = {s.id: [] for s in rows}
    for photo in db.scalars(select(Capture).where(Capture.scan_session_id.in_(photos))):
        if photo.scan_session_id:
            photos[photo.scan_session_id].append(photo)
    stuck = what_stops_undo(db, rows)
    return [_summary(db, s, photos[s.id], stuck) for s in rows]


@router.post("/scans")
def start(services: ServicesDep, visitor: VisitorDep, db: DbDep) -> dict[str, Any]:
    """Start a scan, or carry on with this person's open one."""
    open_scan = _open_scan(db, visitor)
    if open_scan is not None:
        return scan_card(db, open_scan)
    scan_id = services.scans.start(visitor.library_id, visitor.user_id)
    return scan_card(db, db.get_one(ScanSession, scan_id))


def _open_scan(db: Session, visitor: VisitorDep) -> ScanSession | None:
    return db.scalar(
        select(ScanSession)
        .where(
            ScanSession.library_id == visitor.library_id,
            ScanSession.user_id == visitor.user_id,
            ScanSession.status == ScanStatus.OPEN,
        )
        .order_by(ScanSession.created_at.desc())
        .limit(1)
    )


@router.get("/scans/{scan_id}")
def scan(scan_id: uuid.UUID, visitor: VisitorDep, db: DbDep, room: RoomDep) -> dict[str, Any]:
    view = room.current(visitor.library_id, visitor.user_id).view
    return scan_card(db, _scan(db, visitor, scan_id), view)


def _verdict(d: Detection, view: LibraryView) -> dict[str, Any]:
    """A book in somebody's hand: do we have it?"""
    book, ours = book_of(d), (d.decision or {}).get("work_id")
    title, authors = book["title"], book.get("authors") or []
    if view.copies.get(ours):  # recognised, whatever was read on it
        title, authors = view.works[ours]["title"], view.author_names(ours)
    answer = own(LensBook(title=title, authors=authors, confidence=1), view, ours)
    is_record = "source" in book  # and not just what was read
    if answer["verdict"] in ("new", "missing", "wished") and is_record:
        answer |= {
            "book": {k: v for k, v in book.items() if v not in (None, [])},
            "year": book.get("publish_year"),
        }
    return answer | {"colour": d.colour}


def _elsewhere(p: Capture, seen: Sequence[Detection], view: LibraryView) -> str | None:
    def stand(work: str) -> list[str]:
        return [i["shelf"] for c in view.copies[work] if (i := view.items.get(c["id"]))]

    return other_shelf(p, seen, stand)


@router.post("/scans/{scan_id}/photos")
async def add_photo(
    scan_id: uuid.UUID,
    services: ServicesDep,
    visitor: VisitorDep,
    photo: Annotated[UploadFile, File()],
    shelf: Annotated[uuid.UUID | None, Form()] = None,
) -> dict[str, Any]:
    """One close-up. Reading starts at once, while the person takes the next photo."""
    data = await photo_bytes(photo)

    def store() -> uuid.UUID:
        with services.sessions() as db:
            _scan(db, visitor, scan_id)
            if shelf is not None:
                _own_shelf(db, visitor, shelf)
        return services.scans.add_photo(scan_id, data, compartment_id=shelf)

    capture_id = await asyncio.to_thread(store)
    await services.jobs.photo_added(capture_id)
    with services.sessions() as db:
        return _capture_card(db.get_one(Capture, capture_id))


class Shows(BaseModel):
    shelf: uuid.UUID | None = None
    hand: bool = False  # a book that somebody holds or has put down


@router.post("/scans/{scan_id}/photos/{capture_id}/shelf")
async def set_shelf(
    scan_id: uuid.UUID,
    capture_id: uuid.UUID,
    body: Shows,
    services: ServicesDep,
    visitor: VisitorDep,
) -> dict[str, Any]:
    """Say what a photo shows, when that couldn't be worked out from the photo. Without a shelf a
    photo that couldn't be read is only tried again. When its scan is over, and nothing came of
    it, it goes to the scan that is open; the answer says in which it is now."""

    def save() -> tuple[uuid.UUID, bool]:
        with services.sessions() as db:
            capture = _photo(db, _scan(db, visitor, scan_id), capture_id)
            if body.shelf:
                _own_shelf(db, visitor, body.shelf)
            over = db.get_one(ScanSession, scan_id).status == ScanStatus.DONE
            if (
                over
                and _is_used(capture)
                and not in_hand(capture, _seen(db, [capture])[capture_id])
            ):
                raise HTTPException(409, "This scan is already finished")
            opened = _open_scan(db, visitor) if over else None
            here = opened.id if opened else scan_id
        if over and opened is None:
            here = services.scans.start(visitor.library_id, visitor.user_id)
        with services.sessions.begin() as db:
            capture = db.get_one(Capture, capture_id, with_for_update=True)
            capture.scan_session_id = here
            if body.shelf or body.hand:
                shows = "shelf" if body.shelf else "hand"
                capture.quality = {**(capture.quality or {}), "shows": shows, "aside": None}
            read = capture.status == CaptureStatus.DONE and body.hand
        if not read:
            services.scans.read_again(here, capture_id, body.shelf)
        return here, not read

    here, again = await asyncio.to_thread(save)
    if again:
        await services.jobs.photo_added(capture_id)
    with services.sessions() as db:
        return _capture_card(db.get_one(Capture, capture_id)) | {"scan": str(here)}


def _photo(db: Session, scan: ScanSession, capture_id: uuid.UUID) -> Capture:
    capture = db.get(Capture, capture_id)
    if capture is None or capture.scan_session_id != scan.id:
        raise HTTPException(404, "That photo isn't part of this scan")
    return capture


@router.delete("/scans/{scan_id}/photos/{capture_id}")
def drop_photo(
    scan_id: uuid.UUID, capture_id: uuid.UUID, visitor: VisitorDep, db: DbDep
) -> dict[str, bool]:
    """Leave out a photo that turned out blurry, or that nothing came of."""
    scan = _scan(db, visitor, scan_id)
    capture = _photo(db, scan, capture_id)
    over = scan.status not in (ScanStatus.OPEN, ScanStatus.FAILED)
    if over and (scan.status != ScanStatus.DONE or _is_used(capture)):
        raise HTTPException(409, "This scan is already finished")
    capture.scan_session_id = None
    return {"ok": True}


@router.post("/scans/{scan_id}/finish")
async def finish(scan_id: uuid.UUID, services: ServicesDep, visitor: VisitorDep) -> dict[str, Any]:
    with services.sessions() as db:
        _scan(db, visitor, scan_id)
    await services.jobs.finish_scan(scan_id)
    with services.sessions() as db:
        return scan_card(db, db.get_one(ScanSession, scan_id))


class Stop(BaseModel):
    keep: bool  # what was read, or nothing of it


@router.post("/scans/{scan_id}/stop")
async def stop(
    scan_id: uuid.UUID, body: Stop, services: ServicesDep, visitor: VisitorDep
) -> dict[str, Any]:
    """Break it off halfway."""
    with services.sessions() as db:
        _scan(db, visitor, scan_id)
    await services.jobs.stop_scan(scan_id, visitor.user_id, body.keep)
    with services.sessions() as db:
        return scan_card(db, db.get_one(ScanSession, scan_id))


@router.post("/scans/{scan_id}/undo")
def undo(
    scan_id: uuid.UUID, services: ServicesDep, visitor: VisitorDep, db: DbDep
) -> dict[str, bool]:
    _scan(db, visitor, scan_id)
    services.scans.undo(scan_id, visitor.user_id)
    return {"ok": True}


# --------------------------------------------------------------------------- questions


class Answer(BaseModel):
    book: BookCandidate | None = None  # default: what was proposed


class NotABook(BaseModel):
    label: str | None = Field(default=None, max_length=200)


class Hint(BaseModel):
    text: str = Field(min_length=2, max_length=500)


def _own_item(db: Session, visitor: VisitorDep, item_id: uuid.UUID) -> None:
    placement = db.get(Placement, item_id)
    if placement is None or placement.library_id != visitor.library_id:
        raise ScanError("That item is no longer there; a newer scan replaced it")


@router.post("/shelves/{shelf_id}/look-again")
async def look_again(
    shelf_id: uuid.UUID, services: ServicesDep, visitor: VisitorDep
) -> dict[str, bool]:
    """Have the detective go along the spines on this shelf that still have no name."""

    def ours() -> bool:
        with services.sessions() as db:
            shelf = db.get(Compartment, shelf_id)
            unit = db.get(Unit, shelf.unit_id) if shelf else None
            return unit is not None and unit.library_id == visitor.library_id

    if not await asyncio.to_thread(ours):
        raise HTTPException(404, "That shelf doesn't exist")
    if not await services.jobs.investigate(visitor.library_id, shelf_id):
        raise HTTPException(409, "No model was chosen for looking again")
    return {"ok": True}


@router.post("/items/{item_id}/accept")
async def accept(
    item_id: uuid.UUID, body: Answer, services: ServicesDep, visitor: VisitorDep
) -> dict[str, Any]:
    """This item is that book."""

    def save() -> uuid.UUID:
        with services.sessions() as db:
            _own_item(db, visitor, item_id)
        return services.reviews.accept(item_id, visitor.user_id, body.book)

    copy_id = await asyncio.to_thread(save)
    await services.jobs.enrich(visitor.library_id)
    return {"copy": str(copy_id)}


@router.post("/items/{item_id}/not-a-book")
def not_a_book(
    item_id: uuid.UUID, body: NotABook, services: ServicesDep, visitor: VisitorDep, db: DbDep
) -> dict[str, bool]:
    _own_item(db, visitor, item_id)
    services.reviews.not_a_book(item_id, visitor.user_id, body.label)
    return {"ok": True}


@router.post("/items/{item_id}/skip")
def skip(
    item_id: uuid.UUID, services: ServicesDep, visitor: VisitorDep, db: DbDep
) -> dict[str, bool]:
    _own_item(db, visitor, item_id)
    services.reviews.skip(item_id, visitor.user_id)
    return {"ok": True}


@router.post("/items/{item_id}/hint")
async def hint(
    item_id: uuid.UUID, body: Hint, services: ServicesDep, visitor: VisitorDep
) -> dict[str, Any]:
    """The person knows something the checker didn't; ask it to look again."""
    with services.sessions() as db:
        _own_item(db, visitor, item_id)
    try:
        answer = await services.reviews.hint(item_id, visitor.user_id, body.text)
    except MODEL_TROUBLE as exc:
        logger.warning("the checker couldn't look again: %r", exc)
        raise ScanError("The checker can't be reached right now. Try again in a moment.") from exc
    if "copy" in answer:
        await services.jobs.enrich(visitor.library_id)
    if "copy" in answer or "prop" in answer:
        return answer
    return {"question": question_for_the_app(answer)}


# ------------------------------------------------------------------------------ places


def _own_shelf(db: Session, visitor: VisitorDep, compartment_id: uuid.UUID) -> Compartment:
    compartment = db.get(Compartment, compartment_id)
    if compartment is None or db.get_one(Unit, compartment.unit_id).library_id != (
        visitor.library_id
    ):
        raise ScanError("That shelf doesn't exist")
    return compartment


@router.post("/units")
async def new_unit(
    services: ServicesDep,
    visitor: VisitorDep,
    place: Annotated[str, Form(description="NewUnit as JSON")],
    corners: Annotated[str | None, Form(description="Four corners, 0..1, clockwise")] = None,
    photo: Annotated[UploadFile | None, File()] = None,
) -> dict[str, Any]:
    """A new bookcase, shelf or box, with or without a photo of the whole thing."""
    try:
        new = NewUnit.model_validate_json(place)
        points = CORNERS.validate_python(json.loads(corners)) if corners else None
    except (ValidationError, ValueError) as exc:
        raise HTTPException(422, "The description of this place isn't complete") from exc
    if points is not None and not _is_a_front(points):
        raise HTTPException(422, "Mark all four corners, clockwise from the top left")
    data = await photo_bytes(photo) if photo else None

    def create() -> tuple[uuid.UUID, uuid.UUID | None, uuid.UUID | None]:
        picture = (
            open_photo(data, whole=True) if data is not None else None
        )  # before anything is saved
        size = (picture.shape[1], picture.shape[0]) if picture is not None else None
        pixels = [(x * size[0], y * size[1]) for x, y in points] if points and size else None
        with services.sessions.begin() as db:
            unit, _ = add_unit(db, visitor.library_id, new, corners=pixels, photo_size=size)
            unit_id, width, height = unit.id, unit.width_mm, unit.height_mm
        if picture is None or pixels is None:
            return unit_id, None, None
        scan_id = services.scans.start(visitor.library_id, visitor.user_id)
        capture_id = services.scans.add_photo(
            scan_id,
            picture,
            unit_id=unit_id,
            kind=CaptureKind.OVERVIEW,
            to_face=photo_to_face(pixels, (0, 0, width, height)).tolist(),
        )
        return unit_id, scan_id, capture_id

    unit_id, scan_id, capture_id = await asyncio.to_thread(create)
    if scan_id and capture_id:
        await services.jobs.photo_added(capture_id)
        await services.jobs.finish_scan(scan_id)
    return {"unit": str(unit_id), "scan": str(scan_id) if scan_id else None}


@router.post("/units/{unit_id}/photo")
async def whole_again(
    unit_id: uuid.UUID,
    services: ServicesDep,
    visitor: VisitorDep,
    photo: Annotated[UploadFile, File()],
    corners: Annotated[str | None, Form(description="Four corners, 0..1, clockwise")] = None,
) -> dict[str, Any]:
    """A better photo of a whole bookcase that is in the library already."""
    try:
        points = CORNERS.validate_python(json.loads(corners)) if corners else None
    except (ValidationError, ValueError) as exc:
        raise HTTPException(422, "Mark all four corners, clockwise from the top left") from exc
    if points is not None and not _is_a_front(points):
        raise HTTPException(422, "Mark all four corners, clockwise from the top left")
    data = await photo_bytes(photo)

    def start() -> tuple[uuid.UUID, uuid.UUID] | None:
        picture = open_photo(data, whole=True)
        height, width = picture.shape[:2]
        try:
            return services.scans.whole_again(
                visitor.library_id,
                unit_id,
                picture,
                visitor.user_id,
                corners=[(x * width, y * height) for x, y in points] if points else None,
            )
        except UnknownPlaceError:
            return None

    begun = await asyncio.to_thread(start)
    if begun is None:
        return {"scan": None, "corners": True}  # the app asks for them, and sends it again
    scan_id, capture_id = begun
    await services.jobs.photo_added(capture_id)
    await services.jobs.finish_scan(scan_id)
    return {"scan": str(scan_id)}


@router.put("/units/{unit_id}/view/{time}")
async def view(
    unit_id: uuid.UUID,
    time: Literal["day", "evening"],
    services: ServicesDep,
    visitor: VisitorDep,
    photo: Annotated[UploadFile, File()],
    of: Annotated[str, Form(min_length=1, max_length=64)],
) -> dict[str, bool]:
    """The bookcase in its room, as a phone drew it in 3D: other screens show that at once."""
    data = await photo_bytes(photo)

    def keep() -> None:
        try:
            image = load_image(data, max_side=VIEW_MAX_SIDE)
        except ValueError as exc:
            raise ScanError("That file isn't a picture I can open") from exc
        key = services.storage.put_image(FileKind.VIEW, image, VIEW_QUALITY)
        with services.sessions.begin() as db:
            keep_view(db, visitor.library_id, unit_id, time, key, of)

    await asyncio.to_thread(keep)
    return {"ok": True}


@router.delete("/units/{unit_id}")
def delete_unit(unit_id: uuid.UUID, visitor: VisitorDep, db: DbDep) -> dict[str, bool]:
    remove_unit(db, visitor.library_id, unit_id)
    return {"ok": True}


@router.get("/scans-running")
def running(visitor: VisitorDep, db: DbDep) -> dict[str, int]:
    """How many scans are still being worked on."""
    count = db.scalar(
        select(func.count(ScanSession.id)).where(
            ScanSession.library_id == visitor.library_id,
            ScanSession.status == ScanStatus.PROCESSING,
        )
    )
    return {"running": count or 0}
