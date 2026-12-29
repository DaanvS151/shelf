"""An empty installation, filled with the library that the preview shows.

``library/live`` has that library as files: ``data/library.json`` with everything the app knows,
``data/extra.json`` with where books were and which scans there have been, ``data/popups.json``,
and the pictures in packs (see ``preview.py``, which writes the same). ``originals`` beside it has
the few pictures that the page only has in another form.

Every thing keeps its id, so what somebody did in the preview can be brought in after this
(``services/bring.py``). When all of it is in, the library is written down once more and laid next
to the file. If anything differs nothing has happened, so nothing can get lost unseen.
"""

from __future__ import annotations

import json
import struct
import time
import uuid
from collections import Counter, defaultdict
from collections.abc import Iterator
from dataclasses import dataclass
from datetime import UTC, date, datetime
from datetime import time as clock
from pathlib import Path
from typing import Any

import cv2
import numpy as np
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from shelf.backup import START_OF_2026
from shelf.db.models import (
    AppUser,
    Author,
    BookSet,
    Capture,
    CaptureKind,
    CaptureStatus,
    Compartment,
    Copy,
    CopyStatus,
    Detection,
    DetectionStatus,
    Edition,
    EditionContent,
    EventKind,
    Library,
    Loan,
    LocationEvent,
    MemberRole,
    Membership,
    Origin,
    Placement,
    Room,
    ScanKind,
    ScanSession,
    ScanStatus,
    Series,
    SeriesEntry,
    Slip,
    SlipState,
    Unit,
    UnitKind,
    Work,
    WorkAuthor,
)
from shelf.domain.types import ItemKind, Orientation
from shelf.metadata.text import bio_in
from shelf.services.scans import ScanError
from shelf.services.snapshot import build_snapshot
from shelf.storage import FileKind, Storage

type Table = dict[str, Any]

STATES = {
    "sure": DetectionStatus.READ,
    "unsure": DetectionStatus.NEEDS_REVIEW,
    "object": DetectionStatus.NOT_A_BOOK,
    "unread": DetectionStatus.NEW,
}
STAYS = "This scan was made in the preview, so it has to stay"
NEAR = 0.05  # numbers that differ less than this are the same one
# These say when it was written down, or how often; it is no loss that they differ.
OF_THE_MOMENT = {"generated", "revision"}


@dataclass
class Filled:
    books: int
    titles: int
    pictures: int
    popups: int

    def __str__(self) -> str:
        return (
            f"{self.books} books, {self.titles} titles, {self.popups} pop-ups "
            f"and {self.pictures} pictures"
        )


def fill(db: Session, storage: Storage, folder: Path) -> Filled:
    """Everything in ``folder`` into the database of ``db``, which has no library yet. The caller
    commits; pictures that are there without one do no harm."""
    if db.scalar(select(func.count(Library.id))):
        raise ScanError(
            "There is a library here already. This only fills an empty installation; "
            "`shelf bring` adds what was changed in the preview"
        )
    data = folder / "data" if (folder / "data").is_dir() else folder
    page = _read(data / "library.json")
    if not isinstance(page, dict) or "copies" not in page:
        raise ScanError(f"{data / 'library.json'} isn't the library of a preview")
    for work in page["works"]:  # one names its writer twice
        if work.get("authors"):
            work["authors"] = list(dict.fromkeys(work["authors"]))
    extra = _read(data / "extra.json")
    popups = _read(data / "popups.json") if (data / "popups.json").is_file() else {}
    pictures = _pictures(data) | _originals(data.parent / "originals")
    named = _named([page, extra.get("scans", [])])
    # Of a sharpened spine the one from the photo comes too. That is the one a backup keeps.
    named |= {_unsharpened(k) for k in named if k.startswith(f"{FileKind.SHARP.value}/")}
    for key in named - set(pictures):
        # The page shows a sharpened spine in the place of the one from the photo.
        if (sharp := storage.sharp(key)) in pictures:
            pictures[key] = pictures[sharp]
    if lost := sorted(named - set(pictures)):
        raise ScanError(f"{len(lost)} pictures aren't in {data}, such as {lost[0]}")
    for key in pictures.keys() & (named | {storage.sharp(k) for k in named}):
        _put(storage, key, pictures[key])
    _Filling(db, page, extra, popups, pictures).run()
    db.flush()
    db.expire_all()
    _nothing_lost(db, storage, page, popups)
    return Filled(len(page["copies"]), len(page["works"]), len(named), len(popups))


# ------------------------------------------------------------------------------ the files


def _read(path: Path) -> Any:
    try:
        return json.loads(path.read_text("utf-8"))
    except FileNotFoundError as exc:
        raise ScanError(f"There is no {path}") from exc
    except ValueError as exc:
        raise ScanError(f"{path} is damaged") from exc


def _pictures(data: Path) -> dict[str, bytes]:
    """Every picture in the packs, the largest one when it is there in two sizes."""
    found: dict[str, bytes] = {}
    for file in sorted(data.glob("*.bin")):
        if file.name.startswith("covers-"):
            continue  # of books that aren't ours; the server asks the catalogue for those
        whole = file.read_bytes()
        try:
            begin = 4 + struct.unpack("<I", whole[:4])[0]
            index = json.loads(whole[4:begin])
        except (struct.error, ValueError) as exc:
            raise ScanError(f"{file} is damaged") from exc
        for key, (start, size, _) in index.items():
            picture = whole[begin + start :][:size]
            if len(picture) != size:
                raise ScanError(f"{file} is damaged")
            if size > len(found.get(key, b"")):
                found[key] = picture
    return found


def _originals(folder: Path) -> dict[str, bytes]:
    files = folder.glob("*/*") if folder.is_dir() else []
    return {f"{f.parent.name}/{f.name}": f.read_bytes() for f in files}


def _named(value: Any) -> set[str]:
    """Every picture that is mentioned anywhere."""
    kinds = {kind.value for kind in FileKind}
    if isinstance(value, dict):
        return set().union(*map(_named, value.values()))
    if isinstance(value, list):
        return set().union(*map(_named, value))
    is_key = isinstance(value, str) and value.partition("/")[0] in kinds and len(value) < 60
    return {value} if is_key and value.endswith((".webp", ".jpg", ".png")) else set()


def _put(storage: Storage, key: str, data: bytes) -> None:
    try:
        path = storage.path(key)
    except KeyError as exc:
        raise ScanError(f"{key} isn't the name of a picture") from exc
    if not path.exists():
        path.parent.mkdir(parents=True, exist_ok=True)
        partial = path.with_suffix(f".{uuid.uuid4().hex[:8]}.part")
        partial.write_bytes(data)
        partial.replace(path)


# ------------------------------------------------------------------------------ the tables


class _Filling:
    def __init__(
        self,
        db: Session,
        page: Table,
        extra: Table,
        popups: Table,
        pictures: dict[str, bytes],
    ) -> None:
        self.db, self.page, self.extra, self.popups = db, page, extra, popups
        self.pictures = pictures
        self.library = uuid.UUID(page["library"]["id"])
        self.now = _time(page["generated"])
        self.captures: dict[str, Capture] = {}  # by picture
        self.outlines: dict[uuid.UUID, list[Detection]] = defaultdict(list)

    def run(self) -> None:
        # Later than any phone can have seen, as when a backup is put back.
        self.db.add(
            Library(
                id=self.library,
                name=self.page["library"]["name"],
                revision=max(self.page["revision"], int(time.time()) - START_OF_2026) + 1,
            )
        )
        self.db.flush()
        for step in (
            self._people,
            self._places,
            self._scans,
            self._writers_and_works,
            self._copies,
            self._series,
            self._items,
            self._history,
            self._slips,
        ):
            step()
            self.db.flush()

    def _people(self) -> None:
        for n, p in enumerate(self.page["people"]):
            person = uuid.UUID(p["id"])
            self.db.add(
                AppUser(
                    id=person,
                    display_name=p["name"],
                    email=f"{person.hex[:12]}@shelf.local",
                    created_at=self.now.replace(microsecond=n),
                )
            )
            self.db.flush()
            self.db.add(
                Membership(library_id=self.library, user_id=person, role=MemberRole(p["role"]))
            )

    def _places(self) -> None:
        for r in self.page["rooms"]:
            self.db.add(Room(id=uuid.UUID(r["id"]), library_id=self.library, name=r["name"]))
        self.db.flush()
        self.shelves: dict[tuple[str, str], uuid.UUID] = {}  # by what they are called
        for u in self.page["units"]:
            self.db.add(
                Unit(
                    id=uuid.UUID(u["id"]),
                    library_id=self.library,
                    room_id=uuid.UUID(u["room"]),
                    label=u["label"],
                    name=u["name"],
                    kind=UnitKind(u["kind"]),
                    width_mm=u.get("width"),
                    height_mm=u.get("height"),
                    depth_mm=u.get("depth"),
                    outline=u.get("outline", []),
                    appearance=u.get("appearance", {}),
                    view=u.get("view"),
                    compartments=[
                        Compartment(
                            id=uuid.UUID(c["id"]),
                            label=c["label"],
                            polygon=c["polygon"],
                            depth_mm=c.get("depth"),
                        )
                        for c in u["compartments"]
                    ],
                )
            )
            for c in u["compartments"]:
                self.shelves[u["name"], c["name"]] = uuid.UUID(c["id"])

    # ---------------------------------------------------------------------------- photos

    def _scans(self) -> None:
        for s in self.extra.get("scans", []):
            scan = ScanSession(
                id=uuid.UUID(s["id"]),
                library_id=self.library,
                kind=ScanKind(s["kind"]),
                status=ScanStatus(s["status"]),
                scope=s["shelves"],
                change_report={
                    "counts": s["counts"],
                    "entries": s["entries"],
                    "compartments": s["shelves"],
                    "books": s.get("books"),
                    "note": s.get("note"),
                    "stays": STAYS,
                },
                created_at=_time(s["started"]),
                completed_at=_time(s["finished"]) if s.get("finished") else None,
            )
            self.db.add(scan)
            self.db.flush()
            for n, c in enumerate(s["captures"]):
                photo = self._photo(
                    c,
                    id=uuid.UUID(c["id"]),
                    scan_session_id=scan.id,
                    unit_id=_id(c.get("unit")),
                    compartment_id=_id(c.get("shelf")),
                    kind=CaptureKind.OVERVIEW if s["overview"] else CaptureKind.CLOSEUP,
                    status=CaptureStatus(c["status"]),
                    quality=c.get("quality") or {},
                    alignment={"method": "preview"} if c.get("placed") else None,
                    created_at=scan.created_at.replace(microsecond=n),
                )
                for order, spine in enumerate(c.get("spines") or []):
                    self._outlined(photo, order, spine)
        for u in self.page["units"]:
            if not (seen := u.get("photo")):
                continue
            photo = self.captures.get(seen["image"]) or self._photo(
                seen,
                unit_id=uuid.UUID(u["id"]),
                kind=CaptureKind.OVERVIEW,
                status=CaptureStatus.DONE,
                created_at=self.now,
            )
            to_face = np.linalg.inv(np.array(seen["fromFace"], dtype=float))
            photo.homography = (to_face / to_face[2, 2]).tolist()
            self.db.flush()
            self.db.get_one(Unit, uuid.UUID(u["id"])).overview_capture_id = photo.id

    def _photo(self, seen: Table, **more: Any) -> Capture:
        photo = Capture(image=seen["image"], width=seen["width"], height=seen["height"], **more)
        self.captures[photo.image] = photo
        self.db.add(photo)
        self.db.flush()
        return photo

    def _outlined(self, photo: Capture, order: int, spine: Table) -> None:
        quad = [[x * photo.width, y * photo.height] for x, y in spine["quad"]]
        is_object = spine["state"] == "object"
        self.outlines[photo.id].append(
            self._detection(
                photo,
                quad,
                order,
                item_kind=ItemKind.NON_BOOK if is_object else ItemKind.BOOK,
                readings=[{"title": spine["title"]}] if spine.get("title") else [],
                status=STATES[spine["state"]],
                orientation=Orientation.UPRIGHT,
            )
        )

    def _detection(self, photo: Capture, quad: Any, order: int, **more: Any) -> Detection:
        xs, ys = zip(*quad, strict=True)
        seen = Detection(
            id=uuid.uuid4(),
            capture_id=photo.id,
            box_image={"x0": min(xs), "y0": min(ys), "x1": max(xs), "y1": max(ys), "quad": quad},
            reading_order=order,
            **more,
        )
        self.db.add(seen)
        return seen

    def _seen_as(self, item: Table) -> Detection | None:
        """The outline in a photo that this thing on a shelf was cut from."""
        where = item.get("photo")
        if not where:
            return None
        photo = self.captures.get(where["image"]) or self._photo(
            where, kind=CaptureKind.CLOSEUP, status=CaptureStatus.DONE, created_at=self.now
        )
        quad, there = where.get("quad") or [], self.outlines[photo.id]

        def off(d: Detection) -> float:
            return float(np.abs(np.array(d.box_image["quad"]) - np.array(quad)).max())

        near = min(there, key=off, default=None) if quad else None
        if near is None or off(near) > 1:
            return self._detection(
                photo,
                quad or [[0, 0]] * 4,
                item["order"],
                item_kind=_kind(item),
                orientation=_orientation(item),
                status=DetectionStatus.READ if item.get("copy") else DetectionStatus.NEW,
            )
        there.remove(near)  # two things never share one
        near.box_image = {**near.box_image, "quad": quad}
        near.item_kind, near.orientation = _kind(item), _orientation(item)
        return near

    # ----------------------------------------------------------------------------- books

    def _writers_and_works(self) -> None:
        for a in self.page["authors"]:
            told = {"bio": a.get("bioBy"), "born": a.get("born"), "died": a.get("died")}
            self.db.add(
                Author(
                    id=uuid.UUID(a["id"]),
                    name=a["name"],
                    bio=a.get("bio"),
                    source_ids={k: v for k, v in told.items() if v},
                )
            )
        self.db.flush()
        for w in self.page["works"]:
            self.db.add(
                Work(
                    id=uuid.UUID(w["id"]),
                    title=w["title"],
                    subtitle=w.get("subtitle"),
                    first_publish_year=w.get("year"),
                    description=w.get("about"),
                    description_source=w.get("aboutBy"),
                    subjects=w.get("subjects", []),
                    known=w.get("known"),
                    kinds=w.get("kinds"),
                    pages=w.get("pages"),
                    says=w.get("says"),
                    popup=self.popups.get(w["id"]),  # as it is drawn there, to the letter
                    cover_image=w.get("cover"),
                    enriched_at=self.now,  # read through by hand; nobody has to look it up again
                    origin=Origin.MODEL,
                    owner_library_id=self.library,
                    authors=[
                        WorkAuthor(author_id=uuid.UUID(a), position=n)
                        for n, a in enumerate(w.get("authors", []))
                    ],
                )
            )

    def _copies(self) -> None:
        titles = {w["id"]: w["title"] for w in self.page["works"]}
        sets: dict[str, uuid.UUID] = {}
        for c in self.page["copies"]:
            told = c.get("art") or {}
            art = {k: c.get(k) for k in ("front", "match") if c.get(k)}
            if told:
                art |= {"share": [0, 1], "flipped": False, "finish": "matt"} | told
            edition = None
            if any(
                c.get(k) for k in ("publisher", "isbn", "language", "set", "volume", "contents")
            ):
                if (name := c.get("set")) and name not in sets:
                    sets[name] = uuid.uuid4()
                    self.db.add(BookSet(id=sets[name], name=name, owner_library_id=self.library))
                    self.db.flush()
                edition = Edition(
                    id=uuid.uuid4(),
                    work_id=uuid.UUID(c["work"]),
                    title=titles[c["work"]],
                    publisher=c.get("publisher"),
                    isbn13=c.get("isbn"),
                    language=c.get("language"),
                    set_id=sets.get(c.get("set", "")),
                    volume_label=c.get("volume"),
                    origin=Origin.MODEL,
                    owner_library_id=self.library,
                )
                self.db.add(edition)
                self.db.flush()
                for n, inside in enumerate(c.get("contents", [])):
                    self.db.add(
                        EditionContent(edition_id=edition.id, work_id=uuid.UUID(inside), position=n)
                    )
            copy = Copy(
                id=uuid.UUID(c["id"]),
                library_id=self.library,
                edition_id=edition.id if edition else None,
                work_id=uuid.UUID(c["work"]),
                status=CopyStatus(c["status"]),
                notes=c.get("notes"),
                spine_image=c.get("spine"),
                spine_text=c.get("text"),
                art=art or None,
                confidence=c.get("sure", 1.0),
                confirmed="sure" not in c,
                created_at=_time(c["added"]),
            )
            self.db.add(copy)
            if loan := c.get("loan"):
                self.db.flush()
                self.db.add(
                    Loan(
                        copy_id=copy.id,
                        borrower=loan["to"],
                        lent_on=date.fromisoformat(loan["since"]),
                        due_on=date.fromisoformat(loan["due"]) if loan.get("due") else None,
                    )
                )

    def _series(self) -> None:
        for s in self.page["series"]:
            # Of one that nobody has a list of there are only our own volumes.
            listed = [] if s.get("partial") else s["volumes"]
            self.db.add(
                Series(
                    id=uuid.UUID(s["id"]),
                    name=s["name"],
                    origin=Origin.MODEL,
                    members=[
                        {
                            k: v[k]
                            for k in ("title", "position", "number", "year", "authors")
                            if k in v
                        }
                        for v in listed
                    ],
                    members_fetched_at=self.now,
                )
            )
            self.db.flush()
            for v in s["volumes"]:
                if ours := v.get("work"):
                    self.db.add(self._volume(s, ours, v.get("position"), v.get("number")))
            for whole in {v["inside"] for v in s["volumes"] if v.get("inside")}:
                self.db.add(self._volume(s, whole, None, None))

    @staticmethod
    def _volume(
        series: Table, work: str, position: str | None, number: float | None
    ) -> SeriesEntry:
        return SeriesEntry(
            series_id=uuid.UUID(series["id"]),
            work_id=uuid.UUID(work),
            position_text=position,
            position_sort=number,
        )

    # ------------------------------------------------------------------------- the shelves

    def _items(self) -> None:
        for i in self.page["items"]:
            seen = self._seen_as(i)
            kind = _kind(i)
            if seen is not None:
                seen.copy_id = _id(i.get("copy"))
                if i["kind"] == "prop":
                    seen.readings = [{"notes": i.get("is") or i.get("label")}]
            image = i.get("cut") or i.get("image")
            if image and image.startswith(f"{FileKind.SHARP.value}/"):
                image = _unsharpened(image)
            box = i.get("box")
            self.db.add(
                Placement(
                    id=uuid.UUID(i["id"]),
                    library_id=self.library,
                    compartment_id=uuid.UUID(i["shelf"]),
                    copy_id=_id(i.get("copy")),
                    kind=kind,
                    label=i.get("label"),
                    what=i.get("is"),
                    box=dict(zip(("x0", "y0", "x1", "y1"), box, strict=True)) if box else None,
                    size=i.get("size"),
                    lean_deg=i.get("lean", 0.0),
                    orientation=_orientation(i),
                    reading_order=i["order"],
                    image=image,
                    colour=i.get("colour"),
                    provisional=bool(i.get("far")),
                    detail=self._detail(image, i),
                    detection_id=seen.id if seen else None,
                    placed_at=self.now,
                )
            )
            self.db.flush()

    def _detail(self, image: str | None, item: Table) -> float | None:
        """How sharply it was seen, in pixels per millimetre. A later photo that shows less of
        it doesn't take its place then."""
        size, box = item.get("size"), item.get("box")
        long = max(size) if size else max(box[2] - box[0], box[3] - box[1]) if box else 0
        if not image or not long:
            return None
        picture = cv2.imdecode(np.frombuffer(self.pictures[image], np.uint8), cv2.IMREAD_COLOR)
        return None if picture is None else round(max(picture.shape[:2]) / long, 2)

    def _history(self) -> None:
        people = {p["name"]: uuid.UUID(p["id"]) for p in self.page["people"]}
        told = self.extra.get("history", {})
        for c in self.page["copies"]:
            for e in told.get(c["id"], []):
                shelf = self.shelves.get((e.get("unit"), e.get("shelf")))
                stood = {"unit": e.get("unit"), "shelf": e.get("shelf")}
                self.db.add(
                    LocationEvent(
                        library_id=self.library,
                        copy_id=uuid.UUID(c["id"]),
                        kind=EventKind(e["kind"]),
                        compartment_id=shelf,
                        before=None if shelf or not e.get("shelf") else {"stood": stood},
                        user_id=people.get(e.get("by")),
                        note=e.get("note"),
                        created_at=_time(e["at"]),
                    )
                )
        # Those of the last scan have no story yet. It begins where they stand.
        for i in self.page["items"]:
            if i.get("copy") and not told.get(i["copy"]):
                self.db.add(
                    LocationEvent(
                        library_id=self.library,
                        copy_id=uuid.UUID(i["copy"]),
                        kind=EventKind.PLACED,
                        compartment_id=uuid.UUID(i["shelf"]),
                        orientation=_orientation(i),
                        reading_order=i["order"],
                        created_at=self.now,
                    )
                )

    def _slips(self) -> None:
        for n, s in enumerate(self.page["slips"]):
            made = datetime.combine(date.fromisoformat(s["made"]), clock(12, 0, 0, n))
            self.db.add(
                Slip(
                    id=uuid.UUID(s["id"]),
                    library_id=self.library,
                    copy_id=uuid.UUID(s["copy"]),
                    who=s["who"],
                    text=s["text"],
                    under=s.get("under"),
                    talk=s.get("talk"),
                    state=SlipState(s["state"]),
                    came_out=date.fromisoformat(s["out"]) if s.get("out") else None,
                    created_at=made.astimezone(),
                )
            )


def _unsharpened(key: str) -> str:
    return f"{FileKind.SPINE.value}/{key.partition('/')[2]}"


def _id(text: str | None) -> uuid.UUID | None:
    return uuid.UUID(text) if text else None


def _time(text: str) -> datetime:
    at = datetime.fromisoformat(text)
    return at if at.tzinfo else at.replace(tzinfo=UTC)


def _kind(item: Table) -> ItemKind:
    return ItemKind.NON_BOOK if item["kind"] == "prop" else ItemKind.BOOK


def _orientation(item: Table) -> Orientation:
    if item.get("flat"):
        return Orientation.FLAT
    return Orientation.FACE_OUT if item.get("front") else Orientation.UPRIGHT


# --------------------------------------------------------------------------- nothing lost


def _nothing_lost(db: Session, storage: Storage, page: Table, popups: Table) -> None:
    here = json.loads(
        json.dumps(
            build_snapshot(
                db, uuid.UUID(page["library"]["id"]), uuid.UUID(page["me"]), storage.best
            ),
            default=str,
        )
    )
    made = {str(k): v for k, v in db.execute(select(Work.id, Work.popup)) if v}
    ours = {
        work: scenes for work, scenes in popups.items() if work in {w["id"] for w in page["works"]}
    }
    lost = [
        *differences(_as_shown_here(page), here),
        *differences(ours, made, "popups"),
    ]
    if lost:
        kinds = Counter(where.split(" ")[0] for where, _, _ in lost)
        where, was, now = lost[0]
        raise ScanError(
            f"{len(lost)} things would come out differently ({dict(kinds.most_common(8))}). "
            f"The first: {where} was {str(was)[:200]} and would be {str(now)[:200]}"
        )


def _as_shown_here(page: Table) -> Table:
    """The same library, with the few things that the server works out in its own way."""
    # With a work goes the front of the printing in the house, before any other cover of it.
    # Of two, the one that came first.
    copies = sorted(page["copies"], key=lambda c: (_time(c["added"]), c["id"]), reverse=True)
    fronts = {c["work"]: c["front"] for c in copies if c.get("front")}
    works = [w | ({"cover": fronts[w["id"]]} if w["id"] in fronts else {}) for w in page["works"]]
    # What is told about a writer, without the line that says where it comes from.
    everybody = {c.get("language", "en") for c in page["copies"]}
    authors = [
        a | {"bio": bio_in(a.get("bio"), everybody) or a.get("bio")} for a in page["authors"]
    ]
    # Which one it is in a row or a stack is only said of books.
    items = [
        i | {"where": i["where"] | {"spot": ""}} if i["kind"] == "prop" else i
        for i in page["items"]
    ]
    return page | {"works": works, "authors": authors, "items": items}


def differences(was: Any, now: Any, where: str = "") -> Iterator[tuple[str, Any, Any]]:
    """Where two libraries aren't the same. ``where`` begins with the kind of thing, such as
    ``items.box``; then comes which one."""
    if isinstance(was, dict) and isinstance(now, dict):
        for key in was.keys() | now.keys():
            if where or key not in OF_THE_MOMENT:
                yield from differences(was.get(key), now.get(key), _deeper(where, key))
    elif isinstance(was, list) and isinstance(now, list):
        if _by_id(was) and _by_id(now):
            mine, ours = {w["id"]: w for w in was}, {n["id"]: n for n in now}
            for key in mine.keys() | ours.keys():
                yield from differences(mine.get(key), ours.get(key), f"{where} {key}")
        elif len(was) != len(now):
            yield where, was, now
        else:
            for a, b in zip(was, now, strict=True):
                yield from differences(a, b, where)
    elif isinstance(was, int | float) and isinstance(now, int | float):
        if abs(was - now) > max(NEAR, abs(was) * 1e-6):
            yield where, was, now
    elif (was or None) != (now or None):
        yield where, was, now


def _by_id(things: list[Any]) -> bool:
    return bool(things) and all(isinstance(t, dict) and "id" in t for t in things)


def _deeper(where: str, key: str) -> str:
    kind, _, which = where.partition(" ")
    return f"{kind}.{key} {which}".strip() if kind else key
