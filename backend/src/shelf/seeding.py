"""Filling an empty library from a house file and a folder of photos.

This is the same path the app takes (start a scan, add photos, settle), only driven from the
command line. Used for the first import and for rebuilding a demo library.
"""

from __future__ import annotations

import asyncio
import time
import uuid
from collections.abc import Callable
from pathlib import Path

from sqlalchemy import select

from shelf.db.models import Capture
from shelf.services.house import calibrate_house, create_library, import_house
from shelf.wiring import Services, running_services

PHOTOS_AT_ONCE = 4


async def read_scan(
    services: Services, scan_id: uuid.UUID, captures: list[uuid.UUID]
) -> dict[str, int]:
    """Read photos and apply the scan. Returns the counts from its change report."""
    slots = asyncio.Semaphore(PHOTOS_AT_ONCE)

    async def one(capture_id: uuid.UUID) -> None:
        async with slots:
            await services.scans.process_photo(capture_id)

    await asyncio.gather(*(one(c) for c in captures))
    await asyncio.to_thread(services.scans.request_finish, scan_id)
    report = await asyncio.to_thread(services.scans.settle, scan_id)
    return report["counts"]


async def seed_library(
    house: Path,
    *,
    name: str,
    people: list[str],
    closeups: Path | None,
    details: bool,
    say: Callable[[str], None] = print,
) -> uuid.UUID:
    started = time.monotonic()

    def log(text: str) -> None:
        say(f"[{time.monotonic() - started:5.0f}s] {text}")

    async with running_services() as services:
        with services.sessions.begin() as db:
            library, _ = create_library(db, name, people)
            library_id = library.id
        overviews = await asyncio.to_thread(
            import_house, services.sessions, services.scans, library_id, house
        )
        for label, capture_id in overviews.items():
            with services.sessions() as db:
                scan_id = db.scalar(select(Capture.scan_session_id).where(Capture.id == capture_id))
            log(f"bookcase {label}: {await read_scan(services, scan_id, [capture_id])}")
        if closeups:
            scan_id = services.scans.start(library_id, None)
            photos = [
                services.scans.add_photo(scan_id, p.read_bytes())
                for p in sorted(closeups.glob("*.jpg"))
                if "overview" not in p.name
            ]
            log(f"{len(photos)} close-ups: {await read_scan(services, scan_id, photos)}")
        with services.sessions.begin() as db:
            for line in calibrate_house(db, library_id, house):
                log(f"scaled to books of known size: {line}")
        if details:
            log(f"{await services.enricher.run(library_id)} books looked up")
        return library_id
