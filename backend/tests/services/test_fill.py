"""The library of the preview, as the server takes it in: this very one, with nothing lost."""

from __future__ import annotations

import json
import shutil
import uuid
from pathlib import Path

import pytest
from sqlalchemy import func, select, text

from shelf.api.scans import scan_card
from shelf.db.models import Capture, Copy, Library, Placement, ScanSession, Work
from shelf.imaging.io import load_image
from shelf.services.fill import differences, fill
from shelf.services.history import copy_history
from shelf.services.scans import ScanError, what_stops_undo
from shelf.storage import Storage
from tests.conftest import BACKEND

pytestmark = pytest.mark.db

LIVE = BACKEND.parent / "library" / "live"
LIBRARY = json.loads((LIVE / "data" / "library.json").read_text())
EXTRA = json.loads((LIVE / "data" / "extra.json").read_text())


@pytest.fixture
def session(session):
    """Other tests leave their libraries in this database. Rolled back afterwards."""
    session.execute(text("TRUNCATE library, app_user, author, metadata_cache CASCADE"))
    return session


@pytest.fixture
def folder(tmp_path: Path) -> Path:
    """A copy, to damage."""
    copy = tmp_path / "live"
    (copy / "data").mkdir(parents=True)
    for file in (LIVE / "data").iterdir():
        (copy / "data" / file.name).symlink_to(file)
    (copy / "originals").symlink_to(LIVE / "originals")
    return copy


def rewrite(file: Path, value: object) -> None:
    file.unlink()
    file.write_text(json.dumps(value))


def test_the_library_of_the_preview_comes_in_whole(session, tmp_path):
    storage = Storage(tmp_path)
    done = fill(session, storage, LIVE)  # compares everything that the app shows, by itself
    assert done.books == len(LIBRARY["copies"]) == session.scalar(select(func.count(Copy.id)))
    assert done.titles == len(LIBRARY["works"])

    library = uuid.UUID(LIBRARY["library"]["id"])
    told = {k: v for k, v in EXTRA["history"].items() if session.get(Copy, uuid.UUID(k))}
    for copy, story in list(told.items())[:40]:
        assert copy_history(session, library, uuid.UUID(copy), limit=12) == story

    # What nobody can undo here is never offered: the state from before isn't in the files.
    scans = session.scalars(select(ScanSession)).all()
    assert len(scans) == len(EXTRA["scans"]) == len(what_stops_undo(session, scans))
    for was in EXTRA["scans"]:
        now = scan_card(session, session.get_one(ScanSession, uuid.UUID(was["id"])))
        assert now["counts"] == was["counts"] and not now["lost"]
        assert len(now["captures"]) == len(was["captures"])

    # The pictures are there, the shelf itself included, and no title waits to be looked up again.
    for key in session.scalars(select(Placement.image)):
        assert storage.path(key).exists()
    assert not session.scalar(select(func.count(Work.id)).where(Work.enriched_at.is_(None)))

    # Outlines are in pixels of the photo itself, so a smaller copy of it won't do.
    for photo in session.scalars(select(Capture)):
        image = load_image(storage.path(photo.image))
        assert image.shape[:2] == (photo.height, photo.width)

    with pytest.raises(ScanError, match="library here already"):
        fill(session, storage, LIVE)


def test_what_the_server_has_no_place_for_stops_it(session, folder, tmp_path):
    changed = json.loads(json.dumps(LIBRARY))
    changed["copies"][3]["smells"] = "of the sea"
    rewrite(folder / "data" / "library.json", changed)
    with pytest.raises(ScanError, match=r"copies\.smells"), session.begin_nested():
        fill(session, Storage(tmp_path / "pictures"), folder)
    assert not session.scalar(select(func.count(Library.id)))


def test_a_picture_that_is_missing_is_named_before_anything_happens(session, folder, tmp_path):
    changed = json.loads(json.dumps(LIBRARY))
    changed["items"][0]["image"] = "spines/000000000000000000000000.webp"
    rewrite(folder / "data" / "library.json", changed)
    with pytest.raises(ScanError, match="spines/000000000000000000000000"):
        fill(session, Storage(tmp_path / "pictures"), folder)
    assert not (tmp_path / "pictures").exists()


def test_a_folder_that_is_something_else(session, tmp_path):
    with pytest.raises(ScanError, match="There is no"):
        fill(session, Storage(tmp_path), tmp_path)
    shutil.copy(LIVE / "data" / "popups.json", tmp_path / "library.json")
    with pytest.raises(ScanError, match="isn't the library of a preview"):
        fill(session, Storage(tmp_path), tmp_path)


def test_differences():
    was = {"copies": [{"id": "a", "size": [1, 2.0]}, {"id": "b", "notes": "x"}], "revision": 4}
    now = {"copies": [{"id": "b", "notes": "y"}, {"id": "a", "size": [1.01, 2]}], "revision": 9}
    assert list(differences(was, now)) == [("copies.notes b", "x", "y")]
    assert list(differences(was, {"copies": now["copies"][1:]})) == [
        ("copies b", {"id": "b", "notes": "x"}, None)
    ]
