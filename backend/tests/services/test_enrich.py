"""Filling in synopses, covers and series, with a stand-in for the book sites."""

from dataclasses import replace
from datetime import UTC, datetime

import httpx
import pytest
from sqlalchemy import select, text

from shelf.db.models import Library, Origin, Series, SeriesEntry, Work
from shelf.domain.types import BookCandidate
from shelf.metadata.base import create_http_client
from shelf.services.catalog import save_copy
from shelf.services.enrich import Enricher, merge_members, renewed
from shelf.services.snapshot import build_snapshot
from shelf.storage import Storage
from tests.fake_web import AUTHORS, FakeWeb, _cover
from tests.virtual_shelf import build_house

pytestmark = pytest.mark.db


@pytest.fixture(autouse=True)
def nothing_known_yet(sessions):
    """Libraries share what the catalogues say, so other tests may have looked these books up."""
    with sessions.begin() as db:
        db.execute(text("TRUNCATE work CASCADE"))


async def test_books_wait_for_their_series_when_wikidata_is_down(sessions, tmp_path):
    web = FakeWeb()
    web.wikidata_down = True
    with sessions.begin() as db:
        library_id = build_house(db).library
        book = BookCandidate(
            source="openlibrary", title="Dune", authors=["Frank Herbert"], work_id="OL893415W"
        )
        work_id = save_copy(db, library_id, book).work_id
    async with create_http_client(transport=web.transport()) as client:
        enricher = Enricher(sessions, Storage(tmp_path), client)
        await enricher.run(library_id)
        with sessions() as db:
            assert db.get_one(Work, work_id).enriched_at is None

        web.wikidata_down = False
        await enricher.run(library_id)
        with sessions() as db:
            assert db.get_one(Work, work_id).enriched_at is not None
            entry = db.scalars(select(SeriesEntry).where(SeriesEntry.work_id == work_id)).one()
            series = db.get_one(Series, entry.series_id)
            assert [m["title"] for m in series.members] == [
                "Dune",
                "Dune Messiah",
                "Children of Dune",
            ]

        before = len(web.requests)
        await enricher.run(library_id)
        assert len(web.requests) == before  # nothing left to ask


def own(db, library_id, title, author, **more):
    book = BookCandidate(source="manual", title=title, authors=[author], **more)
    return save_copy(db, library_id, book).work_id


async def test_a_book_that_was_typed_in_gets_its_details_too(sessions, tmp_path):
    with sessions.begin() as db:
        library_id = build_house(db).library
        emma = own(db, library_id, "Emma", "Austen")
        nobody = own(db, library_id, "Emma", "Somebody Else")
    async with create_http_client(transport=FakeWeb().transport()) as client:
        await Enricher(sessions, Storage(tmp_path), client).run(library_id)
    with sessions() as db:
        work = db.get_one(Work, emma)
        assert work.source_ids["openlibrary"].startswith("/works/")
        assert work.description == "What Emma is about, in one line." and work.cover_image
        assert db.get_one(Work, nobody).description is None  # not that Emma


async def test_a_synopsis_comes_without_what_sells_it(sessions, tmp_path, monkeypatch):
    raw = "The #1 New York Times bestseller. Emma finds husbands for everybody but herself."
    with sessions.begin() as db:
        library_id = build_house(db).library
        emma = own(db, library_id, "Emma", "Austen")
    async with create_http_client(transport=FakeWeb().transport()) as client:
        enricher = Enricher(sessions, Storage(tmp_path), client)
        ask = enricher.openlibrary.work_record

        async def advertised(key):
            return replace(await ask(key), description=raw)

        monkeypatch.setattr(enricher.openlibrary, "work_record", advertised)
        await enricher.run(library_id)
    with sessions() as db:
        work = db.get_one(Work, emma)
        assert work.description == "Emma finds husbands for everybody but herself."
        assert work.description_source == "openlibrary-shortened"


async def test_an_advertisement_is_left_out(sessions, tmp_path, monkeypatch):
    shop = "The complete e-book of Emma, only $0.99."
    with sessions.begin() as db:
        library_id = build_house(db).library
        emma = own(db, library_id, "Emma", "Austen")
    async with create_http_client(transport=FakeWeb().transport()) as client:
        enricher = Enricher(sessions, Storage(tmp_path), client)
        ask = enricher.openlibrary.work_record

        async def advertised(key):
            return replace(await ask(key), description=shop)

        async def note(book):
            return "Emma finds husbands for other people."

        monkeypatch.setattr(enricher.openlibrary, "work_record", advertised)
        monkeypatch.setattr(enricher, "_note", note)
        await enricher.run(library_id)
    with sessions() as db:
        work = db.get_one(Work, emma)
        assert (work.description, work.description_source) == (await note(None), "model")


async def test_one_odd_record_does_not_keep_the_others_from_their_details(
    sessions, tmp_path, monkeypatch
):
    with sessions.begin() as db:
        library_id = build_house(db).library
        odd, fine = (own(db, library_id, t, AUTHORS[t]) for t in ("Lolita", "Saturday"))

    def done():
        with sessions() as db:
            return [db.get_one(Work, i).enriched_at is not None for i in (odd, fine)]

    async with create_http_client(transport=FakeWeb().transport()) as client:
        enricher = Enricher(sessions, Storage(tmp_path), client)
        look = enricher._open_library

        async def trip(book):
            if book.title == "Lolita":
                raise RuntimeError("something nobody thought of")
            return await look(book)

        monkeypatch.setattr(enricher, "_open_library", trip)
        await enricher.run(library_id)
        assert done() == [False, True]
        monkeypatch.undo()
        await enricher.run(library_id)  # the next night
        assert done() == [True, True]


async def test_a_torn_cover_makes_way_for_the_next_one(sessions, tmp_path):
    class Torn(FakeWeb):
        def _answer(self, request):
            if request.url.path.endswith("-L.jpg"):
                return httpx.Response(200, content=_cover()[:2500])  # the line went dead
            return super()._answer(request)

    with sessions.begin() as db:
        library_id = build_house(db).library
        work_id = own(db, library_id, "Fiela se Kind", "Dalene Matthee")
    async with create_http_client(transport=Torn().transport()) as client:
        await Enricher(sessions, Storage(tmp_path), client).run(library_id)
    with sessions() as db:
        assert db.get_one(Work, work_id).cover_image


async def test_a_book_of_ours_that_is_on_the_list_is_not_missing(sessions, tmp_path):
    """Its own record didn't say that it belongs to the series; the list of volumes does."""

    class Quiet(FakeWeb):
        @staticmethod
        def _wikidata(sparql):
            found = FakeWeb._wikidata(sparql)
            if '"Dune Messiah"' in sparql:
                rows = found["results"]["bindings"]
                rows[:] = [r for r in rows if r["label"]["value"] != "Dune Messiah"]
            return found

    with sessions.begin() as db:
        house = build_house(db)
        own(db, house.library, "Dune", "Frank Herbert")
        messiah = own(db, house.library, "Dune Messiah", "Frank Herbert")
        own(db, house.library, "Children of Dune", "Somebody Else")
    async with create_http_client(transport=Quiet().transport()) as client:
        await Enricher(sessions, Storage(tmp_path), client).run(house.library)
    with sessions() as db:
        (series,) = build_snapshot(db, house.library, house.user)["series"]
    assert [v.get("work") is not None for v in series["volumes"]] == [True, True, False]
    assert series["volumes"][1]["work"] == str(messiah)


async def test_a_cover_is_only_fetched_from_the_site_that_has_them(sessions, tmp_path):
    """The address comes along with a book from the app, and this server stands inside the house."""
    web = FakeWeb()
    with sessions.begin() as db:
        library_id = build_house(db).library
        own(db, library_id, "Emma", "Austen", cover_url="http://192.168.1.1/restart-M.jpg")
    async with create_http_client(transport=web.transport()) as client:
        await Enricher(sessions, Storage(tmp_path), client).run(library_id)
    assert web.requests
    assert "192.168.1.1" not in {request.url.host for request in web.requests}


def volume(number: float | None, title: str, year: int | None, source: str | None = "Q1"):
    ids = {"wikidata": source} if source else {}
    return {"title": title, "number": number, "position": None, "year": year, "ids": ids}


OLD = [volume(1, "Dune", 1965), volume(2, "Dune Messiah", 1969)]


@pytest.mark.parametrize(
    ("ours", "fetched", "after"),
    [
        # Nothing yet, or another source that has more of it.
        ([], None, ["Dune", "Dune Messiah", "Dune Encyclopedia", "Heretics"]),
        (OLD, None, ["Dune", "Dune Messiah", "Dune Encyclopedia", "Heretics"]),
        # Somebody left out the encyclopedia. It doesn't come back with what is really new.
        (OLD, 2026, ["Dune", "Dune Messiah", "Heretics"]),
        # Written by hand from beginning to end.
        ([volume(1, "Duin", 1965, None)], None, ["Duin", "Heretics"]),
    ],
)
def test_a_list_that_was_put_right_stays_so(ours, fetched, after):
    at = datetime(fetched, 3, 1, tzinfo=UTC) if fetched else None
    new = volume(3, "Heretics", datetime.now(UTC).year + 1)
    theirs = [volume(1, "Dune", 1899), OLD[1], volume(2.5, "Dune Encyclopedia", 1984), new]
    list_now = renewed(Series(name="Dune", members=ours, members_fetched_at=at), theirs)
    assert [m["title"] for m in list_now] == after
    assert not ours or list_now[0]["year"] == 1965


def test_a_list_keeps_up_with_the_site_and_what_was_left_out_stays_out(sessions):
    this_year = datetime.now(UTC).year
    full = [
        volume(1, "Quill One", 2001),
        volume(2, "Quill Two", 2003),
        volume(3, "Quill Three", 2005),
        volume(4, "Quill Four", None),
        volume(5, "Quill Five", this_year),
    ]
    enricher = Enricher.__new__(Enricher)
    enricher.sessions = sessions
    with sessions.begin() as db:
        library = Library(name="Quills")
        series = Series(name="Quill Saga", origin=Origin.WIKIDATA, source_ids={"wikidata": "Q9"})
        db.add_all([library, series])
        db.flush()
        library_id, series_id = library.id, series.id

    def after(fetched) -> list[str]:
        enricher._save_members(library_id, series_id, fetched)
        with sessions() as db:
            return [m["title"] for m in db.get_one(Series, series_id).members]

    assert after([]) == []  # the site had no list yet
    assert after(full[:2]) == ["Quill One", "Quill Two"]
    assert after(full[:3]) == ["Quill One", "Quill Two", "Quill Three"]  # it was listed late
    with sessions.begin() as db:  # somebody takes out one that doesn't belong
        ours = db.get_one(Series, series_id)
        ours.members = [m for m in ours.members if m["title"] != "Quill Two"]
    assert after(full[2:]) == ["Quill One", "Quill Three", "Quill Four", "Quill Five"]
    assert after(full) == ["Quill One", "Quill Three", "Quill Four", "Quill Five"]


def test_volumes_that_begin_with_the_name_of_the_series_are_not_one():
    def listed(*volumes):
        return [
            BookCandidate(source="openlibrary", work_id=title, title=title, publish_year=year)
            for title, year in volumes
        ]

    first = ("Mistborn: The Final Empire", 2006)
    second, late = ("Mistborn: The Well of Ascension", 2007), ("Mistborn: The Lost Metal", 2022)
    ours = merge_members([("openlibrary", listed(first, second))])
    assert [m["title"] for m in ours] == [first[0], second[0]]
    series = Series(
        name="Mistborn",
        members=ours,
        members_fetched_at=datetime.now(UTC),
        source_ids={"listed": [first[0], second[0]]},
    )
    now = renewed(series, merge_members([("openlibrary", listed(first, second, late))]))
    assert [m["title"] for m in now] == [first[0], second[0], late[0]]
