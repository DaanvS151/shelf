"""The whole library in one file, and back.

A backup is an ordinary zip: ``tables/`` holds every table as CSV, ``pictures/`` every picture,
and ``shelf.json`` says what it is. It goes over the normal database connection, so no
``pg_dump`` has to match the server. Restoring makes the tables as they were when the backup
was made, fills them, and then brings them up to date, so an old backup fits a newer Shelf.
"""

from __future__ import annotations

import csv
import json
import re
import signal
import sys
import time
import zipfile
from collections.abc import Callable, Iterator
from contextlib import contextmanager
from dataclasses import asdict, dataclass
from datetime import UTC, date, datetime, timedelta
from datetime import time as clock
from pathlib import Path
from typing import NoReturn

from alembic.config import Config
from alembic.runtime.environment import EnvironmentContext
from alembic.script import ScriptDirectory
from psycopg import Cursor, sql
from sqlalchemy import Connection, create_engine, func, select, text, update
from sqlalchemy.exc import OperationalError
from sqlalchemy.pool import NullPool

from shelf import __version__
from shelf.config import Settings
from shelf.db.models import Library
from shelf.storage import FileKind, Storage

FORMAT = 1
MIGRATIONS = Path(__file__).resolve().parents[2] / "migrations"
SCHEMAS = ["public", "queue"]
ALEMBIC = ("public", "alembic_version")
CALLED = "shelf backup"  # how our connections are known to the database
# Drawn from the spines when somebody opens the 3D view, so there is no need to keep them.
MADE_AGAIN = {FileKind.ATLAS.value, FileKind.SHARP.value}
# Phones ask for news by revision. After a restore the count goes on from the clock, which is
# beyond anything they can have seen: a phone must not take what comes back for what it has.
START_OF_2026 = 1_767_225_600  # in seconds since 1970
LOOK_EVERY = 300  # seconds between two looks at whether a nightly backup is due
MONTHS = 12

Table = tuple[str, str]  # schema and name


class BackupError(Exception):
    """The message is shown to the person."""


@dataclass(frozen=True)
class Contents:
    """What is in a backup."""

    format: int
    shelf: str  # the version that made it
    revision: str  # of the tables
    made: str
    books: int
    pictures: int

    def __str__(self) -> str:
        return f"{self.books} books and {self.pictures} pictures"


# --------------------------------------------------------------------------------- saving


def write_backup(settings: Settings, to: Path) -> Contents:
    """Save the library as it is at this moment. People can go on using it meanwhile."""
    if not to.parent.is_dir():
        raise BackupError(f"There is no folder {to.parent}")
    partial = to.with_name(f"{to.name}.part")
    try:
        with zipfile.ZipFile(partial, "w", zipfile.ZIP_DEFLATED, strict_timestamps=False) as out:
            with _database(settings) as db:
                # Everything in here sees the database as it was at the first question.
                db.execution_options(isolation_level="REPEATABLE READ", postgresql_readonly=True)
                tables = _tables(db)
                if ALEMBIC not in tables or not db.scalar(select(func.count(Library.id))):
                    raise BackupError("There is no library yet")
                revision = _revision(db)
                books = db.scalar(text("SELECT count(*) FROM copy WHERE status <> 'removed'"))
                for table in tables:
                    if table != ALEMBIC:
                        _save_table(db, table, out)
            with _database(settings) as db:
                # That doesn't hold for tables that were changed or replaced by others.
                if (_tables(db), _revision(db)) != (tables, revision):
                    raise BackupError("Shelf was being updated at the same time; try again")
            # A picture is on disk before the database knows it, and stays there for good. So
            # whatever the tables mention is here, also when photos are coming in right now.
            pictures = 0
            for key, path in _pictures(Storage(settings.storage_dir)):
                out.write(path, f"pictures/{key}", zipfile.ZIP_STORED)
                pictures += 1
            contents = Contents(
                format=FORMAT,
                shelf=__version__,
                revision=revision,
                made=datetime.now(UTC).isoformat(timespec="seconds"),
                books=books,
                pictures=pictures,
            )
            out.writestr("shelf.json", json.dumps(asdict(contents), indent=2))
        partial.replace(to)
    finally:
        partial.unlink(missing_ok=True)
    return contents


def _save_table(db: Connection, table: Table, out: zipfile.ZipFile) -> None:
    query = sql.SQL("COPY {} TO STDOUT (FORMAT csv, HEADER)").format(sql.Identifier(*table))
    with (
        out.open(f"tables/{'.'.join(table)}.csv", "w", force_zip64=True) as file,
        db.connection.driver_connection.cursor() as cursor,
        cursor.copy(query) as rows,
    ):
        for row in rows:
            file.write(row)


def _pictures(storage: Storage) -> Iterator[tuple[str, Path]]:
    """Every picture, without the smaller versions made for screens."""
    folders = sorted(storage.root.iterdir()) if storage.root.is_dir() else []
    for folder in folders:
        if folder.name in MADE_AGAIN or not folder.is_dir():
            continue
        for file in sorted(folder.iterdir()):
            key = f"{folder.name}/{file.name}"
            try:
                yield key, storage.path(key)
            except KeyError:
                continue  # half written, or not ours


# ------------------------------------------------------------------------------ restoring


def restore_backup(settings: Settings, file: Path, *, replace: bool = False) -> Contents:
    """Put a backup back. When anything is wrong with it, the library stays as it is."""
    contents = _read_through(file)
    storage = Storage(settings.storage_dir)
    with zipfile.ZipFile(file) as backup, _database(settings) as db, db.begin():
        _guard(db, replace)
        seen = db.scalar(select(func.max(Library.revision))) if _tables(db) else None
        for name in backup.namelist():
            if name.startswith("pictures/"):
                _put_back(storage, name, backup)
        db.execute(text("DROP SCHEMA IF EXISTS queue CASCADE"))
        db.execute(text("DROP SCHEMA public CASCADE"))
        db.execute(text("CREATE SCHEMA public"))
        _migrate(db, contents.revision)
        _fill(db, backup)
        _migrate(db, _migrations().get_current_head())
        beyond = func.greatest(Library.revision, seen, int(time.time()) - START_OF_2026) + 1
        db.execute(update(Library).values(revision=beyond))
    return contents


def _read_through(file: Path) -> Contents:
    """Is it a whole backup, and one that this version understands?"""
    if not file.is_file():
        raise BackupError(f"There is no file {file}")
    try:
        with zipfile.ZipFile(file) as backup:
            about = json.loads(backup.read("shelf.json"))
            damaged = backup.testzip()
    except Exception as exc:  # there is no end to the ways in which a file can be broken
        raise BackupError(f"{file.name} is damaged, or isn't a backup of Shelf") from exc
    if damaged:
        raise BackupError(f"{file.name} is damaged")
    known = {script.revision for script in _migrations().walk_revisions()}
    if about["format"] > FORMAT or about["revision"] not in known:
        raise BackupError(
            f"{file.name} was made by a newer version of Shelf ({about['shelf']}); update first"
        )
    return Contents(**about)


def _guard(db: Connection, replace: bool) -> None:
    """Only an empty installation is filled just like that."""
    others = db.scalars(
        text(
            "SELECT application_name FROM pg_stat_activity WHERE datname = current_database() "
            "AND pid <> pg_backend_pid() AND backend_type = 'client backend'"
        )
    ).all()
    if CALLED in others:
        raise BackupError("A backup is being made at this moment; try again in a minute")
    if others:
        raise BackupError("Shelf is running on this database; stop it first")
    tables = _tables(db)
    if not tables:
        return
    if not {ALEMBIC, ("public", "copy"), ("public", "capture")} <= tables.keys():
        raise BackupError("This database belongs to another program")
    books, photos = db.execute(
        text("SELECT (SELECT count(*) FROM copy), (SELECT count(*) FROM capture)")
    ).one()
    if (books or photos) and not replace:
        raise BackupError(
            f"There is a library here already, with {books} books and {photos} photos; add "
            "--replace to throw it away and put the backup in its place"
        )


def _put_back(storage: Storage, name: str, backup: zipfile.ZipFile) -> None:
    """Names come from the content, so a picture that is there already is the same one."""
    try:
        path = storage.path(name.removeprefix("pictures/"))
    except KeyError:
        return  # a folder, or not ours
    if not path.exists():
        path.parent.mkdir(parents=True, exist_ok=True)
        partial = path.with_suffix(".part")
        partial.write_bytes(backup.read(name))
        partial.replace(path)


def _fill(db: Connection, backup: zipfile.ZipFile) -> None:
    """Load the tables. As in any restore, the links between them are made afterwards."""
    links = db.execute(
        text(
            "SELECT format('ALTER TABLE %s DROP CONSTRAINT %I', conrelid::regclass, conname), "
            "format('ALTER TABLE %s ADD CONSTRAINT %I %s', conrelid::regclass, conname, "
            "pg_get_constraintdef(oid)) FROM pg_constraint "
            "WHERE contype = 'f' AND connamespace::regnamespace::text = ANY(:schemas)"
        ),
        {"schemas": SCHEMAS},
    ).all()
    counters = db.scalars(
        text(
            "SELECT format('SELECT setval(%L, max(%I)) FROM %s', d.objid::regclass, a.attname, "
            "d.refobjid::regclass) FROM pg_depend d "
            "JOIN pg_class s ON s.oid = d.objid AND s.relkind = 'S' "
            "JOIN pg_attribute a ON a.attrelid = d.refobjid AND a.attnum = d.refobjsubid "
            "WHERE d.deptype IN ('a', 'i') AND s.relnamespace::regnamespace::text = ANY(:schemas)"
        ),
        {"schemas": SCHEMAS},
    ).all()
    cursor = db.connection.driver_connection.cursor()
    for drop, _ in links:
        cursor.execute(drop)
    for name in backup.namelist():
        if name.startswith("tables/"):
            _load_table(cursor, name, backup)
    for statement in [add for _, add in links] + list(counters):
        cursor.execute(statement)


def _load_table(cursor: Cursor, name: str, backup: zipfile.ZipFile) -> None:
    table = sql.Identifier(*name.removeprefix("tables/").removesuffix(".csv").split("."))
    # The job queue keeps a diary with triggers; what they would write is in the backup.
    cursor.execute(sql.SQL("ALTER TABLE {} DISABLE TRIGGER USER").format(table))
    with backup.open(name) as file:
        (columns,) = csv.reader([file.readline().decode()])
        query = sql.SQL("COPY {} ({}) FROM STDIN (FORMAT csv)").format(
            table, sql.SQL(", ").join(map(sql.Identifier, columns))
        )
        with cursor.copy(query) as rows:
            while data := file.read(1 << 20):
                rows.write(data)
    cursor.execute(sql.SQL("ALTER TABLE {} ENABLE TRIGGER USER").format(table))


# ------------------------------------------------------------------------------ every night


def every_night(
    settings: Settings, folder: Path, *, at: clock, keep: int, say: Callable[[str], None]
) -> NoReturn:
    """Goes on until it is stopped. Whatever goes wrong, it tries again a little later."""
    signal.signal(signal.SIGTERM, lambda *_: sys.exit(0))  # tidies up a half-written file
    say(f"A backup every night at {at:%H:%M}, in {folder}")
    while True:
        time.sleep(LOOK_EVERY)  # first of all: at the start the app may be making its tables
        now = datetime.now()
        try:
            if made := nightly_backup(settings, folder, now=now, at=at, keep=keep):
                say(f"{now:%d %B %H:%M}: {made}")
        except Exception as exc:
            say(f"{now:%d %B %H:%M}: no backup. {exc}")


def nightly_backup(
    settings: Settings, folder: Path, *, now: datetime, at: clock, keep: int
) -> Contents | None:
    """The backup of last night, if it isn't there yet, and away with those past their time.

    A server that was off at night makes up for it when it is on again.
    """
    night = now.date() if now.time() >= at else now.date() - timedelta(days=1)
    if (folder / _nightly(night)).exists():
        return None
    contents = write_backup(settings, folder / _nightly(night))
    nights = [
        date.fromisoformat(found[1])
        for file in folder.iterdir()
        if (found := re.fullmatch(r"nightly-(\d{4}-\d\d-\d\d)\.zip", file.name))
    ]
    for old in past_their_time(nights, keep):
        (folder / _nightly(old)).unlink()
    return contents


def past_their_time(nights: list[date], keep: int) -> set[date]:
    """All but the last ``keep`` nights, and the first one of each month for a year."""
    nights = sorted(nights)
    first: dict[tuple[int, int], date] = {}
    for night in nights:
        first.setdefault((night.year, night.month), night)
    return set(nights) - set(nights[-keep:]) - set(sorted(first.values())[-MONTHS:])


def _nightly(night: date) -> str:
    return f"nightly-{night}.zip"


# -------------------------------------------------------------------------------- database


@contextmanager
def _database(settings: Settings) -> Iterator[Connection]:
    """One connection and no more: a second one would look as if Shelf is running."""
    engine = create_engine(
        settings.database_url, poolclass=NullPool, connect_args={"application_name": CALLED}
    )
    try:
        db = engine.connect()
    except OperationalError as exc:
        raise BackupError(f"The database doesn't answer: {exc.orig}") from exc
    with db:
        yield db


def _tables(db: Connection) -> dict[Table, int]:
    """Every table there is, and its number: a table made anew gets another one."""
    rows = db.execute(
        text(
            "SELECT n.nspname, c.relname, c.oid FROM pg_class c JOIN pg_namespace n "
            "ON n.oid = c.relnamespace WHERE c.relkind = 'r' AND n.nspname = ANY(:schemas) "
            "ORDER BY 1, 2"
        ),
        {"schemas": SCHEMAS},
    )
    return {(schema, name): number for schema, name, number in rows}


def _revision(db: Connection) -> str:
    return db.scalar(text("SELECT version_num FROM alembic_version"))


def _migrations() -> ScriptDirectory:
    return ScriptDirectory(MIGRATIONS)


def _migrate(db: Connection, to: str) -> None:
    """What ``alembic upgrade`` does, on our own connection: it all succeeds or fails together."""
    scripts = _migrations()

    def steps(current, _context):
        return scripts._upgrade_revs(to, current)

    with EnvironmentContext(Config(), scripts, fn=steps) as migrations:
        migrations.configure(connection=db)
        migrations.run_migrations()
