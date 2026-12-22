"""Scanning shelves, answering the questions that come out of it, and adding places."""

from __future__ import annotations

import asyncio
import json
import logging
import uuid
from collections.abc import Sequence
from typing import Annotated, Any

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
from shelf.services.house import NewUnit, add_unit, remove_unit
from shelf.services.lens import own
from shelf.services.scans import ScanError, open_photo
from shelf.services.snapshot import question_for_the_app

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/api", tags=["scanning"])

MAX_PHOTO_BYTES = 40 * 1024 * 1024
IN_HAND = 3  # a photo with no more books than this, on no shelf we know, is not of a shelf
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


def _summary(scan: ScanSession, photos: Sequence[CaptureKind]) -> dict[str, Any]:
    report = scan.change_report or {}
    return {
        "id": str(scan.id),
        "status": scan.status.value,
        "kind": scan.kind.value,
        "started": scan.created_at.isoformat(),
        "finished": scan.completed_at.isoformat() if scan.completed_at else None,
        "photos": len(photos),
        "counts": report.get("counts", {}),
        "shelves": report.get("compartments", []),
        "lost": report.get("failed_photos", 0) + report.get("unplaced_photos", 0),
        "overview": bool(photos) and all(kind == CaptureKind.OVERVIEW for kind in photos),
    }


def scan_card(db: Session, scan: ScanSession) -> dict[str, Any]:
    """A scan with its photos, what was seen in them, and what it changed."""
    photos = db.scalars(
        select(Capture).where(Capture.scan_session_id == scan.id).order_by(Capture.created_at)
    ).all()
    seen: dict[uuid.UUID, list[Detection]] = {p.id: [] for p in photos}
    for d in db.scalars(
        select(Detection)
        .where(Detection.capture_id.in_(seen))
        .order_by(Detection.reading_order, Detection.id)
    ):
        seen[d.capture_id].append(d)
    return {
        **_summary(scan, [p.kind for p in photos]),
        "captures": [_capture_card(p, seen[p.id]) for p in photos],
        "entries": (scan.change_report or {}).get("entries", []),
    }


def _capture_card(p: Capture, seen: Sequence[Detection] = ()) -> dict[str, Any]:
    waits = p.status == CaptureStatus.QUEUED and (p.error or "").startswith("LocalModelUnavailable")
    return {
        "id": str(p.id),
        "status": p.status.value,
        "error": "This photo couldn't be read" if p.status == CaptureStatus.FAILED else None,
        "waiting": waits or None,  # for the model at home
        "image": p.image,
        "width": p.width,
        "height": p.height,
        "unit": str(p.unit_id) if p.unit_id else None,
        "shelf": str(p.compartment_id) if p.compartment_id else None,
        "quality": p.quality,
        "placed": (p.alignment or {}).get("method") not in (None, "none"),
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
    known = d.candidates[0] if d.candidates and state == "sure" else reading
    return {
        "quad": [[round(x / photo.width, 4), round(y / photo.height, 4)] for x, y in quad],
        "title": known.get("title") or reading.get("title"),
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
    kinds: dict[uuid.UUID, list[CaptureKind]] = {s.id: [] for s in rows}
    for scan_id, kind in db.execute(
        select(Capture.scan_session_id, Capture.kind).where(Capture.scan_session_id.in_(kinds))
    ):
        kinds[scan_id].append(kind)
    return [_summary(s, kinds[s.id]) for s in rows]


@router.post("/scans")
def start(services: ServicesDep, visitor: VisitorDep, db: DbDep) -> dict[str, Any]:
    """Start a scan, or carry on with this person's open one."""
    open_scan = db.scalar(
        select(ScanSession)
        .where(
            ScanSession.library_id == visitor.library_id,
            ScanSession.user_id == visitor.user_id,
            ScanSession.status == ScanStatus.OPEN,
        )
        .order_by(ScanSession.created_at.desc())
        .limit(1)
    )
    if open_scan is not None:
        return scan_card(db, open_scan)
    scan_id = services.scans.start(visitor.library_id, visitor.user_id)
    return scan_card(db, db.get_one(ScanSession, scan_id))


@router.get("/scans/{scan_id}")
def scan(scan_id: uuid.UUID, visitor: VisitorDep, db: DbDep, room: RoomDep) -> dict[str, Any]:
    card = scan_card(db, _scan(db, visitor, scan_id))
    for photo in card["captures"]:
        if photo["status"] == CaptureStatus.DONE and not photo["placed"] and photo["found"]:
            photo["loose"] = _in_hand(db, photo, visitor, room)
    return card


def _in_hand(
    db: Session, photo: dict[str, Any], visitor: VisitorDep, room: RoomDep
) -> list[dict[str, Any]] | None:
    """A photo of a few books that are on no shelf we know: somebody holds them. Which they are,
    and whether we have them. None when there are more, or when one can't be read."""
    if photo["found"] > IN_HAND:
        return None
    seen = db.scalars(
        select(Detection)
        .where(Detection.capture_id == uuid.UUID(photo["id"]))
        .order_by(Detection.reading_order, Detection.id)
    )
    view = room.current(visitor.library_id, visitor.user_id).view
    answers = []
    for d in seen:
        if d.item_kind == ItemKind.NON_BOOK or d.status == DetectionStatus.NOT_A_BOOK:
            continue
        found = d.candidates[0] if d.candidates else None
        book = found or (d.readings[0] if d.readings else {})
        if not book.get("title"):
            return None
        authors = book.get("authors") or []
        answer = own(LensBook(title=book["title"], authors=authors, confidence=1), view)
        if answer["verdict"] in ("new", "missing", "wished") and found:
            answer |= {"book": found, "year": found.get("year")}
        answers.append(answer)
    return answers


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


class OnShelf(BaseModel):
    shelf: uuid.UUID | None = None


@router.post("/scans/{scan_id}/photos/{capture_id}/shelf")
async def set_shelf(
    scan_id: uuid.UUID,
    capture_id: uuid.UUID,
    body: OnShelf,
    services: ServicesDep,
    visitor: VisitorDep,
) -> dict[str, Any]:
    """Say which shelf a photo shows, when that couldn't be worked out from the photo.
    Without a shelf a photo that couldn't be read is only tried again."""

    def save() -> None:
        with services.sessions() as db:
            _scan(db, visitor, scan_id)
            if body.shelf:
                _own_shelf(db, visitor, body.shelf)
        services.scans.read_again(scan_id, capture_id, body.shelf)

    await asyncio.to_thread(save)
    await services.jobs.photo_added(capture_id)
    with services.sessions() as db:
        return _capture_card(db.get_one(Capture, capture_id))


@router.delete("/scans/{scan_id}/photos/{capture_id}")
def drop_photo(
    scan_id: uuid.UUID, capture_id: uuid.UUID, visitor: VisitorDep, db: DbDep
) -> dict[str, bool]:
    """Leave out a photo that turned out blurry."""
    scan = _scan(db, visitor, scan_id)
    capture = db.get(Capture, capture_id)
    if capture is None or capture.scan_session_id != scan.id:
        raise HTTPException(404, "That photo isn't part of this scan")
    if scan.status not in (ScanStatus.OPEN, ScanStatus.FAILED):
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
        picture = open_photo(data) if data is not None else None  # before anything is saved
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
