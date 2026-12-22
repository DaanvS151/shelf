"""The web application: API, pictures, MCP endpoint and the app itself, on one address."""

from __future__ import annotations

import asyncio
import contextlib
import logging
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from pathlib import Path
from typing import Any

from fastapi import FastAPI, Request
from fastapi.responses import FileResponse, JSONResponse, Response
from sqlalchemy import text
from sqlalchemy.exc import OperationalError, SQLAlchemyError
from starlette.middleware.gzip import GZipMiddleware

from shelf import __version__
from shelf.api import assistant, auth, library, scans
from shelf.api.deps import ServicesDep, VisitorDep
from shelf.config import Settings, get_settings
from shelf.db.models import TokenKind
from shelf.mcp import TokenGate, mcp_app
from shelf.services.access import Visitor, recognise
from shelf.services.library_view import LibraryView
from shelf.services.reading_room import ReadingRoom
from shelf.services.scans import ScanError
from shelf.wiring import Services, running_services

logger = logging.getLogger(__name__)

WORKER_PAUSE = 5  # seconds before the queue is tried again

CONTENT_POLICY = (
    "default-src 'self'; img-src 'self' data: blob: https://covers.openlibrary.org "
    "https://archive.org https://*.archive.org; style-src 'self' 'unsafe-inline'; "
    "worker-src 'self' blob:; connect-src 'self' blob: data:; media-src 'self' blob:; "
    "frame-ancestors 'none'; base-uri 'none'; form-action 'self'"
)


async def _keep_working(services: Services, concurrency: int) -> None:
    """Runs the queue. It stops when the database is away for a moment; then it starts again."""
    while True:
        services.working = True
        try:
            await services.jobs.app.run_worker_async(
                concurrency=concurrency, install_signal_handlers=False, shutdown_graceful_timeout=5
            )
        except Exception:
            logger.exception("the worker stopped, and will start again")
        services.working = False
        await asyncio.sleep(WORKER_PAUSE)


def create_app(settings: Settings | None = None, **parts: Any) -> FastAPI:
    """Build the application. ``parts`` replaces pieces in tests (see ``running_services``)."""
    settings = settings or get_settings()
    protocol = mcp_app()

    @asynccontextmanager
    async def lifespan(app: FastAPI) -> AsyncIterator[None]:
        async with running_services(settings, **parts) as services:
            app.state.services = services
            app.state.reading_room = ReadingRoom(services.sessions)
            worker = None
            if settings.run_jobs:
                worker = asyncio.create_task(_keep_working(services, settings.job_concurrency))
            try:
                async with protocol.router.lifespan_context(protocol):
                    yield
            finally:
                if worker is not None:
                    worker.cancel()
                    with contextlib.suppress(asyncio.CancelledError, Exception):
                        await worker

    app = FastAPI(
        title="Shelf", version=__version__, lifespan=lifespan, docs_url="/api/docs", redoc_url=None
    )
    app.add_middleware(GZipMiddleware, minimum_size=1500, compresslevel=5)

    @app.middleware("http")
    async def guard(request: Request, call_next: Any) -> Response:
        response = await call_next(request)
        response.headers.setdefault("X-Content-Type-Options", "nosniff")
        response.headers.setdefault("Referrer-Policy", "same-origin")
        if response.headers.get("content-type", "").startswith("text/html"):
            response.headers.setdefault("Content-Security-Policy", CONTENT_POLICY)
        return response

    @app.exception_handler(ScanError)
    async def explain(_: Request, exc: ScanError) -> JSONResponse:
        return JSONResponse({"detail": str(exc)}, status_code=409)

    @app.exception_handler(OperationalError)
    async def away(_: Request, exc: OperationalError) -> JSONResponse:
        """The database is starting up, or being restarted. The app tries again by itself."""
        logger.warning("the database is not answering: %s", exc.orig)
        return JSONResponse({"detail": "The library can't be reached right now"}, status_code=503)

    @app.get("/health")
    def health(services: ServicesDep) -> JSONResponse:
        """For Docker and for whoever watches the server: is everything there that is needed?"""
        trouble = {}
        try:
            with services.sessions() as db:
                db.execute(text("SELECT 1"))
        except SQLAlchemyError:
            trouble["database"] = "not answering"
        if settings.run_jobs and not services.working:
            trouble["worker"] = "not running"
        body = {"status": "trouble" if trouble else "ok", "version": __version__, **trouble}
        return JSONResponse(body, status_code=503 if trouble else 200)

    @app.get("/api/about")
    def about(services: ServicesDep, visitor: VisitorDep) -> dict[str, Any]:
        """What this server can do. No secrets."""
        roles = services.router.config.roles if hasattr(services.router, "config") else {}
        return {
            "version": __version__,
            "voice": bool(settings.voice_url),
            "models": {role.value: services.router.describe(role) for role in roles},
        }

    app.include_router(auth.router)
    app.include_router(library.router)
    app.include_router(library.media)
    app.include_router(scans.router)
    app.include_router(assistant.router)

    def known(token: str) -> Visitor | None:
        with app.state.services.sessions.begin() as db:
            return recognise(db, token, TokenKind.API)

    def view_for(visitor: Visitor) -> LibraryView:
        return app.state.reading_room.current(visitor.library_id, visitor.user_id).view

    app.mount("/mcp", TokenGate(protocol, known, view_for))
    _serve_the_app(app, Path(settings.app_dir))
    return app


def _serve_the_app(app: FastAPI, folder: Path) -> None:
    """The built web app. Unknown addresses get index.html, so links into the app work."""

    @app.get("/{path:path}", include_in_schema=False)
    def page(path: str, request: Request) -> Response:
        root = folder.resolve()
        wanted = (root / path).resolve()
        if path and wanted.is_relative_to(root) and wanted.is_file():
            hashed = path.startswith("assets/")
            cache = "public, max-age=31536000, immutable" if hashed else "no-cache"
            stat = wanted.stat()
            etag = f'"{stat.st_mtime_ns:x}-{stat.st_size:x}"'
            headers = {"Cache-Control": cache, "ETag": etag}
            if request.headers.get("if-none-match") == etag:
                return Response(status_code=304, headers=headers)
            return FileResponse(wanted, headers=headers)
        index = root / "index.html"
        if path.startswith(("api/", "media/", "mcp")) or not index.is_file():
            return JSONResponse({"detail": "Not found"}, status_code=404)
        return FileResponse(index, headers={"Cache-Control": "no-cache"})
