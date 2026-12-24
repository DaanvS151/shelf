"""What the phone goes by in "What next?", on its way there from a file."""

from __future__ import annotations

import json
import uuid
from pathlib import Path
from typing import Any

import pytest
from pydantic import ValidationError
from sqlalchemy.orm import Session, sessionmaker
from typer.testing import CliRunner

from shelf.cli import app
from shelf.services.whatnext import Known, put_in
from tests.services.test_ops import BOOKS, Home

pytestmark = pytest.mark.db

SAYS = [{"who": "vimes", "text": "A man is arrested and nobody will say what for."}]


@pytest.fixture
def home(sessions: sessionmaker[Session]) -> Home:
    return Home(sessions)


def work(home: Home, title: str) -> dict[str, Any]:
    return next(w for w in home.see()["works"] if w["title"] == title)


def test_the_phone_gets_it_and_the_same_again_changes_nothing(home: Home) -> None:
    [first, second] = [work(home, b.title) for b in BOOKS[:2]]
    assert not {"kinds", "pages", "says"} & set(first)
    known = {
        uuid.UUID(first["id"]): Known.model_validate(
            {"kinds": ["classic", "modern"], "pages": 180, "says": SAYS}
        ),
        uuid.uuid4(): Known(),  # it left the house since
    }
    with home.sessions.begin() as db:
        assert put_in(db, known) == (1, 1)
    seen = work(home, first["title"])
    assert (seen["kinds"], seen["pages"], seen["says"]) == (["classic", "modern"], 180, SAYS)
    assert work(home, second["title"]) == second

    before = home.see()["revision"]
    with home.sessions.begin() as db:
        assert put_in(db, known) == (0, 1)
    assert home.see()["revision"] == before

    with home.sessions.begin() as db:  # a sentence that was taken out of the file is gone here too
        put_in(db, {uuid.UUID(first["id"]): Known(pages=200)})
    seen = work(home, first["title"])
    assert seen["pages"] == 200
    assert "says" not in seen


def test_a_stranger_can_say_nothing() -> None:
    with pytest.raises(ValidationError):
        Known.model_validate({"says": [{"who": "watson", "text": "Read it."}]})


def test_the_command(
    home: Home, database_url: str, tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setenv("SHELF_DATABASE_URL", database_url)
    there = work(home, BOOKS[0].title)["id"]
    file = tmp_path / "whatnext.json"
    file.write_text(json.dumps({there: {"kinds": ["love"], "pages": 900, "says": SAYS}}))
    done = CliRunner().invoke(app, ["whatnext", str(file)])
    assert done.exit_code == 0, done.output
    assert "1 of 1 books changed" in done.output
    assert work(home, BOOKS[0].title)["pages"] == 900
