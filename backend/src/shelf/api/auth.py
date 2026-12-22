"""Signing in with a link, and managing phones, people and API tokens."""

from __future__ import annotations

import uuid
from typing import Any

import segno
from fastapi import APIRouter, HTTPException, Request, Response
from pydantic import BaseModel, Field

from shelf.api.deps import COOKIE, DbDep, OwnerDep, VisitorDep
from shelf.db.models import AppUser, Library, TokenKind
from shelf.services import access
from shelf.services.catalog import bump

router = APIRouter(prefix="/api", tags=["access"])

ONE_YEAR = 365 * 24 * 3600


class Join(BaseModel):
    link: str = Field(min_length=10, max_length=200)
    device: str = Field(default="Phone", max_length=100)


class LinkFor(BaseModel):
    person: uuid.UUID | None = None
    new_person: str | None = Field(default=None, min_length=1, max_length=100)


class TokenName(BaseModel):
    name: str = Field(min_length=1, max_length=100)


def address(request: Request) -> str:
    """The address the person typed, also behind Tailscale's or another proxy."""
    proto = request.headers.get("x-forwarded-proto", request.url.scheme)
    host = request.headers.get("x-forwarded-host") or request.headers.get("host", "localhost")
    return f"{proto}://{host}"


def qr_svg(text: str) -> str:
    return segno.make(text, error="m").svg_inline(scale=6, border=2, dark="#16202c", light=None)


@router.post("/join")
def join(body: Join, request: Request, response: Response, db: DbDep) -> dict[str, Any]:
    try:
        token = access.join(db, body.link, body.device)
    except access.AccessDenied as exc:
        raise HTTPException(403, str(exc)) from exc
    response.set_cookie(
        COOKIE,
        token,
        max_age=ONE_YEAR,
        httponly=True,
        samesite="lax",
        secure=address(request).startswith("https://"),
    )
    visitor = access.recognise(db, token, TokenKind.DEVICE)
    assert visitor is not None
    user = db.get_one(AppUser, visitor.user_id)
    return {"name": user.display_name, "library": db.get_one(Library, visitor.library_id).name}


@router.post("/leave")
def leave(response: Response, visitor: VisitorDep, db: DbDep) -> dict[str, bool]:
    access.revoke(db, visitor.library_id, visitor.token_id)
    response.delete_cookie(COOKIE)
    return {"ok": True}


@router.get("/devices")
def list_devices(visitor: VisitorDep, db: DbDep) -> list[dict[str, Any]]:
    return [
        {
            "id": str(token.id),
            "name": token.name,
            "person": user.display_name,
            "kind": token.kind.value,
            "since": token.created_at.isoformat(),
            "seen": token.last_used_at.isoformat() if token.last_used_at else None,
            "this": token.id == visitor.token_id,
        }
        for token, user in access.devices(db, visitor.library_id)
    ]


@router.delete("/devices/{token_id}")
def remove_device(token_id: uuid.UUID, visitor: OwnerDep, db: DbDep) -> dict[str, bool]:
    try:
        access.revoke(db, visitor.library_id, token_id)
    except access.AccessDenied as exc:
        raise HTTPException(404, str(exc)) from exc
    return {"ok": True}


@router.post("/links")
def make_link(body: LinkFor, request: Request, visitor: OwnerDep, db: DbDep) -> dict[str, str]:
    """A one-time link (and its QR code) to sign in another phone."""
    person = body.person or visitor.user_id
    if body.new_person:
        person = access.add_person(db, visitor.library_id, body.new_person.strip()).id
        bump(db, visitor.library_id)
    try:
        token = access.sign_in_link(db, visitor.library_id, person)
    except access.AccessDenied as exc:
        raise HTTPException(404, str(exc)) from exc
    url = f"{address(request)}/join#{token}"
    return {"url": url, "qr": qr_svg(url)}


@router.post("/tokens")
def make_token(body: TokenName, request: Request, visitor: OwnerDep, db: DbDep) -> dict[str, str]:
    """A token for another program, such as Open WebUI. Shown once."""
    token = access.issue(db, visitor.library_id, visitor.user_id, TokenKind.API, body.name)
    return {"token": token, "url": f"{address(request)}/mcp/"}
