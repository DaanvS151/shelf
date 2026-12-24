"""The phones hand in what went wrong on them. Only whoever is at the server reads it."""

from __future__ import annotations

import time
import uuid
from collections import OrderedDict, deque
from datetime import UTC, datetime
from typing import Annotated, Any

from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import AwareDatetime, BaseModel, Field, StringConstraints, ValidationError

from shelf.api.deps import DbDep, VisitorDep
from shelf.db.models import TokenKind
from shelf.services import phone_log
from shelf.services.access import Visitor

router = APIRouter(prefix="/api/log", tags=["log"])

LARGEST = 64 * 1024  # bytes
OFTEN, WITHIN = 30, 600.0  # times, seconds
PHONES = 200


def _printable(value: Any) -> Any:
    """It is read in a terminal, which obeys some characters."""
    return "".join(c for c in value if c.isprintable()) if isinstance(value, str) else value


Name = Annotated[str, StringConstraints(pattern=r"^[A-Za-z]{1,20}$")]
Fact = (
    Annotated[str, StringConstraints(max_length=300)] | Annotated[float, Field(allow_inf_nan=False)]
)


class Line(BaseModel):
    id: Annotated[str, StringConstraints(pattern=r"^[a-z0-9]{1,12}$")]
    at: AwareDatetime
    last: AwareDatetime | None = None
    n: int = Field(default=1, ge=1, le=1_000_000)
    kind: Annotated[str, StringConstraints(pattern=r"^[a-z]{1,20}$")]
    where: Annotated[str, StringConstraints(pattern=r"^[a-z0-9-]{0,20}$")] = ""
    app: Annotated[str, StringConstraints(pattern=r"^[\w. -]{0,60}$")] = ""
    facts: dict[Name, Fact] = Field(default_factory=dict, max_length=20)

    def entry(self) -> phone_log.Entry:
        now = datetime.now(UTC)  # a phone whose clock is ahead would be the latest for ever
        return {
            "line": self.id,
            "at": min(self.at, now),
            "last": min(self.last or self.at, now),
            "times": self.n,
            "kind": self.kind,
            "screen": self.where,
            "app": self.app,
            "facts": {name: _printable(value) for name, value in self.facts.items()},
        }


class Lines(BaseModel):
    lines: list[Line] = Field(max_length=250)


class Often:
    """How often each phone came, lately."""

    def __init__(self) -> None:
        self._came: OrderedDict[uuid.UUID, deque[float]] = OrderedDict()

    def too(self, phone: uuid.UUID) -> bool:
        now = time.monotonic()
        came = self._came.setdefault(phone, deque())
        self._came.move_to_end(phone)
        while len(self._came) > PHONES:
            self._came.popitem(last=False)
        while came and came[0] < now - WITHIN:
            came.popleft()
        if len(came) >= OFTEN:
            return True
        came.append(now)
        return False


often = Often()


def a_phone(visitor: VisitorDep) -> Visitor:
    if visitor.kind != TokenKind.DEVICE:
        raise HTTPException(403, "Only a signed-in phone has a log")
    return visitor


PhoneDep = Annotated[Visitor, Depends(a_phone)]


async def handed_in(request: Request, phone: PhoneDep) -> Lines:
    """Read by hand, so that too much is refused before all of it is here."""
    if often.too(phone.token_id):
        raise HTTPException(429, "That is too often")
    body = b""
    async for piece in request.stream():
        body += piece
        if len(body) > LARGEST:
            raise HTTPException(413, "That is too much")
    try:
        return Lines.model_validate_json(body)
    except ValidationError as exc:  # what was wrong with it isn't repeated: that is what it said
        raise HTTPException(422, "That is no log") from exc


@router.post("")
def keep(db: DbDep, phone: PhoneDep, log: Annotated[Lines, Depends(handed_in)]) -> dict[str, Any]:
    phone_log.keep(db, phone, [line.entry() for line in log.lines])
    return {}


@router.delete("")
def forget(db: DbDep, phone: PhoneDep) -> dict[str, Any]:
    phone_log.forget(db, phone)
    return {}
