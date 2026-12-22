"""The tables as Alembic makes them are the ones the code expects."""

import os
import subprocess
import sys

import pytest

from tests.conftest import BACKEND

pytestmark = pytest.mark.db


def alembic(url: str, *command: str) -> str:
    done = subprocess.run(
        [sys.executable, "-m", "alembic", *command],
        cwd=BACKEND,
        env={**os.environ, "SHELF_DATABASE_URL": url},
        capture_output=True,
        text=True,
    )
    assert done.returncode == 0, done.stdout + done.stderr
    return done.stdout + done.stderr


def test_nothing_is_missing_from_the_migrations(database_url):
    assert "No new upgrade operations" in alembic(database_url, "check")


def test_a_password_with_a_percent_sign_is_no_problem(database_url):
    """Any strange character in a password becomes one in the address."""
    assert "(head)" in alembic(f"{database_url}?application_name=100%25%20ours", "current")
