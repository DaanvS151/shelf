"""Where a book has been."""

from __future__ import annotations

import uuid
from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session

from shelf.db.models import AppUser, Compartment, LocationEvent, Unit
from shelf.domain.geometry import Compartment as Shape
from shelf.domain.shelf_names import shelf_names


def copy_history(
    db: Session, library_id: uuid.UUID, copy_id: uuid.UUID, limit: int = 50
) -> list[dict[str, Any]]:
    """The latest events of one copy, newest first."""
    rows = db.execute(
        select(LocationEvent, Compartment, Unit, AppUser.display_name)
        .outerjoin(Compartment, Compartment.id == LocationEvent.compartment_id)
        .outerjoin(Unit, Unit.id == Compartment.unit_id)
        .outerjoin(AppUser, AppUser.id == LocationEvent.user_id)
        .where(LocationEvent.copy_id == copy_id, LocationEvent.library_id == library_id)
        .order_by(LocationEvent.created_at.desc())
        .limit(limit)
    ).all()
    names: dict[str, str] = {}
    for unit in {unit for _, _, unit, _ in rows if unit}:
        names |= shelf_names(
            [Shape(id=str(c.id), label=c.label, polygon=c.polygon) for c in unit.compartments]
        )
    gone = {event.id: (event.before or {}).get("stood", {}) for event, *_ in rows}
    return [
        {
            "kind": event.kind.value,
            "at": event.created_at.isoformat(),
            "shelf": names[str(compartment.id)] if compartment else gone[event.id].get("shelf"),
            "unit": unit.name if unit else gone[event.id].get("unit"),
            "by": person,
            "note": event.note,
        }
        for event, compartment, unit, person in rows
    ]
