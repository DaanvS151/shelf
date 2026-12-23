"""Rooms, bookcases and compartments: loading a whole house, and adding places one by one."""

from __future__ import annotations

import json
import uuid
from itertools import pairwise
from pathlib import Path
from typing import Annotated, Any

import numpy as np
from pydantic import BaseModel, Field, StringConstraints, model_validator
from sqlalchemy import func, or_, select, update
from sqlalchemy.orm import Session, sessionmaker

from shelf.db.models import (
    AppUser,
    CaptureKind,
    CaptureStatus,
    Compartment,
    Library,
    MemberRole,
    Membership,
    ReviewStatus,
    Room,
    Unit,
    UnitKind,
)
from shelf.domain.geometry import Compartment as Shape
from shelf.domain.shelf_names import shelf_names
from shelf.imaging.frontview import photo_to_face
from shelf.imaging.perspective import front_view
from shelf.services.catalog import bump, one_at_a_time
from shelf.services.scans import ScanError, ScanService

DEFAULT_DEPTH_MM = 280.0

type Name = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=200)]


class NewUnit(BaseModel):
    """A place for books, as described in the app."""

    name: Name
    room: Name
    # Shelves from top to bottom, each with its number of sections side by side.
    rows: list[Annotated[int, Field(ge=1, le=12)]] = Field(min_length=1, max_length=20)
    # Where the boards between the shelves are, as shares of the height from the top. Without
    # them the shelves are taken to be equally high.
    boards: list[Annotated[float, Field(gt=0, lt=1)]] | None = None
    width_mm: float | None = Field(default=None, gt=100, lt=20000)
    height_mm: float | None = Field(default=None, gt=100, lt=6000)

    @model_validator(mode="after")
    def _boards_fit_the_shelves(self) -> NewUnit:
        if self.boards is not None:
            edges = [0.0, *self.boards, 1.0]
            if len(self.boards) != len(self.rows) - 1:
                raise ValueError("there is one board between every two shelves")
            if any(b - a < 0.02 for a, b in pairwise(edges)):
                raise ValueError("the boards run from top to bottom")
        return self


def create_library(db: Session, name: str, people: list[str]) -> tuple[Library, list[AppUser]]:
    """A library and its people. Email is optional; people sign in with device links."""
    library = Library(name=name)
    db.add(library)
    db.flush()
    users = []
    for n, person in enumerate(people):
        user = AppUser(display_name=person, email=f"{uuid.uuid4().hex[:12]}@shelf.local")
        db.add(user)
        db.flush()
        db.add(
            Membership(
                library_id=library.id,
                user_id=user.id,
                role=MemberRole.OWNER if n == 0 else MemberRole.MEMBER,
            )
        )
        users.append(user)
    db.flush()
    return library, users


def _room(db: Session, library_id: uuid.UUID, name: str) -> Room:
    room = db.scalar(select(Room).where(Room.library_id == library_id, Room.name == name))
    if room is None:
        room = Room(library_id=library_id, name=name)
        db.add(room)
        db.flush()
    return room


def import_house(
    sessions: sessionmaker[Session], scans: ScanService, library_id: uuid.UUID, path: Path
) -> dict[str, uuid.UUID]:
    """Load rooms, bookcases and compartments from a house file (see datasets/house).

    Returns the overview capture per bookcase, ready to be read.
    """
    house: dict[str, Any] = json.loads(path.read_text())
    room_names = {r["key"]: r["name"] for r in house["rooms"]}
    pending: list[tuple[uuid.UUID, str, dict[str, Any]]] = []
    with sessions.begin() as db:
        for u in house["units"]:
            unit = Unit(
                library_id=library_id,
                room_id=_room(db, library_id, room_names[u["room"]]).id,
                label=u["label"],
                name=u["name"],
                kind=UnitKind(u["kind"]),
                width_mm=u["width_mm"],
                height_mm=u["height_mm"],
                depth_mm=u.get("depth_mm"),
                outline=u["outline"],
                appearance={**u.get("appearance", {}), "measured": ""},
                compartments=[
                    Compartment(label=c["label"], polygon=c["polygon"], depth_mm=c.get("depth_mm"))
                    for c in u["compartments"]
                ],
            )
            db.add(unit)
            db.flush()
            pending.append((unit.id, unit.label, u["overview"]))
        bump(db, library_id)
    captures = {}
    for unit_id, label, overview in pending:
        scan = scans.start(library_id, None)
        captures[label] = scans.add_photo(
            scan,
            (path.parent / overview["image"]).read_bytes(),
            unit_id=unit_id,
            kind=CaptureKind.OVERVIEW,
            to_face=photo_to_face(overview["image_quad"], overview["face_rect"]).tolist(),
        )
    return captures


def _next_label(db: Session, library_id: uuid.UUID) -> str:
    used = set(db.scalars(select(Unit.label).where(Unit.library_id == library_id)))
    for letter in "ABCDEFGHIJKLMNOPQRSTUVWXYZ":
        if letter not in used:
            return letter
    return f"U{len(used) + 1}"


def grid(
    label: str,
    rows: list[int],
    width: float,
    height: float,
    boards: list[float] | None = None,
) -> list[Compartment]:
    """Compartments for shelves between ``boards`` (shares of the height; equal heights when
    not given), each split into equal sections."""
    board = 18.0
    shares = boards or [(n + 1) / len(rows) for n in range(len(rows) - 1)]
    middles = [board / 2 + share * (height - board) for share in [0.0, *shares, 1.0]]
    out = []
    for r, sections in enumerate(rows):
        y0, y1 = middles[r] + board / 2, middles[r + 1] - board / 2
        section_width = (width - board * (sections + 1)) / sections
        for s in range(sections):
            x0 = board + s * (section_width + board)
            name = f"{label}-{r + 1}" + (f"-{s + 1}" if sections > 1 else "")
            x1 = x0 + section_width
            out.append(Compartment(label=name, polygon=[[x0, y0], [x1, y0], [x1, y1], [x0, y1]]))
    return out


def add_unit(
    db: Session,
    library_id: uuid.UUID,
    new: NewUnit,
    *,
    corners: list[tuple[float, float]] | None = None,
    photo_size: tuple[int, int] | None = None,
) -> tuple[Unit, np.ndarray | None]:
    """Add a place. With an overview photo and its four corners the proportions come from the
    photo, so one measurement (width or height) is enough; without any, sizes are typical.

    Returns the unit and, when corners were given, the photo -> face mapping.
    """
    width, height = new.width_mm, new.height_mm
    if corners and photo_size:
        aspect = front_view(corners, *photo_size).aspect
        if width and not height:
            height = width / aspect
        elif height and not width:
            width = height * aspect
        elif not width and not height:
            height = 330.0 * len(new.rows)
            width = height * aspect
    width = width or 800.0
    height = height or 330.0 * len(new.rows)
    label = _next_label(db, library_id)
    unit = Unit(
        library_id=library_id,
        room_id=_room(db, library_id, new.room).id,
        label=label,
        name=new.name,
        kind=UnitKind.BOOKCASE if corners else UnitKind.SIMPLE,
        width_mm=round(width),
        height_mm=round(height),
        depth_mm=DEFAULT_DEPTH_MM,
        outline=[[0, 0], [width, 0], [width, height], [0, height]],
        appearance={
            "style": "painted-white",
            "measured": "tape" if new.width_mm or new.height_mm else "",
        },
        compartments=grid(label, new.rows, width, height, new.boards),
    )
    db.add(unit)
    db.flush()
    bump(db, library_id)
    to_face = photo_to_face(corners, (0, 0, width, height)) if corners else None
    return unit, to_face


def add_drawn_unit(
    db: Session, library_id: uuid.UUID, room_id: uuid.UUID, key: uuid.UUID, drawn: dict[str, Any]
) -> Unit:
    """A place exactly as an app has it, under a label that is free here."""
    label = _next_label(db, library_id)
    unit = Unit(
        id=key,
        library_id=library_id,
        room_id=room_id,
        label=label,
        name=drawn["name"],
        kind=UnitKind(drawn["kind"]),
        width_mm=drawn["width"],
        height_mm=drawn["height"],
        depth_mm=drawn["depth"],
        outline=drawn.get("outline") or [],
        appearance=drawn.get("appearance") or {},
        compartments=[
            Compartment(
                label=label + c["label"].removeprefix(drawn["label"]),
                polygon=c["polygon"],
                depth_mm=c.get("depth"),
            )
            for c in drawn["compartments"]
        ],
    )
    db.add(unit)
    db.flush()
    return unit


def resize_unit(db: Session, unit: Unit, factor: float, *, measured: str) -> None:
    """Correct the scale of a place, and of everything known to stand in it.

    A photo gives proportions, never size. Once one true length is known (a tape measure, or a
    book whose edition has a published height) every millimetre follows from it.
    """
    from shelf.db.models import Capture, Detection, LocationEvent, Placement, ScanSession

    if not 0.2 < factor < 5:
        raise ScanError("That size can't be right for this place")

    def points(shape: list[Any]) -> list[Any]:
        return [[round(x * factor, 1), round(y * factor, 1)] for x, y in shape]

    def box(b: dict[str, Any] | None) -> dict[str, Any] | None:
        return b and {k: v * factor if k in ("x0", "y0", "x1", "y1") else v for k, v in b.items()}

    unit.width_mm = unit.width_mm and round(unit.width_mm * factor, 1)
    unit.height_mm = unit.height_mm and round(unit.height_mm * factor, 1)
    unit.depth_mm = unit.depth_mm and round(unit.depth_mm * factor, 1)
    unit.outline = points(unit.outline)
    look = dict(unit.appearance)
    if look.get("board_mm"):
        look["board_mm"] = round(look["board_mm"] * factor, 1)
    unit.appearance = {**look, "measured": measured}
    for c in unit.compartments:
        c.polygon = points(c.polygon)
        c.depth_mm = c.depth_mm and round(c.depth_mm * factor, 1)
    shelves = [c.id for c in unit.compartments]
    for placement in db.scalars(select(Placement).where(Placement.compartment_id.in_(shelves))):
        placement.box = box(placement.box)
        if placement.box and placement.size:
            placement.size = [round(mm * factor) for mm in placement.size]
        placement.detail = placement.detail and placement.detail / factor
    stretch = np.diag([factor, factor, 1.0])
    for capture in db.scalars(select(Capture).where(Capture.unit_id == unit.id)):
        if capture.homography:
            capture.homography = (stretch @ np.array(capture.homography)).tolist()
    for seen in db.scalars(select(Detection).join(Capture).where(Capture.unit_id == unit.id)):
        seen.box_face = box(seen.box_face)
        seen.size = seen.size and [round(mm * factor) for mm in seen.size]
        seen.detail = seen.detail and seen.detail / factor

    # What is kept for going back stays in step, or an undone change comes back at the old size.
    here = {str(s) for s in shelves}

    def place(p: dict[str, Any]) -> dict[str, Any]:
        return {**p, "box": box(p["box"])} if p["compartment_id"] in here else p

    ours = LocationEvent.library_id == unit.library_id
    for event in db.scalars(select(LocationEvent).where(ours)):
        if event.compartment_id in shelves:
            event.box = box(event.box)
        if event.before and event.before.get("placement"):
            event.before = {**event.before, "placement": place(event.before["placement"])}
    for scan in db.scalars(select(ScanSession).where(ScanSession.library_id == unit.library_id)):
        scan.previous = [place(p) for p in scan.previous]
    db.flush()


def calibrate_house(db: Session, library_id: uuid.UUID, path: Path) -> list[str]:
    """Apply the scale a house file worked out from books of known size. Returns what changed."""
    changed = []
    for u in json.loads(path.read_text())["units"]:
        known = u.get("calibration")
        unit = db.scalar(
            select(Unit).where(Unit.library_id == library_id, Unit.label == u["label"])
        )
        if not known or unit is None or unit.appearance.get("measured") == "books":
            continue
        resize_unit(db, unit, known["scale"], measured="books")
        changed.append(f"{unit.label} {unit.width_mm:.0f} x {unit.height_mm:.0f} mm")
    if changed:
        bump(db, library_id)
    return changed


def keep_view(
    db: Session, library_id: uuid.UUID, unit_id: uuid.UUID, time: str, image: str, of: str
) -> None:
    """How a bookcase looks in its room, by day or in the evening. ``of`` marks what stood on it:
    a phone that sees something else there makes a new picture."""
    one_at_a_time(db, library_id)
    unit = db.get(Unit, unit_id)
    if unit is None or unit.library_id != library_id:
        raise ScanError("That place doesn't exist")
    now = {"image": image, "of": of}
    if (unit.view or {}).get(time) != now:
        unit.view = {**(unit.view or {}), time: now}
        bump(db, library_id)


def remove_unit(db: Session, library_id: uuid.UUID, unit_id: uuid.UUID) -> None:
    """Take a place out of the house. Its books stay in the library, without a place; ornaments
    and spines nobody named go with it. The story of the books that stood there stays, with its
    name in words."""
    from shelf.db.models import Capture, Detection, LocationEvent, Placement, ReviewItem

    one_at_a_time(db, library_id)
    unit = db.get(Unit, unit_id)
    if unit is None or unit.library_id != library_id:
        raise ScanError("That place doesn't exist")
    ids = [c.id for c in unit.compartments]
    standing = db.scalars(select(Placement).where(Placement.compartment_id.in_(ids))).all()
    names = shelf_names(
        [Shape(id=str(c.id), label=c.label, polygon=c.polygon) for c in unit.compartments]
    )
    for event in db.scalars(select(LocationEvent).where(LocationEvent.compartment_id.in_(ids))):
        stood = {"unit": unit.name, "shelf": names[str(event.compartment_id)]}
        event.before = {**(event.before or {}), "stood": stood}
        event.compartment_id = None
    db.execute(
        update(ReviewItem)
        .where(
            ReviewItem.detection_id.in_([p.detection_id for p in standing if p.detection_id]),
            ReviewItem.status == ReviewStatus.OPEN,
        )
        .values(status=ReviewStatus.SKIPPED)
    )
    for placement in standing:
        db.delete(placement)
    db.execute(
        update(Detection).where(Detection.compartment_id.in_(ids)).values(compartment_id=None)
    )
    unit.overview_capture_id = None
    db.execute(
        update(Capture)
        .where(or_(Capture.unit_id == unit.id, Capture.compartment_id.in_(ids)))
        .values(unit_id=None, compartment_id=None, status=CaptureStatus.DONE)
    )
    db.flush()
    room_id = unit.room_id
    db.delete(unit)
    db.flush()
    if not db.scalar(select(func.count(Unit.id)).where(Unit.room_id == room_id)):
        db.delete(db.get_one(Room, room_id))
    bump(db, library_id)
