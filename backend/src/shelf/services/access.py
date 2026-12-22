"""Who may come in: sign-in links, signed-in devices and tokens for other programs.

There are no passwords. The owner opens a one-time link (or scans its QR code) on a phone and
that phone stays signed in. Only hashes of tokens are stored. Links and tokens are 192 random
bits, so nobody guesses one, and there is no need to count how often somebody tries.
"""

from __future__ import annotations

import hashlib
import secrets
import uuid
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta

from sqlalchemy import select
from sqlalchemy.orm import Session

from shelf.db.models import AccessToken, AppUser, MemberRole, Membership, TokenKind

LINK_LIFETIME = timedelta(hours=24)
SEEN_EVERY = timedelta(minutes=15)


class AccessDenied(Exception):
    """The message is shown to the person."""


@dataclass(frozen=True)
class Visitor:
    """Who is asking, and for which library."""

    user_id: uuid.UUID
    library_id: uuid.UUID
    token_id: uuid.UUID
    role: MemberRole
    kind: TokenKind


def _hash(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


def issue(
    db: Session,
    library_id: uuid.UUID,
    user_id: uuid.UUID,
    kind: TokenKind,
    name: str,
    *,
    lifetime: timedelta | None = None,
) -> str:
    """A new token. This is the only time its text exists."""
    if db.get(Membership, (library_id, user_id)) is None:
        raise AccessDenied("That person isn't a member of this library")
    token = secrets.token_urlsafe(24)
    db.add(
        AccessToken(
            library_id=library_id,
            user_id=user_id,
            kind=kind,
            name=name[:200],
            token_hash=_hash(token),
            expires_at=datetime.now(UTC) + lifetime if lifetime else None,
        )
    )
    return token


def sign_in_link(db: Session, library_id: uuid.UUID, user_id: uuid.UUID) -> str:
    return issue(db, library_id, user_id, TokenKind.LINK, "sign-in link", lifetime=LINK_LIFETIME)


def join(db: Session, link: str, device: str) -> str:
    """Exchange a one-time link for a device token."""
    row = db.scalar(
        select(AccessToken)
        .where(AccessToken.token_hash == _hash(link), AccessToken.kind == TokenKind.LINK)
        .with_for_update()
    )
    if row is None or row.revoked_at or (row.expires_at and row.expires_at < datetime.now(UTC)):
        raise AccessDenied("This link has been used or has expired; ask for a new one")
    row.revoked_at = datetime.now(UTC)
    return issue(db, row.library_id, row.user_id, TokenKind.DEVICE, device or "Phone")


def recognise(db: Session, token: str, *kinds: TokenKind) -> Visitor | None:
    row = db.execute(
        select(AccessToken, Membership.role)
        .join(
            Membership,
            (Membership.library_id == AccessToken.library_id)
            & (Membership.user_id == AccessToken.user_id),
        )
        .where(AccessToken.token_hash == _hash(token), AccessToken.kind.in_(kinds))
    ).first()
    if row is None:
        return None
    access, role = row
    now = datetime.now(UTC)
    if access.revoked_at or (access.expires_at and access.expires_at < now):
        return None
    if access.last_used_at is None or now - access.last_used_at > SEEN_EVERY:
        access.last_used_at = now
    return Visitor(access.user_id, access.library_id, access.id, role, access.kind)


def devices(db: Session, library_id: uuid.UUID) -> list[tuple[AccessToken, AppUser]]:
    return [
        (t, u)
        for t, u in db.execute(
            select(AccessToken, AppUser)
            .join(AppUser, AppUser.id == AccessToken.user_id)
            .where(
                AccessToken.library_id == library_id,
                AccessToken.revoked_at.is_(None),
                AccessToken.kind != TokenKind.LINK,
            )
            .order_by(AccessToken.created_at)
        )
    ]


def revoke(db: Session, library_id: uuid.UUID, token_id: uuid.UUID) -> None:
    row = db.get(AccessToken, token_id)
    if row is None or row.library_id != library_id:
        raise AccessDenied("That device isn't signed in")
    row.revoked_at = datetime.now(UTC)


def add_person(db: Session, library_id: uuid.UUID, name: str) -> AppUser:
    user = AppUser(display_name=name[:200], email=f"{uuid.uuid4().hex[:12]}@shelf.local")
    db.add(user)
    db.flush()
    db.add(Membership(library_id=library_id, user_id=user.id, role=MemberRole.MEMBER))
    db.flush()
    return user
