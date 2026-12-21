"""Filling in synopses, covers and series, with a stand-in for the book sites."""

import pytest
from sqlalchemy import select

from shelf.db.models import Series, SeriesEntry, Work
from shelf.domain.types import BookCandidate
from shelf.metadata.base import create_http_client
from shelf.services.catalog import save_copy
from shelf.services.enrich import Enricher
from shelf.storage import Storage
from tests.fake_web import FakeWeb
from tests.virtual_shelf import build_house

pytestmark = pytest.mark.db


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
