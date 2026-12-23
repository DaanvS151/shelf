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

from sqlalchemy import select
from sqlalchemy.orm import Session

from shelf.ai import lens, librarian, personas, prompts, regards
from shelf.api.scans import scan_card
from shelf.db.models import Membership, ScanSession
from shelf.domain.colour import colour_name
from shelf.services.atlas import atlas_for
from shelf.services.history import copy_history
from shelf.services.snapshot import build_snapshot
from shelf.storage import Storage

PHOTO_WIDTH = 1600
# A phone loads all covers at once here, so they are no larger than its screen shows them.
COVER_WIDTH = 560


def librarian_texts() -> dict[str, Any]:
    """Everything the librarians, the lens and the reader are told."""
    return {
        "instructions": librarian.INSTRUCTIONS,
        "manners": personas.MANNERS,
        "guestManners": personas.GUEST_MANNERS,
        "room": personas.ROOM,
        "overheard": personas.OVERHEARD,
        "overheardBefore": personas.OVERHEARD_BEFORE,
        "reminder": librarian.REMINDER,
        "voice": librarian.VOICE,
        "screen": librarian.SCREEN,
        "roomVoice": librarian.ROOM_VOICE,
        "roomScreen": librarian.ROOM_SCREEN,
        "personas": {
            p.key: {
                "called": p.called,
                "character": p.character,
                "own": p.notes,
                "life": personas.life(p),
                "guest": bool(p.book),
                "agrees": p.agrees,
                "differs": p.differs,
                "manner": personas.manner(p),
                "lines": p.lines,
                "calls": regards.CALLS.get(p.key, {}),
                "regards": regards.REGARDS.get(p.key, {}),
            }
            for p in personas.PERSONAS.values()
        },
        "between": {
            "moves": regards.MOVES,
            "agreeing": regards.AGREEING,
            "neither": regards.NEITHER,
            "answers": regards.ANSWERS,
            "ways": regards.WAYS,
            "heard": personas.HEARD,
            "lines": regards.LINES,
            "short": regards.SHORT,
            "round": regards.ROUND,
            "vote": regards.VOTE,
            "knows": regards.KNOWS,
            "noOpinion": regards.NO_OPINION,
        },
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
    items = snapshot["items"]
    # The page shows a book in the colour of its artwork, when it has that.
    shades = [i.get("colour") for i in items]
    shades += [c.get("art", {}).get("colour") for c in snapshot["copies"]]
    sheets = {}
    for unit in snapshot["units"]:
        shelves = {c["id"] for c in unit["compartments"]}
        sheets[unit["id"]] = atlas_for(
            storage, [i for i in items if i["shelf"] in shelves], snapshot["copies"]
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
    packs: dict[str, Iterable[tuple[str, Path]]] = {
        "covers": [
            (key, storage.scaled(key, COVER_WIDTH))
            for key in [w.get("cover") for w in snapshot["works"]]
            + [c.get("front") for c in snapshot["copies"]]
            if key
        ],
        "spines": [
            (key, storage.path(key))
            for key in [i.get("image") for i in items]
            + [c.get("art", {}).get("spine") for c in snapshot["copies"]]
            if key
        ],
        "sheets": [(s["image"], storage.path(s["image"])) for s in sheets.values()],
        "photos": [(key, storage.scaled(key, PHOTO_WIDTH)) for key in sorted(photos)],
        # The first screen shows these, so they don't wait for the others.
        "views": [
            (view["image"], storage.path(view["image"]))
            for unit in snapshot["units"]
            for view in unit.get("view", {}).values()
        ],
    }
    sizes = {
        "library.json": _json(to / "library.json", snapshot),
        "extra.json": _json(to / "extra.json", extra),
    }
    for name, files in packs.items():
        sizes[f"{name}.bin"] = _pack(to / f"{name}.bin", files)
    return sizes


def _json(path: Path, value: Any) -> int:
    path.write_text(json.dumps(value, ensure_ascii=False, separators=(",", ":")))
    return path.stat().st_size


def _pack(path: Path, files: Iterable[tuple[str, Path]]) -> int:
    """The length of the index, the index (name to start, size and type), then the pictures."""
    index: dict[str, tuple[int, int, str]] = {}
    parts: list[bytes] = []
    start = 0
    for key, file in files:
        if key in index or not file.exists():
            continue
        data = file.read_bytes()
        kind = "image/jpeg" if data[:2] == b"\xff\xd8" else "image/webp"
        index[key] = (start, len(data), kind)
        parts.append(data)
        start += len(data)
    head = json.dumps(index, separators=(",", ":")).encode()
    path.write_bytes(b"".join([struct.pack("<I", len(head)), head, *parts]))
    return path.stat().st_size
