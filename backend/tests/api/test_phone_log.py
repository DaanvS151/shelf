"""The log of what goes wrong on the phones."""

from __future__ import annotations

from datetime import UTC, datetime, timedelta

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select, update
from typer.testing import CliRunner

from shelf import cli
from shelf.api import phone_log as api
from shelf.api.app import create_app
from shelf.config import Settings
from shelf.db.models import PhoneLog, TokenKind
from shelf.services import access, phone_log
from shelf.services.house import create_library
from tests.fake_web import FakeWeb
from tests.virtual_shelf import FakeRouter

pytestmark = pytest.mark.db


def line(name: str = "a1", **more) -> dict:
    at = datetime.now(UTC).isoformat()
    facts = {"what": "ops", "why": "slow", "seconds": 12.5}
    return {"id": name, "at": at, "kind": "answer", "where": "home", "facts": facts, **more}


@pytest.fixture
def server(database_url, tmp_path, monkeypatch):
    monkeypatch.setattr(api, "often", api.Often())
    settings = Settings(
        database_url=database_url, storage_dir=str(tmp_path), app_dir=str(tmp_path / "app")
    )
    app = create_app(settings, router=FakeRouter(), transport=FakeWeb().transport())
    with TestClient(app, base_url="https://shelf.test") as client:
        yield client


def phone_of(server: TestClient, name: str) -> dict[str, str]:
    with server.app.state.services.sessions.begin() as db:
        library, (owner,) = create_library(db, "Home", ["Ann"])
        return {
            "authorization": "Bearer "
            + access.issue(db, library.id, owner.id, TokenKind.DEVICE, name),
            "other": access.issue(db, library.id, owner.id, TokenKind.API, "a program"),
        }


@pytest.fixture
def rows(server):
    def rows(name: str = "Pixel") -> list[PhoneLog]:
        with server.app.state.services.sessions() as db:
            asked = select(PhoneLog).join(access.AccessToken).where(access.AccessToken.name == name)
            return list(db.scalars(asked.order_by(PhoneLog.line)))

    return rows


def test_lines_are_kept_once_and_count_on(server, rows):
    pixel, other = phone_of(server, "Pixel"), phone_of(server, "Tablet")
    for headers in (pixel, other):
        assert server.post("/api/log", json={"lines": [line()]}, headers=headers).json() == {}
    again = line(n=4, last=datetime.now(UTC).isoformat())
    server.post("/api/log", json={"lines": [again, line("b2")]}, headers=pixel)
    assert [(row.line, row.times) for row in rows()] == [("a1", 4), ("b2", 1)]
    assert [row.times for row in rows("Tablet")] == [1]

    assert server.delete("/api/log", headers=pixel).status_code == 200
    assert (len(rows()), len(rows("Tablet"))) == (0, 1)


def test_only_a_signed_in_phone_and_only_a_log(server, rows):
    pixel = phone_of(server, "Strict")
    assert server.post("/api/log", json={"lines": [line()]}).status_code == 401
    program = {"authorization": f"Bearer {pixel['other']}"}
    assert server.post("/api/log", json={"lines": [line()]}, headers=program).status_code == 403
    wrong = [
        line("a b"),
        line(kind="An answer"),
        line(where="/book?q=dune"),
        line(facts={"what": "x" * 301}),
        line(facts={"a title": "x"}),
        line(facts={"what": {"more": 1}}),
        line(at="yesterday"),
    ]
    for one in wrong:
        answer = server.post("/api/log", json={"lines": [one]}, headers=pixel)
        assert (answer.status_code, answer.json()) == (422, {"detail": "That is no log"}), one
    large = {"lines": [line(facts={"what": "x" * api.LARGEST})]}
    assert server.post("/api/log", json=large, headers=pixel).status_code == 413
    assert rows("Strict") == []


def test_not_too_often(server):
    pixel, other = phone_of(server, "Busy"), phone_of(server, "Calm")
    said = [
        server.post("/api/log", json={"lines": []}, headers=pixel).status_code
        for _ in range(api.OFTEN + 1)
    ]
    assert said == [200] * api.OFTEN + [429]
    assert server.post("/api/log", json={"lines": []}, headers=other).status_code == 200


def test_it_goes_after_sixty_days(server, rows):
    pixel = phone_of(server, "Old")
    server.post("/api/log", json={"lines": [line("a1"), line("b2")]}, headers=pixel)
    with server.app.state.services.sessions.begin() as db:
        long_ago = datetime.now(UTC) - timedelta(days=61)
        db.execute(
            update(PhoneLog)
            .where(PhoneLog.line == "a1", PhoneLog.token_id == rows("Old")[0].token_id)
            .values(created_at=long_ago)
        )
        phone_log.tidy(db)
    assert [row.line for row in rows("Old")] == ["b2"]


def test_the_command_line_tells_it(server, database_url, monkeypatch):
    monkeypatch.setenv("SHELF_DATABASE_URL", database_url)
    pixel = phone_of(server, "Terminal")
    odd = {"what": "\x1b[2Jcamera", "why": "NotAllowedError"}
    lines = [line("a1", n=3), line("b2", kind="refused", where="lens", facts=odd)]
    server.post("/api/log", json={"lines": lines}, headers=pixel)

    def shelf(*words: str) -> str:
        result = CliRunner().invoke(cli.app, ["log", *words])
        assert result.exit_code == 0, result.output
        return result.output

    said = shelf()
    assert said.startswith("In the last 7 days:\n") and "ops slow" in said
    assert "answer x3  home  why=slow  what=ops  seconds=12.5  [Terminal, ?]" in said
    assert "\x1b" not in said
    only = shelf("--kind", "refused", "--days", "1")
    assert "camera NotAllowedError (1)" in only and "answer" not in only
    assert shelf("--kind", "nothing") == "Nothing in the last 7 days.\n"
