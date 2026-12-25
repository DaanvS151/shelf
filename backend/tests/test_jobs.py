"""Work in the background: every photo gets its chances, every scan is finished, and only once."""

from __future__ import annotations

import asyncio
import uuid
from datetime import timedelta
from types import SimpleNamespace
from typing import Any

import pytest
from procrastinate.testing import InMemoryConnector
from pydantic_ai import ModelHTTPError
from sqlalchemy import select

from shelf.ai.models import LocalModelUnavailable, Role
from shelf.config import Settings
from shelf.db.models import Capture, ScanSession
from shelf.services.scans import ScanError, open_photo
from shelf.wiring import Services, running_services
from tests.fake_web import FakeWeb
from tests.services.test_ops import BOOKS, Home
from tests.virtual_shelf import SHELVES, FakeRouter, VirtualShelf

pytestmark = pytest.mark.db


class Reader(FakeRouter):
    """Reads the left shelf, once it is back from being away."""

    def __init__(self) -> None:
        super().__init__()
        self.shelf, self.regions = VirtualShelf(BOOKS[:3]), [SHELVES["A-1-1"]]
        self.away = self.broken = self.stopped = 0
        self.slow: asyncio.Event | None = None  # set when it began on a photo it never finishes

    async def model_for(self, role: Role, pace: Any = None) -> Any:
        if role == Role.SPINE_READER and self.away:
            self.away -= 1
            raise LocalModelUnavailable("the local model is not answering")
        if role == Role.SPINE_READER and self.stopped:
            self.stopped -= 1
            raise asyncio.CancelledError  # what a server that stops does to its jobs
        if role == Role.SPINE_READER and self.broken:
            self.broken -= 1
            raise ModelHTTPError(400, "home-model", "the picture makes no sense to me")
        if role == Role.SPINE_READER and self.slow and self.calls:
            self.slow.set()
            await asyncio.sleep(3600)
        return await super().model_for(role, pace)


class Details:
    """Stands in for looking up book details."""

    def __init__(self) -> None:
        self.away, self.asked = 0, []

    async def run(self, library_id: uuid.UUID) -> None:
        if self.away:
            self.away -= 1
            raise ConnectionError("the book database is not answering")
        self.asked.append(library_id)


def fail(scan: uuid.UUID) -> None:
    raise ConnectionError("the database is restarting")


class Work:
    """A server with its queue in memory, and a home with books on the left shelf."""

    def __init__(self, home: Home, services: Services, queue: InMemoryConnector) -> None:
        self.home, self.services, self.queue = home, services, queue
        self.reader, self.details = Reader(), Details()
        services.scans.router, services.enricher = self.reader, self.details
        services.jobs.app.periodic_registry.periodic_tasks.clear()  # the clock doesn't interfere

    def waiting(self, task: str) -> list[dict[str, Any]]:
        jobs = self.queue.jobs.values()
        return [j for j in jobs if j["task_name"] == task and j["status"] in ("todo", "doing")]

    async def run(self) -> None:
        """Everything that waits is done; what should be tried again later is tried at once."""
        for _ in range(10):
            await self.services.jobs.app.run_worker_async(wait=False, install_signal_handlers=False)
            later = [j for j in self.queue.jobs.values() if j["status"] == "todo"]
            for job in later:
                job["scheduled_at"] = None
            if not later:
                return
        raise AssertionError(f"never done with {later}")

    async def tick(self, task: str) -> None:
        """What the clock does every ten minutes, or at night."""
        await self.services.jobs.app.configure_task(task).defer_async(timestamp=0)
        await self.run()

    async def scan(self, *ages: int) -> uuid.UUID:
        """A scan with a photo of the left shelf for each of these numbers of minutes ago."""
        scan = self.services.scans.start(self.home.library, self.home.user)
        photo, left = self.reader.shelf.photo(SHELVES["A-1-1"]), uuid.UUID(self.home.left)
        for n, minutes in enumerate(ages):
            another = open_photo(photo)
            another[:16, :16] = 40 * n  # the same photo twice counts once
            capture = self.services.scans.add_photo(scan, another, compartment_id=left)
            with self.home.sessions.begin() as db:
                db.get_one(Capture, capture).created_at -= timedelta(minutes=minutes)
            await self.services.jobs.photo_added(capture)
        return scan

    def seen(self, scan: uuid.UUID) -> tuple[str, dict[str, Any]]:
        """How far a scan is, and what it found."""
        with self.home.sessions() as db:
            session = db.get_one(ScanSession, scan)
            return session.status.value, session.change_report or {}


@pytest.fixture
async def work(database_url, sessions, tmp_path):
    settings = Settings(database_url=database_url, storage_dir=str(tmp_path), run_jobs=False)
    queue = InMemoryConnector()
    parts = {"router": FakeRouter(), "connector": queue, "transport": FakeWeb().transport()}
    async with running_services(settings, **parts) as services:
        yield Work(Home(sessions, BOOKS[:3]), services, queue)


# ------------------------------------------------------------------------------ photos


async def test_a_photo_is_tried_again_when_the_model_was_away(work):
    scan = await work.scan(0)
    work.reader.away = 2
    await work.services.jobs.finish_scan(scan)
    await work.run()
    status, report = work.seen(scan)
    assert status == "done" and report["failed_photos"] == 0
    assert report["counts"] == {"unchanged": 3}


async def test_photos_wait_for_as_long_as_the_model_is_away(work):
    """The computer with the model may be off for the night. That is not the photo's fault."""
    scan = await work.scan(0)
    work.reader.away = 8
    await work.services.jobs.finish_scan(scan)
    await work.run()
    status, report = work.seen(scan)
    assert status == "done" and report["failed_photos"] == 0
    assert report["counts"] == {"unchanged": 3}


async def test_a_photo_that_cannot_be_read_does_not_hold_up_the_scan(work):
    scan = await work.scan(0)
    work.reader.broken = 3
    await work.services.jobs.finish_scan(scan)
    await work.run()
    status, report = work.seen(scan)
    assert status == "done" and report["failed_photos"] == 1
    assert work.home.titles(work.home.left) == ["Middlemarch", "Beloved", "The Trial"]


async def test_a_photo_is_not_read_twice(work):
    """The same job can come back after a server went down, just after it was done."""
    scan = await work.scan(0)
    await work.run()
    read = work.reader.calls
    with work.home.sessions() as db:
        (capture,) = db.query(Capture.id).filter_by(scan_session_id=scan).one()
    await work.services.jobs.photo_added(capture)
    await work.run()
    assert read and work.reader.calls == read


async def test_waiting_for_the_model_does_not_cost_a_photo_its_tries(work):
    """The model is back, and still busy starting up when it is asked."""
    scan = await work.scan(0)
    work.reader.away, work.reader.broken = 5, 2
    await work.services.jobs.finish_scan(scan)
    await work.run()
    status, report = work.seen(scan)
    assert status == "done" and report["failed_photos"] == 0
    assert report["counts"] == {"unchanged": 3}


async def test_a_photo_that_was_read_when_the_server_stopped_is_read_again(work):
    scan = await work.scan(0)
    work.reader.away, work.reader.stopped = 3, 1
    await work.services.jobs.finish_scan(scan)
    await work.run()
    assert work.seen(scan)[0] == "done" and work.seen(scan)[1]["failed_photos"] == 0


async def test_a_photo_without_a_job_is_read_after_all(work):
    """The server went down after it was saved, just before it was put in the queue."""
    scan, just_now = await work.scan(45, 40), await work.scan(0)
    forgotten = list(work.queue.jobs)[1:]
    for job in forgotten:
        del work.queue.jobs[job]
    await work.services.jobs.finish_scan(scan)
    await work.run()
    assert work.seen(scan)[0] == "processing"
    await work.tick("tidy")
    assert work.seen(scan)[0] == "done"
    assert work.services.scans.pending_photos(just_now) == 1  # its job may be on its way


# ------------------------------------------------------------------------------ stopping


@pytest.mark.parametrize("finishing", [False, True])
@pytest.mark.parametrize("keep", [True, False])
async def test_a_scan_is_stopped_halfway(work, keep, finishing):
    """One photo has been read, the next one is being read, and a third waits."""
    scan, jobs = await work.scan(0, 0, 0), work.services.jobs
    work.reader.slow = asyncio.Event()
    before = work.home.see()
    if finishing:
        await jobs.finish_scan(scan)
    working = asyncio.create_task(
        jobs.app.run_worker_async(wait=False, concurrency=1, install_signal_handlers=False)
    )
    await asyncio.wait_for(work.reader.slow.wait(), 20)
    await jobs.stop_scan(scan, work.home.user, keep)
    await asyncio.wait_for(working, 20)
    work.reader.slow, asked = None, work.reader.calls
    await work.run()
    await work.tick("tidy")
    assert work.reader.calls == asked == 1  # nothing is read any more
    assert {job["status"] for job in work.queue.jobs.values()} == {"succeeded"}
    status, report = work.seen(scan)
    with work.home.sessions() as db:
        photos = db.scalars(select(Capture).where(Capture.scan_session_id == scan)).all()
        again = [p.id for p in photos if p.error]
    if keep:
        assert (status, report["counts"], len(again)) == ("done", {"unchanged": 3}, 2)
        await jobs.stop_scan(scan, work.home.user, True)  # a double tap
        assert work.seen(scan)[0] == "done"
        # Somebody wants the rest read after all, in another scan.
        later = work.services.scans.start(work.home.library, work.home.user)
        with work.home.sessions.begin() as db:
            db.get_one(Capture, again[0]).scan_session_id = later
        work.services.scans.read_again(later, again[0])
        await jobs.photo_added(again[0])
        await work.run()
        assert work.reader.calls == 2
    else:
        assert (status, report, photos) == ("undone", {}, [])
        assert work.home.see() == before
        with pytest.raises(ScanError):
            work.services.scans.add_photo(scan, work.reader.shelf.photo(SHELVES["A-1-1"]))


async def test_a_scan_thrown_away_just_after_it_was_finished_is_undone(work):
    scan, titles = await work.scan(0), work.home.titles(work.home.left)
    work.reader.shelf = VirtualShelf(BOOKS[:2])
    await work.services.jobs.finish_scan(scan)
    await work.run()
    assert work.home.titles(work.home.left) != titles
    await work.services.jobs.stop_scan(scan, work.home.user, False)
    assert work.seen(scan)[0] == "undone" and work.home.titles(work.home.left) == titles


# ------------------------------------------------------------------------------ scans


async def test_a_photo_left_out_before_it_was_read_is_never_read(work):
    scan = await work.scan(0, 0)
    with work.home.sessions.begin() as db:
        dropped = db.scalars(select(Capture).where(Capture.scan_session_id == scan)).first()
        dropped.scan_session_id, dropped_id = None, dropped.id
    await work.run()
    with work.home.sessions() as db:
        assert db.get_one(Capture, dropped_id).reading is None
    assert {job["status"] for job in work.queue.jobs.values()} == {"succeeded"}


async def test_a_scan_is_finished_once_however_often_it_is_asked(work):
    scan = await work.scan(0, 0)
    for _ in range(2):  # a double tap
        await work.services.jobs.finish_scan(scan)
    await work.run()
    done, before = work.seen(scan), work.home.see()
    assert done[0] == "done"
    await work.services.jobs.finish_scan(scan)  # and once more, much later
    await work.run()
    assert work.seen(scan) == done and work.home.see() == before


async def test_a_scan_that_could_not_be_finished_does_not_stay_busy_for_ever(work):
    """The phone keeps waiting as long as a scan is "processing"."""
    scan, scans = await work.scan(45), work.services.scans
    finish, scans.settle = scans.settle, fail
    await work.services.jobs.finish_scan(scan)
    await work.run()
    scans.settle = finish
    await work.tick("tidy")
    assert work.seen(scan)[0] in ("done", "failed")


async def test_a_scan_that_failed_can_be_tried_again(work):
    scan, scans = await work.scan(0), work.services.scans
    finish, scans.settle = scans.settle, fail
    await work.services.jobs.finish_scan(scan)
    await work.run()
    assert work.seen(scan)[0] == "failed"
    scans.settle = finish
    await work.services.jobs.finish_scan(scan)
    await work.run()
    assert work.seen(scan)[0] == "done"


async def test_a_scan_somebody_walked_away_from_is_finished_later(work):
    left_lying, still_busy = await work.scan(45, 31), await work.scan(45, 5)
    nothing_yet = await work.scan()
    await work.run()
    assert {work.seen(s)[0] for s in (left_lying, still_busy, nothing_yet)} == {"open"}
    await work.tick("tidy")
    assert [work.seen(s)[0] for s in (left_lying, still_busy, nothing_yet)] == [
        "done",
        "open",
        "open",
    ]


async def test_work_that_a_server_was_doing_when_it_went_down_is_done_after_all(work):
    scan = await work.scan(0)
    await work.services.jobs.finish_scan(scan)
    (job,) = work.waiting("read_photo")
    job["status"], job["worker_id"] = "doing", None  # that worker is gone
    await work.run()
    assert work.seen(scan)[0] == "processing"
    await work.tick("tidy")
    assert work.seen(scan)[0] == "done"


# ---------------------------------------------------------------------------- details


async def test_details_are_tried_again_when_the_book_database_was_away(work):
    work.details.away = 2
    await work.services.jobs.enrich(work.home.library)
    await work.run()
    assert work.details.asked == [work.home.library]


async def test_every_library_gets_new_details_at_night_once(work, sessions):
    others = Home(sessions, [])
    for _ in range(2):  # two books were added, one after the other
        await work.services.jobs.enrich(work.home.library)
    await work.run()
    assert work.details.asked == [work.home.library]
    await work.tick("nightly")
    asked = work.details.asked[1:]
    assert asked.count(work.home.library) == 1 and asked.count(others.library) == 1


async def test_pop_up_books_are_made_at_night_when_a_model_has_that_role(work):
    asked = []

    async def write(library_id: uuid.UUID) -> None:
        asked.append(library_id)

    popups = work.services.popups = SimpleNamespace(on_duty=False, write=write)
    await work.tick("nightly")
    assert asked == []
    popups.on_duty = True
    await work.tick("nightly")
    assert asked.count(work.home.library) == 1


async def test_sharpening_goes_on_after_a_start(work, monkeypatch):
    """The server stopped halfway, or a backup was put back, and those leave the sharp ones out."""
    asked = []

    def sharpen(sessions: Any, storage: Any, library: uuid.UUID) -> int:
        asked.append(library)
        return 2 - asked.count(library)  # two rounds of work

    monkeypatch.setattr("shelf.jobs.sharpen_spines", sharpen)
    monkeypatch.setattr(work.services.settings, "sharpen", True)
    await work.tick("tidy")
    assert asked.count(work.home.library) == 2
    await work.tick("tidy")
    assert asked.count(work.home.library) == 2  # after that a scan or the night asks for it


async def test_a_library_is_sharpened_by_one_job_at_a_time(work, monkeypatch):
    """Two would take the same spines, and keep every core of a small server busy for nothing."""
    monkeypatch.setattr(work.services.settings, "sharpen", True)
    await work.services.jobs.sharpen(work.home.library)
    jobs = work.services.jobs.app.job_manager
    worker = await jobs.register_worker()
    assert await jobs.fetch_job(queues=None, worker_id=worker)
    await work.services.jobs.sharpen(work.home.library)  # a scan asks for it meanwhile
    assert await jobs.fetch_job(queues=None, worker_id=worker) is None


async def test_finished_jobs_are_not_kept_for_ever(database_url, tmp_path):
    """There are some hundred a day, and a backup takes them all along."""
    settings = Settings(database_url=database_url, storage_dir=str(tmp_path), run_jobs=False)
    parts = {"router": FakeRouter(), "transport": FakeWeb().transport()}
    async with running_services(settings, **parts) as services:
        queue = services.jobs.app

        async def left() -> list[tuple[str, str]]:
            rows = await queue.connector.execute_query_all_async(
                "SELECT args->>'n' AS n, status::text FROM procrastinate_jobs"
                " WHERE task_name = 'enrich' AND args ? 'n' ORDER BY 1"
            )
            return [(r["n"], r["status"]) for r in rows]

        for n in ("done long ago", "failed long ago", "done today", "still waiting"):
            await queue.configure_task("enrich", queue="nobody").defer_async(n=n)
        await queue.connector.execute_query_async(
            "UPDATE procrastinate_jobs SET status = CASE split_part(args->>'n', ' ', 1)"
            " WHEN 'done' THEN 'succeeded' WHEN 'failed' THEN 'failed' ELSE 'todo' END"
            "::procrastinate_job_status WHERE args ? 'n'"
        )
        await queue.connector.execute_query_async(
            "UPDATE procrastinate_events SET at = now() - interval '20 days' WHERE job_id IN"
            " (SELECT id FROM procrastinate_jobs WHERE args->>'n' NOT LIKE '%%today')"
        )
        await queue.tasks["nightly"](timestamp=0)
        assert await left() == [("done today", "succeeded"), ("still waiting", "todo")]
