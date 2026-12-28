"""What each person looked up, with the lens or by typing, kept with their account.

Only what was read is kept. "You have it" was true that day; the app works it out again from the
library as it is when somebody looks back.
"""

from __future__ import annotations

import uuid
from datetime import UTC, datetime, timedelta
from typing import Any

from sqlalchemy import delete, select
from sqlalchemy.orm import Session, sessionmaker

from shelf.db.models import Look
from shelf.imaging import encode_jpeg, load_image
from shelf.services.access import Visitor
from shelf.storage import FileKind, Storage

PHOTO_MAX_SIDE = 1600
AT_MOST = 1000  # a list longer than this is of no use on a phone
AGAIN = timedelta(minutes=10)  # the same book once more within this time is the same question


def keep(
    sessions: sessionmaker[Session],
    storage: Storage,
    visitor: Visitor,
    books: list[dict[str, Any]],
    isbn: str | None,
    photo: bytes | None,
) -> None:
    key = None
    if photo:
        image = load_image(photo, max_side=PHOTO_MAX_SIDE)
        key = storage.put(FileKind.LOOK, encode_jpeg(image, 80))
    with sessions.begin() as db:
        last = db.scalar(_of(visitor).limit(1))
        if last and _titles(last.books) == _titles(books) and _is_recent(last):
            if not photo and not isbn:
                return  # typed after it was seen: the photo says more
            forget(db, storage, visitor, last.id, but=key)
        db.add(
            Look(
                library_id=visitor.library_id,
                user_id=visitor.user_id,
                isbn=isbn and isbn[:20],
                photo=key,
                books=books,
            )
        )


def by_number(
    sessions: sessionmaker[Session], library_id: uuid.UUID, isbn: str
) -> dict[str, Any] | None:
    """The book that somebody here found behind this number before. The latest answer counts: when
    the first one was wrong, they photographed the front after it."""
    with sessions() as db:
        books = db.scalar(
            select(Look.books)
            .where(Look.library_id == library_id, Look.isbn == isbn)
            .order_by(Look.created_at.desc())
            .limit(1)
        )
    return books[0] if books and len(books) == 1 else None


def told(db: Session, visitor: Visitor) -> list[dict[str, Any]]:
    return [
        {
            "id": str(look.id),
            "at": look.created_at.isoformat(),
            "isbn": look.isbn,
            "photo": look.photo,
            "books": look.books,
        }
        for look in db.scalars(_of(visitor).limit(AT_MOST))
    ]


def forget(
    db: Session,
    storage: Storage,
    visitor: Visitor,
    look_id: uuid.UUID | None = None,
    *,
    but: str | None = None,
) -> None:
    """One of them, or all, with the photos. ``but`` is a photo that stays."""
    going = delete(Look).where(
        Look.user_id == visitor.user_id, Look.library_id == visitor.library_id
    )
    if look_id:
        going = going.where(Look.id == look_id)
    photos = {key for key in db.scalars(going.returning(Look.photo)) if key} - {but}
    # Somebody else may have looked up the very same picture.
    photos -= set(db.scalars(select(Look.photo).where(Look.photo.in_(photos))))
    for key in photos:
        storage.remove(key)


def _of(visitor: Visitor):
    mine = Look.user_id == visitor.user_id, Look.library_id == visitor.library_id
    return select(Look).where(*mine).order_by(Look.created_at.desc())


def _titles(books: list[dict[str, Any]]) -> list[str]:
    return sorted(str(b.get("title")) for b in books)


def _is_recent(look: Look) -> bool:
    return datetime.now(UTC) - look.created_at < AGAIN
