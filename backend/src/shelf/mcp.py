"""The library as tools for other programs, over the Model Context Protocol.

Open WebUI, Claude or any other MCP client can search the house and find out where a book is.
Read-only on purpose. Signs in with an API token made in the app (More > Connections).
"""

from __future__ import annotations

from collections.abc import Callable
from contextvars import ContextVar
from typing import Any

from mcp.server.mcpserver import MCPServer
from starlette.applications import Starlette
from starlette.responses import JSONResponse
from starlette.types import ASGIApp, Receive, Scope, Send

from shelf import __version__
from shelf.services.access import Visitor
from shelf.services.library_view import LibraryView

_view: ContextVar[LibraryView] = ContextVar("library_view")

server = MCPServer(
    name="shelf",
    title="Shelf home library",
    version=__version__,
    instructions=(
        "The books in someone's house: what they own, where each copy stands, series with "
        "missing volumes, and what is lent out. Search first; ids come from search results."
    ),
)


@server.tool()
def search_library(query: str, limit: int = 8) -> list[dict[str, Any]]:
    """Find books in the house by title, author, series or topic, with the place of each copy.
    An ornament on the shelves ("owl", "chessboard") is found too, marked as one."""
    view, most = _view.get(), max(1, min(limit, 25))
    things = [{"ornament": t.pop("name"), **t} for t in view.ornaments(query)]
    return [*view.search(query, most), *things][:most]


@server.tool()
def book_details(book_id: str) -> dict[str, Any]:
    """Synopsis, author, series, edition and notes for one book (id from search_library)."""
    return _view.get().details(book_id) or {"error": "no book with that id"}


@server.tool()
def series_status(name: str | None = None) -> list[dict[str, Any]]:
    """Volumes in the house and volumes missing, for one series or for all."""
    return _view.get().series(name)


@server.tool()
def lent_out() -> list[dict[str, Any]]:
    """Books that are lent out: to whom and since when."""
    return _view.get().on_loan()


@server.tool()
def library_overview() -> dict[str, Any]:
    """How many books there are, in which rooms, and the authors with most books."""
    return _view.get().overview()


def mcp_app() -> Starlette:
    """The MCP endpoint, to be mounted by the API. Its lifespan must run with the API's."""
    return server.streamable_http_app(
        streamable_http_path="/", stateless_http=True, json_response=True, host="0.0.0.0"
    )


class TokenGate:
    """Lets a request through to MCP only with a valid token, and hands over the library."""

    def __init__(
        self,
        app: ASGIApp,
        recognise: Callable[[str], Visitor | None],
        view_for: Callable[[Visitor], LibraryView],
    ) -> None:
        self.app, self.recognise, self.view_for = app, recognise, view_for

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return
        import asyncio

        headers = {k.decode().lower(): v.decode() for k, v in scope["headers"]}
        scheme, _, token = headers.get("authorization", "").partition(" ")
        visitor = None
        if scheme.lower() == "bearer" and token:
            visitor = await asyncio.to_thread(self.recognise, token.strip())
        if visitor is None:
            answer = JSONResponse(
                {"error": "a token is needed"}, 401, headers={"WWW-Authenticate": "Bearer"}
            )
            await answer(scope, receive, send)
            return
        if not scope["path"].endswith("/"):
            scope = {**scope, "path": f"{scope['path']}/", "root_path": scope["path"]}
        reset = _view.set(await asyncio.to_thread(self.view_for, visitor))
        try:
            await self.app(scope, receive, send)
        finally:
            _view.reset(reset)
