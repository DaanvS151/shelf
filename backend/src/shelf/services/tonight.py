"""What "Three for tonight" on the home screen goes by: what kind of book it is, how long it is, and
one or two sentences on why somebody would read it now, or wouldn't.

It is looked up and written elsewhere, and comes in with ``shelf tonight FILE``. The app chooses the
books (app/src/lib/tonight.ts), and manages without for a book that has none of this.
"""

from __future__ import annotations

import uuid
from collections.abc import Mapping
from typing import Annotated

from pydantic import BaseModel, ConfigDict, Field, field_validator
from sqlalchemy import select
from sqlalchemy.orm import Session

from shelf.ai.personas import PERSONAS
from shelf.db.models import Library, Work
from shelf.services.catalog import bump

LONGEST = 240  # characters; more doesn't fit beside three books


class Said(BaseModel):
    model_config = ConfigDict(extra="forbid")

    who: str
    text: Annotated[str, Field(min_length=1, max_length=LONGEST)]

    @field_validator("who")
    @classmethod
    def _one_of_us(cls, who: str) -> str:
        if who not in PERSONAS:
            raise ValueError(f"nobody here is called {who}")
        return who


class Known(BaseModel):
    """Of one work. ``kinds`` are the keys in app/src/lib/kinds.ts."""

    model_config = ConfigDict(extra="forbid")

    kinds: list[str] = []
    pages: Annotated[int | None, Field(gt=0)] = None
    says: list[Said] = []


def put_in(db: Session, known: Mapping[uuid.UUID, Known]) -> tuple[int, int]:
    """Everything in the file takes the place of what was there; a book that isn't in it stays as it
    is. Returns how many books are different now, and how many in the file aren't here."""
    works = {w.id: w for w in db.scalars(select(Work).where(Work.id.in_(known)))}
    changed = 0
    for work_id, work in works.items():
        new = known[work_id]
        says = [said.model_dump() for said in new.says]
        if (work.kinds or [], work.pages, work.says or []) == (new.kinds, new.pages, says):
            continue
        work.kinds, work.pages, work.says = new.kinds or None, new.pages, says or None
        changed += 1
    if changed:
        for library_id in db.scalars(select(Library.id)):
            bump(db, library_id)
    return changed, len(known) - len(works)
