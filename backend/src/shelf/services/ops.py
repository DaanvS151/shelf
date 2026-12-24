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
from sqlalchemy import delete, func, select
from sqlalchemy.orm import Session

from shelf.db.models import (
    AppUser,
    ClientOp,
    Compartment,
    Copy,
    CopyStatus,
    EventKind,
    Loan,
    LocationEvent,
    Membership,
    Memory,
    Placement,
    ReadStatus,
    Room,
    Slip,
    SlipState,
    Unit,
    UserBookState,
    WishlistItem,
    Work,
    WorkAuthor,
)
from shelf.db.queries import memories_of
from shelf.domain.geometry import size_of
from shelf.domain.types import BookCandidate, Box, Orientation
from shelf.metadata.text import fold
from shelf.services.catalog import (
    bump,
    identify_copy,
    one_at_a_time,
    save_copy,
    save_work,
    work_authors,
)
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

SLIPS_OUT = 3  # in the whole house; the app counts as well, see app/src/data/changes.ts
KEPT_OF_A_TALK = 12  # questions, the last ones
# The app has the same numbers and the same words, see app/src/data/changes.ts.
MEMORIES, MEMORY_LENGTH = 100, 200
NOTHING_TO_NOTE = "There is nothing to remember in that"
TOO_LONG = f"That is too long to remember. Keep it under {MEMORY_LENGTH} characters"
TOO_MANY = f"Your librarians can remember {MEMORIES} things about you. Remove one to add another"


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


# As far as somebody knows: a day, a month, a year, or that it was long ago. Empty clears it.
type ReadOn = Annotated[
    str, Field(pattern=r"^(\d{4}(-(0[1-9]|1[0-2])(-(0[1-9]|[12]\d|3[01]))?)?|long ago)?$")
]


class Reading(_Op):
    kind: Literal["reading"]
    work: uuid.UUID
    status: ReadStatus | None = None
    rating: int | None = Field(default=None, ge=0, le=5)  # 0 clears it
    notes: str | None = Field(default=None, max_length=10000)
    begun: ReadOn | None = None
    finished: ReadOn | None = None
    reached: str | None = Field(default=None, max_length=200)  # empty clears it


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


class SlipIs(_Op):
    """A slip of paper in a book came out, was read (or fetched back), or was thrown away."""

    kind: Literal["slip"]
    slip: uuid.UUID
    state: Literal["out", "read", "away"]


class _Said(BaseModel):
    """What one of them said in a talk. The app reads it back."""

    who: str = Field(max_length=40)
    to: str | None = Field(default=None, max_length=40)
    text: str = Field(max_length=8000)


class _Exchange(BaseModel):
    heard: str = Field(max_length=8000)
    slip: bool | None = None  # it began with what stood on a slip
    said: list[_Said] = Field(max_length=20)


class KeepTalk(_CopyOp):
    """What was said about a book stays in it, on one slip; ``text`` is what it says outside."""

    kind: Literal["keep_talk"]
    who: str = Field(max_length=40)
    text: str = Field(min_length=1, max_length=200)
    talk: list[_Exchange] = Field(min_length=1, max_length=KEPT_OF_A_TALK)


class Remember(_Op):
    """Something the librarians know about this person. The same memory again: in other words, or
    back after it was forgotten."""

    kind: Literal["remember"]
    memory: uuid.UUID
    text: str = Field(max_length=5000)
    by: str | None = Field(default=None, max_length=40)  # the librarian who noted it


class Forget(_Op):
    kind: Literal["forget"]
    memory: uuid.UUID


class MyName(_Op):
    """What the person who sends this is called."""

    kind: Literal["my_name"]
    name: Name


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
    | Reopen
    | SlipIs
    | KeepTalk
    | Remember
    | Forget
    | MyName,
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
        return {k: v for k, v in done.result.items() if k != "undo"}
    applier = _Applier(db, library_id, user_id)
    result = applier.apply(op)
    kept = result | applier.kept
    db.add(ClientOp(id=op.id, library_id=library_id, user_id=user_id, kind=op.kind, result=kept))
    bump(db, library_id)
    return result


class _Applier:
    def __init__(self, db: Session, library_id: uuid.UUID, user_id: uuid.UUID) -> None:
        self.db, self.library_id, self.user_id = db, library_id, user_id
        self.kept: dict[str, Any] = {}  # stays with the change, to undo it by; no phone needs it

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

    def _last_event(self, copy: Copy) -> LocationEvent | None:
        return self.db.scalar(
            select(LocationEvent)
            .where(LocationEvent.copy_id == copy.id)
            .order_by(LocationEvent.created_at.desc())
            .limit(1)
        )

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
        """Undo the last thing done to a book: that it was removed, moved or corrected."""
        copy = self._copy(op.copy_id, removed=True)
        last, mistake = self._last_event(copy), self._last_correction(copy)
        if mistake and mistake.result["undo"]["after"] == (str(last.id) if last else None):
            if "was" in mistake.result["undo"]:
                self._uncorrect(copy, mistake)
            return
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
        copy, book = self._copy(op.copy_id), op.book.model_dump(mode="json")
        mistake = self._last_correction(copy)
        undo = mistake.result["undo"] if mistake else {}
        # Corrected to what it was before: that is Undo, unless the same correction came twice, or
        # somebody picked a record with that title.
        if (
            "was" in undo
            and book != undo["book"]
            and undo["name"] == [book["title"], book["authors"]]
            and (op.book.source == "manual" or op.book.work_id == undo["was"]["work"])
        ):
            self._uncorrect(copy, mistake)
            return {"copy": str(copy.id), "work": str(copy.work_id)}
        last, work = self._last_event(copy), self.db.get_one(Work, copy.work_id)
        self.kept["undo"] = {
            "book": book,
            "after": str(last.id) if last else None,
            "name": [work.title, work_authors(self.db, work.id)],
            "was": {
                "work": str(work.id),
                "edition": str(copy.edition_id) if copy.edition_id else None,
                "art": copy.art,
                "confirmed": copy.confirmed,
                "confidence": copy.confidence,
            },
            "about": self._about(work),
        }
        identify_copy(self.db, copy, op.book, confirmed=True)
        self.kept["undo"]["left"] = self._about(work)
        return {"copy": str(copy.id), "work": str(copy.work_id)}

    def _last_correction(self, copy: Copy) -> ClientOp | None:
        """The history tells where a book has been, and a correction doesn't move it. So how it was
        before is kept with the change itself."""
        return self.db.scalar(
            select(ClientOp)
            .where(
                ClientOp.library_id == self.library_id,
                ClientOp.kind == "correct",
                ClientOp.result["copy"].astext == str(copy.id),
                ClientOp.result.has_key("undo"),
            )
            .order_by(ClientOp.created_at.desc())
            .limit(1)
        )

    def _about(self, work: Work) -> dict[str, Any]:
        """What a correction may change about the book itself."""
        writers = (
            select(WorkAuthor.author_id)
            .where(WorkAuthor.work_id == work.id)
            .order_by(WorkAuthor.position)
        )
        return {
            "title": work.title,
            "authors": [str(a) for a in self.db.scalars(writers)],
            "cover_url": work.cover_url,
            "source_ids": work.source_ids,
        }

    def _uncorrect(self, copy: Copy, mistake: ClientOp) -> None:
        """The correction was a mistake: the book as it was, but for what was learned since."""
        undo = mistake.result["undo"]
        was, work = undo["was"], self.db.get_one(Work, uuid.UUID(undo["was"]["work"]))
        if copy.work_id != work.id:
            copy.work_id, copy.art = work.id, was["art"]
        copy.edition_id = uuid.UUID(was["edition"]) if was["edition"] else None
        copy.confirmed, copy.confidence = was["confirmed"], was["confidence"]
        now, about, left = self._about(work), undo["about"], undo["left"]
        back = {k: v for k, v in about.items() if v != now[k] == left[k]}
        writers = back.pop("authors", None)
        for name, value in back.items():
            setattr(work, name, value)
        if writers is not None:
            self.db.execute(delete(WorkAuthor).where(WorkAuthor.work_id == work.id))
            for n, author in enumerate(writers):
                self.db.add(WorkAuthor(work_id=work.id, author_id=uuid.UUID(author), position=n))
        mistake.result = {**mistake.result, "undo": {"after": undo["after"]}}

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
        if op.begun is not None:
            state.begun = op.begun or None
        if op.finished is not None:
            state.finished = op.finished or None
        if op.reached is not None:
            state.reached = op.reached.strip() or None

    def _my_name(self, op: MyName) -> None:
        others = self.db.scalars(
            select(AppUser)
            .join(Membership, Membership.user_id == AppUser.id)
            .where(Membership.library_id == self.library_id, AppUser.id != self.user_id)
        )
        if any(fold(p.display_name) == fold(op.name) for p in others):
            raise ScanError(f"There is already somebody called {op.name} here")
        self.db.get_one(AppUser, self.user_id).display_name = op.name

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

    def _slip(self, op: SlipIs) -> None:
        slip = self.db.get(Slip, op.slip)
        if slip is None or slip.library_id != self.library_id:
            return  # a newer one took its place
        if op.state == SlipState.OUT:
            # Both phones may have looked at a shelf before they heard of each other.
            if slip.state != SlipState.WAITING:
                return
            today = day(op.at)
            others = self.db.scalars(
                select(Slip)
                .join(Copy)
                .where(
                    Slip.library_id == self.library_id,
                    Slip.came_out.is_not(None),
                    Copy.status != CopyStatus.REMOVED,
                )
            ).all()
            out = sum(s.state == SlipState.OUT for s in others)
            if out >= SLIPS_OUT or any(s.came_out >= today for s in others if s.came_out):
                return
            slip.came_out = today
        slip.state = SlipState(op.state)

    def _keep_talk(self, op: KeepTalk) -> dict[str, Any]:
        copy = self._copy(op.copy_id)
        slip = self.db.scalar(
            select(Slip).where(
                Slip.copy_id == copy.id, Slip.talk.is_not(None), Slip.state != SlipState.AWAY
            )
        )
        if slip is None:
            slip = Slip(id=op.id, library_id=self.library_id, copy_id=copy.id)
            self.db.add(slip)
        slip.who, slip.text = op.who, op.text
        slip.talk = [part.model_dump(exclude_none=True) for part in op.talk]
        slip.created_at = op.at or datetime.now(UTC)  # the words outside are from now
        slip.state = SlipState.READ  # they were there
        self.db.flush()
        return {"slip": str(slip.id)}

    def _remember(self, op: Remember) -> dict[str, Any]:
        text = " ".join(op.text.split())
        if not text:
            raise ScanError(NOTHING_TO_NOTE)
        if len(text) > MEMORY_LENGTH:
            raise ScanError(TOO_LONG)
        memory = self.db.get(Memory, op.memory)
        if memory is not None and not self._is_mine(memory):
            raise ScanError("That isn't something about you")
        others = [m for m in memories_of(self.db, self.library_id, self.user_id) if m is not memory]
        same = next((m for m in others if _gist(m.text) == _gist(text)), None)
        if same is not None:  # one of the two is enough: the one that was there first
            if memory is not None:
                self.db.delete(memory)
            return {"memory": str(same.id)}
        if memory is None:
            if len(others) >= MEMORIES:
                raise ScanError(TOO_MANY)
            since = self._noted_before(op.memory) or op.at or datetime.now(UTC)
            memory = Memory(
                id=op.memory, library_id=self.library_id, user_id=self.user_id, created_at=since
            )
            self.db.add(memory)
        memory.text, memory.by = text, op.by
        return {"memory": str(memory.id)}

    def _forget(self, op: Forget) -> None:
        memory = self.db.get(Memory, op.memory)
        if memory is None or not self._is_mine(memory):
            return
        # Only since when it was known, for Undo. Its words are gone.
        self.kept["undo"] = {"memory": str(memory.id), "since": memory.created_at.isoformat()}
        self.db.delete(memory)

    def _is_mine(self, memory: Memory) -> bool:
        return (memory.library_id, memory.user_id) == (self.library_id, self.user_id)

    def _noted_before(self, memory: uuid.UUID) -> datetime | None:
        since = self.db.scalar(
            select(ClientOp.result["undo"]["since"].astext)
            .where(
                ClientOp.library_id == self.library_id,
                ClientOp.user_id == self.user_id,
                ClientOp.kind == "forget",
                ClientOp.result["undo"]["memory"].astext == str(memory),
            )
            .order_by(ClientOp.created_at.desc())
            .limit(1)
        )
        return datetime.fromisoformat(since) if since else None


def _gist(text: str) -> str:
    """Two memories with the same one are the same."""
    return fold(text) or text
