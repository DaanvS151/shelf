"""What was changed in the preview comes into the library, once, and never over something newer."""

from __future__ import annotations

import base64
import json
import uuid
from collections.abc import Callable
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

import pytest
from sqlalchemy import select

from shelf.db.models import (
    Capture,
    LocationEvent,
    Look,
    ReviewItem,
    ReviewStatus,
    ScanSession,
    Slip,
    SlipState,
)
from shelf.services.bring import Brought, _Bringing, bring
from shelf.services.history import copy_history
from shelf.services.kept import read_kept
from shelf.services.scans import ScanError
from shelf.services.snapshot import build_snapshot
from shelf.storage import Storage
from tests.services.test_ops import BOOKS, Home
from tests.services.test_reviews import Desk
from tests.test_storage import picture
from tests.virtual_shelf import FakeResolver, FakeRouter

pytestmark = pytest.mark.db

TALK = [{"heard": "Is it any good?", "said": [{"who": "nell", "text": "The best."}]}]
PHOTO = base64.b64encode(picture(60, 300)).decode()


def new() -> str:
    return str(uuid.uuid4())


def now() -> str:
    return datetime.now(UTC).isoformat()


class Preview:
    """The page: it starts from the library as it is now, and keeps documents in a folder."""

    def __init__(self, home: Home, folder: Path) -> None:
        self.home, self.folder = home, folder / "documents"
        self.storage = Storage(folder / "storage")
        self.lists: dict[str, dict[str, Any]] = {}
        self.more: dict[str, Any] = {}
        (self.folder / "looks").mkdir(parents=True)
        self.start()

    def start(self) -> None:
        with self.home.sessions() as db:
            self.library = build_snapshot(db, self.home.library, self.home.user)
        self.library["generated"] = now()  # to the microsecond: a test makes two within a second
        (self.folder / "library.json").write_text(json.dumps(self.library, default=str))
        self.base = self.library["generated"]

    def change(self, name: str, key: str, /, **fields: Any) -> str:
        """Another field of something that is there."""
        self.lists.setdefault(name, {}).setdefault(key, {}).update(fields)
        return key

    def add(self, name: str, /, **fields: Any) -> str:
        key = new()
        self.lists.setdefault(name, {})[key] = {"id": key, **fields}
        return key

    def add_book(self, title: str, author: str, **copy: Any) -> str:
        work = self.add("works", title=title, authors=[self.add("authors", name=author)])
        return self.add("copies", work=work, status="on_shelf", added=now(), **copy)

    def text(self, saved: str | None = None) -> str:
        changes = {"saved": saved or now(), "base": self.base, "lists": self.lists}
        return json.dumps({"scans": [], "log": [], **changes, **self.more})

    def write(self, name: str, document: dict[str, Any]) -> None:
        (self.folder / f"{name}.json").write_text(json.dumps(document))

    def save(self, before: dict[str, Any] | None = None) -> None:
        """In two parts, as the page does with a long text."""
        text = self.text()
        for n, part in enumerate((text[:200], text[200:])):
            self.write(f"kept-b-{n}", {"id": "second", "text": part})
        self.write("kept", {"id": "second", "set": "b", "parts": 2, "before": before})

    def save_as(self, name: str, *past: str) -> None:
        """In one document, with the saves that it was built on."""
        self.write("kept", {"id": name, "past": past, "text": self.text()})

    def move(self, home: Home, title: str) -> str:
        """To the right shelf, by a photo. The name of its picture."""
        name = f"preview/{new()}"
        place = {"shelf": home.right, "kind": "book", "lean": 0, "box": [1000, 450, 1034, 680]}
        self.change("items", home.item(title)["id"], image=name, **place)
        self.more["pictures"] = {"pictures-7": [name]}
        self.write("pictures-7", {"text": json.dumps({name: PHOTO})})
        return name

    def bring(self, **how: Any) -> Brought:
        self.save()
        return self.fetch(**how)

    def fetch(self, **how: Any) -> Brought:
        engine = self.home.sessions.kw["bind"]
        kept = read_kept(self.folder)
        return bring(engine, self.storage, FakeRouter(), FakeResolver(), kept, **how)


@pytest.fixture
def home(sessions) -> Home:
    return Home(sessions)


@pytest.fixture
def preview(home, tmp_path) -> Preview:
    return Preview(home, tmp_path)


def whole(home: Home) -> dict[str, Any]:
    return {k: v for k, v in home.see().items() if k != "revision"}


async def test_an_answered_question_is_answered_here_and_a_second_time_does_nothing(home, tmp_path):
    desk = await Desk(Home(home.sessions, BOOKS[:3]), tmp_path / "storage").scan()
    home, item = desk.home, str(desk.item)
    preview = Preview(home, tmp_path)
    copy = preview.add_book("The Castle", "Franz Kafka", answer={"item": item})
    preview.change("items", item, copy=copy, question=None, label=None)
    preview.more["events"] = {copy: [{"kind": "placed", "at": "2026-03-02T10:00:00Z"}]}

    done = preview.bring()
    assert (done.came, done.left) == (["1 spine that got its title"], [])
    assert not desk.asked()
    assert desk.shown()["copy"] == home.id("The Castle")
    with home.sessions() as db:
        found = select(ReviewItem).where(ReviewItem.library_id == home.library)
        (review,) = db.scalars(found)
        assert review.status == ReviewStatus.RESOLVED
        (event,) = db.scalars(
            select(LocationEvent).where(LocationEvent.copy_id == uuid.UUID(home.id("The Castle")))
        )
        assert event.created_at == datetime(2026, 3, 2, 10, tzinfo=UTC)
    after = home.see()
    assert preview.bring() == Brought([], [])
    assert home.see() == after
    home.op("reopen", item=item)  # Undo
    assert desk.asked()


def test_what_people_did_with_books_comes_along(home, preview):
    beloved, trial = home.copy("Beloved"), home.id("The Trial")
    me = str(home.user)
    state = {"user": me, "work": beloved["work"], "status": "read", "rating": 5}
    preview.change("states", f"{me}/{beloved['work']}", **state)
    loan = {"to": "A neighbour", "since": "2026-03-01", "due": "2026-04-01"}
    preview.change("copies", trial, status="lent", loan=loan)
    preview.change("copies", home.id("Stoner"), notes="From the market")
    preview.change("items", home.item("Middlemarch")["id"], shelf=home.right, box=None)
    preview.add("wishlist", title="Kindred", authors=["Octavia E. Butler"], by=me, added=now())
    preview.add_book("Emma", "Jane Austen")

    done = preview.bring()
    assert not done.left
    seen = home.see()
    assert seen["states"] == [state]
    lent = home.copy("The Trial")
    assert (lent["status"], lent["loan"]) == ("lent", loan)
    assert home.copy("Stoner")["notes"] == "From the market"
    assert "Middlemarch" in home.titles(home.right)
    assert [w["title"] for w in seen["wishlist"]] == ["Kindred"]
    assert home.copy("Emma")["status"] == "on_shelf"
    assert preview.bring() == Brought([], [])


def test_slips_and_talks(home, preview):
    with home.sessions.begin() as db:
        ids = [uuid.uuid4() for _ in range(2)]
        for key, title in zip(ids, ("Beloved", "The Trial"), strict=True):
            book = uuid.UUID(home.id(title))
            db.add(Slip(id=key, library_id=home.library, copy_id=book, who="nell", text="A line."))
    preview.start()
    preview.change("slips", str(ids[0]), state="read")
    preview.change("slips", str(ids[1]), state="away", out="2026-03-02")
    talk = {"who": "nell", "text": "The best.", "talk": TALK, "made": "2026-03-02"}
    preview.add("slips", copy=home.id("Stoner"), state="read", **talk)
    assert preview.bring() == Brought(["3 slips in books"], [])
    with home.sessions() as db:
        assert [db.get_one(Slip, key).state for key in ids] == [SlipState.READ, SlipState.AWAY]
    (kept,) = (s for s in home.see()["slips"] if "talk" in s)
    assert (kept["copy"], kept["talk"], kept["made"]) == (home.id("Stoner"), TALK, "2026-03-02")


def test_what_the_librarians_know_comes_along_with_its_person(home, preview):
    since = "2026-03-02T10:00:00+00:00"
    fact = {"text": "Likes dystopian science fiction", "by": "nell", "at": since}
    first = preview.add("memories", **fact)
    second = preview.add("memories", text="Reads in bed", at=now())
    assert preview.bring() == Brought(["2 things the librarians know"], [])
    assert home.see()["memories"][0] == {"id": first, **fact}
    after = home.see()
    assert preview.bring() == Brought([], []) and home.see() == after
    # Later one got other words there, and the other was removed.
    preview.lists["memories"][first].update(text="Loves dystopian science fiction", by=None)
    del preview.lists["memories"][second]
    assert preview.bring() == Brought(["2 things the librarians know"], [])
    assert home.see()["memories"] == [
        {"id": first, "text": "Loves dystopian science fiction", "at": since}
    ]


def test_what_the_librarians_heard_here_as_well_is_one_memory(home, preview):
    here = home.op("remember", memory=new(), text="Reads in bed")["memory"]
    other = home.op("remember", memory=new(), text="Likes short books")["memory"]
    twice = preview.add("memories", text="reads in bed.", at=now())
    preview.bring()
    assert [m["id"] for m in home.see()["memories"]] == [here, other]
    preview.lists["memories"][twice]["text"] = "Reads on the train"
    home.op("remember", memory=here, text="Reads in the bath")
    left = [{"what": "Something the librarians know", "why": "it got other words here"}]
    assert preview.bring() == Brought([], left)
    home.op("forget", memory=here)
    left[0]["why"] = "it was removed here"
    assert preview.bring() == Brought([], left)
    assert [m["id"] for m in home.see()["memories"]] == [other]


def test_a_scan_puts_a_new_book_on_its_shelf_with_its_picture(home, preview):
    """And finds one that has moved: the same place, and one place only."""
    spines = [f"preview/{new()}", f"preview/{new()}"]
    emma = preview.add_book("Emma", "Jane Austen", sure=0.9, spine=spines[0])
    spot = {"shelf": home.right, "kind": "book", "lean": 0}
    preview.add("items", copy=emma, image=spines[0], box=[1000, 450, 1034, 680], order=1, **spot)
    beloved = home.item("Beloved")["id"]
    preview.change("items", beloved, image=spines[1], box=[1050, 450, 1084, 680], **spot)
    scan = {"id": new(), "status": "done", "started": now(), "finished": now()}
    scan |= {"shelves": [home.right], "overview": False, "counts": {"new": 1}, "entries": []}
    preview.more = {"scans": [scan], "pictures": {"pictures-7": spines}}
    preview.write("pictures-7", {"text": json.dumps(dict.fromkeys(spines, PHOTO))})

    done = preview.bring()
    assert done == Brought(["1 book added", "1 book on another shelf", "1 scan"], [])
    assert home.titles(home.left) == ["Middlemarch", "The Trial"]
    assert set(home.titles(home.right)) == {"Stoner", "Emma", "Beloved"}
    assert preview.storage.path(home.item("Emma")["image"]).exists()
    with home.sessions() as db:
        assert copy_history(db, home.library, uuid.UUID(home.id("Beloved")))[0]["kind"] == "moved"
    assert preview.bring() == Brought([], [])


def test_looked_up_books_come_with_their_photo(home, preview):
    books = [{"title": "Kindred", "authors": [], "confidence": 0.9, "verdict": "new"}]
    first, second = new(), new()
    lines = [
        {"id": first, "data": {"id": first, "at": "2026-03-02T10:00:00Z", "books": books}},
        {"id": second, "data": {"id": second, "at": now(), "books": books, "photo": True}},
    ]
    listed = "\n".join(["<documents>", *map(json.dumps, lines), "</documents>"])
    (preview.folder / "looks" / "all.jsonl").write_text(listed)
    photo = {"id": second, "data": {"text": PHOTO}}
    (preview.folder / "looks" / "photos.jsonl").write_text(json.dumps(photo))
    assert preview.bring() == Brought(["2 look-ups from the lens"], [])
    with home.sessions() as db:
        looks = db.scalars(select(Look).where(Look.user_id == home.user).order_by(Look.created_at))
        plain, pictured = looks.all()
    assert (plain.id, plain.photo, plain.books) == (uuid.UUID(first), None, books)
    assert preview.storage.path(pictured.photo).exists()
    assert preview.bring() == Brought([], [])


def test_what_changed_here_since_stays_and_is_told(home, preview):
    beloved, trial = home.copy("Beloved"), home.id("The Trial")
    me = str(home.user)
    state = {"user": me, "work": beloved["work"], "rating": 5}
    preview.change("states", f"{me}/{beloved['work']}", **state)
    preview.change("copies", trial, status="lent", loan={"to": "A neighbour"})
    preview.change("copies", home.id("Stoner"), notes="From the market")
    home.op("reading", work=beloved["work"], rating=2)
    home.op("lend", copy=trial, to="My sister")
    home.op("copy_notes", copy=home.id("Stoner"), notes="A present")
    before = whole(home)
    done = preview.bring()
    assert not done.came
    assert done.left == [
        {"what": "The Trial", "why": "it was lent to My sister here"},
        {"what": "The note in Stoner", "why": "another note was written in it here"},
        {"what": "The rating of Beloved", "why": "it got another one here"},
    ]
    assert whole(home) == before


def test_when_a_book_was_read_comes_along(home, preview):
    me = str(home.user)
    beloved, trial = home.copy("Beloved")["work"], home.copy("The Trial")["work"]
    read = {"user": me, "status": "read"}
    preview.change("states", f"{me}/{beloved}", **read, work=beloved, finished="2019-05")
    preview.change("states", f"{me}/{trial}", **read, work=trial)  # from before there were dates
    assert preview.bring() == Brought(["2 books read, rated or written about"], [])
    states = {s["work"]: s for s in home.see()["states"]}
    assert states[beloved]["finished"] == "2019-05"
    assert states[trial] == {**read, "work": trial}


def test_what_somebody_is_called_comes_along_with_that_person(home, preview):
    guest, me = str(home.guest()), str(home.user)
    preview.change("people", me, name="Anna")
    assert preview.bring().came == ["1 name of a person"]
    assert preview.bring() == Brought([], [])
    names = {p["id"]: p["name"] for p in home.see()["people"]}
    assert names == {me: "Anna", guest: "Guest"}

    home.op("my_name", name="Ann")
    preview.change("people", me, name="Annie")
    assert preview.bring().left == [{"what": "What you are called", "why": "it is Ann here"}]


def test_somebody_who_says_another_name_is_asked_who_it_is(home, preview):
    home.guest()
    preview.change("people", str(home.user), name="guest")
    preview.change("copies", home.id("Beloved"), notes="From a guest")
    with pytest.raises(ScanError, match='--person "Guest"'):
        preview.bring()
    assert preview.bring(person="Guest") == Brought(["1 note in a book"], [])


def test_trying_changes_nothing(home, preview):
    preview.add_book("Emma", "Jane Austen")
    before = home.see()
    assert preview.bring(trying=True).came == ["1 book added"]
    assert home.see() == before
    assert preview.bring().came == ["1 book added"]


def test_a_damaged_save_falls_back_on_the_one_before(home, preview):
    preview.change("copies", home.id("Beloved"), notes="First")
    before = {"id": "first", "text": preview.text()}
    preview.change("copies", home.id("Beloved"), notes="Second")
    preview.save(before)
    (preview.folder / "kept-b-1.json").unlink()
    assert read_kept(preview.folder).older
    preview.fetch()
    assert home.copy("Beloved")["notes"] == "First"
    preview.save()
    (preview.folder / "kept-b-1.json").write_text('{"id": "seco')
    with pytest.raises(ScanError, match="can't be read whole"):
        preview.fetch()


def broken(self: Any) -> None:
    raise RuntimeError("the power went out")


def test_something_wrong_halfway_changes_nothing(home, preview, monkeypatch):
    look = {"id": new(), "at": now(), "books": [], "thumb": PHOTO}
    (preview.folder / "looks" / f"{look['id']}.json").write_text(json.dumps(look))
    preview.add_book("Emma", "Jane Austen")
    before = home.see()
    monkeypatch.setattr(_Bringing, "_remember", broken)
    with pytest.raises(RuntimeError):
        preview.bring()
    assert home.see() == before
    assert not preview.storage.root.exists()


def without_library(preview: Preview) -> None:
    (preview.folder / "library.json").unlink()


def older_library(preview: Preview) -> None:
    preview.base = "2100-01-01T00:00:00+00:00"


def another_library(preview: Preview) -> None:
    preview.library["library"]["id"] = new()
    (preview.folder / "library.json").write_text(json.dumps(preview.library))


@pytest.mark.parametrize(
    ("wrong", "why"),
    [
        (without_library, "no library.json"),
        (older_library, "older preview"),
        (another_library, "another library"),
    ],
)
def test_it_has_to_be_about_this_library(preview, wrong: Callable[[Preview], None], why: str):
    wrong(preview)
    with pytest.raises(ScanError, match=why):
        preview.bring()


def test_a_new_bookcase_and_new_names(home, preview):
    room = preview.add("rooms", name="Attic")
    square = [[0, 0], [800, 0], [800, 300], [0, 300]]
    shelf = {"id": new(), "label": "B-1", "name": "only shelf", "polygon": square}
    size = {"kind": "bookcase", "width": 800, "height": 300, "depth": 250, "outline": square}
    preview.add("units", name="Low one", label="B", room=room, compartments=[shelf], **size)
    preview.change("units", str(home.unit), name="Tall one")
    emma = preview.add_book("Emma", "Jane Austen")
    preview.add("items", copy=emma, shelf=shelf["id"], kind="book", order=0)
    assert preview.bring() == Brought(
        ["1 room", "1 bookcase", "1 new name for a room or bookcase", "1 book added"], []
    )
    assert [(u["name"], u["label"]) for u in home.see()["units"]] == [
        ("Tall one", "A"),
        ("Low one", "B"),
    ]
    assert home.item("Emma")["shelf"] == home.see()["units"][1]["compartments"][0]["id"]
    assert preview.bring() == Brought([], [])


def test_books_that_left_and_what_was_taken_back(home, preview):
    gone, out, noted = (home.id(t) for t in ("Beloved", "The Trial", "Stoner"))
    preview.lists["copies"] = {gone: None}
    preview.lists["items"] = {home.item("Beloved")["id"]: None}
    preview.change("copies", out, status="out")
    preview.change("copies", noted, notes="A present")
    assert preview.bring() == Brought(
        ["1 book taken out", "1 book taken out of the library", "1 note in a book"], []
    )
    assert home.copy("Beloved") is None
    del preview.lists["copies"][out], preview.lists["copies"][noted]
    assert preview.bring() == Brought(["1 book back on its shelf", "1 note in a book"], [])
    assert home.copy("The Trial")["status"] == "on_shelf"
    assert "notes" not in home.copy("Stoner")


def test_a_photo_that_was_never_read_waits_here(home, preview):
    shots = [{"id": new(), "shelf": home.left, "aside": True}, {"id": new(), "shelf": home.left}]
    preview.more["open"] = [{"id": new(), "status": "open", "started": now(), "shots": shots}]
    photo = base64.b64encode(picture(900, 700)).decode()
    for n, part in enumerate((photo[:5000], photo[5000:])):
        name = f"photo-{shots[0]['id']}"
        preview.write(f"{name}-{n}" if n else name, {"text": part, "parts": 2})
    done = preview.bring()
    assert done.came == ["1 photo that still has to be read"]
    assert [one["what"] for one in done.left] == ["A photo of a scan that wasn't finished"]
    with home.sessions() as db:
        (waiting,) = db.scalars(
            select(Capture).join(ScanSession).where(ScanSession.library_id == home.library)
        )
        assert (waiting.status, str(waiting.compartment_id)) == ("queued", home.left)
    assert preview.bring() == Brought([], [])


def test_what_a_book_and_an_ornament_are_called(home, preview):
    wrong = home.copy("Beloved")["work"]
    author = preview.add("authors", name="Toni Morrison")
    preview.change("works", wrong, title="Beloved: a novel", authors=[author])
    square = {"shelf": home.right, "kind": "prop", "box": [1300, 500, 1400, 680]}
    preview.add("items", label="Owl", **square)
    assert preview.bring() == Brought(["1 title or author put right", "1 ornament"], [])
    assert home.copy("Beloved: a novel")
    assert [i["label"] for i in home.see()["items"] if i["kind"] == "prop"] == ["Owl"]
    assert preview.bring() == Brought([], [])


def test_an_older_file_or_somebody_elses_takes_nothing_back(home, preview):
    home.guest()
    beloved, stoner = home.id("Beloved"), home.id("Stoner")
    preview.change("copies", beloved, notes="First")
    preview.save_as("first")
    preview.fetch()
    older = (preview.folder / "kept.json").read_text()
    preview.change("copies", beloved, notes="Second")
    preview.save_as("second", "first")
    assert preview.fetch().came == ["1 note in a book"]
    revision = home.see()["revision"]
    preview.save_as("third", "second", "first")
    assert preview.fetch() == Brought([], [])
    assert home.see()["revision"] == revision

    (preview.folder / "kept.json").write_text(older)
    with pytest.raises(ScanError, match="older than what came along"):
        preview.fetch()
    preview.lists = {}
    preview.change("copies", stoner, notes="From a guest")
    preview.save_as("other")
    with pytest.raises(ScanError, match="somebody else's"):
        preview.fetch()
    assert preview.fetch(person="Guest").came == ["1 note in a book"]
    assert (home.copy("Beloved")["notes"], home.copy("Stoner")["notes"]) == (
        "Second",
        "From a guest",
    )


def test_erasing_the_preview_takes_nothing_back(home, preview):
    preview.change("copies", home.id("Beloved"), notes="First")
    preview.more["log"] = [{"at": "2026-03-02T10:00:00Z", "path": "/api/ops", "body": {}}]
    preview.bring()
    preview.lists = {}
    preview.change("copies", home.id("Stoner"), notes="Second")
    preview.more["log"] = [{"at": "2026-03-03T10:00:00Z", "path": "/api/ops", "body": {}}]
    assert preview.bring() == Brought(["1 note in a book"], [])
    assert home.copy("Beloved")["notes"] == "First"


def test_a_newer_preview_takes_nothing_back_either(home, preview):
    """Its library holds what came along before, so that is no change any more."""
    preview.add_book("Emma", "Jane Austen")
    stoner = preview.change("copies", home.id("Stoner"), notes="First")
    preview.bring()
    preview.start()
    preview.lists = {}
    beloved = preview.change("copies", home.id("Beloved"), notes="Second")
    preview.change("copies", stoner, volume=2)
    assert preview.bring().came
    for _ in range(2):
        assert preview.bring() == Brought([], [])
    assert (home.copy("Emma")["status"], home.copy("Beloved")["notes"]) == ("on_shelf", "Second")

    del preview.lists["copies"][beloved], preview.lists["copies"][stoner]
    preview.bring()
    assert "notes" not in home.copy("Beloved")
    assert home.copy("Stoner")["notes"] == "First"


def test_a_book_that_was_removed_here_stays_away(home, preview):
    emma = preview.add_book("Emma", "Jane Austen")
    preview.bring()
    home.op("remove", copy=home.id("Emma"))
    preview.change("copies", emma, status="lent", loan={"to": "A neighbour"})
    why = "it was taken out of the library here"
    assert preview.bring() == Brought([], [{"what": "Emma", "why": why}])
    assert home.copy("Emma") is None


def test_a_book_removed_by_mistake_comes_back_with_what_was_done_since(home, preview):
    beloved = home.id("Beloved")
    preview.lists = {"copies": {beloved: None}, "items": {home.item("Beloved")["id"]: None}}
    preview.bring()
    preview.lists = {"copies": {beloved: {"status": "lent", "loan": {"to": "A neighbour"}}}}
    assert preview.bring() == Brought(["1 book lent out", "1 book back on its shelf"], [])
    assert home.copy("Beloved")["loan"]["to"] == "A neighbour"
    assert "Beloved" in home.titles(home.left)
    assert preview.bring() == Brought([], [])


def test_a_wish_taken_off_by_mistake_comes_back(home, preview):
    home.op("wish", title="Kindred")
    preview.start()
    (wish,) = home.see()["wishlist"]
    preview.lists = {"wishlist": {wish["id"]: None}}
    assert preview.bring().came == ["1 wish taken off the list"]
    preview.lists = {}
    assert preview.bring().came == ["1 wish"]
    assert [w["title"] for w in home.see()["wishlist"]] == ["Kindred"]


def test_another_note_here_keeps_only_the_note_away(home, preview):
    preview.move(home, "Beloved")
    preview.change("copies", home.id("Beloved"), notes="From the market")
    home.op("copy_notes", copy=home.id("Beloved"), notes="A present")
    left = [{"what": "The note in Beloved", "why": "another note was written in it here"}]
    assert preview.bring() == Brought(["1 book on another shelf"], left)
    assert "Beloved" in home.titles(home.right)
    assert preview.bring() == Brought([], left)


def test_what_does_not_fit_stays_behind_alone(home, preview):
    """And leaves no trace of itself: the book was moved before it was lent out."""
    preview.move(home, "Beloved")
    preview.change("copies", home.id("Beloved"), status="lent", loan={"to": "x" * 300})
    preview.change("copies", home.id("Stoner"), notes="x" * 6000)
    preview.change("copies", home.id("The Trial"), notes="A present")
    done = preview.bring()
    assert done.came == ["1 note in a book"]
    assert [one["what"] for one in done.left] == ["Beloved", "The note in Stoner"]
    assert "Beloved" in home.titles(home.left)
    with home.sessions() as db:
        assert not db.scalars(select(Capture).where(Capture.unit_id == home.unit)).all()


def test_missing_pictures_are_not_passed_over(home, preview):
    name = preview.move(home, "Beloved")
    file = preview.folder / "pictures-7.json"
    file.write_text(file.read_text()[:100])
    with pytest.raises(ScanError, match="pictures-7 is missing or damaged"):
        preview.bring()
    preview.more = {}
    done = preview.bring()  # the page hadn't sent it yet
    assert [one["what"] for one in done.left] == ["The picture of a spine"]
    assert name not in str(home.see())


def test_half_a_photo_is_not_passed_over(home, preview):
    shot = {"id": new(), "shelf": home.left, "aside": True}
    preview.more["open"] = [{"id": new(), "status": "open", "started": now(), "shots": [shot]}]
    preview.write(f"photo-{shot['id']}", {"text": PHOTO, "parts": 2})
    with pytest.raises(ScanError, match="-1 is missing or damaged"):
        preview.bring()


def test_files_as_windows_writes_them(home, preview):
    preview.change("copies", home.id("Beloved"), notes="Line\u2028another")
    preview.save_as("first")
    kept = preview.folder / "kept.json"
    line = json.dumps({"id": "kept", "data": json.loads(kept.read_text())}, ensure_ascii=False)
    kept.unlink()
    line = line.replace("\\\\u2028", "\u2028")  # as the page writes it
    (preview.folder / "all.jsonl").write_text(f"{line}\r\n\r\n", "utf-8-sig")
    library = preview.folder / "library.json"
    library.write_text(library.read_text(), "utf-8-sig")
    assert preview.fetch().came == ["1 note in a book"]
    assert home.copy("Beloved")["notes"] == "Line\u2028another"
    with pytest.raises(ScanError, match="There is no"):
        read_kept(preview.folder / "elsewhere", library)
    # unpacked into a folder in a folder
    assert read_kept(preview.folder.parent).changes == read_kept(preview.folder).changes


def test_the_volumes_of_a_set_keep_their_numbers(home, preview):
    work = preview.add("works", title="Collected Works", authors=[])
    for volume in ("1", "2"):
        named = {"set": "Collected Works", "volume": volume}
        copy = preview.add("copies", work=work, status="on_shelf", added=now(), **named)
        x = 1000 + 50 * int(volume)
        spot = {"shelf": home.right, "kind": "book", "lean": 0, "box": [x, 450, x + 34, 680]}
        preview.add("items", copy=copy, order=int(volume), **spot)
    assert preview.bring() == Brought(["2 books added"], [])
    copies = [c for c in home.see()["copies"] if c.get("set")]
    assert sorted((c["set"], c["volume"]) for c in copies) == [
        ("Collected Works", "1"),
        ("Collected Works", "2"),
    ]
    assert preview.bring() == Brought([], [])
