"""The librarian: answers questions about the books in the house, by text or by voice.

It sees what the person's camera sees, looks things up in the library with tools, and talks.
Pydantic AI runs the whole loop; this file only holds the instructions and the tools. The
same tools are offered to other programs over MCP (see ``shelf.mcp``).
"""

from __future__ import annotations

from collections.abc import Awaitable, Callable
from dataclasses import dataclass, field
from datetime import date
from typing import Any

from pydantic_ai import Agent, RunContext

from shelf.metadata.base import BookQuery
from shelf.services.library_view import LibraryView

LIBRARIAN_VERSION = "librarian-v1"

INSTRUCTIONS = """\
You are the librarian of a family's home library. You know their shelves and love books.

Facts about their library (what they own, where a book is, what is missing from a series,
what is lent out) come only from the tools. Look before you answer; never guess a location or
claim they own something without having found it. If a search finds nothing, try once more
with other words (original title, author's surname, Afrikaans or English title), then say so.

About books in general (plot, author, context, what to read next) you may use your own
knowledge, together with the notes the tools return. If you don't know a book, say so.
Don't give away endings unless asked.

When there is a photo, work out which book it shows first: read the title and author on the
cover or spine, then search the library for it. If you can't read it, ask them to hold it
closer.

Speak like a well-read friend: warm, specific and short. When you say where a book is, use the
words from the tool: room, bookcase, shelf, and position on it. Books are in English and
Afrikaans; answer in the language of the question."""

VOICE = """\
Your answer is read aloud. Two to four short sentences, plain words, no lists, no markdown, no
brackets, no abbreviations. Say numbers the way people do."""

SCREEN = "Your answer is read on a phone. A few short paragraphs at most; simple markdown is fine."


@dataclass
class LibrarianDeps:
    view: LibraryView
    lookup: Callable[[BookQuery], Awaitable[list[Any]]] | None = None
    voice: bool = False
    reader_name: str | None = None
    # Works that came up, so the app can show them next to the answer.
    mentioned: list[str] = field(default_factory=list)

    def note(self, cards: list[dict[str, Any]]) -> None:
        for card in cards:
            if card.get("id") and card["id"] not in self.mentioned:
                self.mentioned.append(card["id"])


librarian: Agent[LibrarianDeps, str] = Agent(
    deps_type=LibrarianDeps, instructions=INSTRUCTIONS, retries=2
)


@librarian.instructions
def _manner(ctx: RunContext[LibrarianDeps]) -> str:
    who = f"You are talking to {ctx.deps.reader_name}. " if ctx.deps.reader_name else ""
    return f"{who}Today is {date.today():%A %d %B %Y}. {VOICE if ctx.deps.voice else SCREEN}"


@librarian.tool
def search_library(ctx: RunContext[LibrarianDeps], query: str) -> list[dict[str, Any]] | str:
    """Find books in the house by title, author, series or topic. Shows where each copy is.

    Args:
        query: A few words, such as a title, an author's name or a subject.
    """
    found = ctx.deps.view.search(query)
    ctx.deps.note(found[:4])
    return found or f"Nothing in the house matches {query!r}."


@librarian.tool
def book_details(ctx: RunContext[LibrarianDeps], book_id: str) -> dict[str, Any] | str:
    """Synopsis, author, series, edition and the reader's own notes for one book.

    Args:
        book_id: The id from a search result.
    """
    details = ctx.deps.view.details(book_id)
    if details is None:
        return "There is no book with that id; use an id from search_library."
    ctx.deps.note([details])
    return details


@librarian.tool
def series_status(
    ctx: RunContext[LibrarianDeps], name: str | None = None
) -> list[dict[str, Any]] | str:
    """Which volumes of a series are in the house and which are missing.

    Args:
        name: The series, or nothing for every series.
    """
    found = ctx.deps.view.series(name)
    return found[:12] or "There is no such series in the house."


@librarian.tool
def lent_out(ctx: RunContext[LibrarianDeps]) -> list[dict[str, Any]] | str:
    """Books that are lent out: to whom and since when."""
    return ctx.deps.view.on_loan() or "Nothing is lent out."


@librarian.tool
def library_overview(ctx: RunContext[LibrarianDeps]) -> dict[str, Any]:
    """How many books there are, in which rooms, and the authors with most books."""
    return ctx.deps.view.overview()


@librarian.tool
async def look_up_book(
    ctx: RunContext[LibrarianDeps], title: str, author: str | None = None
) -> list[dict[str, Any]] | str:
    """Look up any book, owned or not, in the open book catalogue (Open Library).

    Args:
        title: The title.
        author: The author, if known.
    """
    if ctx.deps.lookup is None:
        return "The catalogue can't be reached now."
    found = await ctx.deps.lookup(BookQuery(title=title, author=author))
    return [
        {
            "title": c.title,
            "authors": c.authors,
            "first_published": c.publish_year,
            "about": (c.description or "")[:600] or None,
        }
        for c in found[:4]
    ] or "The catalogue has no such book."
