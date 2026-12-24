"""Queries that connect the database to the pure domain logic."""

from __future__ import annotations

import uuid
from collections.abc import Sequence

from sqlalchemy import select
from sqlalchemy.orm import Session

from shelf.db.models import Copy, CopyStatus, Edition, Memory, Placement
from shelf.domain.diff import KnownCopy
from shelf.domain.types import Box


def identity_keys(copy: Copy, edition: Edition | None) -> list[str]:
    """Keys the diff engine matches observations on: edition/isbn first, then work."""
    keys: list[str] = []
    if edition is not None:
        keys.append(f"edition:{edition.id}")
        if edition.isbn13:
            keys.append(f"isbn:{edition.isbn13}")
    work_id = copy.work_id or (edition.work_id if edition else None)
    if work_id:
        keys.append(f"work:{work_id}")
    if not keys:
        keys.append(f"local:{copy.id}")
    return keys


def known_copies(session: Session, library_id: uuid.UUID) -> list[KnownCopy]:
    """Every copy the library still owns, with its current placement (if any)."""
    rows = session.execute(
        select(Copy, Edition, Placement)
        .outerjoin(Edition, Edition.id == Copy.edition_id)
        .outerjoin(Placement, Placement.copy_id == Copy.id)
        .where(Copy.library_id == library_id, Copy.status != CopyStatus.REMOVED)
    ).all()
    return [
        KnownCopy(
            copy_id=str(copy.id),
            identity_keys=identity_keys(copy, edition),
            compartment_id=str(placement.compartment_id) if placement else None,
            order=placement.reading_order if placement else None,
            box=Box.model_validate(placement.box) if placement and placement.box else None,
        )
        for copy, edition, placement in rows
    ]


def memories_of(session: Session, library_id: uuid.UUID, user_id: uuid.UUID) -> Sequence[Memory]:
    """What the librarians know about this one person, the oldest first."""
    return session.scalars(
        select(Memory)
        .where(Memory.library_id == library_id, Memory.user_id == user_id)
        .order_by(Memory.created_at, Memory.id)
    ).all()
