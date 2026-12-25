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
from typing import TYPE_CHECKING, Any

import procrastinate
from procrastinate.exceptions import AlreadyEnqueued
from sqlalchemy import func, select

from shelf.ai.models import LocalModelUnavailable
from shelf.db.models import Capture, CaptureStatus, Library, ScanSession, ScanStatus
from shelf.services import phone_log
from shelf.services.sharp_spines import sharpen_spines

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
    """A photo waits for a model that is switched off, and goes on after a restart, for as long as
    it takes. Photos that go wrong are counted by ``read_photo`` itself."""

    def get_retry_decision(
        self, *, exception: BaseException, job: procrastinate.jobs.Job
    ) -> procrastinate.RetryDecision | None:
        if isinstance(exception, LocalModelUnavailable | asyncio.CancelledError):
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
        self._resumed = False
        self._register()

    # ------------------------------------------------------------- putting work on it

    async def photo_added(self, capture_id: uuid.UUID) -> None:
        await self._once("read_photo", f"photo:{capture_id}", capture_id=str(capture_id))

    async def finish_scan(self, scan_id: uuid.UUID) -> None:
        """No more photos are coming: apply the scan as soon as all are read."""
        if await asyncio.to_thread(self.services.scans.request_finish, scan_id):
            await self._settle(scan_id)

    async def stop_scan(self, scan_id: uuid.UUID, user_id: uuid.UUID | None, keep: bool) -> None:
        """Nobody waits for the rest of it."""
        if await self.services.scans.stop(scan_id, keep=keep, user_id=user_id):
            await self._settle(scan_id)

    async def enrich(self, library_id: uuid.UUID) -> None:
        await self._once("enrich", f"enrich:{library_id}", library_id=str(library_id))

    async def sharpen(self, library_id: uuid.UUID) -> None:
        if self.services.settings.sharpen:
            key = f"sharpen:{library_id}"  # also the lock: two at once would do the same spines
            await self._once("sharpen", key, lock=key, library_id=str(library_id))

    async def investigate(self, library_id: uuid.UUID, shelf_id: uuid.UUID | None = None) -> bool:
        """Look again at the spines without a name. False when no model was chosen for that."""
        detective = self.services.detective
        if not detective.on_duty:
            return False
        again = shelf_id is not None  # somebody asked for it
        shelves = [shelf_id] if shelf_id else await asyncio.to_thread(detective.shelves, library_id)
        for shelf in shelves:
            await self._once(
                "investigate",
                f"investigate:{shelf}",
                library_id=str(library_id),
                shelf_id=str(shelf),
                again=again,
            )
        return True

    async def _settle(self, scan_id: uuid.UUID) -> None:
        with self.services.sessions() as db:
            library_id = db.get_one(ScanSession, scan_id).library_id
        await self._once(
            "settle", f"settle:{scan_id}", lock=f"library:{library_id}", scan_id=str(scan_id)
        )

    async def _once(self, task: str, key: str, *, lock: str | None = None, **args: Any) -> None:
        """Queue a task unless the same one is already waiting."""
        with contextlib.suppress(AlreadyEnqueued):
            await self.app.configure_task(task, queueing_lock=key, lock=lock).defer_async(**args)

    # -------------------------------------------------------------------- the tasks

    def _register(self) -> None:
        app, services = self.app, self.services

        @app.task(
            name="read_photo",
            queue="scan",
            retry=_PhotoTries(max_attempts=PHOTO_TRIES, exponential_wait=3),
        )
        async def read_photo(capture_id: str, failed: int = 0) -> None:
            key = uuid.UUID(capture_id)
            last_try = failed + 1 >= PHOTO_TRIES
            try:
                await services.scans.process_photo(key, last_try=last_try)
            except LocalModelUnavailable:
                raise  # not the photo's fault
            except Exception:
                if not last_try:
                    # A new job: the queue's own count includes the times it waited for the model.
                    again = app.configure_task(
                        "read_photo", schedule_in={"seconds": 3 ** (failed + 1)}
                    )
                    await again.defer_async(capture_id=capture_id, failed=failed + 1)
                    return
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
            await self.investigate(library_id)
            await self.enrich(library_id)
            await self.sharpen(library_id)

        @app.task(
            name="investigate",
            queue="details",
            retry=procrastinate.RetryStrategy(max_attempts=3, exponential_wait=60),
        )
        async def investigate(library_id: str, shelf_id: str, again: bool = False) -> None:
            """One shelf at a time: each takes minutes, and photos of a new scan go first."""
            key = uuid.UUID(library_id)
            done = await services.detective.look_into(key, uuid.UUID(shelf_id), again=again)
            logger.info("second look at shelf %s: %s", shelf_id, done)
            if any(done.values()):
                await self.enrich(key)
                await self.sharpen(key)

        @app.task(name="sharpen", queue="details")
        async def sharpen(library_id: str) -> None:
            """A few at a time, because it takes seconds each and other work waits for it."""
            key = uuid.UUID(library_id)
            if await asyncio.to_thread(sharpen_spines, services.sessions, services.storage, key):
                await self.sharpen(key)

        @app.task(
            name="enrich",
            queue="details",
            retry=procrastinate.RetryStrategy(max_attempts=4, exponential_wait=30),
        )
        async def enrich(library_id: str) -> None:
            await services.enricher.run(uuid.UUID(library_id))

        @app.task(
            name="slips",
            queue="details",
            retry=procrastinate.RetryStrategy(max_attempts=3, exponential_wait=60),
        )
        async def slips(library_id: str) -> None:
            await services.slips.write(uuid.UUID(library_id))

        @app.task(
            name="popups",
            queue="details",
            retry=procrastinate.RetryStrategy(max_attempts=3, exponential_wait=60),
        )
        async def popups(library_id: str) -> None:
            await services.popups.write(uuid.UUID(library_id))

        @app.periodic(cron="*/10 * * * *")
        @app.task(name="tidy", queue="scan", queueing_lock="tidy")
        async def tidy(timestamp: int) -> None:
            """Finish scans somebody walked away from, and jobs of a server that went down."""
            for job in await app.job_manager.get_stalled_jobs(
                seconds_since_heartbeat=STALLED_SECONDS
            ):
                await app.job_manager.retry_job(job)
            for capture_id in await self._forgotten_photos():
                await self.photo_added(capture_id)
            for scan_id in await asyncio.to_thread(self._idle_scans):
                await self.finish_scan(scan_id)
            if not self._resumed:
                # The first time after a start: it was stopped halfway, or a backup was put back.
                for library_id in await asyncio.to_thread(self._libraries):
                    await self.sharpen(library_id)
                self._resumed = True

        @app.periodic(cron="23 2 * * *")
        @app.task(name="nightly", queue="details", queueing_lock="nightly")
        async def nightly(timestamp: int) -> None:
            """Look again for details that weren't to be had, and for new parts of series, and let
            the librarians leave a few slips in books and a few books be made into pop-ups.
            Old jobs go; there would be some hundred more of them every day."""
            await app.job_manager.delete_old_jobs(
                KEEP_FINISHED_HOURS,
                include_failed=True,
                include_cancelled=True,
                include_aborted=True,
            )
            await asyncio.to_thread(self._tidy_phone_log)
            for library_id in await asyncio.to_thread(self._libraries):
                await self.enrich(library_id)
                await self.sharpen(library_id)
                if services.slips.on_duty:
                    await self._once("slips", f"slips:{library_id}", library_id=str(library_id))
                if services.popups.on_duty:
                    await self._once("popups", f"popups:{library_id}", library_id=str(library_id))

    def _tidy_phone_log(self) -> None:
        with self.services.sessions.begin() as db:
            phone_log.tidy(db)

    def _libraries(self) -> list[uuid.UUID]:
        with self.services.sessions() as db:
            return list(db.scalars(select(Library.id)))

    async def _forgotten_photos(self) -> list[uuid.UUID]:
        """Photos that wait to be read while no job is going to: the server went down in between."""
        waiting = await asyncio.to_thread(self._waiting_photos)
        jobs = [
            job
            for status in ("todo", "doing")
            for job in await self.app.job_manager.list_jobs_async(task="read_photo", status=status)
        ]
        planned = {job.task_kwargs["capture_id"] for job in jobs}
        return [key for key in waiting if str(key) not in planned]

    def _waiting_photos(self) -> list[uuid.UUID]:
        before = datetime.now(UTC) - timedelta(seconds=STALLED_SECONDS)  # its job may be on its way
        with self.services.sessions() as db:
            return list(
                db.scalars(
                    select(Capture.id)
                    .join(ScanSession, ScanSession.id == Capture.scan_session_id)
                    .where(
                        Capture.status.in_([CaptureStatus.QUEUED, CaptureStatus.READING]),
                        Capture.created_at < before,
                        ScanSession.status.in_([ScanStatus.OPEN, ScanStatus.PROCESSING]),
                    )
                )
            )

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
