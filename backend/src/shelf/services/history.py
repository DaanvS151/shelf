"""Where a book has been."""

from __future__ import annotations

import uuid
from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session

from shelf.db.models import AppUser, Compartment, LocationEvent, Unit


def copy_history(
    db: Session, library_id: uuid.UUID, copy_id: uuid.UUID, limit: int = 50
) -> list[dict[str, Any]]:
    """The latest events of one copy, newest first."""
    rows = db.execute(
        select(LocationEvent, Compartment.label, Unit.name, AppUser.display_name)
        .outerjoin(Compartment, Compartment.id == LocationEvent.compartment_id)
        .outerjoin(Unit, Unit.id == Compartment.unit_id)
        .outerjoin(AppUser, AppUser.id == LocationEvent.user_id)
        .where(LocationEvent.copy_id == copy_id, LocationEvent.library_id == library_id)
        .order_by(LocationEvent.created_at.desc())
        .limit(limit)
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
