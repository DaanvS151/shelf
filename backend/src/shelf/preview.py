"""The data for a preview of the app that runs without a server (see ``app/src/demo``).

A page on its own can't ask a server for hundreds of small pictures, so they go along in a few
packs. Everything the page knows about the library, the librarian's instructions included, comes
from here, so the preview can't drift away from the real thing.
"""

from __future__ import annotations

import json
import struct
import uuid
from collections.abc import Iterable
from pathlib import Path
from typing import Any

import cv2
import numpy as np
from sqlalchemy import select
from sqlalchemy.orm import Session

from shelf.ai import club, lens, librarian, personas, popups, prompts, regards, taste
from shelf.api.scans import scan_card
from shelf.db.models import Membership, ScanSession, Work
from shelf.domain.colour import colour_name
from shelf.services.atlas import atlas_for
from shelf.services.history import copy_history
from shelf.services.snapshot import build_snapshot
from shelf.storage import Storage

PHOTO_WIDTH = 1600
COVER_WIDTH = 560
# Everything is there quickly in the size of a list: at most so wide and so high. The full pictures
# come shelf by shelf, when somebody looks at them. All of it is in packs of about so many bytes.
# Those for the lists come by themselves, and are smaller: what somebody opens soon has the line.
SMALL = {"covers": (230, 400), "spines": (400, 400), "photos": (480, 480)}
PACK = 900_000
LIST_PACK = 300_000


def librarian_texts() -> dict[str, Any]:
    """Everything the librarians, the lens and the reader are told."""
    return {
        "instructions": librarian.INSTRUCTIONS,
        "manners": personas.MANNERS,
        "guestManners": personas.GUEST_MANNERS,
        "reminder": librarian.REMINDER,
        "known": librarian.KNOWN,
        "nothingKnown": librarian.NOTHING_KNOWN,
        "voice": librarian.VOICE,
        "screen": librarian.SCREEN,
        "personas": {
            p.key: {
                "called": p.called,
                "character": p.character,
                "own": p.notes,
                "life": personas.life(p),
                "guest": bool(p.book),
                "manner": personas.manner(p),
                "lines": p.lines,
                "calls": regards.CALLS.get(p.key, {}),
                "regards": regards.REGARDS.get(p.key, {}),
            }
            for p in personas.PERSONAS.values()
        },
        "knows": regards.KNOWS,
        "noOpinion": regards.NO_OPINION,
        "heard": personas.HEARD,
        "club": {
            "mind": club.MIND,
            "reply": club.REPLY,
            "vote": club.VOTE,
            "after": club.AFTER,
            "everybody": club.EVERYBODY,
            "quiet": club.QUIET,
            "much": club.MUCH,
            "plan": club.PLAN,
            "stop": club.STOP,
            "round": club.ROUND,
            "walk": club.WALK,
            "sitting": club.SITTING,
            "short": club.SHORT,
            "thought": club.THOUGHT,
            "since": club.SINCE,
            "screen": club.SEEN,
            "house": club.HOUSE,
            "them": club.THEM,
            "known": club.KNOWN,
        },
        "taste": {
            "question": taste.QUESTION,
            "nothing": taste.NOTHING_YET,
            "marks": taste.MARKS,
        },
        "popup": popups.QUESTION,
        "popupLookUp": popups.LOOK_UP,
        "lens": lens.INSTRUCTIONS,
        "reader": f"{prompts.READER_INSTRUCTIONS}\n{prompts.COMPARTMENT_TASK}",
    }


def write_preview(db: Session, storage: Storage, member: Membership, to: Path) -> dict[str, int]:
    """Writes the files and returns their sizes in bytes."""
    to.mkdir(parents=True, exist_ok=True)
    library_id = member.library_id
    snapshot = json.loads(
        json.dumps(build_snapshot(db, library_id, member.user_id, storage.best), default=str)
    )
    snapshot["memories"] = []  # private, and everybody who can open the page gets these files
    items = snapshot["items"]
    # The page shows a book in the colour of its artwork, when it has that.
    shades = [i.get("colour") for i in items]
    shades += [c.get("art", {}).get("colour") for c in snapshot["copies"]]
    sheets = {}
    for unit in snapshot["units"]:
        shelves = {c["id"] for c in unit["compartments"]}
        sheets[unit["id"]] = atlas_for(
            storage, [i for i in items if i["shelf"] in shelves], snapshot["copies"], unit
        )
    scans = [
        json.loads(json.dumps(scan_card(db, scan), default=str))
        for scan in db.scalars(
            select(ScanSession)
            .where(ScanSession.library_id == library_id)
            .order_by(ScanSession.created_at.desc())
            .limit(12)
        )
    ]
    extra = {
        "prompts": {
            **librarian_texts(),
            "colours": {shade: colour_name(shade) for shade in shades if shade},
        },
        "history": {
            c["id"]: copy_history(db, library_id, uuid.UUID(c["id"]), limit=12)
            for c in snapshot["copies"]
        },
        "scans": scans,
        "sheets": sheets,
    }
    photos = {u["photo"]["image"] for u in snapshot["units"] if u.get("photo")}
    photos |= {i["photo"]["image"] for i in items if i.get("photo")}
    photos |= {c["image"] for scan in scans for c in scan.get("captures", [])}
    works = {w["id"]: w for w in snapshot["works"]}
    copies = {c["id"]: c for c in snapshot["copies"]}
    covers: dict[str, None] = {}
    spines: dict[str, None] = {}
    # Shelf by shelf, so that what is looked at together also comes together.
    for item in items:
        copy = copies.get(item.get("copy"), {})
        for key in (copy.get("art", {}).get("spine"), item.get("image"), item.get("cut")):
            if key:
                spines.setdefault(key)
    spines |= dict.fromkeys(k for c in copies.values() if (k := c.get("art", {}).get("spine")))
    for item in items:
        copy = copies.get(item.get("copy"), {})
        for key in (copy.get("front"), works.get(copy.get("work"), {}).get("cover")):
            if key:
                covers.setdefault(key)
    covers |= dict.fromkeys(k for c in copies.values() if (k := c.get("front")))
    covers |= dict.fromkeys(k for w in works.values() if (k := w.get("cover")))
    kinds: dict[str, list[tuple[str, Path]]] = {
        "spines": [(key, storage.path(key)) for key in spines],
        "covers": [(key, storage.scaled(key, COVER_WIDTH)) for key in covers],
        "photos": [(key, storage.scaled(key, PHOTO_WIDTH)) for key in sorted(photos)],
    }
    small: list[tuple[str, bytes]] = []
    full: list[list[tuple[str, bytes]]] = []
    for kind, files in kinds.items():
        large: list[tuple[str, bytes]] = []
        for key, file in files:
            if not file.exists():
                continue
            whole = file.read_bytes()
            less = _smaller(whole, SMALL[kind])
            small.append((key, less))
            if less is not whole:
                large.append((key, whole))
        full += _packs(large)
    for sheet in sheets.values():
        if sheet["image"] and storage.path(sheet["image"]).exists():
            full.append([(sheet["image"], storage.path(sheet["image"]).read_bytes())])
    # The page draws what has come so far. Books with artwork first: the first screen shows those.
    art = {k for c in copies.values() if (k := c.get("art", {}).get("spine"))}
    small.sort(key=lambda one: one[0] not in art)
    lists = _packs(small, LIST_PACK)
    extra["lists"] = len(lists)
    extra["apart"] = {key: n for n, pack in enumerate(full) for key, _ in pack}
    # The first screen shows these, so they don't wait for the others.
    views = [
        (view["image"], storage.path(view["image"]).read_bytes())
        for unit in snapshot["units"]
        for view in unit.get("view", {}).values()
        if storage.path(view["image"]).exists()
    ]
    for old in to.glob("*.bin"):
        old.unlink()
    sizes = {
        "library.json": _json(to / "library.json", snapshot),
        "extra.json": _json(to / "extra.json", extra),
    }
    # Apart, because nobody needs them before they open a book.
    (to / "popups.json").unlink(missing_ok=True)
    if popped := _popups(db, works):
        sizes["popups.json"] = _json(to / "popups.json", popped)
    named = {"views": views}
    for kind, packs in {"small": lists, "full": full}.items():
        named |= {f"{kind}-{n}": pack for n, pack in enumerate(packs)}
    for name, pictures in named.items():
        sizes[f"{name}.bin"] = _pack(to / f"{name}.bin", pictures)
    return sizes


def _popups(db: Session, works: Iterable[str]) -> dict[str, Any]:
    """The pop-up books that were made already, by work."""
    ours = Work.id.in_([uuid.UUID(work) for work in works])
    rows = db.execute(select(Work.id, Work.popup).where(ours, Work.popup.is_not(None)))
    return {str(work): recipe for work, recipe in rows if recipe["openings"]}


def _packs(files: list[tuple[str, bytes]], size: int = PACK) -> list[list[tuple[str, bytes]]]:
    packs: list[list[tuple[str, bytes]]] = []
    room = 0
    for key, data in files:
        if room < len(data):
            packs.append([])
            room = size
        packs[-1].append((key, data))
        room -= len(data)
    return packs


def _smaller(whole: bytes, most: tuple[int, int]) -> bytes:
    """The picture so large at most; the same one when that saves little."""
    image = cv2.imdecode(np.frombuffer(whole, np.uint8), cv2.IMREAD_UNCHANGED)
    if image is None:
        return whole
    high, wide = image.shape[:2]
    share = min(1.0, most[0] / wide, most[1] / high)
    if share < 1:
        size = (max(1, round(wide * share)), max(1, round(high * share)))
        image = cv2.resize(image, size, interpolation=cv2.INTER_AREA)
    less = cv2.imencode(".webp", image, [cv2.IMWRITE_WEBP_QUALITY, 68])[1].tobytes()
    return less if len(less) < 0.75 * len(whole) else whole


def _json(path: Path, value: Any) -> int:
    path.write_text(json.dumps(value, ensure_ascii=False, separators=(",", ":")))
    return path.stat().st_size


def _pack(path: Path, files: Iterable[tuple[str, bytes]]) -> int:
    """The length of the index, the index (name to start, size and type), then the pictures."""
    index: dict[str, tuple[int, int, str]] = {}
    parts: list[bytes] = []
    start = 0
    for key, data in files:
        if key in index:
            continue
        kind = "image/jpeg" if data[:2] == b"\xff\xd8" else "image/webp"
        index[key] = (start, len(data), kind)
        parts.append(data)
        start += len(data)
    head = json.dumps(index, separators=(",", ":")).encode()
    path.write_bytes(b"".join([struct.pack("<I", len(head)), head, *parts]))
    return path.stat().st_size
