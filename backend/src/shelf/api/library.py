"""The library itself: the snapshot, changes from the app, pictures, and the open catalogue."""

from __future__ import annotations

import asyncio
import logging
import uuid
from typing import Any

import cv2
from fastapi import APIRouter, HTTPException, Request, Response
from fastapi.responses import FileResponse
from pydantic import BaseModel, Field, ValidationError
from starlette.concurrency import run_in_threadpool

from shelf.api.deps import RoomDep, ServicesDep, VisitorDep
from shelf.metadata.base import BookQuery
from shelf.services.ops import apply_op
from shelf.services.scans import ScanError
from shelf.storage import Storage

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/api", tags=["library"])

FOREVER = {"Cache-Control": "private, max-age=31536000, immutable"}
WIDTHS = (96, 200, 400, 800, 1600)
# Changes that bring in a book nobody has looked up yet.
BRINGS_BOOKS = {"add_book", "correct", "wish"}


@router.get("/snapshot")
def snapshot(request: Request, visitor: VisitorDep, room: RoomDep) -> Response:
    """The whole library. Send back the ETag to hear only whether it changed."""
    revision = room.revision(visitor.library_id)
    etag = room.etag(visitor.library_id, visitor.user_id, revision)
    headers = {"ETag": etag, "Cache-Control": "private, no-cache", "Vary": "Cookie"}
    if request.headers.get("if-none-match") == etag:
        return Response(status_code=304, headers=headers)
    edition = room.current(visitor.library_id, visitor.user_id)
    headers["ETag"] = edition.etag
    headers["Content-Encoding"] = "gzip"
    return Response(edition.packed, media_type="application/json", headers=headers)


class Changes(BaseModel):
    ops: list[dict[str, Any]] = Field(max_length=200)


@router.post("/ops")
async def ops(body: Changes, services: ServicesDep, visitor: VisitorDep) -> dict[str, Any]:
    """Changes made on the phone, in order. Each stands alone: one failure doesn't stop the rest."""

    def apply(op: dict[str, Any]) -> dict[str, Any]:
        try:
            with services.sessions.begin() as db:
                result = apply_op(db, visitor.library_id, visitor.user_id, op)
            return {"id": op.get("id"), "ok": True, **result}
        except ScanError as exc:
            return {"id": op.get("id"), "ok": False, "error": str(exc)}
        except ValidationError as exc:
            logger.warning("bad change from the app: %s", exc)
            return {"id": op.get("id"), "ok": False, "error": "The server didn't understand this"}

    results = [await run_in_threadpool(apply, op) for op in body.ops]
    if any(op.get("kind") in BRINGS_BOOKS for op in body.ops):
        await services.jobs.enrich(visitor.library_id)
    return {"results": results}


@router.get("/catalogue")
async def catalogue(
    services: ServicesDep,
    visitor: VisitorDep,
    title: str | None = None,
    author: str | None = None,
    isbn: str | None = None,
) -> list[dict[str, Any]]:
    """Search the open book catalogue, to name a book by hand."""
    query = BookQuery(title=title, author=author, isbn=isbn)
    if not (query.has_text() or query.isbn):
        return []
    found = await services.resolver.resolve(query, limit=12)
    return [
        {
            "title": c.title,
            "authors": c.authors,
            "year": c.publish_year,
            "coverUrl": c.cover_url,
            "raw": c.model_dump(mode="json", exclude_defaults=True),
        }
        for c in found
    ]


@router.get("/history/{copy_id}")
def history(copy_id: uuid.UUID, services: ServicesDep, visitor: VisitorDep) -> list[dict[str, Any]]:
    """Where a copy has been."""
    from sqlalchemy import select

    from shelf.db.models import AppUser, Compartment, LocationEvent, Unit

    with services.sessions() as db:
        rows = db.execute(
            select(LocationEvent, Compartment.label, Unit.name, AppUser.display_name)
            .outerjoin(Compartment, Compartment.id == LocationEvent.compartment_id)
            .outerjoin(Unit, Unit.id == Compartment.unit_id)
            .outerjoin(AppUser, AppUser.id == LocationEvent.user_id)
            .where(LocationEvent.copy_id == copy_id, LocationEvent.library_id == visitor.library_id)
            .order_by(LocationEvent.created_at.desc())
            .limit(50)
        )
        return [
            {
                "kind": event.kind.value,
                "at": event.created_at.isoformat(),
                "shelf": label,
                "unit": unit,
                "by": person,
                "note": event.note,
            }
            for event, label, unit, person in rows
        ]


# --------------------------------------------------------------------------- pictures

media = APIRouter(tags=["pictures"])


@media.get("/media/{kind}/{name}")
async def picture(
    kind: str, name: str, services: ServicesDep, visitor: VisitorDep, w: int | None = None
) -> FileResponse:
    """A stored picture, optionally scaled down. Names are content hashes, so cache forever."""
    try:
        path = services.storage.path(f"{kind}/{name}")
    except KeyError as exc:
        raise HTTPException(404, "No such picture") from exc
    if not path.exists():
        raise HTTPException(404, "No such picture")
    if w is not None:
        path = await asyncio.to_thread(_scaled, services.storage, f"{kind}/{name}", w)
    return FileResponse(path, headers=FOREVER)


def _scaled(storage: Storage, key: str, wanted: int) -> Any:
    """A smaller version, made once and kept next to the originals."""
    width = next((s for s in WIDTHS if s >= wanted), WIDTHS[-1])
    original = storage.path(key)
    small = storage.root / "scaled" / str(width) / f"{key.replace('/', '-')}.webp"
    if small.exists():
        return small
    image = cv2.imread(str(original), cv2.IMREAD_COLOR)
    if image is None or image.shape[1] <= width:
        return original
    height = max(1, round(image.shape[0] * width / image.shape[1]))
    image = cv2.resize(image, (width, height), interpolation=cv2.INTER_AREA)
    ok, data = cv2.imencode(".webp", image, [cv2.IMWRITE_WEBP_QUALITY, 80])
    if not ok:
        return original
    small.parent.mkdir(parents=True, exist_ok=True)
    partial = small.with_suffix(f".{uuid.uuid4().hex[:6]}.part")
    partial.write_bytes(data.tobytes())
    partial.replace(small)
    return small
