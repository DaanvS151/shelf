"""What the phones get to see: this household's things, wishes and series, and when."""

from __future__ import annotations

import json
import uuid
from types import SimpleNamespace
from typing import Any

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select

from shelf.db.models import Origin, Placement, Series, SeriesEntry, Work
from shelf.domain.types import ItemKind, Orientation
from shelf.services.snapshot import _lettering, tidy_subjects
from tests.services.test_ops import Home, server, signed_in
from tests.virtual_shelf import row

pytestmark = pytest.mark.db


@pytest.fixture
def home(sessions):
    return Home(sessions)


def by_hand(title: str, author: str, **more: Any) -> dict[str, Any]:
    return {"source": "manual", "title": title, "authors": [author], **more}


# ------------------------------------------------------------------------------- whose


def test_nothing_of_another_household_shows(home, sessions):
    others = Home(sessions, row("A-1-1", "Wolf Hall / Hilary Mantel"))
    wolf_hall, seen = others.copy("Wolf Hall"), others.see()
    others.op("rename_room", room=seen["rooms"][0]["id"], name="Attic")
    others.op("rename_unit", unit=str(others.unit), name="Plank")
    others.op("copy_notes", copy=wolf_hall["id"], notes="Behind the radiator")
    others.op("lend", copy=wolf_hall["id"], to="The plumber")
    others.op("reading", work=wolf_hall["work"], status="read", notes="Cromwell!")
    others.op("wish", title="Bring Up the Bodies", authors=["Hilary Mantel"])

    words = ("Wolf Hall", "Mantel", "Attic", "Plank", "radiator", "plumber", "Cromwell", "Bodies")
    theirs, ours = (json.dumps(h.see()) for h in (others, home))
    assert [w for w in words if w not in theirs] == []
    assert [w for w in words if w in ours] == []


def ask(phone: TestClient, known: str | None = None) -> Any:
    """Fetch the library, or hear that it is still the same as the one we ``know``."""
    response = phone.get("/api/snapshot", headers={"If-None-Match": known} if known else {})
    assert response.status_code in (200, 304)
    return response


def test_the_library_is_only_sent_again_when_something_changed_for_this_person(
    database_url, tmp_path, home, sessions
):
    others, beloved = Home(sessions), home.id("Beloved")
    with server(database_url, tmp_path) as client:
        phone = signed_in(client, home)
        first = ask(phone)
        known = first.headers["etag"]
        others.op("take_out", copy=others.id("Beloved"))
        unchanged = ask(phone, known)
        assert unchanged.status_code == 304 and not unchanged.content

        guest = home.guest()
        partner = signed_in(client, home, guest)
        home.op("take_out", by=guest, copy=beloved)
        news = ask(phone, known)
        assert news.status_code == 200
        assert "out" in {c["status"] for c in news.json()["copies"]}
        assert ask(phone, news.headers["etag"]).status_code == 304

        # Another person on the same phone: the library is the same, but what "I" read isn't.
        handed_over = ask(partner, news.headers["etag"])
        assert handed_over.status_code == 200
        assert (news.json()["me"], handed_over.json()["me"]) == (str(home.user), str(guest))


# ------------------------------------------------------------------------------ wishes


def wishes(home: Home) -> list[str]:
    return [w["title"] for w in home.see()["wishlist"]]


@pytest.mark.parametrize(
    ("title", "authors", "granted"),
    [
        ("Kindred", ["Octavia E. Butler"], True),
        ("KINDRED: a novel", ["Octavia Butler"], True),
        ("Kindred", [], True),
        ("Kindred", ["Alechia Dow"], False),  # another book with the same title
        ("Kindred Spirits", ["Octavia E. Butler"], False),
    ],
)
def test_a_wish_is_granted_when_the_book_comes_into_the_house(home, title, authors, granted):
    home.op("wish", title=title, authors=authors)
    assert wishes(home) == [title]
    added = home.op("add_book", book=by_hand("Kindred", "Octavia E. Butler"))
    assert wishes(home) == ([] if granted else [title])
    home.op("remove", copy=added["copy"])
    assert wishes(home) == [title]


def test_a_wish_is_granted_by_a_book_that_holds_it(home):
    home.op("wish", title="The Castle", authors=["Franz Kafka"])
    home.op("wish", title="Letters to Milena", authors=["Franz Kafka"])
    novels = by_hand("The Complete Novels", "Franz Kafka", contents=["The Castle", "Amerika"])
    home.op("add_book", book=novels)
    assert wishes(home) == ["Letters to Milena"]


# ------------------------------------------------------------------------------ series

CAIRO = "The Cairo Trilogy"
WALK, DESIRE, STREET = "Palace Walk", "Palace of Desire", "Sugar Street"
MAHFOUZ = "Naguib Mahfouz"


def link_series(home: Home, *ours: tuple[str, float | None], more: tuple[Any, ...] = ()) -> None:
    """Three novels and ``more`` as Wikidata lists them, with our own works linked to them."""
    known = [(WALK, 1), (DESIRE, 2), (STREET, 3), *more]
    with home.sessions.begin() as db:
        series = Series(
            name=CAIRO,
            origin=Origin.WIKIDATA,
            members=[{"title": t, "number": n, "position": n and str(n)} for t, n in known],
        )
        db.add(series)
        db.flush()
        for title, number in ours:
            private = (Work.title == title, Work.owner_library_id == home.library)
            work = db.scalars(select(Work).where(*private)).one()
            db.add(SeriesEntry(series_id=series.id, work_id=work.id, position_sort=number))


def volumes(home: Home) -> list[tuple[str, str]]:
    """Every volume of the series and what the app says about it."""

    def standing(volume: dict[str, Any]) -> str:
        if volume.get("work") or volume.get("inside"):
            return "here"
        return "extra" if volume.get("extra") else "missing"

    series = next((s for s in home.see()["series"] if s["name"] == CAIRO), {"volumes": []})
    return [(v["title"], standing(v)) for v in series["volumes"]]


def test_a_series_shows_which_volumes_are_missing(home):
    home.op("add_book", book=by_hand(WALK, MAHFOUZ))
    street = home.op("add_book", book=by_hand(STREET, MAHFOUZ))
    guide = ("A Guide to the Trilogy", None)  # companions aren't something to complete
    link_series(home, (WALK, 1), (STREET, None), more=(guide,))
    assert volumes(home) == [
        (WALK, "here"),
        (DESIRE, "missing"),
        (STREET, "here"),  # by its title; nobody told us its number
        ("A Guide to the Trilogy", "extra"),
    ]
    home.op("remove", copy=street["copy"])
    assert volumes(home)[2] == (STREET, "missing")


def test_a_series_leaves_with_its_last_volume(home):
    walk = home.op("add_book", book=by_hand(WALK, MAHFOUZ))
    link_series(home, (WALK, 1))
    assert volumes(home)
    home.op("remove", copy=walk["copy"])
    assert volumes(home) == []


def test_one_book_with_the_whole_series_leaves_nothing_missing(home):
    added = home.op("add_book", book=by_hand(CAIRO, MAHFOUZ))
    link_series(home, (CAIRO, 1))
    assert volumes(home) == [(WALK, "here"), (DESIRE, "here"), (STREET, "here")]
    (series,) = home.see()["series"]
    assert {v["inside"] for v in series["volumes"]} == {added["work"]}  # and in which book


def test_a_book_with_two_of_the_volumes_leaves_one_missing(home):
    two = by_hand("Palace Walk and Palace of Desire", MAHFOUZ, contents=[WALK, DESIRE])
    home.op("add_book", book=two)
    link_series(home, (WALK, 1), (DESIRE, 2))
    assert volumes(home) == [(WALK, "here"), (DESIRE, "here"), (STREET, "missing")]


def test_a_volume_we_only_wish_for_is_still_missing(home):
    home.op("add_book", book=by_hand(WALK, MAHFOUZ))
    home.op("wish", title=DESIRE, authors=[MAHFOUZ], book=by_hand(DESIRE, MAHFOUZ))
    link_series(home, (WALK, 1), (DESIRE, 2))
    assert wishes(home) == [DESIRE]
    assert volumes(home) == [(WALK, "here"), (DESIRE, "missing"), (STREET, "missing")]


# ------------------------------------------------------------------------ small things


def test_an_ornament_between_the_books_is_not_counted_as_one(home):
    with home.sessions.begin() as db:
        db.add(
            Placement(
                library_id=home.library,
                compartment_id=uuid.UUID(home.left),
                kind=ItemKind.NON_BOOK,
                label="Brass owl",
                box={"x0": 74, "y0": 640, "x1": 80, "y1": 680},  # after the first book
                orientation=Orientation.UPRIGHT,
                reading_order=0,
            )
        )
    owl = next(i for i in home.see()["items"] if i["kind"] == "prop")
    assert (owl["label"], owl["where"]["spot"]) == ("Brass owl", "")
    spots = [home.item(t)["where"]["spot"] for t in ("Middlemarch", "Beloved", "The Trial")]
    assert spots == ["far left", "2nd from the left", "far right"]


def test_topics_are_readable():
    """From Open Library's own list for Dune."""
    listed = [
        "Fiction, science fiction, general",
        "nyt:mass-market-monthly=2018-02-11",
        "New York Times bestseller",
        "Science fiction",
        "Science Fiction",
        "series:Dune",
        "Dune (Imaginary place)",
        "Life on other planets -- Fiction",
        "Protected DAISY",
        "award:hugo_award=1966",
        "Deserts.",
        "Large type books",
    ]
    assert tidy_subjects(listed) == [
        "Science fiction",
        "Dune (Imaginary place)",
        "Life on other planets",
        "Deserts",
    ]


def test_topics_are_in_english():
    listed = [
        "Conflicto entre generaciones",
        "Drama",
        "Roman américain",
        "Romance",
        "Life in France",
    ]
    assert tidy_subjects(listed) == ["Drama", "Romance", "Life in France"]


def test_what_the_catalogue_has_much_about_is_well_known(home):
    with home.sessions.begin() as db:
        db.get_one(Work, uuid.UUID(home.copy("Beloved")["work"])).subjects = [
            f"Topic {n}" for n in range(99)
        ]
    known = {w["title"]: w.get("known") for w in home.see()["works"]}
    assert known["Beloved"] == 40 and known["Middlemarch"] is None


def test_a_book_nobody_named_is_not_shown_as_raw_spine_text(home):
    ours = select(Placement).where(Placement.library_id == home.library).limit(2)
    with home.sessions.begin() as db:
        spine, tin = db.scalars(ours)
        spine.copy_id = tin.copy_id = None
        spine.label = "GRAHAM GREENE |  Heinemann"
        tin.kind, tin.label = ItemKind.NON_BOOK, "TEA | COFFEE"
    labels = {i["label"] for i in home.see()["items"] if "label" in i}
    assert labels == {"Graham Greene, Heinemann", "TEA | COFFEE"}


def test_what_else_is_on_the_spine_of_a_book_nobody_confirmed_comes_along(home):
    spine = Placement(id=uuid.uuid4(), detection_id=uuid.uuid4(), label="Jane Austen: Four Novels")
    bare = Placement(id=uuid.uuid4(), detection_id=uuid.uuid4(), label="Emma")
    reading = {"visible_text": "JANE AUSTEN | FOUR NOVELS\nPride and Prejudice | Emma"}
    seen = [
        SimpleNamespace(id=spine.detection_id, readings=[reading]),
        SimpleNamespace(id=bare.detection_id, readings=[{"visible_text": "EMMA"}]),
    ]
    db = SimpleNamespace(scalars=lambda _: seen)
    assert _lettering(db, [spine, bare]) == {spine.id: "Pride and Prejudice, Emma"}


def test_the_newest_book_can_be_told_from_one_of_the_same_day(home):
    for title in ("Kindred", "Fledgling"):
        home.op("add_book", book=by_hand(title, "Octavia E. Butler"))
    kindred, fledgling = (home.copy(t)["added"] for t in ("Kindred", "Fledgling"))
    assert "T" in kindred and kindred < fledgling


def test_a_series_nobody_has_a_list_of_is_never_called_complete(home):
    for title in (WALK, DESIRE):
        home.op("add_book", book=by_hand(title, MAHFOUZ))
    link_series(home, (WALK, 1), (DESIRE, 2))
    (series,) = home.see()["series"]
    assert "partial" not in series
    with home.sessions.begin() as db:
        db.get_one(Series, uuid.UUID(series["id"])).members = []
    (series,) = home.see()["series"]
    assert series["partial"] and [v["title"] for v in series["volumes"]] == [WALK, DESIRE]
