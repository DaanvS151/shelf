"""Small changes made on the phone: lent out, moved, read, rated, wished for.

The app applies a change at once and sends it when it can, possibly hours later and possibly
twice. Every change has an id made on the phone, so a repeat is recognised and ignored.
"""

from __future__ import annotations

import logging
import uuid
from datetime import UTC, date, datetime
from typing import Annotated, Any, Literal

from pydantic import BaseModel, BeforeValidator, Field, TypeAdapter
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from shelf.db.models import (
    ClientOp,
    Compartment,
    Copy,
    CopyStatus,
    EventKind,
    Loan,
    LocationEvent,
    Placement,
    ReadStatus,
    Room,
    Unit,
    UserBookState,
    WishlistItem,
    Work,
)
from shelf.domain.geometry import size_of
from shelf.domain.types import BookCandidate, Box, Orientation
from shelf.services.catalog import bump, identify_copy, one_at_a_time, save_copy, save_work
from shelf.services.house import Name, resize_unit
from shelf.services.reviews import name_item, reopen
from shelf.services.scans import (
    ScanError,
    before_state,
    close_loans,
    day,
    reopen_loan,
    restore_placement,
)

logger = logging.getLogger(__name__)


class _Op(BaseModel):
    id: uuid.UUID
    at: datetime | None = None


class _CopyOp(_Op):
    copy_id: uuid.UUID = Field(alias="copy")


class TakeOut(_CopyOp):
    kind: Literal["take_out"]


class Lend(_CopyOp):
    kind: Literal["lend"]
    to: Name
    due: date | None = None
    since: date | None = None  # when that wasn't now


class PutBack(_CopyOp):
    """Back on the shelf: where it was, or in ``shelf``."""

    kind: Literal["put_back"]
    shelf: uuid.UUID | None = None


class Move(_CopyOp):
    kind: Literal["move"]
    shelf: uuid.UUID


class Remove(_CopyOp):
    kind: Literal["remove"]


class Restore(_CopyOp):
    """It was removed by mistake: back in the library, where it stood."""

    kind: Literal["restore"]


class CopyNotes(_CopyOp):
    kind: Literal["copy_notes"]
    notes: str = Field(max_length=5000)


class Correct(_CopyOp):
    """This copy is a different book than the library thinks."""

    kind: Literal["correct"]
    book: BookCandidate


class AddBook(_Op):
    """A book added by hand or from the lens, optionally straight onto a shelf."""

    kind: Literal["add_book"]
    book: BookCandidate
    shelf: uuid.UUID | None = None


class Reading(_Op):
    kind: Literal["reading"]
    work: uuid.UUID
    status: ReadStatus | None = None
    rating: int | None = Field(default=None, ge=0, le=5)  # 0 clears it
    notes: str | None = Field(default=None, max_length=10000)


class Wish(_Op):
    kind: Literal["wish"]
    title: str = Field(min_length=1, max_length=500)
    # Some books name everybody who ever touched them. Ten are enough.
    authors: Annotated[list[str], BeforeValidator(lambda v: v[:10])] = Field(default_factory=list)
    series: uuid.UUID | None = None
    note: str | None = Field(default=None, max_length=2000)
    book: BookCandidate | None = None


class Unwish(_Op):
    kind: Literal["unwish"]
    wish: uuid.UUID


class RenameRoom(_Op):
    kind: Literal["rename_room"]
    room: uuid.UUID
    name: Name


class RenameUnit(_Op):
    kind: Literal["rename_unit"]
    unit: uuid.UUID
    name: Name


class MeasureUnit(_Op):
    """The true outside width of a place, from a tape measure. Everything in it scales along."""

    kind: Literal["measure_unit"]
    unit: uuid.UUID
    width_mm: float = Field(gt=100, lt=20000)


class _ItemOp(_Op):
    item_id: uuid.UUID = Field(alias="item")


class NameItem(_ItemOp):
    """What an ornament is called, and what it is."""

    kind: Literal["name_item"]
    label: Name
    what: Name | None = Field(default=None, alias="is")


class Reopen(_ItemOp):
    """The answer about what an item is was a mistake: ask it again, as it was asked."""

    kind: Literal["reopen"]


type AnyOp = Annotated[
    TakeOut
    | Lend
    | PutBack
    | Move
    | Remove
    | Restore
    | CopyNotes
    | Correct
    | AddBook
    | Reading
    | Wish
    | Unwish
    | RenameRoom
    | RenameUnit
    | MeasureUnit
    | NameItem
    | Reopen,
    Field(discriminator="kind"),
]
OPS: TypeAdapter[AnyOp] = TypeAdapter(AnyOp)


def apply_op(
    db: Session, library_id: uuid.UUID, user_id: uuid.UUID, raw: dict[str, Any]
) -> dict[str, Any]:
    """Apply one change inside the caller's transaction. Repeats return the first result."""
    op = OPS.validate_python(raw)
    # First of all: the phone may be sending it again while the first one is still being saved.
    one_at_a_time(db, library_id)
    done = db.scalar(
        select(ClientOp).where(ClientOp.id == op.id, ClientOp.library_id == library_id)
    )
    if done is not None:
        return done.result
    result = _Applier(db, library_id, user_id).apply(op)
    db.add(ClientOp(id=op.id, library_id=library_id, user_id=user_id, kind=op.kind, result=result))
    bump(db, library_id)
    return result


class _Applier:
    def __init__(self, db: Session, library_id: uuid.UUID, user_id: uuid.UUID) -> None:
        self.db, self.library_id, self.user_id = db, library_id, user_id

    def apply(self, op: AnyOp) -> dict[str, Any]:
        handler = getattr(self, f"_{op.kind}")
        return handler(op) or {"ok": True}

    # -- helpers

    def _copy(self, copy_id: uuid.UUID, *, removed: bool = False) -> Copy:
        copy = self.db.get(Copy, copy_id)
        gone = copy is not None and copy.status == CopyStatus.REMOVED and not removed
        if copy is None or copy.library_id != self.library_id or gone:
            raise ScanError("That book isn't in the library any more")
        return copy

    def _shelf(self, compartment_id: uuid.UUID) -> Compartment:
        compartment = self.db.get(Compartment, compartment_id)
        if compartment is None or self.db.get_one(Unit, compartment.unit_id).library_id != (
            self.library_id
        ):
            raise ScanError("That shelf doesn't exist")
        return compartment

    def _placement(self, copy: Copy) -> Placement | None:
        return self.db.scalar(select(Placement).where(Placement.copy_id == copy.id))

    def _event(
        self,
        copy: Copy,
        kind: EventKind,
        before: dict[str, Any] | None,
        note: str | None = None,
    ) -> None:
        self.db.flush()
        p = self._placement(copy)
        self.db.add(
            LocationEvent(
                library_id=self.library_id,
                copy_id=copy.id,
                kind=kind,
                compartment_id=p.compartment_id if p else None,
                box=p.box if p else None,
                orientation=p.orientation if p else None,
                reading_order=p.reading_order if p else None,
                user_id=self.user_id,
                before=before,
                note=note,
            )
        )

    def _item(self, placement_id: uuid.UUID) -> Placement:
        placement = self.db.get(Placement, placement_id)
        if placement is None or placement.library_id != self.library_id:
            raise ScanError("That item is no longer there; a newer scan replaced it")
        return placement

    def _place(self, copy: Copy, compartment: Compartment) -> None:
        """At the end of the shelf, without a measured position until the next scan."""
        placement = self._placement(copy)
        if placement is not None and placement.compartment_id == compartment.id:
            return
        last = self.db.scalar(
            select(func.max(Placement.reading_order)).where(
                Placement.compartment_id == compartment.id
            )
        )
        if placement is None:
            placement = Placement(
                library_id=self.library_id,
                copy_id=copy.id,
                orientation=Orientation.UPRIGHT,
                image=copy.spine_image,
            )
            self.db.add(placement)
        placement.compartment_id = compartment.id
        if placement.orientation == Orientation.FACE_OUT:
            placement.orientation = Orientation.UPRIGHT  # we saw its cover, not how thick it is
        elif placement.box:
            placement.size = placement.size or size_of(
                Box(**placement.box), placement.lean_deg, placement.orientation == Orientation.FLAT
            )
        placement.box, placement.lean_deg = None, 0.0
        placement.reading_order = 0 if last is None else last + 1
        placement.detection_id = placement.scan_session_id = None
        placement.placed_at = datetime.now(UTC)

    # -- one method per change

    def _take_out(self, op: TakeOut) -> None:
        copy = self._copy(op.copy_id)
        before = before_state(copy, self._placement(copy))
        close_loans(self.db, copy)
        copy.status = CopyStatus.OUT
        self._event(copy, EventKind.MARKED_OUT, before)

    def _lend(self, op: Lend) -> None:
        copy = self._copy(op.copy_id)
        before = before_state(copy, self._placement(copy))
        close_loans(self.db, copy)
        copy.status = CopyStatus.LENT
        self.db.add(
            Loan(copy_id=copy.id, borrower=op.to, lent_on=op.since or day(op.at), due_on=op.due)
        )
        self._event(copy, EventKind.LENT, before, op.to)

    def _put_back(self, op: PutBack) -> None:
        copy = self._copy(op.copy_id)
        before = before_state(copy, self._placement(copy))
        close_loans(self.db, copy)
        copy.status = CopyStatus.ON_SHELF
        if op.shelf is not None:
            self._place(copy, self._shelf(op.shelf))
        elif before["placement"] is None:
            self._back_where_it_was(copy)
        self._event(copy, EventKind.RETURNED, before)

    def _back_where_it_was(self, copy: Copy) -> None:
        """A scan that doesn't see a book takes its place away, and remembers it."""
        lost = self.db.scalar(
            select(LocationEvent)
            .where(LocationEvent.copy_id == copy.id, LocationEvent.kind == EventKind.NOT_SEEN)
            .order_by(LocationEvent.created_at.desc())
            .limit(1)
        )
        place = ((lost.before if lost else None) or {}).get("placement")
        if place and self.db.get(Compartment, uuid.UUID(place["compartment_id"])):
            self.db.add(restore_placement(self.library_id, place))

    def _move(self, op: Move) -> None:
        copy = self._copy(op.copy_id)
        before = before_state(copy, self._placement(copy))
        if copy.status != CopyStatus.LENT:  # who has it, still has it: only its place is another
            copy.status = CopyStatus.ON_SHELF
        self._place(copy, self._shelf(op.shelf))
        self._event(copy, EventKind.MOVED, before)

    def _remove(self, op: Remove) -> None:
        copy = self._copy(op.copy_id, removed=True)
        if copy.status == CopyStatus.REMOVED:
            return  # the other phone was first
        placement = self._placement(copy)
        before = before_state(copy, placement)
        close_loans(self.db, copy)
        copy.status = CopyStatus.REMOVED
        if placement is not None:
            self.db.delete(placement)
        self._event(copy, EventKind.REMOVED, before)

    def _restore(self, op: Restore) -> None:
        """Undo the last thing done to a book: that it was removed, or moved."""
        copy = self._copy(op.copy_id, removed=True)
        last = self.db.scalar(
            select(LocationEvent)
            .where(LocationEvent.copy_id == copy.id)
            .order_by(LocationEvent.created_at.desc())
            .limit(1)
        )
        wanted = EventKind.REMOVED if copy.status == CopyStatus.REMOVED else EventKind.MOVED
        if last is None or last.kind != wanted:
            return
        before = last.before or {}
        placement = self._placement(copy)
        now = before_state(copy, placement)
        if placement is not None:
            self.db.delete(placement)
            self.db.flush()
        copy.status = CopyStatus(before.get("status", CopyStatus.ON_SHELF))
        if copy.status == CopyStatus.LENT:
            reopen_loan(self.db, copy)
        place = before.get("placement")
        if place and self.db.get(Compartment, uuid.UUID(place["compartment_id"])):
            self.db.add(restore_placement(self.library_id, place))
        self._event(copy, EventKind.UNDONE, now, f"{wanted.value} by mistake")

    def _copy_notes(self, op: CopyNotes) -> None:
        self._copy(op.copy_id).notes = op.notes.strip() or None

    def _correct(self, op: Correct) -> dict[str, Any]:
        copy = self._copy(op.copy_id)
        identify_copy(self.db, copy, op.book, confirmed=True)
        return {"copy": str(copy.id), "work": str(copy.work_id)}

    def _add_book(self, op: AddBook) -> dict[str, Any]:
        copy = save_copy(self.db, self.library_id, op.book, confirmed=True)
        if op.shelf is not None:
            self._place(copy, self._shelf(op.shelf))
        self._event(copy, EventKind.PLACED, None)
        return {"copy": str(copy.id), "work": str(copy.work_id)}

    def _reading(self, op: Reading) -> None:
        if self.db.get(Work, op.work) is None:
            raise ScanError("That book isn't in the library any more")
        state = self.db.get(UserBookState, (self.user_id, op.work))
        if state is None:
            state = UserBookState(user_id=self.user_id, work_id=op.work)
            state.read_status = ReadStatus.UNREAD
            self.db.add(state)
        if op.status is not None:
            state.read_status = op.status
        if op.rating is not None:
            state.rating = op.rating or None
        if op.notes is not None:
            state.notes = op.notes.strip() or None

    def _wish(self, op: Wish) -> dict[str, Any]:
        work_id = None
        if op.book is not None:
            work_id = save_work(self.db, self.library_id, op.book).id
        wish = WishlistItem(
            id=op.id,  # the app knows it by this until the server has answered
            library_id=self.library_id,
            user_id=self.user_id,
            work_id=work_id,
            title=op.title,
            authors=op.authors,
            series_id=op.series,
            note=op.note,
        )
        self.db.add(wish)
        self.db.flush()
        return {"wish": str(wish.id)}

    def _unwish(self, op: Unwish) -> None:
        wish = self.db.get(WishlistItem, op.wish)
        if wish is not None and wish.library_id == self.library_id:
            self.db.delete(wish)

    def _rename_room(self, op: RenameRoom) -> None:
        room = self.db.get(Room, op.room)
        if room is None or room.library_id != self.library_id:
            raise ScanError("That room doesn't exist")
        taken = self.db.scalar(
            select(Room).where(
                Room.library_id == self.library_id,
                func.lower(Room.name) == op.name.lower(),
                Room.id != room.id,
            )
        )
        if taken is not None:
            raise ScanError(f"There is already a room called {taken.name}")
        room.name = op.name

    def _rename_unit(self, op: RenameUnit) -> None:
        unit = self.db.get(Unit, op.unit)
        if unit is None or unit.library_id != self.library_id:
            raise ScanError("That bookcase doesn't exist")
        unit.name = op.name

    def _measure_unit(self, op: MeasureUnit) -> None:
        unit = self.db.get(Unit, op.unit)
        if unit is None or unit.library_id != self.library_id or not unit.width_mm:
            raise ScanError("That bookcase doesn't exist")
        resize_unit(self.db, unit, op.width_mm / unit.width_mm, measured="tape")

    def _name_item(self, op: NameItem) -> None:
        name_item(self.db, self._item(op.item_id), self.user_id, op.label, op.what)

    def _reopen(self, op: Reopen) -> None:
        reopen(self.db, self._item(op.item_id), self.user_id)
