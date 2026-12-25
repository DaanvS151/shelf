"""The library itself: the snapshot, changes from the app, pictures, and the open catalogue."""

from __future__ import annotations

import asyncio
import gzip
import logging
import uuid
from typing import Annotated, Any

from fastapi import APIRouter, HTTPException, Query, Request, Response
from fastapi.responses import FileResponse
from pydantic import BaseModel, Field, ValidationError
from sqlalchemy.exc import OperationalError
from starlette.concurrency import run_in_threadpool

from shelf.api.deps import COOKIE, RoomDep, ServicesDep, VisitorDep, stay_signed_in
from shelf.db.models import TokenKind
from shelf.imaging import encode_jpeg
from shelf.metadata.base import BookQuery
from shelf.metadata.covers import addresses, cover_link, fetch_cover
from shelf.metadata.isbn import to_isbn13
from shelf.services.atlas import atlas_for
from shelf.services.history import copy_history
from shelf.services.ops import apply_op
from shelf.services.scans import ScanError

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/api", tags=["library"])

FOREVER = {"Cache-Control": "private, max-age=31536000, immutable"}
A_MONTH = {"Cache-Control": "private, max-age=2592000"}
WIDTHS = (96, 200, 400, 800, 1600)
# Changes that bring in a book nobody has looked up yet.
BRINGS_BOOKS = {"add_book", "correct", "wish"}


@router.get("/snapshot")
def snapshot(request: Request, visitor: VisitorDep, room: RoomDep) -> Response:
    """The whole library. Send back the ETag to hear only whether it changed."""
    revision = room.revision(visitor.library_id)
    etag = room.etag(visitor.library_id, visitor.user_id, revision)
    headers = {
        "ETag": etag,
        "Cache-Control": "private, no-cache",
        "Vary": "Cookie, Accept-Encoding",
    }
    if request.headers.get("if-none-match") == etag:
        response = Response(status_code=304, headers=headers)
    else:
        edition = room.current(visitor.library_id, visitor.user_id)
        headers["ETag"], body = edition.etag, edition.packed
        if "gzip" in request.headers.get("accept-encoding", ""):
            headers["Content-Encoding"] = "gzip"
        else:
            body = gzip.decompress(body)
        response = Response(body, media_type="application/json", headers=headers)
    if visitor.kind == TokenKind.DEVICE and COOKIE in request.cookies:
        stay_signed_in(request, response, request.cookies[COOKIE])
    return response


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
        except OperationalError as exc:  # the database is away: the phone keeps it for later
            raise HTTPException(503, "The library can't be reached right now") from exc
        except Exception:
            # Sent again it would fail again, and hold up everything after it.
            logger.exception("the change %r from the app can't be kept", op.get("kind"))
            return {"id": op.get("id"), "ok": False, "error": "That change could not be saved"}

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
            "coverUrl": cover_link(c, query.isbn13),
            "raw": c.model_dump(mode="json", exclude_defaults=True),
        }
        for c in found
    ]


@router.get("/cover")
async def cover(
    services: ServicesDep,
    visitor: VisitorDep,
    ol: int | None = None,
    google: Annotated[str | None, Query(pattern=r"^[\w-]{1,40}$")] = None,
    isbn: Annotated[list[str] | None, Query(max_length=3)] = None,
) -> Response:
    """The published cover of a book, whether it is ours or not, from whoever has it."""
    numbers = [n for raw in isbn or [] if (n := to_isbn13(raw))]
    image = await fetch_cover(services.http, addresses(ol, google, numbers))
    if image is None:
        raise HTTPException(404, "Nobody has a cover of this book")
    data = await asyncio.to_thread(encode_jpeg, image, 88)
    return Response(data, media_type="image/jpeg", headers=A_MONTH)


@router.get("/history/{copy_id}")
def history(copy_id: uuid.UUID, services: ServicesDep, visitor: VisitorDep) -> list[dict[str, Any]]:
    """Where a copy has been."""
    with services.sessions() as db:
        return copy_history(db, visitor.library_id, copy_id)


@router.get("/units/{unit_id}/spines")
def spines(
    unit_id: uuid.UUID, services: ServicesDep, visitor: VisitorDep, room: RoomDep
) -> dict[str, Any]:
    """All spines of a bookcase in one picture, for the 3D view."""
    snapshot = room.current(visitor.library_id, visitor.user_id).view.snapshot
    unit = next((u for u in snapshot["units"] if u["id"] == str(unit_id)), None)
    if unit is None:
        raise HTTPException(404, "That bookcase isn't here any more")
    shelves = {c["id"] for c in unit["compartments"]}
    items = [i for i in snapshot["items"] if i["shelf"] in shelves]
    return atlas_for(services.storage, items, snapshot["copies"], unit)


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
        width = next((s for s in WIDTHS if s >= w), WIDTHS[-1])
        path = await asyncio.to_thread(services.storage.scaled, f"{kind}/{name}", width)
    return FileResponse(path, headers=FOREVER)
