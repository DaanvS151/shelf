"""Background work: reading photos, applying scans, filling in book details.

Jobs live in Postgres (Procrastinate), so nothing is lost when the server restarts halfway
through a scan and there is no extra service to run: the API process works through them itself.
"""

from __future__ import annotations

import asyncio
import contextlib
import logging
import uuid
from datetime import UTC, datetime, timedelta
from typing import TYPE_CHECKING

import procrastinate
from procrastinate.exceptions import AlreadyEnqueued
from sqlalchemy import func, select

from shelf.ai.models import LocalModelUnavailable
from shelf.db.models import Capture, Library, ScanSession, ScanStatus

if TYPE_CHECKING:
    from shelf.wiring import Services

logger = logging.getLogger(__name__)

PHOTO_TRIES = 3
MODEL_AWAY = {"seconds": 30}  # how long a photo waits before it asks again
SETTLE_TRIES = 3
IDLE_SCAN = timedelta(minutes=30)
STALLED_SECONDS = 180
KEEP_FINISHED_HOURS = 14 * 24  # long enough to see what went wrong last week


class _PhotoTries(procrastinate.RetryStrategy):
    """A few tries. A model that is switched off doesn't count as one: the photo waits for it."""

    def get_retry_decision(
        self, *, exception: BaseException, job: procrastinate.jobs.Job
    ) -> procrastinate.RetryDecision | None:
        if isinstance(exception, LocalModelUnavailable):
            return procrastinate.RetryDecision(retry_in=MODEL_AWAY)
        return super().get_retry_decision(exception=exception, job=job)


def queue_connector(database_url: str) -> procrastinate.PsycopgConnector:
    return procrastinate.PsycopgConnector(
        conninfo=database_url.replace("postgresql+psycopg://", "postgresql://"),
        kwargs={"options": "-c search_path=queue"},
        min_size=1,
        max_size=6,
    )


class Jobs:
    """The queue and everything that can be put on it."""

    def __init__(
        self, services: Services, connector: procrastinate.BaseConnector | None = None
    ) -> None:
        self.services = services
        self.app = procrastinate.App(
            connector=connector or queue_connector(services.settings.database_url)
        )
        self._register()

    # ------------------------------------------------------------- putting work on it

    async def photo_added(self, capture_id: uuid.UUID) -> None:
        await self.app.configure_task("read_photo").defer_async(capture_id=str(capture_id))

    async def finish_scan(self, scan_id: uuid.UUID) -> None:
        """No more photos are coming: apply the scan as soon as all are read."""
        if await asyncio.to_thread(self.services.scans.request_finish, scan_id):
            await self._settle(scan_id)

    async def enrich(self, library_id: uuid.UUID) -> None:
        await self._once("enrich", f"enrich:{library_id}", library_id=str(library_id))

    async def _settle(self, scan_id: uuid.UUID) -> None:
        with self.services.sessions() as db:
            library_id = db.get_one(ScanSession, scan_id).library_id
        await self._once(
            "settle", f"settle:{scan_id}", lock=f"library:{library_id}", scan_id=str(scan_id)
        )

    async def _once(self, task: str, key: str, *, lock: str | None = None, **args: str) -> None:
        """Queue a task unless the same one is already waiting."""
        with contextlib.suppress(AlreadyEnqueued):
            await self.app.configure_task(task, queueing_lock=key, lock=lock).defer_async(**args)

    # -------------------------------------------------------------------- the tasks

    def _register(self) -> None:
        app, services = self.app, self.services

        @app.task(
            name="read_photo",
            queue="scan",
            pass_context=True,
            retry=_PhotoTries(max_attempts=PHOTO_TRIES, exponential_wait=3),
        )
        async def read_photo(context: procrastinate.JobContext, capture_id: str) -> None:
            key = uuid.UUID(capture_id)
            last_try = (context.job.attempts or 0) + 1 >= PHOTO_TRIES
            try:
                await services.scans.process_photo(key, last_try=last_try)
            except LocalModelUnavailable:
                raise  # not the photo's fault
            except Exception:
                if not last_try:
                    raise
                logger.warning("giving up on photo %s", capture_id)
            with services.sessions() as db:
                scan_id = db.get_one(Capture, key).scan_session_id
            if scan_id and await asyncio.to_thread(services.scans.ready_to_settle, scan_id):
                await self._settle(scan_id)

        @app.task(
            name="settle",
            queue="scan",
            pass_context=True,
            retry=procrastinate.RetryStrategy(max_attempts=SETTLE_TRIES, exponential_wait=3),
        )
        async def settle(context: procrastinate.JobContext, scan_id: str) -> None:
            try:
                await asyncio.to_thread(services.scans.settle, uuid.UUID(scan_id))
            except Exception as exc:
                if (context.job.attempts or 0) + 1 < SETTLE_TRIES:
                    raise
                logger.exception("giving up on scan %s", scan_id)
                await asyncio.to_thread(services.scans.give_up, uuid.UUID(scan_id), repr(exc))
                return
            with services.sessions() as db:
                library_id = db.get_one(ScanSession, uuid.UUID(scan_id)).library_id
            await self.enrich(library_id)

        @app.task(
            name="enrich",
            queue="details",
            retry=procrastinate.RetryStrategy(max_attempts=4, exponential_wait=30),
        )
        async def enrich(library_id: str) -> None:
            await services.enricher.run(uuid.UUID(library_id))

        @app.periodic(cron="*/10 * * * *")
        @app.task(name="tidy", queue="scan", queueing_lock="tidy")
        async def tidy(timestamp: int) -> None:
            """Finish scans somebody walked away from, and revive jobs of a dead worker."""
            for job in await app.job_manager.get_stalled_jobs(
                seconds_since_heartbeat=STALLED_SECONDS
            ):
                await app.job_manager.retry_job(job)
            for scan_id in await asyncio.to_thread(self._idle_scans):
                await self.finish_scan(scan_id)

        @app.periodic(cron="23 2 * * *")
        @app.task(name="nightly", queue="details", queueing_lock="nightly")
        async def nightly(timestamp: int) -> None:
            """Look again for details that weren't to be had, and for new parts of series.
            Old jobs go; there would be some hundred more of them every day."""
            await app.job_manager.delete_old_jobs(
                KEEP_FINISHED_HOURS,
                include_failed=True,
                include_cancelled=True,
                include_aborted=True,
            )
            with services.sessions() as db:
                libraries = db.scalars(select(Library.id)).all()
            for library_id in libraries:
                await self.enrich(library_id)

    def _idle_scans(self) -> list[uuid.UUID]:
        before = datetime.now(UTC) - IDLE_SCAN
        with self.services.sessions() as db:
            return list(
                db.scalars(
                    select(ScanSession.id)
                    .join(Capture, Capture.scan_session_id == ScanSession.id)
                    .where(ScanSession.status.in_([ScanStatus.OPEN, ScanStatus.PROCESSING]))
                    .group_by(ScanSession.id)
                    .having(func.max(Capture.created_at) < before)
                )
            )
