"""What was changed in the preview, brought into the library.

The preview (``app/src/demo``) starts from a copy of the library with its real ids and keeps what
differs from it; ``services/kept.py`` reads that. Every difference is laid next to the library as
it is now. What nobody touched here since that copy was made changes along; anything else stays as
it is, and the report says so. What came along is remembered with the person whose changes they
are, so the same changes twice do nothing, and later on only what is new in them comes along.
"""

from __future__ import annotations

import base64
import binascii
import tempfile
import uuid
from collections import Counter, defaultdict
from collections.abc import Callable, Iterable
from dataclasses import dataclass, field
from datetime import UTC, date, datetime
from pathlib import Path
from typing import Any

import cv2
import numpy as np
from pydantic import ValidationError
from sqlalchemy import Engine, func, select
from sqlalchemy.exc import DataError
from sqlalchemy.orm import Session, sessionmaker

from shelf.ai.models import ModelRouter
from shelf.db.models import (
    AppUser,
    Author,
    Capture,
    CaptureKind,
    CaptureStatus,
    ClientOp,
    Compartment,
    Copy,
    CopyStatus,
    Detection,
    DetectionStatus,
    EventKind,
    Loan,
    LocationEvent,
    Look,
    Membership,
    Memory,
    Placement,
    ReviewItem,
    ReviewStatus,
    Room,
    ScanKind,
    ScanSession,
    ScanStatus,
    Series,
    SeriesEntry,
    Slip,
    Unit,
    UserBookState,
    WishlistItem,
    Work,
)
from shelf.domain.types import BookCandidate, Box, ItemKind, Orientation, SeriesRef
from shelf.imaging.io import encode_jpeg, load_image
from shelf.metadata.matching import title_similarity
from shelf.metadata.text import fold
from shelf.pipeline.identify import Resolver
from shelf.services.catalog import (
    bump,
    link_series,
    one_at_a_time,
    save_copy,
    save_work,
    work_authors,
)
from shelf.services.house import add_drawn_unit, remove_unit
from shelf.services.kept import Kept
from shelf.services.ops import apply_op
from shelf.services.reviews import ReviewService
from shelf.services.scans import (
    NAMELESS,
    ScanError,
    ScanService,
    _placement_state,
    before_state,
    close_loans,
    open_photo,
)
from shelf.services.snapshot import build_snapshot
from shelf.storage import FileKind, Storage

MEMORY = "bring"  # the kind of ClientOp that knows what came along before
PAST = 1000  # saves that the preview remembers (changes.ts)
LISTS = (
    "people",
    "rooms",
    "units",
    "authors",
    "works",
    "series",
    "copies",
    "items",
    "states",
    "wishlist",
    "slips",
    "memories",
)
IN_WORDS = ("where", "photo")  # these follow from the place itself, or from the photo here
SPOT = {"shelf", "box", "size", "lean", "flat", "front", "image", "colour", "far"}
SAME_MM = 3.0  # a box that differs less than this lies where it lay
LEANS = 4.0  # degrees; as the scanner has it
SHARE = 0.5  # of two boxes in common: then it is the same spot
PIXELS_PER_MM, LONGEST = 2.0, 3000  # of the picture of a shelf that is put together from its spines
WOOD = (52, 58, 66)

SINCE = {
    CopyStatus.ON_SHELF: "it is back on its shelf here",
    CopyStatus.OUT: "somebody took it out here since",
    CopyStatus.LENT: "it was lent to somebody here since",
    CopyStatus.MISSING: "it is missing here since a later photo",
    CopyStatus.REMOVED: "it was taken out of the library here",
}
PHOTOGRAPHED = "that shelf was photographed here since"
CAME = {
    "called": ("name of a person", "names of people"),
    "rooms": ("room", "rooms"),
    "units": ("bookcase", "bookcases"),
    "names": ("new name for a room or bookcase", "new names for rooms and bookcases"),
    "measured": ("bookcase with its real width", "bookcases with their real width"),
    "books": ("book added", "books added"),
    "named": ("spine that got its title", "spines that got their title"),
    "same": ("book that was added here as well", "books that were added here as well"),
    "corrected": ("title or author put right", "titles or authors put right"),
    "moved": ("book on another shelf", "books on another shelf"),
    "seen": ("book photographed again", "books photographed again"),
    "lent": ("book lent out", "books lent out"),
    "out": ("book taken out", "books taken out"),
    "back": ("book back on its shelf", "books back on their shelves"),
    "missing": ("book missing", "books missing"),
    "removed": ("book taken out of the library", "books taken out of the library"),
    "notes": ("note in a book", "notes in books"),
    "spines": ("spine without a name", "spines without a name"),
    "ornaments": ("ornament", "ornaments"),
    "reading": ("book read, rated or written about", "books read, rated or written about"),
    "wishes": ("wish", "wishes"),
    "unwished": ("wish taken off the list", "wishes taken off the list"),
    "series": ("volume in a series", "volumes in a series"),
    "slips": ("slip in a book", "slips in books"),
    "memories": ("thing the librarians know", "things the librarians know"),
    "scans": ("scan", "scans"),
    "photos": ("photo that still has to be read", "photos that still have to be read"),
    "looks": ("look-up from the lens", "look-ups from the lens"),
    "gone": ("bookcase taken away", "bookcases taken away"),
}


@dataclass
class Brought:
    """What came along, in words, and what didn't with the reason."""

    came: list[str]
    left: list[dict[str, str]]


@dataclass
class _Thing:
    """A thing that is new or different in the preview. ``before``: how it may be here for the
    change to be about that; None for one that wasn't there."""

    key: str  # what the preview calls it
    mine: dict[str, Any] | None
    before: list[dict[str, Any] | None]
    fields: set[str]
    was: dict[str, Any] | None = None  # in the library that the preview began with

    @property
    def is_new(self) -> bool:
        return self.mine is not None and not any(self.before)

    def values(self, name: str) -> list[Any]:
        return [b.get(name) for b in self.before if b is not None]


def whose(db: Session, kept: Kept, name: str | None = None) -> AppUser:
    """The person these changes belong to: who is named, or else whose preview it was."""
    people = db.scalars(
        select(AppUser)
        .join(Membership, Membership.user_id == AppUser.id)
        .where(Membership.library_id == kept.library)
        .order_by(AppUser.created_at)
    ).all()
    if name:
        found = [p for p in people if fold(p.display_name) == fold(name) or str(p.id) == name]
    else:
        found = [p for p in people if str(p.id) == kept.me]
    if not people:
        raise ScanError("These changes belong to another library")
    if len(found) != 1:
        names = " or ".join(p.display_name for p in people)
        raise ScanError(f"Whose changes are these? Say {names}")
    said = ((kept.changes.get("lists") or {}).get("people", {}).get(kept.me) or {}).get("name")
    other = next(
        (p for p in people if p is not found[0] and fold(p.display_name) == fold(said or "")), None
    )
    if other is not None and not name:
        raise ScanError(
            f"Whoever made these changes is called {other.display_name}."
            f' Add --person "{other.display_name}"'
        )
    return found[0]


def bring(
    engine: Engine,
    storage: Storage,
    router: ModelRouter,
    resolver: Resolver,
    kept: Kept,
    *,
    person: str | None = None,
    trying: bool = False,
) -> Brought:
    """All of it in one transaction: when something goes wrong halfway, nothing has happened.
    ``trying`` does the same and takes it all back."""
    with (
        tempfile.TemporaryDirectory() as folder,
        engine.connect() as conn,
        conn.begin() as all_of_it,
    ):
        # The services each finish their own transaction; inside this one those are only steps.
        sessions = sessionmaker(
            conn, expire_on_commit=False, join_transaction_mode="create_savepoint"
        )
        aside = _Aside(folder, storage)
        with sessions() as db:
            work = _Bringing(
                db,
                aside,
                ScanService(sessions, aside, router, resolver),
                ReviewService(sessions, router, resolver),
                kept.library,
                whose(db, kept, person).id,
                kept,
            )
            done = work.run()
            db.commit()
        if trying:
            all_of_it.rollback()
        else:
            aside.settle()
    return done


class _Aside(Storage):
    """New pictures go to a folder of their own until all is well; the others are read where they
    are."""

    def __init__(self, root: str, real: Storage) -> None:
        super().__init__(root)
        self.real = real

    def path(self, key: str) -> Path:
        here = super().path(key)
        return here if here.exists() else self.real.path(key)

    def settle(self) -> None:
        for file in self.root.glob("*/*"):
            self.real.put(FileKind(file.parent.name), file.read_bytes(), file.suffix[1:])


@dataclass
class _Bringing:
    db: Session
    storage: Storage
    scans: ScanService
    reviews: ReviewService
    library_id: uuid.UUID
    user_id: uuid.UUID
    file: Kept
    came: Counter[str] = field(default_factory=Counter)
    left: Counter[tuple[str, str]] = field(default_factory=Counter)

    def __post_init__(self) -> None:
        self.changes: dict[str, Any] = self.file.changes
        self.lists: dict[str, Any] = self.changes.get("lists") or {}
        self.key = uuid.uuid5(self.library_id, f"{MEMORY}/{self.user_id}")
        self.memory = self.db.get(ClientOp, self.key)
        known = self.memory.result if self.memory else {}
        saves = self.file.saves
        if known.get("save") and known["save"] not in saves and len(saves) <= PAST:
            raise ScanError(
                "These changes are older than what came along before, or somebody else's."
                " Fetch them again, or say whose they are with --person"
            )
        self.ids: dict[str, str] = dict(known.get("ids", {}))  # their name in the preview, and here
        # Somebody who erased the preview and started again takes nothing back that is here now.
        first = next(iter(self.changes.get("log") or []), {})
        self.began = {"base": self.changes.get("base"), "began": first.get("at")}
        again = all(known.get(k) == v for k, v in self.began.items())
        self.brought = {
            name: self._known(name, known.get("brought", {}).get(name, {}), again) for name in LISTS
        }
        self.news = {name: self._news(name, again) for name in LISTS}
        self.sessions: list[tuple[ScanSession, dict[str, Any] | None]] = []
        self.stood: dict[tuple[uuid.UUID, uuid.UUID], list[tuple[Placement, dict[str, Any]]]]
        self.stood = defaultdict(list)
        self.earlier: dict[uuid.UUID, dict[str, Any] | None] = {}  # books, before they changed

    def _known(self, name: str, brought: dict[str, Any], again: bool) -> dict[str, Any]:
        """What came along before. The library of a newer preview holds it already, so it isn't
        among the changes there any more. That is no reason to take it back, now or later on."""
        if again:
            return dict(brought)
        was, here = self.file.was.get(name, {}), self.lists.get(name, {})
        return {
            key: {"was": _bare(was.get(key)), "now": last["now"]}
            if key in here
            else {**last, "past": True}
            for key, last in brought.items()
        }

    def _news(self, name: str, again: bool) -> dict[str, _Thing]:
        """What the preview says that it didn't before. What it said before and doesn't now was
        taken back there, unless it began anew (``again`` is false then)."""
        out = {}
        was = self.file.was.get(name, {})
        for key, change in self.lists.get(name, {}).items():
            last = self.brought[name].get(key)
            before = last["was"] if last and "past" not in last else _bare(was.get(key))
            mine = _bare(_whole(name, key, before, change))
            known = [before, last["now"]] if last else [before]
            latest = known[-1] or {}
            fields = {f for f in {*latest, *(mine or {})} if latest.get(f) != (mine or {}).get(f)}
            if fields or (mine is None) != (known[-1] is None):
                out[key] = _Thing(key, mine, known, fields, before)
        if again:
            for key, last in self.brought[name].items():
                if "past" in last or key in self.lists.get(name, {}):
                    continue
                if last["now"] != last["was"]:
                    now, was_then = last["now"] or {}, last["was"] or {}
                    fields = {f for f in {*now, *was_then} if now.get(f) != was_then.get(f)}
                    out[key] = _Thing(key, last["was"], [last["now"]], fields, last["was"])
        return out

    # ------------------------------------------------------------------ one after the other

    def run(self) -> Brought:
        one_at_a_time(self.db, self.library_id)
        self.started = self.db.scalar(select(func.clock_timestamp()))
        self._shelves_photographed_since()
        self._each("people", self._person, lambda t: "What you are called")
        self._each("rooms", self._room, lambda t: _name(t))
        self._each("units", self._unit, lambda t: _name(t))
        self.here = build_snapshot(self.db, self.library_id, self.user_id)
        self._past_scans()
        self._each("units", self._photo_of_unit, lambda t: f"The photo of {_name(t)}", last=False)
        self._books()
        self._each("items", self._thing, self._called)
        self._each("works", self._respelled, lambda t: _name(t))
        self._each("states", self._state, lambda t: self._title(t.key.partition("/")[2]))
        self._each("series", self._series, lambda t: _name(t))
        self._each("slips", self._slip, lambda t: f"A slip in {self._title_of(t)}")
        self._each("memories", self._memory, lambda t: "Something the librarians know")
        self.listed = {
            w["id"] for w in build_snapshot(self.db, self.library_id, self.user_id)["wishlist"]
        }
        self._each("wishlist", self._wish, lambda t: _name(t))
        self._each("units", self._taken_away, lambda t: _name(t))
        self._finish_scans()
        self._history()
        self._unread_photos()
        self._looks()
        if self.file.choices:
            self._skip("The talk that was going on, and small choices", "every phone has its own")
        self._remember()
        return Brought(
            [f"{n} {CAME[kind][n != 1]}" for kind in CAME if (n := self.came[kind])],
            [
                {"what": f"{what} ({n})" if n > 1 else what, "why": why}
                for (what, why), n in self.left.items()
            ],
        )

    def _each(
        self,
        name: str,
        do: Callable[[_Thing], bool | None],
        called: Callable[[_Thing], str],
        *,
        last: bool = True,
    ) -> None:
        for thing in self.news[name].values():
            if self._try(lambda t=thing: do(t), lambda t=thing: called(t)) and last:
                self._keep(name, thing)

    def _try(self, do: Callable[[], bool | None], called: Callable[[], str]) -> bool:
        """One thing. When it can't come along, nothing of it does, and the rest goes on."""
        ids, came, sessions = dict(self.ids), Counter(self.came), list(self.sessions)
        stood = {spot: list(standing) for spot, standing in self.stood.items()}
        try:
            with self.db.begin_nested():
                return do() is not False
        except (ScanError, ValidationError, DataError) as why:
            self.ids, self.came, self.sessions = ids, came, sessions
            self.stood = defaultdict(list, stood)
            no_fit = "it is too long or damaged, so it can't be kept here"
            self._skip(called(), str(why) if isinstance(why, ScanError) else no_fit)
            return False

    def _keep(self, name: str, thing: _Thing) -> None:
        self.brought[name][thing.key] = {"was": thing.was, "now": thing.mine}

    def _skip(self, what: str, why: str) -> None:
        self.left[what, why] += 1

    def _remember(self) -> None:
        """Which save it was changes nothing for the phones, so they don't have to hear of it."""
        save = {"save": self.file.saves[0]}
        result = {**self.began, "ids": self.ids, "brought": self.brought, **save}
        if (self.memory.result if self.memory else {}) | save != result:
            bump(self.db, self.library_id)
        if self.memory is None:
            self.memory = ClientOp(
                id=self.key, library_id=self.library_id, user_id=self.user_id, kind=MEMORY
            )
            self.db.add(self.memory)
        self.memory.result = result
        self.db.flush()

    # ------------------------------------------------------------------ names of things

    def _id(self, key: str) -> uuid.UUID:
        """What it is called here. A new thing keeps its name when that can be one of ours."""
        name = self.ids.get(key, key)
        try:
            return uuid.UUID(name)
        except ValueError:
            return uuid.uuid5(self.library_id, name)

    def _found[T](self, kind: type[T], key: str) -> T | None:
        row = self.db.get(kind, self._id(key))
        return row if row is not None and self._is_ours(row) else None

    def _is_ours(self, row: Any) -> bool:
        if isinstance(row, Compartment):
            return self.db.get_one(Unit, row.unit_id).library_id == self.library_id
        owner = getattr(row, "library_id", getattr(row, "owner_library_id", None))
        return owner in (None, self.library_id)

    def _op(self, kind: str, *, by: uuid.UUID | None = None, **fields: Any) -> dict[str, Any]:
        change = {"id": str(uuid.uuid4()), "kind": kind, **fields}
        self.db.flush()
        return apply_op(self.db, self.library_id, by or self.user_id, change)

    def _entry(self, name: str, key: str) -> dict[str, Any]:
        """Something of the preview, whether it is new, changed or only stands next to that."""
        before = self.file.was.get(name, {}).get(key)
        change = self.lists.get(name, {}).get(key, {})
        return _whole(name, key, before, change) or before or {}

    def _title(self, key: str) -> str:
        work = self._found(Work, key)
        return work.title if work else self._entry("works", key).get("title", "A book")

    def _title_of(self, thing: _Thing) -> str:
        entry = thing.mine or next((b for b in thing.before if b), {})
        copy = entry if "work" in entry else self._entry("copies", entry.get("copy", ""))
        row = self._found(Copy, entry["copy"]) if entry.get("copy") else None
        return self._title(copy.get("work") or (str(row.work_id) if row else ""))

    def _called(self, thing: _Thing) -> str:
        entry = thing.mine or next((b for b in thing.before if b), {})
        if entry.get("kind") == "prop":
            return entry.get("label") or "An ornament"
        shelf = self._shelf_name(entry.get("shelf", ""))
        return f"A spine without a name{f' on the {shelf}' if shelf else ''}"

    def _shelf_name(self, key: str) -> str | None:
        here = str(self._id(key))
        for unit in self.here["units"]:
            for c in unit["compartments"]:
                if c["id"] == here:
                    return f"{c['name']} of the {unit['name']}" if c.get("name") else unit["name"]
        return None

    # ------------------------------------------------------------------ people

    def _person(self, thing: _Thing) -> None:
        """What they said they are called. Nobody can change the name of somebody else there."""
        name = (thing.mine or {}).get("name")
        now = self.db.get_one(AppUser, self.user_id).display_name
        is_theirs = str(self.user_id) == self.file.me
        if thing.key != self.file.me or not name or name == now:
            return
        if not is_theirs and fold(name) == fold(now):
            return
        if not is_theirs or now not in thing.values("name"):
            raise ScanError(f"it is {now} here")
        self._op("my_name", name=name)
        self.came["called"] += 1

    # ------------------------------------------------------------------ rooms and bookcases

    def _room(self, thing: _Thing) -> None:
        if thing.mine is None:
            return  # it goes with its last bookcase
        name = thing.mine["name"]
        if thing.is_new:
            same = self.db.scalar(
                select(Room).where(
                    Room.library_id == self.library_id, func.lower(Room.name) == name.lower()
                )
            )
            if same is None:
                same = Room(id=self._id(thing.key), library_id=self.library_id, name=name)
                self.db.add(same)
                self.came["rooms"] += 1
            self.ids[thing.key] = str(same.id)
            return
        room = self._found(Room, thing.key)
        if room is None:
            raise ScanError("that room isn't here any more")
        self._rename(thing, room.name, "rename_room", room=str(room.id))

    def _rename(self, thing: _Thing, now: str, kind: str, **of: str) -> None:
        name = thing.mine["name"]
        if "name" not in thing.fields or now == name:
            return
        if now not in thing.values("name"):
            raise ScanError(f"it is called {now} here")
        self._op(kind, name=name, **of)
        self.came["names"] += 1

    def _unit(self, thing: _Thing) -> None:
        if thing.mine is None:
            return  # at the very end
        if thing.is_new:
            self._new_unit(thing)
            return
        unit = self._found(Unit, thing.key)
        if unit is None:
            raise ScanError("it isn't here any more")
        self._rename(thing, unit.name, "rename_unit", unit=str(unit.id))
        width = thing.mine["width"]
        if "width" not in thing.fields or abs(unit.width_mm - width) < 1:
            return
        if all(abs(unit.width_mm - was) >= 1 for was in thing.values("width")):
            raise ScanError(f"it is {unit.width_mm:.0f} mm wide here, by another measurement")
        self._op("measure_unit", unit=str(unit.id), width_mm=width)
        self.came["measured"] += 1

    def _new_unit(self, thing: _Thing) -> None:
        mine = thing.mine
        room = self._found(Room, mine["room"])
        if room is None:
            raise ScanError("its room isn't here any more")
        for unit in self.db.scalars(select(Unit).where(Unit.room_id == room.id)):
            shelves = sorted(unit.compartments, key=lambda c: c.label)
            if fold(unit.name) == fold(mine["name"]) and len(shelves) == len(mine["compartments"]):
                break  # somebody added it here as well
        else:
            unit = add_drawn_unit(self.db, self.library_id, room.id, self._id(thing.key), mine)
            shelves = sorted(unit.compartments, key=lambda c: c.label)
            self.came["units"] += 1
        self.ids[thing.key] = str(unit.id)
        drawn = sorted(mine["compartments"], key=lambda c: c["label"])
        self.ids |= {c["id"]: str(s.id) for c, s in zip(drawn, shelves, strict=True)}

    def _photo_of_unit(self, thing: _Thing) -> None:
        """A photo of the whole bookcase, unless the one here shows more."""
        photo = (thing.mine or {}).get("photo")
        unit = self._found(Unit, thing.key) if photo else None
        if unit is None or "photo" not in thing.fields or not _is_made(photo["image"]):
            return
        data = self._picture(photo["image"])
        if data is None:
            raise ScanError("it wasn't kept there; take it again")
        image = open_photo(data, whole=True)
        now = self.db.get(Capture, unit.overview_capture_id) if unit.overview_capture_id else None
        if now is not None and now.width >= image.shape[1]:
            if photo["image"] in self.ids:
                return
            raise ScanError("the one that is here is sharper, so that one stays")
        larger = np.diag([image.shape[1] / photo["width"], image.shape[0] / photo["height"], 1.0])
        to_face = np.linalg.inv(larger @ np.array(photo["fromFace"], dtype=float))
        shelves = {str(c.id) for c in unit.compartments}
        scan = self._scan_with(shelves, whole=True)
        self.db.flush()
        key = self.scans.add_photo(
            scan.id,
            image,
            unit_id=unit.id,
            kind=CaptureKind.OVERVIEW,
            to_face=(to_face / to_face[2, 2]).tolist(),
        )
        self.db.expire_all()
        self.db.get_one(Capture, key).status = CaptureStatus.DONE  # the preview has read it
        self.ids[photo["image"]] = str(key)

    def _taken_away(self, thing: _Thing) -> None:
        unit = self._found(Unit, thing.key) if thing.mine is None else None
        if unit is None:
            return
        known = {str(self._id(k)) for k, e in self.lists.get("items", {}).items() if e is None}
        standing = select(Placement.id).where(
            Placement.compartment_id.in_([c.id for c in unit.compartments])
        )
        if any(str(p) not in known for p in self.db.scalars(standing)):
            raise ScanError("something stands on it here that the preview didn't know")
        remove_unit(self.db, self.library_id, unit.id)
        self.came["gone"] += 1

    # ------------------------------------------------------------------ scans

    def _shelves_photographed_since(self) -> None:
        self.since: set[uuid.UUID] = set()
        self.photographed: set[str] = set()
        self.base = _time(self.file.exported)
        ours = set(self.ids.values())
        for scan in self.db.scalars(
            select(ScanSession).where(
                ScanSession.library_id == self.library_id,
                ScanSession.status == ScanStatus.DONE,
                ScanSession.completed_at > self.base,
            )
        ):
            if str(scan.id) not in ours:
                self.since.add(scan.id)
                self.photographed |= set(scan.scope)

    def _past_scans(self) -> None:
        """Every finished scan becomes one here, so that Undo can take back what it changed."""
        for scan in sorted(self.changes.get("scans") or [], key=lambda s: s["started"]):
            if scan["status"] != ScanStatus.DONE or scan["id"] in self.ids:
                continue
            shelves = [str(self._id(s)) for s in scan["shelves"] if self._found(Compartment, s)]
            scope = [s for s in shelves if s not in self.photographed]
            if not scope:
                continue
            finished = _time(scan.get("finished") or scan["started"])
            row = self._new_scan(self._id(scan["id"]), scope, _time(scan["started"]), finished)
            self.ids[scan["id"]] = str(row.id)
            self.sessions.append((row, scan))

    def _new_scan(
        self, key: uuid.UUID, scope: list[str], started: datetime, finished: datetime
    ) -> ScanSession:
        row = ScanSession(
            id=key,
            library_id=self.library_id,
            user_id=self.user_id,
            kind=ScanKind.INITIAL,
            scope=scope,
            previous=[],
            created_at=started,
            completed_at=finished,
        )
        self.db.add(row)
        self.db.flush()
        return row

    def _scan_with(self, shelves: set[str], *, whole: bool = False) -> ScanSession:
        """The last scan of one of these shelves. The preview keeps twenty; what an older one
        found belongs to one that stands for all of those."""
        for row, scan in reversed(self.sessions):
            if shelves & set(row.scope) and (not whole or scan is None or scan["overview"]):
                return row
        rest = next((row for row, scan in self.sessions if scan is None), None)
        if rest is None:
            first = [s["started"] for s in self.changes.get("scans") or []]
            at = _time(min([*first, self.changes["saved"]]))
            self.sessions.insert(0, (self._new_scan(uuid.uuid4(), [], at, at), None))
            rest = self.sessions[0][0]
            self.ids[f"scan-{rest.id}"] = str(rest.id)
        rest.scope = [*rest.scope, *(shelves - set(rest.scope))]
        return rest

    def _finish_scans(self) -> None:
        for (scan, shelf), standing in self.stood.items():
            self._put_together(scan, self.db.get_one(Compartment, shelf), standing)
        for row, scan in self.sessions:
            row.status = ScanStatus.DONE
            scan = scan or {}
            row.change_report = {
                "counts": scan.get("counts", {}),
                "entries": [self._entry_here(e) for e in scan.get("entries") or []],
                "compartments": row.scope,
                "books": scan.get("books"),
                "note": scan.get("note"),
                "failed_photos": scan.get("lost", 0),
                "unplaced_photos": 0,
            }
        self.came["scans"] += sum(scan is not None for _, scan in self.sessions)
        self.db.flush()

    def _entry_here(self, entry: dict[str, Any]) -> dict[str, Any]:
        named = ("compartment", "copy", "placement", "from", "stood")
        return {k: str(self._id(v)) if k in named else v for k, v in entry.items() if v is not None}

    def _put_together(
        self, scan: uuid.UUID, shelf: Compartment, standing: list[tuple[Placement, dict[str, Any]]]
    ) -> None:
        """A picture of the shelf from the spines on it. The preview keeps no photos of shelves it
        has read, and everything that asks about a spine or takes a scan back needs one."""
        seen = [(p, item) for p, item in standing if p.image and p.box]
        if not seen:
            return
        xy = np.array([p.box[k] for p, _ in seen for k in ("x0", "y0", "x1", "y1")]).reshape(-1, 2)
        corners = np.vstack([np.array(shelf.polygon, dtype=float), xy])
        low, high = corners.min(axis=0), corners.max(axis=0)
        k = min(PIXELS_PER_MM, LONGEST / float((high - low).max()))
        width, height = (max(1, int(np.ceil(v))) for v in (high - low) * k)
        photo = np.full((height, width, 3), WOOD, dtype=np.uint8)
        quads = []
        for p, _ in seen:
            cut = load_image(self.storage.path(p.image))
            quad = (_corners(p) - low) * k
            quads.append(quad)
            h, w = cut.shape[:2]
            own = np.array([[0, 0], [w, 0], [w, h], [0, h]], dtype=np.float32)
            onto = cv2.getPerspectiveTransform(own, quad.astype(np.float32))
            cv2.warpPerspective(
                cut,
                onto,
                (width, height),
                dst=photo,
                flags=cv2.INTER_AREA,
                borderMode=cv2.BORDER_TRANSPARENT,
            )
        capture = Capture(
            scan_session_id=scan,
            unit_id=shelf.unit_id,
            compartment_id=shelf.id,
            status=CaptureStatus.DONE,
            image=self.storage.put(FileKind.CAPTURE, encode_jpeg(photo, 88)),
            width=width,
            height=height,
            quality={"verdict": "ok", "reasons": []},
            homography=[[1 / k, 0, low[0]], [0, 1 / k, low[1]], [0, 0, 1]],
            alignment={"method": "spines"},
            created_at=self.db.get_one(ScanSession, scan).created_at,
        )
        self.db.add(capture)
        self.db.flush()
        for n, ((p, item), quad) in enumerate(zip(seen, quads, strict=True)):
            self._detected(capture, n, p, item, quad)

    def _detected(
        self,
        capture: Capture,
        n: int,
        p: Placement,
        item: dict[str, Any],
        quad: np.ndarray,
    ) -> None:
        copy = self.db.get(Copy, p.copy_id) if p.copy_id else None
        work = self.db.get(Work, copy.work_id) if copy else None
        question = item.get("question") if copy is None else None
        title = work.title if work else p.label
        (x0, y0), (x1, y1) = quad.min(axis=0), quad.max(axis=0)
        status = DetectionStatus.NEEDS_PHOTO
        if copy or p.kind == ItemKind.NON_BOOK or question:
            status = (
                DetectionStatus.CONFIRMED
                if copy
                else DetectionStatus.NEEDS_REVIEW
                if question
                else DetectionStatus.NOT_A_BOOK
            )
        detection = Detection(
            capture_id=capture.id,
            compartment_id=p.compartment_id,
            box_image={
                **Box(x0=x0, y0=y0, x1=x1, y1=y1).model_dump(),
                "quad": quad.round(1).tolist(),
            },
            box_face=p.box,
            orientation=p.orientation,
            lean_deg=p.lean_deg,
            size=p.size,
            detail=p.detail,
            item_kind=p.kind,
            reading_order=n,
            readings=[
                {
                    "item_kind": p.kind.value,
                    "orientation": p.orientation.value,
                    "visible_text": (copy and copy.spine_text) or title or "",
                    "title": title,
                    "authors": work_authors(self.db, work.id) if work else [],
                    "confidence": copy.confidence if copy else p.confidence or 0.0,
                }
            ],
            decision={
                "outcome": "identified",
                "confidence": copy.confidence,
                "work_id": str(work.id),
            }
            if copy and work
            else None,
            status=status,
            copy_id=p.copy_id,
            image=p.image,
            colour=p.colour,
        )
        self.db.add(detection)
        self.db.flush()
        p.detection_id = detection.id
        if question:
            asked = {
                "candidate": self._suggestion(question.get("candidate")),
                "shortlist": [self._suggestion(c) for c in question.get("options") or []],
                "confidence": question.get("confidence"),
                "rationale": question.get("why"),
            }
            self.db.add(
                ReviewItem(library_id=self.library_id, detection_id=detection.id, question=asked)
            )
        what = item.get("is")
        if p.kind == ItemKind.NON_BOOK and what and what != p.label:
            self.db.add(
                ReviewItem(
                    library_id=self.library_id,
                    detection_id=detection.id,
                    status=ReviewStatus.RESOLVED,
                    resolution={"is": what, "not_a_book": p.label},
                    resolved_by=self.user_id,
                    resolved_at=datetime.now(UTC),
                )
            )

    def _suggestion(self, candidate: dict[str, Any] | None) -> dict[str, Any] | None:
        if not candidate:
            return None
        work = (candidate.get("raw") or {}).get("work_id")
        known = self._found(Work, work) if work else None
        return BookCandidate(
            source="catalog" if known else "model",
            title=candidate["title"],
            authors=candidate.get("authors") or [],
            publish_year=candidate.get("year"),
            work_id=str(known.id) if known else None,
        ).model_dump(mode="json", exclude_defaults=True)

    def _unread_photos(self) -> None:
        """Photos of a scan that wasn't finished. A running server finds them by itself. What was
        read of the others is in no list yet."""
        scan = None
        for past in self.changes.get("open") or []:
            if past["id"] in self.ids:
                continue
            self.ids[past["id"]] = past["id"]
            for shot in past["shots"]:
                photo = self.file.photos.get(shot["id"]) or shot.get("photo")
                if not photo:
                    self._skip(
                        "A photo of a scan that wasn't finished",
                        "only a small one was kept there; photograph that shelf again",
                    )
                    continue
                scan = scan or self.scans.start(self.library_id, self.user_id)
                shelf = self._found(Compartment, shot["shelf"]) if shot.get("shelf") else None
                self.scans.add_photo(
                    scan, _decoded(photo), compartment_id=shelf.id if shelf else None
                )
                self.came["photos"] += 1

    def _looks(self) -> None:
        """What was looked up with the lens. What somebody forgot here since doesn't come back."""
        for look in self.file.looks:
            if look["id"] not in self.ids:
                self._try(lambda one=look: self._look(one), lambda: "Something from the lens")

    def _look(self, look: dict[str, Any]) -> None:
        text = self.file.look_photos.get(look["id"]) or look.get("thumb")
        photo = encode_jpeg(_opened(_decoded(text)), 80) if text else None
        self.db.add(
            Look(
                id=uuid.UUID(look["id"]),
                library_id=self.library_id,
                user_id=self.user_id,
                isbn=look.get("isbn"),
                photo=self.storage.put(FileKind.LOOK, photo) if photo else None,
                books=look["books"],
                created_at=_time(look["at"]),
            )
        )
        self.ids[look["id"]] = look["id"]
        self.came["looks"] += 1

    # ------------------------------------------------------------------ books

    def _books(self) -> None:
        """A book and the place where it stands belong together."""
        items = self.news["items"].values()
        spots = {t.mine["copy"]: t for t in items if t.mine and t.mine.get("copy")}
        books = dict(self.news["copies"])
        for key in spots.keys() - books.keys():
            known = _bare(self.file.was.get("copies", {}).get(key))
            books[key] = _Thing(key, known, [known], set(), known)

        def order(thing: _Thing) -> int:
            """A spine that gets a title takes back a copy that was missing, before anybody lends
            that out; and what leaves a shelf goes before what comes."""
            spot = spots.get(thing.key)
            named = thing.is_new and spot is not None and not spot.is_new
            return 0 if named else 2 if thing.is_new else 1

        for thing in sorted(books.values(), key=order):
            spot = spots.get(thing.key)
            if self._try(
                lambda t=thing, s=spot: self._book(t, s), lambda t=thing: self._title_of(t)
            ):
                copy = self._found(Copy, thing.key) if thing.mine else None
                if copy and not self._try(
                    lambda t=thing, c=copy: self._notes(t, c),
                    lambda t=thing: f"The note in {self._title_of(t)}",
                ):  # it is told again next time
                    thing.mine = {**thing.mine, "notes": (thing.values("notes") or [None])[-1]}
                if thing.key in self.news["copies"]:
                    self._keep("copies", thing)
                if spot is not None:
                    self._keep("items", spot)
            else:
                self.earlier.pop(self._id(thing.key), None)

    def _book(self, thing: _Thing, spot: _Thing | None) -> None:
        copy = self._found(Copy, thing.key)
        item = spot.mine if spot else None
        if copy is None and thing.is_new:
            self._add(thing, spot)
            return
        gone = copy is None or copy.status == CopyStatus.REMOVED
        if gone and thing.mine is None:
            return
        if gone and (copy is None or thing.before[-1] is not None):
            raise ScanError(SINCE[CopyStatus.REMOVED])
        if gone:  # it was removed there, and that was taken back
            self._op("restore", copy=str(copy.id))
            self.db.refresh(copy)
            self.came["back"] += 1
            thing.before.append({"status": copy.status, "notes": copy.notes})
            was = thing.was or {}
            thing.fields = {f for f in thing.fields if was.get(f) != thing.mine.get(f)}
        row = self._placement(copy)
        self.earlier[copy.id] = before_state(copy, row)
        moves = item is not None and bool(spot.fields & SPOT) and not self._stands_so(row, item)
        if moves or thing.mine is None or thing.fields & {"status", "loan"}:
            self._is_untouched(thing, copy, row, item if moves else None)
        if thing.mine is None:
            self._remove(copy, row)
            return
        if "work" in thing.fields:
            self._correct(thing, copy)
        if moves:
            self._move(copy, row, item, thing.mine)
        if moves or thing.fields & {"status", "loan"}:
            self._status(copy, thing.mine, item)

    def _placement(self, copy: Copy) -> Placement | None:
        self.db.flush()
        return self.db.scalar(select(Placement).where(Placement.copy_id == copy.id))

    def _stands_so(self, row: Placement | None, item: dict[str, Any]) -> bool:
        """It is there already, and there is no newer picture of it."""
        if row is None or row.compartment_id != self._id(item["shelf"]):
            return False
        box = item.get("box")
        if box and row.box:
            here = [row.box[k] for k in ("x0", "y0", "x1", "y1")]
            near = all(abs(a - b) <= SAME_MM for a, b in zip(here, box, strict=True))
        else:
            near = not box
        return near and not self._has_new_picture(row, item)

    def _has_new_picture(self, row: Placement, item: dict[str, Any]) -> bool:
        image = item.get("image")
        return _is_made(image) and (row.image is None or self.ids.get(image) != row.image)

    def _is_untouched(
        self, thing: _Thing, copy: Copy, row: Placement | None, item: dict[str, Any] | None
    ) -> None:
        """What happened to a book here since then counts, and not what the preview did to it."""
        mine = thing.mine or {}
        known = {*thing.values("status"), mine.get("status")}
        if mine.get("status") in (CopyStatus.LENT, CopyStatus.OUT):
            known.add(CopyStatus.MISSING)  # then this is why
        if copy.status not in known:
            raise ScanError(SINCE[copy.status])
        if copy.status == CopyStatus.LENT:
            to = self._loan(copy).borrower
            if to not in {(e.get("loan") or {}).get("to") for e in (*thing.before, mine) if e}:
                raise ScanError(f"it was lent to {to} here")
        if row is not None and row.scan_session_id in self.since:
            raise ScanError("it is on a photo that was taken here since")
        shelves = {
            str(self._id(e["shelf"]))
            for e in (
                *self.file.was.get("items", {}).values(),
                *(b["now"] or {} for b in self.brought["items"].values()),
                item or {},
            )
            if e.get("copy") == thing.key
        }
        if row is not None and shelves and str(row.compartment_id) not in shelves:
            raise ScanError("it was put on another shelf here")
        if item is not None and str(self._id(item["shelf"])) in self.photographed:
            raise ScanError(PHOTOGRAPHED)

    def _loan(self, copy: Copy) -> Loan:
        return self.db.scalars(
            select(Loan)
            .where(Loan.copy_id == copy.id, Loan.returned_on.is_(None))
            .order_by(Loan.created_at.desc())
        ).first() or Loan(borrower="somebody")

    def _remove(self, copy: Copy, row: Placement | None) -> None:
        shelf = str(row.compartment_id) if row else None
        self._op("remove", copy=str(copy.id))
        self.came["removed"] += 1
        by_hand = any(
            isinstance(said.get("body"), dict)
            and said["body"].get("kind") == "remove"
            and self._id(str(said["body"].get("copy"))) == copy.id
            for said in self.changes.get("log") or []
        )
        if shelf and not by_hand and self.sessions:  # a closer photo showed that it was misread
            scan = self._scan_with({shelf})
            event = self.db.scalars(
                select(LocationEvent)
                .where(LocationEvent.copy_id == copy.id)
                .order_by(LocationEvent.created_at.desc())
            ).first()
            event.scan_session_id, event.created_at = scan.id, scan.completed_at

    def _move(
        self, copy: Copy, row: Placement | None, item: dict[str, Any], mine: dict[str, Any]
    ) -> None:
        shelf = self._id(item["shelf"])
        there = row is not None and row.compartment_id == shelf
        if item.get("box"):
            self._stand(item, copy, row, back=mine["status"] == CopyStatus.ON_SHELF)
        elif not there:
            self._op("move", copy=str(copy.id), shelf=str(shelf))
        if row is None or not there or item.get("box"):
            self.came["seen" if there else "moved"] += 1

    def _status(self, copy: Copy, mine: dict[str, Any], item: dict[str, Any] | None) -> None:
        self.db.flush()
        self.db.refresh(copy)
        want, loan = CopyStatus(mine["status"]), mine.get("loan") or {}
        if want == CopyStatus.LENT:
            now = self._loan(copy)
            if (copy.status, now.borrower, _day(now.due_on)) == (
                want,
                loan.get("to"),
                loan.get("due"),
            ):
                return
            self._op(
                "lend",
                copy=str(copy.id),
                to=loan.get("to") or "somebody",
                since=loan.get("since"),
                due=loan.get("due"),
            )
            self.came["lent"] += 1
        elif copy.status == want:
            return
        elif want == CopyStatus.OUT:
            self._op("take_out", copy=str(copy.id))
            self.came["out"] += 1
        elif want == CopyStatus.MISSING:
            self._lose(copy)
            self.came["missing"] += 1
        else:
            shelf = str(self._id(item["shelf"])) if item and not self._placement(copy) else None
            self._op("put_back", copy=str(copy.id), shelf=shelf)
            self.came["back"] += 1

    def _lose(self, copy: Copy) -> None:
        """A photo of its shelf doesn't show it (as services/scans.py has it)."""
        row = self._placement(copy)
        before = before_state(copy, row)
        scan = self._scan_with({str(row.compartment_id)}) if row else None
        if row is not None:
            self.db.delete(row)
            self.db.flush()
        close_loans(self.db, copy)
        copy.status = CopyStatus.MISSING
        self._event(copy, EventKind.NOT_SEEN, before, None, scan)

    def _notes(self, thing: _Thing, copy: Copy) -> None:
        note = (thing.mine or {}).get("notes")
        if "notes" not in thing.fields or (copy.notes or None) == (note or None):
            return
        if (copy.notes or None) not in (thing.values("notes") or [None]):
            raise ScanError("another note was written in it here")
        self._op("copy_notes", copy=str(copy.id), notes=note or "")
        self.came["notes"] += 1

    # -- new ones

    def _add(self, thing: _Thing, spot: _Thing | None) -> None:
        mine, item = thing.mine, spot.mine if spot else None
        shelf = str(self._id(item["shelf"])) if item else None
        spine = self._found(Placement, item["id"]) if item and not spot.is_new else None
        book = self._suggested(spine, mine["work"]) if spine else None
        work = self._work(mine["work"], book)
        book = book or BookCandidate(source="catalog", title=work.title, work_id=str(work.id))
        if mine.get("volume") or mine.get("set"):  # one of a set that was named in one go
            of_set = {"set_name": mine.get("set"), "volume": mine.get("volume")}
            book = book.model_copy(update=of_set)
        copy = self._twin(work, shelf, spine)
        if copy is not None:
            self.came["same"] += 1
        else:
            if shelf in self.photographed and not (spine and spine.copy_id is None):
                raise ScanError(f"{PHOTOGRAPHED}, and it isn't on it")
            if spine is not None and spine.copy_id is not None:
                raise ScanError("that spine got another name here")
            if item and spine is None:
                self._is_free(item)
            copy = self._new_copy(mine, book, spine)
            if item and (spine is None or not self._stands_so(spine, item)):
                self._stand(item, copy, spine, is_new=True)
            elif item is None:
                self._event(copy, EventKind.PLACED, None, None, None)
        self.ids[thing.key] = str(copy.id)
        if mine["status"] != CopyStatus.ON_SHELF:
            self._status(copy, mine, item)

    def _suggested(self, spine: Placement, key: str) -> BookCandidate | None:
        """The answer may be what we suggested here, and that says more about the book."""
        if self._found(Work, key):
            return None
        question = self.db.scalar(
            select(ReviewItem.question).where(
                ReviewItem.detection_id == spine.detection_id,
                ReviewItem.status == ReviewStatus.OPEN,
            )
        )
        title = fold(self._entry("works", key).get("title", ""))
        known = [(question or {}).get("candidate"), *((question or {}).get("shortlist") or [])]
        same = next((c for c in known if c and fold(c["title"]) == title), None)
        return BookCandidate.model_validate(same) if same else None

    def _new_copy(self, mine: dict[str, Any], book: BookCandidate, spine: Placement | None) -> Copy:
        said = {
            str((said.get("answer") or {}).get("copy")) for said in self.changes.get("log") or []
        }
        by_person = mine["id"] in said or "answer" in mine
        if spine is not None:
            self.db.flush()
            key = self.reviews.accept(spine.id, self.user_id, book)
            self.db.expire_all()
            copy = self.db.get_one(Copy, key)
            self.came["named"] += 1
        else:
            sure = 1.0 if by_person else mine.get("sure", 1.0)
            copy = save_copy(self.db, self.library_id, book, confidence=sure, confirmed=by_person)
            copy.created_at = _time(mine.get("added") or self.changes["saved"])
            self.came["books"] += 1
        self.earlier[copy.id] = None
        copy.spine_text = mine.get("text") or copy.spine_text
        return copy

    def _twin(self, work: Work, shelf: str | None, spine: Placement | None) -> Copy | None:
        """The same book, added here too since then: the app at home got these photos as well."""
        taken = set(self.ids.values())
        rows = [
            (copy, place)
            for copy, place in self.db.execute(
                select(Copy, Placement)
                .outerjoin(Placement, Placement.copy_id == Copy.id)
                .where(
                    Copy.library_id == self.library_id,
                    Copy.work_id == work.id,
                    Copy.status != CopyStatus.REMOVED,
                    Copy.created_at > self.base,
                )
            )
            if str(copy.id) not in taken
        ]
        if spine is not None:
            return next((c for c, p in rows if p is not None and p.id == spine.id), None)
        rows.sort(key=lambda r: r[1] is None or str(r[1].compartment_id) != shelf)
        return rows[0][0] if rows else None

    def _is_free(self, item: dict[str, Any]) -> None:
        """A spine that got a name here since stays, so what was seen in its place doesn't come."""
        if not item.get("box"):
            return
        gone = [
            self._id(key)
            for key, was in self.file.was.get("items", {}).items()
            if not was.get("copy") and self.lists.get("items", {}).get(key, 0) is None
        ]
        box = _box(item["box"])
        for row in self.db.scalars(
            select(Placement).where(Placement.id.in_(gone), Placement.copy_id.is_not(None))
        ):
            there = row.compartment_id == self._id(item["shelf"]) and row.box
            if there and box.iou(Box(**row.box)) >= SHARE:
                raise ScanError("the spine that stood there got a name here")

    def _stand(
        self,
        item: dict[str, Any],
        copy: Copy | None = None,
        row: Placement | None = None,
        *,
        is_new: bool = False,
        back: bool = True,
    ) -> None:
        """Where a photo showed it: its place, how it slants, and its own picture."""
        shelf = self._found(Compartment, item["shelf"])
        if shelf is None:
            raise ScanError("that shelf isn't here any more")
        box = item.get("box")
        scan = self._scan_with({str(shelf.id)}) if box else None
        before = None if copy is None or is_new else before_state(copy, row)
        there = row is not None and row.compartment_id == shelf.id
        if row is not None and scan is not None and (copy is None or (there and not is_new)):
            spine = {"spine": copy.spine_image} if copy else {}
            scan.previous = [*scan.previous, _placement_state(row) | spine]
        if row is None:
            key = self._id(item["id"])
            row = Placement(library_id=self.library_id, copy_id=copy.id if copy else None)
            row.id = uuid.uuid4() if self.db.get(Placement, key) else key
            self.db.add(row)
        row.compartment_id = shelf.id
        row.kind = ItemKind.NON_BOOK if item["kind"] == "prop" else ItemKind.BOOK
        if copy is None:
            row.label = (item.get("label") or "")[:500] or None
            row.confidence = (item.get("question") or {}).get("confidence")
        row.box = _box(box).model_dump() if box else None
        row.size = [round(v) for v in item["size"]] if item.get("size") else None
        row.lean_deg = item.get("lean") or 0.0
        row.orientation = _orientation(item)
        row.reading_order = item.get("order") or 0
        self._dress(row, item, copy)
        row.scan_session_id = scan.id if scan else None
        row.placed_at = scan.completed_at if scan else datetime.now(UTC)
        self.db.flush()
        self.ids[item["id"]] = str(row.id)
        if scan is not None:
            self.stood[scan.id, shelf.id].append((row, item))
        if copy is None:
            return
        kind = None if there else EventKind.MOVED
        if is_new:
            kind = EventKind.PLACED
        elif back and copy.status != CopyStatus.ON_SHELF:
            kind = EventKind.RETURNED if copy.status == CopyStatus.LENT else EventKind.FOUND
            close_loans(self.db, copy)
            copy.status = CopyStatus.ON_SHELF
        elif before and before["placement"] is None:
            kind = EventKind.FOUND
        if kind is not None:
            self._event(copy, kind, before, row, scan)

    def _dress(self, row: Placement, item: dict[str, Any], copy: Copy | None) -> None:
        name = item.get("image")
        is_new = self._has_new_picture(row, item)
        data = self._picture(name) if is_new else None
        if is_new and data is None:
            self._skip("The picture of a spine", "the phone hadn't sent it along yet")
        if data is not None:
            image = _opened(data)
            self.ids[name] = row.image = self.storage.put_image(FileKind.SPINE, image)
            row.colour, row.provisional = item.get("colour"), bool(item.get("far"))
            across = max(row.size or _sides(row.box)) if row.box else 0
            row.detail = round(max(image.shape[:2]) / across, 2) if across else None
            row.detection_id = None
            if copy is not None:
                copy.spine_image = row.image
        elif row.image is None:
            row.image = copy.spine_image if copy else None
            row.colour, row.provisional = item.get("colour"), bool(item.get("far"))

    def _event(
        self,
        copy: Copy,
        kind: EventKind,
        before: dict[str, Any] | None,
        row: Placement | None,
        scan: ScanSession | None,
    ) -> None:
        when = {"created_at": scan.completed_at} if scan else {}
        self.db.add(
            LocationEvent(
                library_id=self.library_id,
                copy_id=copy.id,
                kind=kind,
                compartment_id=row.compartment_id if row else None,
                box=row.box if row else None,
                orientation=row.orientation if row else None,
                reading_order=row.reading_order if row else None,
                scan_session_id=scan.id if scan else None,
                user_id=self.user_id,
                before=before,
                **when,
            )
        )
        self.db.flush()

    # -- what a book is

    def _work(self, key: str, book: BookCandidate | None = None) -> Work:
        """The book of this name, looked up by title and writers when it is new."""
        known = self._found(Work, key)
        if known is not None:
            return known
        entry = self.lists.get("works", {}).get(key)
        if not entry or "title" not in entry:
            raise ScanError("that book isn't here any more")
        book = book or self._record(key, entry, "model")
        work = save_work(self.db, self.library_id, book)
        self.ids[key] = str(work.id)
        return work

    def _record(self, key: str, entry: dict[str, Any], source: str) -> BookCandidate:
        series = [
            SeriesRef(name=self._entry("series", s)["name"], position=v.get("position"))
            for s, change in self.lists.get("series", {}).items()
            for v in (change or {}).get("volumes") or []
            if v.get("work") == key and self._entry("series", s).get("name")
        ]
        return BookCandidate(
            source=source,
            title=entry["title"],
            subtitle=entry.get("subtitle"),
            authors=self._writers(entry),
            publish_year=entry.get("year"),
            description=entry.get("about"),
            series=series,
        )

    def _writers(self, entry: dict[str, Any]) -> list[str]:
        names = []
        for key in entry.get("authors") or []:
            new = self.lists.get("authors", {}).get(key) or {}
            row = None if new.get("name") else self._found(Author, key)
            if name := new.get("name") or (row.name if row else None):
                names.append(name)
        return names

    def _correct(self, thing: _Thing, copy: Copy) -> None:
        key = thing.mine["work"]
        if copy.work_id == self._id(key):
            return
        if copy.work_id not in {self._id(w) for w in thing.values("work")}:
            raise ScanError("somebody said here which book it is")
        known = self._found(Work, key)
        if known is not None:
            book = BookCandidate(source="catalog", title=known.title, work_id=str(known.id))
        else:
            book = self._record(key, self._entry("works", key), "manual")
        done = self._op("correct", copy=str(copy.id), book=book.model_dump(mode="json"))
        self.ids[key] = done["work"]
        self.came["corrected"] += 1

    def _respelled(self, thing: _Thing) -> None:
        """Somebody typed what a book is called, or who wrote it."""
        if thing.is_new or thing.mine is None or not thing.fields & {"title", "authors"}:
            return
        work = self._found(Work, thing.key)
        copy = work and self.db.scalar(
            select(Copy)
            .where(
                Copy.work_id == work.id,
                Copy.library_id == self.library_id,
                Copy.status != CopyStatus.REMOVED,
            )
            .limit(1)
        )
        if copy is None:
            raise ScanError("there is no copy of it here any more")
        title, names = thing.mine["title"], self._writers(thing.mine)
        if (work.title, work_authors(self.db, work.id)) == (title, names):
            return
        if work.title not in (*thing.values("title"), title):
            raise ScanError(f"it is called {work.title} here")
        book = BookCandidate(source="manual", title=title, authors=names)
        self._op("correct", copy=str(copy.id), book=book.model_dump(mode="json"))
        self.came["corrected"] += 1

    # ------------------------------------------------------------------ spines and ornaments

    def _thing(self, thing: _Thing) -> None:
        mine, was = thing.mine, next((b for b in thing.before if b), {})
        if mine and mine.get("copy"):
            return False if thing.key not in self.brought["items"] else None  # with its book
        row = self._found(Placement, thing.key)
        if mine is None:
            if was.get("copy") or row is None or self._goes_away(was):
                return
            if row.copy_id is not None:
                raise ScanError("it got a name here")
            self._replaced(row)
            return
        if row is None:
            if not thing.is_new and not was.get("copy"):
                raise ScanError("a newer photo here took its place")
            if str(self._id(mine["shelf"])) in self.photographed:
                raise ScanError(PHOTOGRAPHED)
            self._is_free(mine)
            self._stand(mine)
            self.came["ornaments" if mine["kind"] == "prop" else "spines"] += 1
            return
        if row.copy_id is not None:
            raise ScanError("it got a name here")
        self._answer(thing, row)
        if thing.fields & SPOT and not self._stands_so(row, mine):
            self._stand(mine, None, row)
        elif "order" in thing.fields and mine.get("order") is not None:
            row.reading_order = mine["order"]

    def _goes_away(self, item: dict[str, Any]) -> bool:
        """With its whole bookcase."""
        shelf = self._found(Compartment, item.get("shelf", ""))
        units = [self._id(t.key) for t in self.news["units"].values() if t.mine is None]
        return shelf is not None and shelf.unit_id in units

    def _replaced(self, row: Placement) -> None:
        """A newer photo shows something else there, or nothing."""
        scan = self._scan_with({str(row.compartment_id)})
        scan.previous = [*scan.previous, _placement_state(row)]
        for review in self.db.scalars(
            select(ReviewItem).where(
                ReviewItem.detection_id == row.detection_id, ReviewItem.status == ReviewStatus.OPEN
            )
        ):
            review.status = ReviewStatus.SKIPPED
            review.resolution = {"superseded_by_scan": str(scan.id)}
        self.db.delete(row)
        self.db.flush()

    def _answer(self, thing: _Thing, row: Placement) -> None:
        """What somebody said about a spine or an ornament."""
        mine = thing.mine
        label, what = mine.get("label"), mine.get("is")
        is_prop, was_prop = mine["kind"] == "prop", row.kind == ItemKind.NON_BOOK
        self.db.flush()
        if is_prop and not was_prop:
            self.reviews.not_a_book(row.id, self.user_id, None if what == NAMELESS else label)
            self.db.expire_all()
            self.came["ornaments"] += 1
            if what in (None, NAMELESS, label):
                return
        elif is_prop:
            if not thing.fields & {"label", "is"} or row.label == label:
                return
            if row.label not in thing.values("label"):
                raise ScanError(f"it is called {row.label} here")
            self.came["ornaments"] += 1
        elif was_prop:
            self._op("reopen", item=str(row.id))
            return
        elif "question" in thing.fields and not mine.get("question"):
            self.reviews.skip(row.id, self.user_id)
            self.db.expire_all()
            return
        if is_prop and label:
            self._op("name_item", item=str(row.id), label=label, **({"is": what} if what else {}))

    # ------------------------------------------------------------------ what people think of it

    def _state(self, thing: _Thing) -> bool | None:
        who, _, key = thing.key.partition("/")
        by, before = self.user_id, thing.before
        if who != self.file.me:
            if self.db.get(Membership, (self.library_id, self._id(who))) is None:
                return None
            by = self._id(who)
        elif str(by) != who:
            before = [None]  # we don't know what this person thought of it then
        work, mine = self._work(key), thing.mine or {}
        row = self.db.get(UserBookState, (by, work.id))
        now = {
            "status": row.read_status.value if row else "unread",
            "rating": row.rating if row else None,
            "notes": row.notes if row else None,
            "begun": row.begun if row else None,
            "finished": row.finished if row else None,
        }
        empty = dict.fromkeys(now) | {"status": "unread"}
        change, kept = {}, []
        for name in thing.fields & now.keys():
            value = mine.get(name) or empty[name]
            if now[name] == value:
                continue
            if now[name] not in [(b or {}).get(name) or empty[name] for b in before]:
                kept.append(name)
            else:
                change[name] = value or (0 if name == "rating" else "")
        if "status" in kept:  # those are the dates of the other answer
            change = {k: v for k, v in change.items() if k not in ("begun", "finished")}
        if change:
            self._op("reading", by=by, work=str(work.id), **change)
            self.came["reading"] += 1
        words = {
            "status": "read mark",
            "rating": "rating",
            "notes": "note",
            "begun": "starting date",
            "finished": "finishing date",
        }
        for name in kept:
            self._skip(f"The {words[name]} of {work.title}", "it got another one here")
        return False if kept else None

    def _wish(self, thing: _Thing) -> None:
        mine, key = thing.mine, self._id(thing.key)
        if mine is None:
            if str(key) in self.listed:  # and not granted: then it goes by itself
                self._op("unwish", wish=str(key))
                self.came["unwished"] += 1
            return
        if thing.before[-1] is not None or self.db.get(WishlistItem, key):
            return
        same = next(
            (
                w
                for w in self.db.scalars(
                    select(WishlistItem).where(WishlistItem.library_id == self.library_id)
                )
                if title_similarity(w.title, mine["title"]) >= 0.95 and str(w.id) in self.listed
            ),
            None,
        )
        if same is not None:
            self.ids[thing.key] = str(same.id)
            return
        work = self._work(mine["work"]) if mine.get("work") else None
        series = self._found(Series, mine["series"]) if mine.get("series") else None
        self.db.flush()
        if self.db.get(ClientOp, key):  # it was here before, and the same change does nothing twice
            key = uuid.uuid4()
            self.ids[thing.key] = str(key)
        apply_op(
            self.db,
            self.library_id,
            self.user_id,
            {
                "id": str(key),
                "kind": "wish",
                "title": mine["title"],
                "authors": mine.get("authors") or [],
                "note": mine.get("note"),
                "series": str(series.id) if series else None,
                "book": BookCandidate(
                    source="catalog", title=work.title, work_id=str(work.id)
                ).model_dump(mode="json")
                if work
                else None,
            },
        )
        if mine.get("added"):
            self.db.get_one(WishlistItem, key).created_at = _time(mine["added"])
        self.came["wishes"] += 1

    def _series(self, thing: _Thing) -> None:
        """Which volume our books are. A list of all volumes is looked up here, later."""
        if thing.mine is None:
            return
        row = self._found(Series, thing.key)
        name = row.name if row else thing.mine["name"]
        for volume in (self.lists["series"].get(thing.key) or {}).get("volumes") or []:
            work = self._found(Work, volume["work"]) if volume.get("work") else None
            if work is None:
                continue
            known = {
                fold(n)
                for n in self.db.scalars(
                    select(Series.name)
                    .join(SeriesEntry, SeriesEntry.series_id == Series.id)
                    .where(SeriesEntry.work_id == work.id)
                )
            }
            if fold(name) not in known:
                row = link_series(self.db, self.library_id, work, name, volume.get("position"))
                self.came["series"] += 1
            self.ids.setdefault(thing.key, str(row.id)) if row else None

    def _slip(self, thing: _Thing) -> None:
        mine = thing.mine
        if mine is None:
            return
        slip = self._found(Slip, thing.key)
        if mine.get("talk") and (thing.is_new or "talk" in thing.fields):
            copy = self._found(Copy, mine["copy"])
            if copy is None or copy.status == CopyStatus.REMOVED:
                raise ScanError(SINCE[CopyStatus.REMOVED])
            other = self.db.scalar(
                select(Slip).where(
                    Slip.copy_id == copy.id, Slip.talk.is_not(None), Slip.state != "away"
                )
            )
            if other is not None and other is not slip:
                raise ScanError("there is a talk about it here already")
            if slip is None or slip.talk in thing.values("talk"):
                self.db.flush()
                done = apply_op(
                    self.db,
                    self.library_id,
                    self.user_id,
                    {
                        "id": str(uuid.uuid4() if slip else self._id(thing.key)),
                        "kind": "keep_talk",
                        "at": mine.get("made") and _time(f"{mine['made']}T12:00"),
                        "copy": str(copy.id),
                        **{k: mine[k] for k in ("who", "text", "talk")},
                    },
                )
                self.ids[thing.key] = done["slip"]
                slip = self.db.get_one(Slip, uuid.UUID(done["slip"]))
                self.came["slips"] += 1
            elif slip.talk != mine["talk"]:
                raise ScanError("the talk went on here")
        if slip is None or slip.state == mine["state"]:
            return
        if slip.state in thing.values("state") or thing.is_new:
            self._op("slip", slip=str(slip.id), state=mine["state"])
            if mine.get("out"):
                slip.came_out = date.fromisoformat(mine["out"])
            self.came["slips"] += not thing.is_new

    def _memory(self, thing: _Thing) -> None:
        """What the librarians know about the person whose preview it was."""
        mine, key = thing.mine, self._id(thing.key)
        row = self.db.get(Memory, key)
        if mine is None:
            if row is not None:
                self._op("forget", memory=str(key))
                self.came["memories"] += 1
            return
        if row is None and not thing.is_new:
            raise ScanError("it was removed here")
        if row is not None and (row.text, row.by) == (mine["text"], mine.get("by")):
            return
        if row is not None and row.text not in [mine["text"], *thing.values("text")]:
            raise ScanError("it got other words here")
        self.db.flush()
        fact = {
            "memory": str(key),
            "at": mine.get("at"),
            "text": mine["text"],
            "by": mine.get("by"),
        }
        change = {"id": str(uuid.uuid4()), "kind": "remember", **fact}
        done = apply_op(self.db, self.library_id, self.user_id, change)
        self.ids[thing.key] = done["memory"]
        self.came["memories"] += 1

    # ------------------------------------------------------------------ where a book has been

    def _history(self) -> None:
        """What happened there, on the day it did. The changes made just now get that day too."""
        members = {
            u.display_name: u.id
            for u in self.db.scalars(
                select(AppUser)
                .join(Membership, Membership.user_id == AppUser.id)
                .where(Membership.library_id == self.library_id)
            )
        }
        units = build_snapshot(self.db, self.library_id, self.user_id)["units"]
        shelves = {
            (u["name"], c.get("name")): uuid.UUID(c["id"]) for u in units for c in u["compartments"]
        }
        for key, told in (self.changes.get("events") or {}).items():
            copy = self._found(Copy, key)
            if copy is None or copy.id not in self.earlier:
                continue
            events = self.db.scalars(
                select(LocationEvent)
                .where(LocationEvent.copy_id == copy.id)
                .order_by(LocationEvent.created_at.desc())
            ).all()
            known = {(e.kind.value, e.created_at) for e in events}
            told = [e for e in told if (e["kind"], _time(e["at"])) not in known]
            told = [e for e in told if e["kind"] in set(EventKind)]
            for event in events:
                if event.created_at < self.started:
                    continue
                same = next((e for e in told if e["kind"] == event.kind), None)
                if same is not None:
                    event.created_at = _time(same["at"])
                    told.remove(same)
            before = self.earlier[copy.id]
            for e in told:
                place = {"unit": e.get("unit"), "shelf": e.get("shelf")}
                shelf = shelves.get((place["unit"], place["shelf"]))
                self.db.add(
                    LocationEvent(
                        library_id=self.library_id,
                        copy_id=copy.id,
                        kind=EventKind(e["kind"]),
                        compartment_id=shelf,
                        user_id=members.get(e.get("by"), self.user_id),
                        note=e.get("note"),
                        before=before and {**before, **({} if shelf else {"stood": place})},
                        created_at=_time(e["at"]),
                    )
                )
        self.db.flush()

    def _picture(self, name: str) -> bytes | None:
        text = self.file.pictures.get(name)
        return _decoded(text) if text else None


def _bare(entry: dict[str, Any] | None) -> dict[str, Any] | None:
    all_of_it = entry is None or "compartments" in entry
    return entry if all_of_it else {k: v for k, v in entry.items() if k not in IN_WORDS}


def _whole(
    name: str, key: str, before: dict[str, Any] | None, change: dict[str, Any] | None
) -> dict[str, Any] | None:
    """A thing as the preview has it: new ones are kept whole, of others only what is different."""
    if change is None:
        return None
    own = f"{change.get('user')}/{change.get('work')}" if name == "states" else change.get("id")
    all_of_it = change if own == key else {**(before or {}), **change}
    return {k: v for k, v in all_of_it.items() if v is not None}


def _name(thing: _Thing) -> str:
    entry = thing.mine or next((b for b in thing.before if b), {})
    return entry.get("title") or entry.get("name") or "Something without a name"


def _is_made(image: str | None) -> bool:
    return bool(image) and image.startswith("preview/")


def _time(text: str | None) -> datetime:
    at = datetime.fromisoformat(text) if text else datetime.now(UTC)
    return at if at.tzinfo else at.replace(tzinfo=UTC)


def _day(on: date | None) -> str | None:
    return on.isoformat() if on else None


def _decoded(text: str) -> bytes:
    try:
        return base64.b64decode(text, validate=True)
    except binascii.Error as exc:
        raise ScanError("its picture is damaged") from exc


def _opened(data: bytes) -> np.ndarray:
    try:
        return load_image(data)
    except ValueError as exc:
        raise ScanError("its picture is damaged") from exc


def _box(box: Iterable[float]) -> Box:
    return Box(**dict(zip(("x0", "y0", "x1", "y1"), map(float, box), strict=True)))


def _sides(box: dict[str, Any]) -> tuple[float, float]:
    return box["x1"] - box["x0"], box["y1"] - box["y0"]


def _orientation(item: dict[str, Any]) -> Orientation:
    if item.get("front"):
        return Orientation.FACE_OUT
    if item.get("flat"):
        return Orientation.FLAT
    return Orientation.LEANING if abs(item.get("lean") or 0) >= LEANS else Orientation.UPRIGHT


def _corners(p: Placement) -> np.ndarray:
    """Clockwise from the top left as it stands or lies, in millimetres."""
    x, y = (p.box["x0"] + p.box["x1"]) / 2, (p.box["y0"] + p.box["y1"]) / 2
    if p.size and p.lean_deg:
        w, h = reversed(p.size) if p.orientation == Orientation.FLAT else p.size
    else:
        w, h = _sides(p.box)
    turn = np.deg2rad(p.lean_deg if p.size else 0.0)
    around = np.array([[np.cos(turn), -np.sin(turn)], [np.sin(turn), np.cos(turn)]])
    half = np.array([[-w, -h], [w, -h], [w, h], [-w, h]]) / 2
    return half @ around.T + [x, y]
