import os
import subprocess
import sys
import uuid
from pathlib import Path

import pytest
from sqlalchemy import Engine, create_engine, text
from sqlalchemy.engine import make_url
from sqlalchemy.orm import Session, sessionmaker

# Sharpening takes seconds for each spine; the tests that are about it do it themselves.
os.environ.setdefault("SHELF_SHARPEN", "false")

BACKEND = Path(__file__).resolve().parents[1]
SAMPLES_DIR = BACKEND.parent / "datasets" / "samples"
ADMIN_URL = os.environ.get(
    "SHELF_TEST_DATABASE_URL", "postgresql+psycopg://shelf:shelf@localhost:5432/shelf_test"
)


@pytest.fixture(scope="session")
def samples_dir() -> Path:
    return SAMPLES_DIR


def drop_database(admin: Engine, name: str) -> None:
    """Ends our own connections first. WITH (FORCE) also tries to end Postgres' own tidying, which
    our user may not do; without it, Postgres stops that by itself."""
    ours = "datname = :name AND usename = current_user"
    with admin.connect() as conn:
        conn.execute(
            text(f"SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE {ours}"),
            {"name": name},
        )
        conn.execute(text(f'DROP DATABASE "{name}"'))


@pytest.fixture(scope="session")
def database_url():
    """A fresh database migrated with Alembic; skipped when no Postgres is reachable."""
    admin = create_engine(ADMIN_URL, isolation_level="AUTOCOMMIT")
    try:
        with admin.connect() as conn:
            name = f"shelf_t_{uuid.uuid4().hex[:8]}"
            conn.execute(text(f'CREATE DATABASE "{name}"'))
    except Exception as exc:  # pragma: no cover - environment dependent
        pytest.skip(f"PostgreSQL not available: {exc}")
    url = make_url(ADMIN_URL).set(database=name).render_as_string(hide_password=False)
    env = {**os.environ, "SHELF_DATABASE_URL": url}
    subprocess.run(
        [sys.executable, "-m", "alembic", "upgrade", "head"],
        cwd=BACKEND,
        env=env,
        check=True,
        capture_output=True,
    )
    yield url
    drop_database(admin, name)


@pytest.fixture
def session(database_url):
    engine = create_engine(database_url)
    with engine.connect() as conn:
        trans = conn.begin()
        with Session(bind=conn) as s:
            yield s
        if trans.is_active:
            trans.rollback()
    engine.dispose()


@pytest.fixture
def sessions(database_url):
    """A session factory, for code that manages its own transactions."""
    engine = create_engine(database_url)
    yield sessionmaker(engine, expire_on_commit=False)
    engine.dispose()
