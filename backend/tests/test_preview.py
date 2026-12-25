"""The preview is the real library in a few files, and nothing but that library."""

from __future__ import annotations

import hashlib
import json
import re
import struct
import uuid
from pathlib import Path
from typing import Any

import cv2
import numpy as np
import pytest
from sqlalchemy import select

from shelf import preview
from shelf.ai import popups
from shelf.db.models import AppUser, Capture, CaptureKind, Copy, Membership, Unit, Work
from shelf.preview import write_preview
from shelf.services import access
from shelf.services.house import NewUnit, add_unit
from shelf.services.popups import put_in
from shelf.storage import FileKind, Storage
from tests.services.test_ops import BOOKS, Home
from tests.test_storage import picture
from tests.virtual_shelf import row

pytestmark = pytest.mark.db

PICTURE = re.compile(r"[a-z]+/[0-9a-f]{24}\.(?:jpg|webp|png)")
THEIRS = row("A-1-1", "Wolf Hall / Hilary Mantel", "Fludd / Hilary Mantel")


async def furnish(home: Home, folder: Path, books: Any) -> None:
    """A scan with its photo and spines, a large photo of the bookcase, and a cover."""
    await home.scan_left(folder, books)
    storage = Storage(folder)
    seed = len(books)
    with home.sessions.begin() as db:
        photo = Capture(
            unit_id=home.unit,
            kind=CaptureKind.OVERVIEW,
            image=storage.put(FileKind.CAPTURE, picture(2400 + seed, 1200)),
            width=2400 + seed,
            height=1200,
            homography=[[0.66, 0, 0], [0, 0.58, 0], [0, 0, 1]],
        )
        db.add(photo)
        db.flush()
        unit = db.get_one(Unit, home.unit)
        unit.overview_capture_id = photo.id
        view = storage.put(FileKind.VIEW, picture(600 + seed, 500))
        unit.view = {"day": {"image": view, "of": "these books"}}
        work = db.get_one(Work, uuid.UUID(home.copy(books[0].title)["work"]))
        work.cover_image = storage.put(FileKind.COVER, picture(300 + seed, 450))
        db.get_one(Copy, uuid.UUID(home.id(books[1].title))).art = {
            "spine": storage.put(FileKind.ART, picture(80 + seed, 600)),
            "front": storage.put(FileKind.ART, picture(400 + seed, 600)),
            "colour": "#1e6b3a",
        }


def export(home: Home, folder: Path, to: Path) -> dict[str, bytes]:
    with home.sessions() as db:
        owner = db.get_one(Membership, (home.library, home.user))
        write_preview(db, Storage(folder), owner, to)
    return {p.name: p.read_bytes() for p in to.iterdir()}


def pictures(files: dict[str, bytes]) -> dict[str, tuple[str, bytes]]:
    """All pictures of all packs, unpacked the way the page does it."""
    found = {}
    for data in (files[name] for name in sorted(files, reverse=True) if name.endswith(".bin")):
        length = struct.unpack("<I", data[:4])[0]
        for key, (start, size, kind) in json.loads(data[4 : 4 + length]).items():
            found[key] = (kind, data[4 + length + start :][:size])
    return found


@pytest.fixture
def home(sessions):
    return Home(sessions, BOOKS[:3])


async def test_the_page_gets_the_library_and_every_picture_in_it(home, tmp_path):
    await furnish(home, tmp_path / "pictures", BOOKS[:3])
    with home.sessions.begin() as db:  # nothing stands in this one yet
        add_unit(db, home.library, NewUnit(name="Small", room="Study", rows=[1]))
    home.op("lend", copy=home.id("Beloved"), to="The neighbours")
    files = export(home, tmp_path / "pictures", tmp_path / "preview")

    library, extra = json.loads(files["library.json"]), json.loads(files["extra.json"])
    del library["generated"]
    assert library == json.loads(json.dumps(home.see()))
    assert [e["kind"] for e in extra["history"][home.id("Beloved")]] == ["lent"]
    assert len(extra["scans"]) == 1 and len(extra["sheets"]) == 2

    # The librarian of the page has a word for every colour that a book is shown in.
    colours = extra["prompts"]["colours"]
    assert colours["#1e6b3a"] == "green"
    assert {i["colour"] for i in library["items"] if i.get("colour")} <= set(colours)

    # Everything the page needs to let them answer each other.
    told = extra["prompts"]
    assert told["personas"]["nell"]["regards"]["sam"]
    assert {"mind", "reply", "vote", "after", "them"} <= set(told["club"])
    assert "{known}" in told["known"] and told["nothingKnown"]
    assert "{marks}" in told["taste"]["question"]
    assert {"{title}", "{about}", "{places}"} <= set(re.findall(r"\{\w+\}", told["popup"]))

    packed = pictures(files)
    named = set(PICTURE.findall(files["library.json"].decode() + files["extra.json"].decode()))
    assert named == set(packed) and len(named) >= 9
    for kind, data in packed.values():
        image = cv2.imdecode(np.frombuffer(data, np.uint8), cv2.IMREAD_COLOR)
        assert image is not None and image.shape[1] <= 2048
        assert kind == ("image/webp" if data[8:12] == b"WEBP" else "image/jpeg")


async def test_large_photos_are_made_smaller(home, tmp_path):
    await furnish(home, tmp_path / "pictures", BOOKS[:3])
    files = export(home, tmp_path / "pictures", tmp_path / "preview")
    photo = json.loads(files["library.json"])["units"][0]["photo"]["image"]
    _, data = pictures(files)[photo]
    assert cv2.imdecode(np.frombuffer(data, np.uint8), cv2.IMREAD_COLOR).shape[:2] == (799, 1600)


async def test_the_small_pictures_come_in_packs_that_are_soon_there(home, tmp_path, monkeypatch):
    await furnish(home, tmp_path / "pictures", BOOKS[:3])
    whole = export(home, tmp_path / "pictures", tmp_path / "whole")
    monkeypatch.setattr(preview, "LIST_PACK", 2000)
    cut = export(home, tmp_path / "pictures", tmp_path / "cut")
    count = json.loads(cut["extra.json"])["lists"]
    assert count > json.loads(whole["extra.json"])["lists"] == 1
    assert {f"small-{n}.bin" for n in range(count)} == {n for n in cut if n.startswith("small")}
    assert pictures(cut) == pictures(whole)


async def test_pop_up_books_go_along_apart_and_only_ours(home, sessions, tmp_path):
    folder, others = tmp_path / "pictures", Home(sessions, THEIRS)
    assert "popups.json" not in export(home, folder, tmp_path / "preview")
    recipe = json.loads(popups.EXAMPLE)
    ours = uuid.UUID(home.copy("Beloved")["work"])
    known = {ours: recipe, uuid.UUID(home.copy("The Trial")["work"]): {"openings": []}}
    known[uuid.UUID(others.copy("Fludd")["work"])] = recipe
    with sessions.begin() as db:
        put_in(db, {work: popups.Recipe.model_validate(r) for work, r in known.items()})
    there = json.loads(export(home, folder, tmp_path / "preview")["popups.json"])
    assert there == {str(ours): recipe}

    with sessions.begin() as db:
        put_in(db, {ours: popups.Recipe(openings=[])})
    assert "popups.json" not in export(home, folder, tmp_path / "preview")


async def test_a_lost_picture_does_not_stop_it(home, tmp_path):
    storage = Storage(tmp_path / "pictures")
    await furnish(home, storage.root, BOOKS[:3])
    seen = home.see()
    spine = next(i["image"] for i in seen["items"])
    cover = next(w["cover"] for w in seen["works"] if w.get("cover"))
    for key in (spine, cover):
        storage.path(key).unlink()
    packed = pictures(export(home, storage.root, tmp_path / "preview"))
    assert not {spine, cover} & set(packed)
    assert {i["image"] for i in seen["items"]} - {spine} <= set(packed)


async def test_nothing_private_and_nothing_of_another_library_goes_along(home, sessions, tmp_path):
    folder, others = tmp_path / "pictures", Home(sessions, THEIRS)
    await furnish(home, folder, BOOKS[:3])
    await furnish(others, folder, THEIRS)
    others.op("lend", copy=others.id("Fludd"), to="The plumber")
    others.op("wish", title="Bring Up the Bodies")
    home.op("remember", memory=str(uuid.uuid4()), text="Reads when nobody is looking")
    with sessions.begin() as db:
        link = access.sign_in_link(db, home.library, home.user)
        key = access.join(db, access.sign_in_link(db, home.library, home.user), "Kitchen phone")
        address = db.get_one(AppUser, home.user).email
        photos = db.scalars(select(Capture.image).where(Capture.unit_id == others.unit)).all()
    files = export(home, folder, tmp_path / "preview")
    library, extra = (files[f"{name}.json"].decode() for name in ("library", "extra"))

    hashes = [hashlib.sha256(secret.encode()).hexdigest() for secret in (link, key)]
    settings = [str(tmp_path), "postgresql", "OPENROUTER", "api_key"]
    private = [link, key, *hashes, address, "Kitchen phone", "nobody is looking", *settings]
    assert [p for p in private if p in library + extra] == []

    # The librarians may well talk about Wolf Hall; that is how they were written.
    ours = library + json.dumps({k: v for k, v in json.loads(extra).items() if k != "prompts"})
    theirs = json.dumps(others.see())
    words = ["Wolf Hall", "Fludd", "Mantel", "The plumber", "Bring Up", str(others.library)]
    assert [w for w in words if w not in theirs] == []
    assert [w for w in words if w in ours] == []
    assert photos and not {*photos, *PICTURE.findall(theirs)} & set(pictures(files))
