"""What the librarians know about somebody, and the marks people give their books."""

from __future__ import annotations

import uuid

import pytest
from sqlalchemy import select

from shelf.db.models import ClientOp, ReadStatus
from shelf.services.library_view import LibraryView
from shelf.services.ops import MEMORIES, apply_op
from shelf.services.scans import ScanError
from shelf.services.snapshot import build_snapshot
from tests.services.test_ops import Home

pytestmark = pytest.mark.db

SINCE = "2026-03-02T10:00:00+00:00"
FACT = "Likes dystopian science fiction"


@pytest.fixture
def home(sessions) -> Home:
    return Home(sessions)


def new() -> str:
    return str(uuid.uuid4())


def texts(home: Home) -> list[str]:
    return [m["text"] for m in home.see()["memories"]]


def test_a_memory_is_noted_said_in_other_words_forgotten_and_brought_back(home):
    fact = new()
    assert home.see()["memories"] == []
    noted = {"kind": "remember", "memory": fact, "text": f"  {FACT}\n", "by": "nell", "at": SINCE}
    with home.sessions.begin() as db:
        noted = apply_op(db, home.library, home.user, {"id": new(), **noted})
    assert noted == {"memory": fact}
    assert home.see()["memories"] == [{"id": fact, "text": FACT, "by": "nell", "at": SINCE}]
    home.op("remember", memory=fact, text="Loves dystopian novels")
    loves = [{"id": fact, "text": "Loves dystopian novels", "at": SINCE}]
    assert home.see()["memories"] == loves
    home.op("forget", memory=fact)
    assert home.see()["memories"] == []
    home.op("forget", memory=fact)  # the other phone did it too
    home.op("remember", memory=fact, text="Loves dystopian novels")
    assert home.see()["memories"] == loves  # and since when they know it


def test_an_old_change_sent_again_brings_nothing_back(home):
    fact, change = new(), new()
    home.op("remember", id=change, memory=fact, text=FACT)
    home.op("forget", memory=fact)
    assert home.op("remember", id=change, memory=fact, text=FACT) == {"memory": fact}
    assert texts(home) == []


def test_what_was_forgotten_is_gone(home):
    fact = new()
    home.op("remember", memory=fact, text=FACT)
    home.op("forget", memory=fact)
    with home.sessions() as db:
        kept = db.scalars(select(ClientOp).where(ClientOp.library_id == home.library)).all()
        assert len(kept) == 2 and FACT not in str([op.result for op in kept])


def test_the_same_twice_is_one_memory(home):
    first, second = new(), new()
    home.op("remember", memory=first, text=FACT)
    assert home.op("remember", memory=new(), text="likes dystopian, science-fiction!") == {
        "memory": first
    }
    home.op("remember", memory=second, text="Reads in bed")
    home.op("remember", memory=second, text=FACT.upper())
    assert texts(home) == [FACT]


def test_what_cannot_be_remembered_is_refused_in_plain_words(home):
    with pytest.raises(ScanError, match="nothing to remember"):
        home.op("remember", memory=new(), text=" \n ")
    with pytest.raises(ScanError, match="Keep it under 200 characters"):
        home.op("remember", memory=new(), text="x" * 201)
    ids = [new() for _ in range(MEMORIES)]
    for n, fact in enumerate(ids):
        home.op("remember", memory=fact, text=f"Fact {n}" if n else "é" * 200)
    with pytest.raises(ScanError, match="Remove one to add another"):
        home.op("remember", memory=new(), text="One more")
    assert home.op("remember", memory=new(), text="fact 7") == {"memory": ids[7]}  # known already
    home.op("remember", memory=ids[0], text="Other words")  # that takes no room
    assert len(texts(home)) == MEMORIES and texts(home)[0] == "Other words"
    home.op("forget", memory=ids[5])
    home.op("remember", memory=new(), text="One more")


def test_nobody_else_sees_or_touches_them(home, sessions):
    guest, others, fact = home.guest(), Home(sessions), new()
    home.op("remember", memory=fact, text=FACT)
    with sessions() as db:
        assert build_snapshot(db, home.library, guest)["memories"] == []
        assert FACT not in str(build_snapshot(db, home.library, guest))
        assert FACT not in str(build_snapshot(db, others.library, others.user))
    for who, by in ((home, guest), (others, None)):
        with pytest.raises(ScanError):
            who.op("remember", by=by, memory=fact, text="Hates everything")
        who.op("forget", by=by, memory=fact)
    assert texts(home) == [FACT]
    home.op("remember", by=guest, memory=new(), text=FACT)  # the guest may like the same
    assert texts(home) == [FACT]


def test_want_to_read_and_not_for_me(home):
    beloved, trial = (home.copy(t)["work"] for t in ("Beloved", "The Trial"))
    home.op("reading", work=beloved, status="want")
    home.op("reading", work=trial, status="not_for_me")
    seen = home.see()
    assert {s["work"]: s["status"] for s in seen["states"]} == {
        beloved: "want",
        trial: "not_for_me",
    }
    told = LibraryView(seen).catalogue({})
    assert "they want to read it" in next(x for x in told.split("\n") if "Beloved" in x)
    assert "it wasn't for them" in next(x for x in told.split("\n") if "The Trial" in x)


@pytest.mark.parametrize("status", [s for s in ReadStatus if s != ReadStatus.UNREAD])
def test_the_librarians_have_words_for_every_mark(home, status):
    unmarked = LibraryView(home.see()).catalogue({})
    home.op("reading", work=home.copy("Beloved")["work"], status=status.value)
    assert LibraryView(home.see()).catalogue({}) != unmarked
