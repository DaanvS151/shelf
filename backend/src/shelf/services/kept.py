"""What the preview keeps in the database of its page, read from a copy of those documents.

``app/src/demo`` writes them: the changes in ``changes.ts``, photos that still have to be read in
``aside.ts``, what was looked up in ``looks.ts``.
"""

from __future__ import annotations

import json
import uuid
from collections.abc import Iterator
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

from shelf.services.scans import ScanError

type Table = dict[str, Any]

LIBRARY = "library.json"
INCOMPLETE = "The document {} is missing or damaged. Fetch the documents again"


@dataclass
class Kept:
    changes: Table
    was: dict[str, Table]  # the library these are changes of: per list, each thing by its name
    library: uuid.UUID
    me: str  # whose preview it was
    exported: str  # when that library was written down
    pictures: dict[str, str] = field(default_factory=dict)
    photos: dict[str, str] = field(default_factory=dict)  # by shot; those that weren't read yet
    looks: list[Table] = field(default_factory=list)
    look_photos: dict[str, str] = field(default_factory=dict)
    saves: list[str] = field(default_factory=list)  # this save, and those it was built on
    choices: bool = False  # there are small choices as well, and the last talks with the librarian
    older: bool = False  # the last save can't be read, and this is the one before it


def read_kept(where: Path, library: Path | None = None) -> Kept:
    """``where``: a folder with the documents as NAME.json, a file with one on each line, or a
    folder with such files. ``library``: the library.json of that preview, if it isn't there too."""
    if not where.exists():
        raise ScanError(f"There is no {where}")
    if library is None:  # Windows likes to unpack a folder into another one of the same name
        around = where if where.is_dir() else where.parent
        library = around / LIBRARY
        if where.is_dir() and not library.is_file():
            library = next(iter(sorted(around.rglob(LIBRARY))), library)
    if not library.is_file():
        raise ScanError(f"There is no {LIBRARY} here. The page of the preview has it, under data")
    began = _parsed(_read(library))
    if not isinstance(began, dict) or "copies" not in began:
        raise ScanError(f"{library} isn't the library of a preview")
    files = sorted(where.rglob("*.json*")) if where.is_dir() else [where]
    documents: dict[str, Table] = {}
    looks, look_photos = [], {}
    for name, data in (d for f in files if f.name != LIBRARY for d in _documents(f)):
        if not _is_id(name):
            documents[name] = data
        elif "books" in data:
            looks.append({**data, "id": name})
        elif "text" in data:
            look_photos[name] = data["text"]
    changes, saves, older = _changes(documents)
    if _when(changes.get("base")) > _when(began["generated"]):
        raise ScanError(f"This {LIBRARY} is of an older preview than the last one that was used")
    pictures: dict[str, str] = {}
    for name in changes.get("pictures") or {}:
        held = _parsed((documents.get(name) or {}).get("text"))
        if not isinstance(held, dict):
            raise ScanError(INCOMPLETE.format(name))
        pictures |= held
    shots = [s["id"] for scan in changes.get("open") or [] for s in scan["shots"]]
    photos = {shot: _in_parts(documents, f"photo-{shot}") for shot in shots}
    return Kept(
        changes=changes,
        was={
            name: {e.get("id") or f"{e['user']}/{e['work']}": e for e in things}
            for name, things in began.items()
            if isinstance(things, list)
        },
        library=uuid.UUID(began["library"]["id"]),
        me=began["me"],
        exported=began["generated"],
        pictures=pictures,
        photos={shot: text for shot, text in photos.items() if text},
        looks=looks,
        look_photos=look_photos,
        saves=saves,
        choices="choices" in documents,
        older=older,
    )


def _documents(file: Path) -> Iterator[tuple[str, Table]]:
    """As a document by itself, or as the database tool lists them, with what it says around them.
    One that is damaged counts as missing."""
    text = _read(file)
    whole = _parsed(text)
    for one in [whole] if whole is not None else map(_parsed, text.split("\n")):
        if isinstance(one, dict) and isinstance(one.get("data"), dict) and "id" in one:
            yield one["id"].rpartition("/")[2], one["data"]
        elif isinstance(one, dict) and one is whole:
            yield file.stem, one


def _read(file: Path) -> str:
    try:
        return file.read_text("utf-8-sig")  # Windows may put a mark in front
    except UnicodeDecodeError:
        return ""


def _changes(documents: dict[str, Table]) -> tuple[Table, list[str], bool]:
    head = documents.get("kept")
    if head is None:
        raise ScanError("There is no document called kept here, so I can't tell what was changed")
    for save in (head, head.get("before")):
        changes = _parsed(_text(documents, save)) if save else None
        if isinstance(changes, dict) and isinstance(changes.get("lists"), dict):
            return changes, [save["id"], *head.get("past", [])], save is not head
    raise ScanError("The changes can't be read whole. Fetch the documents again")


def _text(documents: dict[str, Table], save: Table) -> str | None:
    if not save.get("set"):
        return save.get("text")
    parts = [documents.get(f"kept-{save['set']}-{n}") or {} for n in range(save["parts"])]
    if any(part.get("id") != save["id"] for part in parts):
        return None  # another save is being written there
    return "".join(part["text"] for part in parts)


def _in_parts(documents: dict[str, Table], name: str) -> str | None:
    if name not in documents:
        return None  # it never got there
    names = [f"{name}-{n}" if n else name for n in range(documents[name].get("parts", 1))]
    if lost := next((n for n in names if n not in documents), None):
        raise ScanError(INCOMPLETE.format(lost))
    return "".join(documents[n]["text"] for n in names)


def _parsed(text: str | None) -> Any:
    try:
        return json.loads(text) if text else None
    except ValueError:
        return None


def _is_id(name: str) -> bool:
    try:
        return bool(uuid.UUID(name))
    except ValueError:
        return False


def _when(text: str | None) -> str:
    return (text or "")[:19]  # both in UTC, to the second
