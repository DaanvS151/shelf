"""Puts the application together: one place that knows which parts exist and how they connect."""

from __future__ import annotations

from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from dataclasses import dataclass
from pathlib import Path

import httpx
import procrastinate
from sqlalchemy import Engine
from sqlalchemy.orm import Session, sessionmaker

from shelf.ai.models import ModelRouter, ModelsConfig
from shelf.ai.web import Web
from shelf.config import Settings, get_settings
from shelf.db.session import make_engine, session_factory
from shelf.jobs import Jobs
from shelf.metadata import (
    GoogleFeedSource,
    MetadataResolver,
    OpenLibrarySource,
    RetryPolicy,
    create_http_client,
)
from shelf.metadata.store import PostgresCache
from shelf.services.detective import DetectiveService
from shelf.services.enrich import Enricher
from shelf.services.lens import LensService
from shelf.services.popups import PopupWriter
from shelf.services.reviews import ReviewService
from shelf.services.scans import ScanService
from shelf.services.slips import SlipWriter
from shelf.storage import Storage


@dataclass
class Services:
    settings: Settings
    engine: Engine
    sessions: sessionmaker[Session]
    storage: Storage
    http: httpx.AsyncClient
    router: ModelRouter
    resolver: MetadataResolver  # for somebody who waits for the answer
    scans: ScanService
    detective: DetectiveService
    reviews: ReviewService
    enricher: Enricher
    lens: LensService
    slips: SlipWriter
    popups: PopupWriter
    jobs: Jobs
    web: Web | None = None  # to look something up, for a librarian who doesn't know a book
    working: bool = False  # whether this process is reading photos right now


@asynccontextmanager
async def running_services(
    settings: Settings | None = None,
    *,
    router: ModelRouter | None = None,
    connector: procrastinate.BaseConnector | None = None,
    transport: httpx.AsyncBaseTransport | None = None,
) -> AsyncIterator[Services]:
    """Everything the API, the worker and the command line need, opened and closed together."""
    settings = settings or get_settings()
    engine = make_engine(settings.database_url)
    sessions = session_factory(engine)
    storage = Storage(settings.storage_dir)
    http = create_http_client(transport=transport, contact=settings.contact)
    router = router or ModelRouter(
        ModelsConfig.load(Path(settings.models_config)), replay_dir=settings.model_cache_dir
    )
    web = Web.of(getattr(getattr(router, "config", None), "web_search", None), http)
    cache = PostgresCache(sessions)

    def look_up(attempts: int, *, urgent: bool) -> MetadataResolver:
        source = OpenLibrarySource(
            http,
            cache=cache,
            max_concurrency=6,
            retry=RetryPolicy(attempts=attempts),
            fetch_descriptions=False,
            urgent=urgent,
        )
        # Spines of a scan may stand in our own queue for minutes. That is no reason to give up.
        patience = 45 if urgent else 900
        # For somebody who waits, with a barcode or a title that Open Library doesn't have.
        retry = RetryPolicy(attempts=2, backoff_max=2)
        more = [GoogleFeedSource(http, cache=cache, retry=retry, urgent=True)] if urgent else []
        return MetadataResolver(
            [source], last=more, source_timeout=patience, describe_top=0, fill_in_search=False
        )

    in_the_background, at_once = look_up(5, urgent=False), look_up(3, urgent=True)
    services = Services(
        settings=settings,
        engine=engine,
        sessions=sessions,
        storage=storage,
        http=http,
        router=router,
        resolver=at_once,
        scans=ScanService(sessions, storage, router, in_the_background),
        detective=DetectiveService(sessions, storage, router, in_the_background),
        reviews=ReviewService(sessions, router, at_once),
        enricher=Enricher(sessions, storage, http, router=router, cache=cache),
        lens=LensService(router, at_once, http, cache, web),
        slips=SlipWriter(sessions, router),
        popups=PopupWriter(sessions, router, web),
        jobs=None,  # type: ignore[arg-type]  # needs the services themselves
        web=web,
    )
    services.jobs = Jobs(services, connector)
    try:
        async with services.jobs.app.open_async():
            yield services
    finally:
        await http.aclose()
        engine.dispose()
