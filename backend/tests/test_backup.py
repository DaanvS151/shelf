"""A backup is worth what comes back from it: whole libraries, saved here and restored there."""

from __future__ import annotations

import json
import os
import subprocess
import sys
import time
import uuid
import zipfile
from collections.abc import Callable, Iterator
from concurrent.futures import ThreadPoolExecutor
from contextlib import contextmanager
from dataclasses import dataclass
from datetime import datetime
from datetime import time as clock
from functools import partial
from pathlib import Path
from typing import Any

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import Connection, create_engine, text
from sqlalchemy.engine import make_url
from sqlalchemy.pool import NullPool
from typer.testing import CliRunner

from shelf import cli
from shelf.api.app import create_app
from shelf.backup import BackupError, Contents, nightly_backup, restore_backup, write_backup
from shelf.config import Settings
from shelf.services.access import sign_in_link
from shelf.services.house import create_library
from tests.conftest import ADMIN_URL, BACKEND
from tests.fake_web import FakeWeb
from tests.virtual_shelf import HEIGHT, SHELVES, WIDTH, FakeRouter, VBook, VirtualShelf, row

pytestmark = pytest.mark.db

BOOKS = VirtualShelf(
    row("A-1-1", "Dune / Frank Herbert", "The Hobbit / J. R. R. Tolkien")
    + row("A-1-2", "Lolita / Vladimir Nabokov")
)
WITH_EMMA = BOOKS.plus(VBook("Emma", "Jane Austen", "A-1-2", 300))
RIGHT = SHELVES["A-1-2"]


class Phone(TestClient):
    def snapshot(self) -> dict[str, Any]:
        response = self.get("/api/snapshot")
        assert response.status_code == 200
        return response.json()

    def titles(self) -> set[str]:
        return {work["title"] for work in self.snapshot()["works"]}

    def change(self, kind: str, **fields: Any) -> None:
        op = {"id": str(uuid.uuid4()), "kind": kind, **fields}
        (result,) = self.post("/api/ops", json={"ops": [op]}).json()["results"]
        assert result["ok"], result

    def finished(self, scan: str) -> dict[str, Any]:
        for _ in range(200):
            card = self.get(f"/api/scans/{scan}").json()
            if card["status"] not in ("open", "processing"):
                return card
            time.sleep(0.05)
        raise AssertionError(f"scan never finished: {card}")


class Place:
    """Somewhere to install Shelf: a database and a folder for pictures, both empty at first."""

    def __init__(self, folder: Path) -> None:
        self.name = f"shelf_t_{uuid.uuid4().hex[:8]}"
        url = make_url(ADMIN_URL).set(database=self.name)
        self.url = url.render_as_string(hide_password=False)
        self.settings = Settings(
            database_url=self.url, storage_dir=str(folder / self.name), app_dir=str(folder / "app")
        )

    @contextmanager
    def database(self) -> Iterator[Connection]:
        with create_engine(self.url, poolclass=NullPool).begin() as db:
            yield db

    def rows(self) -> dict[str, list[str]]:
        """Everything the database holds."""
        with self.database() as db:
            tables = db.scalars(
                text(
                    "SELECT format('%I.%I', schemaname, tablename) FROM pg_tables "
                    "WHERE schemaname IN ('public', 'queue')"
                )
            ).all()
            return {t: sorted(db.scalars(text(f"SELECT t::text FROM {t} t"))) for t in tables}

    def migrate(self, to: str) -> None:
        subprocess.run(
            [sys.executable, "-m", "alembic", "upgrade", to],
            cwd=BACKEND,
            env={**os.environ, "SHELF_DATABASE_URL": self.url},
            check=True,
            capture_output=True,
        )

    @contextmanager
    def running(
        self,
        cookies: dict[str, str] | None = None,
        *,
        sees: VirtualShelf = BOOKS,
        jobs: bool = True,
    ) -> Iterator[Phone]:
        """Shelf at work here, and a phone. Without ``jobs`` nobody reads the photos."""
        eyes = FakeRouter()
        eyes.shelf, eyes.regions = sees, list(SHELVES.values())
        settings = self.settings.model_copy(update={"run_jobs": jobs})
        app = create_app(settings, router=eyes, transport=FakeWeb().transport())
        with Phone(app, base_url="https://shelf.test", cookies=cookies) as phone:
            yield phone


@dataclass
class Saved:
    """A backup, and what was there when it was made."""

    file: Path
    cookies: dict[str, str]  # of a phone that is signed in
    snapshot: dict[str, Any]
    rows: dict[str, list[str]]
    pictures: dict[str, bytes]
    scan: str  # with a photo that hasn't been read yet


@pytest.fixture(scope="module")
def new_place(tmp_path_factory) -> Iterator[Callable[[], Place]]:
    admin = create_engine(ADMIN_URL, isolation_level="AUTOCOMMIT", poolclass=NullPool)
    places: list[Place] = []

    def make() -> Place:
        place = Place(tmp_path_factory.mktemp("place"))
        try:
            with admin.connect() as db:
                db.execute(text(f'CREATE DATABASE "{place.name}"'))
        except Exception as exc:  # pragma: no cover - environment dependent
            pytest.skip(f"PostgreSQL not available: {exc}")
        places.append(place)
        return place

    yield make
    with admin.connect() as db:
        for place in places:
            db.execute(text(f'DROP DATABASE "{place.name}" WITH (FORCE)'))


@pytest.fixture(scope="module")
def saved(new_place, tmp_path_factory) -> Saved:
    """A bookcase with three books, saved while somebody was scanning a fourth one."""
    here = new_place()
    here.migrate("head")
    with here.running() as phone:
        with phone.app.state.services.sessions.begin() as db:
            library, (owner,) = create_library(db, "Home", ["Owner"])
            link = sign_in_link(db, library.id, owner.id)
        phone.post("/api/join", json={"link": link})
        case = {"name": "Tall bookcase", "room": "Study", "rows": [2]}
        size = {"width_mm": WIDTH, "height_mm": HEIGHT}
        added = phone.post(
            "/api/units",
            data={
                "place": json.dumps(case | size),
                "corners": json.dumps([[0, 0], [1, 0], [1, 1], [0, 1]]),
            },
            files={"photo": ("case.jpg", BOOKS.overview(), "image/jpeg")},
        )
        assert phone.finished(added.json()["scan"])["counts"]["new"] == 3
        cookies = dict(phone.cookies)

    file = tmp_path_factory.mktemp("saved") / "shelf.zip"
    with here.running(cookies, jobs=False) as phone:
        scan = phone.post("/api/scans").json()["id"]
        photo = {"photo": ("p.jpg", WITH_EMMA.photo(RIGHT), "image/jpeg")}
        assert phone.post(f"/api/scans/{scan}/photos", files=photo).status_code == 200
        write_backup(here.settings, file)
        snapshot = phone.snapshot()
        names = {i["image"] for i in snapshot["items"]} | {snapshot["units"][0]["photo"]["image"]}
        pictures = {name: phone.get(f"/media/{name}").content for name in names}
    return Saved(file, cookies, snapshot, here.rows(), pictures, scan)


@pytest.fixture
def there(new_place) -> Place:
    return new_place()


@pytest.fixture
def restored(there, saved) -> Place:
    restore_backup(there.settings, saved.file)
    return there


def altered(backup: Path, to: Path, **about: Any) -> Path:
    """The same backup, saying something else about itself."""
    with zipfile.ZipFile(backup) as old, zipfile.ZipFile(to, "w") as new:
        for name in old.namelist():
            data = old.read(name)
            if name == "shelf.json":
                data = json.dumps(json.loads(data) | about).encode()
            new.writestr(name, data)
    return to


def backup_during(place: Place, file: Path, something: Callable[[Connection], None]) -> Contents:
    """Make a backup that is held up halfway through the tables, until something has happened."""
    waiting = text(
        "SELECT count(*) FROM pg_locks WHERE NOT granted AND relation = 'detection'::regclass"
    )
    with ThreadPoolExecutor() as pool:
        with place.database() as db:
            db.execute(text("LOCK TABLE detection"))
            backup = pool.submit(write_backup, place.settings, file)
            while not db.scalar(waiting):
                assert not backup.done(), backup.exception()
            something(db)
        return backup.result()


# --------------------------------------------------------------------------- there and back


def test_a_library_moves_to_an_empty_installation(saved, there):
    contents = restore_backup(there.settings, saved.file)
    assert contents.books == 3

    rows = there.rows()
    assert rows.keys() == saved.rows.keys()
    changed = {table for table in rows if rows[table] != saved.rows[table]}
    assert changed == {"public.library"}  # only its revision

    with there.running(saved.cookies, jobs=False) as phone:  # which is still signed in
        after = phone.snapshot()
        new = {"revision", "generated"}
        assert {k: v for k, v in after.items() if k not in new} == {
            k: v for k, v in saved.snapshot.items() if k not in new
        }
        for name, picture in saved.pictures.items():
            assert phone.get(f"/media/{name}").content == picture
        unit = after["units"][0]["id"]
        assert phone.get(f"/api/units/{unit}/spines").status_code == 200


def test_a_photo_that_was_waiting_is_read_after_all(saved, restored):
    with restored.running(saved.cookies, sees=WITH_EMMA) as phone:
        phone.post(f"/api/scans/{saved.scan}/finish")
        assert phone.finished(saved.scan)["counts"]["new"] == 1
        assert phone.titles() == {"Dune", "The Hobbit", "Lolita", "Emma"}


def test_a_backup_of_an_older_shelf_is_brought_up_to_date(new_place, there, tmp_path):
    old = new_place()
    old.migrate("0001")
    person, library = uuid.uuid4(), uuid.uuid4()
    with old.database() as db:
        for statement in (
            f"INSERT INTO app_user (id, email, display_name) VALUES ('{person}', 'x', 'Owner')",
            f"INSERT INTO library (id, name) VALUES ('{library}', 'Grandma''s \"books\"')",
            "INSERT INTO membership (library_id, user_id, role) "
            f"VALUES ('{library}', '{person}', 'owner')",
        ):
            db.execute(text(statement))
    write_backup(old.settings, tmp_path / "old.zip")
    restore_backup(there.settings, tmp_path / "old.zip")

    with there.running() as phone:
        with phone.app.state.services.sessions.begin() as db:
            link = sign_in_link(db, library, person)
        assert phone.post("/api/join", json={"link": link}).json() == {
            "name": "Owner",
            "library": 'Grandma\'s "books"',
        }
        phone.change("add_book", book={"source": "manual", "title": "Emma"})  # and a job with it
        assert phone.titles() == {"Emma"}


def test_a_phone_that_saw_later_changes_gets_the_restored_library(saved, restored):
    (room,) = saved.snapshot["rooms"]
    with restored.running(saved.cookies, jobs=False) as phone:
        phone.change("rename_room", room=room["id"], name="Library")
        seen = phone.get("/api/snapshot").headers["etag"]
    restore_backup(restored.settings, saved.file, replace=True)
    with restored.running(saved.cookies, jobs=False) as phone:
        phone.change("rename_room", room=room["id"], name="Office")
        news = phone.get("/api/snapshot", headers={"If-None-Match": seen})
        assert news.status_code == 200
        assert news.json()["rooms"][0]["name"] == "Office"


# --------------------------------------------------------------------------- one moment


def test_a_book_lent_out_during_the_backup_is_in_it_completely_or_not_at_all(
    saved, restored, new_place, tmp_path
):
    copy = saved.snapshot["copies"][0]["id"]
    with restored.running(saved.cookies, jobs=False) as phone:
        before = phone.snapshot()["copies"]
        backup_during(
            restored, tmp_path / "x.zip", lambda _: phone.change("lend", copy=copy, to="Neighbour")
        )
        assert phone.snapshot()["copies"] != before
    other = new_place()
    restore_backup(other.settings, tmp_path / "x.zip")
    with other.running(saved.cookies, jobs=False) as phone:
        assert phone.snapshot()["copies"] == before


@pytest.mark.parametrize(
    "update",
    [
        "UPDATE alembic_version SET version_num = '0001'",
        "ALTER TABLE placement RENAME TO old; CREATE TABLE placement (LIKE old INCLUDING ALL)",
    ],
)
def test_a_backup_is_thrown_away_when_the_tables_change_meanwhile(restored, tmp_path, update):
    with pytest.raises(BackupError, match="try again"):
        backup_during(
            restored, tmp_path / "x.zip", lambda db: db.connection.cursor().execute(update)
        )
    assert list(tmp_path.iterdir()) == []


def test_a_backup_that_fails_leaves_the_one_before_alone(there, tmp_path):
    there.migrate("head")
    (tmp_path / "shelf.zip").write_text("the one before")
    with pytest.raises(BackupError, match="no library yet"):
        write_backup(there.settings, tmp_path / "shelf.zip")
    assert [f.name for f in tmp_path.iterdir()] == ["shelf.zip"]
    assert (tmp_path / "shelf.zip").read_text() == "the one before"


# --------------------------------------------------------------------------- not just like that


def test_a_library_with_books_is_only_replaced_when_told(saved, restored):
    copy = saved.snapshot["copies"][0]["id"]
    with restored.running(saved.cookies, jobs=False) as phone:
        phone.change("remove", copy=copy)
        assert len(phone.titles()) == 2
    before = restored.rows()
    with pytest.raises(BackupError, match="3 books and 2 photos"):
        restore_backup(restored.settings, saved.file)
    assert restored.rows() == before

    restore_backup(restored.settings, saved.file, replace=True)
    with restored.running(saved.cookies, jobs=False) as phone:
        assert len(phone.titles()) == 3


def test_nothing_is_replaced_while_shelf_is_running(saved, restored):
    with (
        restored.running(saved.cookies, jobs=False) as phone,
        pytest.raises(BackupError, match="stop it first"),
    ):
        phone.snapshot()
        restore_backup(restored.settings, saved.file, replace=True)


def test_nothing_is_replaced_while_a_backup_is_being_made(saved, restored, tmp_path):
    with pytest.raises(BackupError, match="backup is being made"):
        backup_during(
            restored,
            tmp_path / "x.zip",
            lambda _: restore_backup(restored.settings, saved.file, replace=True),
        )


def test_the_database_of_another_program_is_left_alone(saved, there):
    with there.database() as db:
        db.execute(text("CREATE TABLE invoice AS SELECT 1 AS number"))
    with pytest.raises(BackupError, match="another program"):
        restore_backup(there.settings, saved.file, replace=True)
    assert there.rows() == {"public.invoice": ["(1)"]}


def cut_short(data: bytes) -> bytes:
    return data[: len(data) // 2]


def scratched(data: bytes) -> bytes:
    middle = len(data) // 2
    return data[:middle] + bytes([data[middle] ^ 1]) + data[middle + 1 :]


@pytest.mark.parametrize("harm", [cut_short, scratched])
def test_a_damaged_backup_changes_nothing(saved, restored, tmp_path, harm):
    (tmp_path / "shelf.zip").write_bytes(harm(saved.file.read_bytes()))
    before = restored.rows()
    with pytest.raises(BackupError, match="damaged"):
        restore_backup(restored.settings, tmp_path / "shelf.zip", replace=True)
    assert restored.rows() == before


def test_a_backup_of_a_newer_shelf_asks_for_an_update(saved, restored, tmp_path):
    newer = altered(saved.file, tmp_path / "newer.zip", revision="4711", shelf="9.0")
    before = restored.rows()
    with pytest.raises(BackupError, match=r"newer version of Shelf \(9\.0\); update first"):
        restore_backup(restored.settings, newer, replace=True)
    assert restored.rows() == before


# --------------------------------------------------------------------------- every night


def test_every_night_gets_one_backup_and_old_ones_go(restored, tmp_path):
    for month in range(1, 13):
        for day in (1, 2, 28):
            (tmp_path / f"nightly-2025-{month:02}-{day:02}.zip").touch()
    (tmp_path / "shelf-2025-03-04.zip").touch()  # made by hand
    nightly = partial(nightly_backup, restored.settings, tmp_path, at=clock(3, 30), keep=3)

    assert nightly(now=datetime(2025, 12, 29, 3, 29)) is None  # that of the 28th is there
    assert nightly(now=datetime(2025, 12, 29, 3, 30))
    assert nightly(now=datetime(2025, 12, 29, 23, 0)) is None
    assert nightly(now=datetime(2026, 1, 2, 1, 0))  # the server was off at half past three

    first_of_each_month = {f"nightly-2025-{month:02}-01.zip" for month in range(2, 13)}
    assert {f.name for f in tmp_path.iterdir()} == first_of_each_month | {
        "nightly-2025-12-28.zip",
        "nightly-2025-12-29.zip",
        "nightly-2026-01-01.zip",
        "shelf-2025-03-04.zip",
    }
    assert zipfile.is_zipfile(tmp_path / "nightly-2026-01-01.zip")


# --------------------------------------------------------------------------- by hand


def test_the_commands_say_what_happened(saved, there, tmp_path, monkeypatch):
    monkeypatch.setenv("SHELF_DATABASE_URL", there.url)
    monkeypatch.setenv("SHELF_STORAGE_DIR", there.settings.storage_dir)

    def shelf(*words: str) -> tuple[int, str]:
        result = CliRunner().invoke(cli.app, words)
        return result.exit_code, result.output

    code, said = shelf("backup", str(tmp_path))
    assert (code, said) == (1, "No backup was made. There is no library yet\n")
    code, said = shelf("restore", str(saved.file))
    assert code == 0 and said.startswith("3 books and ")
    code, said = shelf("restore", str(saved.file))
    assert code == 1 and said.startswith("Nothing has changed. ") and "--replace" in said
    assert shelf("restore", str(saved.file), "--replace")[0] == 0
    code, said = shelf("backup", str(tmp_path))
    (made,) = tmp_path.iterdir()
    assert code == 0 and made.name in said
    code, said = shelf("backup", str(tmp_path / "nowhere" / "x.zip"))
    assert code == 1 and "There is no folder" in said
