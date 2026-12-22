"""What every route needs: the services, and who is asking."""

from __future__ import annotations

from typing import Annotated
from urllib.parse import urlsplit

from fastapi import Depends, HTTPException, Request
from sqlalchemy.orm import Session

from shelf.db.models import MemberRole, TokenKind
from shelf.services.access import Visitor, recognise
from shelf.services.reading_room import ReadingRoom
from shelf.wiring import Services

COOKIE = "shelf_device"
SAFE_METHODS = {"GET", "HEAD", "OPTIONS"}


def get_services(request: Request) -> Services:
    return request.app.state.services


def get_reading_room(request: Request) -> ReadingRoom:
    return request.app.state.reading_room


def from_our_own_pages(request: Request) -> bool:
    """Cookies travel with requests other sites make; changes must come from the app itself."""
    site = request.headers.get("sec-fetch-site")
    if site is not None:
        return site in ("same-origin", "none")
    origin = request.headers.get("origin")
    return origin is None or urlsplit(origin).netloc == request.headers.get("host")


def get_visitor(request: Request) -> Visitor:
    services: Services = request.app.state.services
    scheme, _, bearer = request.headers.get("authorization", "").partition(" ")
    with services.sessions.begin() as db:
        if scheme.lower() == "bearer" and bearer:
            visitor = recognise(db, bearer.strip(), TokenKind.API, TokenKind.DEVICE)
            if visitor and visitor.kind == TokenKind.API and request.method not in SAFE_METHODS:
                raise HTTPException(403, "This key can only look things up")
        else:
            cookie = request.cookies.get(COOKIE)
            visitor = recognise(db, cookie, TokenKind.DEVICE) if cookie else None
            if visitor and request.method not in SAFE_METHODS and not from_our_own_pages(request):
                raise HTTPException(403, "This request came from another site")
    if visitor is None:
        raise HTTPException(401, "Sign in with a link from the owner")
    return visitor


def get_owner(visitor: Annotated[Visitor, Depends(get_visitor)]) -> Visitor:
    if visitor.role != MemberRole.OWNER:
        raise HTTPException(403, "Only the owner can do this")
    return visitor


def get_db(services: Annotated[Services, Depends(get_services)]):
    """A transaction for one request: committed on success, rolled back on an error."""
    with services.sessions.begin() as db:
        yield db


ServicesDep = Annotated[Services, Depends(get_services)]
RoomDep = Annotated[ReadingRoom, Depends(get_reading_room)]
VisitorDep = Annotated[Visitor, Depends(get_visitor)]
OwnerDep = Annotated[Visitor, Depends(get_owner)]
DbDep = Annotated[Session, Depends(get_db, scope="function")]  # saved before the answer goes out
