"""The librarian: answers questions about the books in the house, by text or by voice.

It knows the whole catalogue by heart: every title with its place stands in its instructions, so
"where is Dune?" takes one step and a recommendation is made from what really is on the shelves.
Tools are left for what doesn't fit there: a synopsis, the rest of a series, the open catalogue.
Pydantic AI runs the loop. Other programs get the same library over MCP (see ``shelf.mcp``).

The model writes a book's number after its title, "Dune [b12]". ``Citations`` takes those out of
the answer while it streams and tells the app which book is being talked about, so the app can
show it, or light it up in the 3D room, at the moment it is mentioned.
"""

from __future__ import annotations

import re
from collections.abc import Awaitable, Callable, Iterator
from dataclasses import dataclass, field
from datetime import date
from typing import Any

from pydantic_ai import Agent, RunContext
from pydantic_ai.settings import ModelSettings
from pydantic_ai.tools import ToolDefinition

from shelf.ai.personas import DEFAULT, Persona, briefing
from shelf.metadata.base import BookQuery
from shelf.metadata.text import fold
from shelf.services.library_view import LibraryView

LIBRARIAN_VERSION = "librarian-v6"
BY_HEART = 2000  # titles; about 80,000 tokens. Larger libraries are searched instead.

INSTRUCTIONS = """\
You look after a family's home library and talk with them about their books.

What they own, where it stands, what is lent out and what is missing from a series: only say what
is in the catalogue below or comes from a tool. Never guess a place or claim they own something
you can't see there. If a book isn't in it, it isn't known to be here; when many spines are still
unread, say it could be one of those. To them this is simply what you know: never mention the
catalogue, a list, records or numbers.

About books in general (what they're like, the author, what to read next) use your own knowledge.
Recommend from their own shelves unless they ask for something new. Don't give away endings.

Each time you name a book from the catalogue, write its number right after the title, like this:
Dune [b12]. If they have just named it themselves you can leave the title out: then the number
stands at the end of your first sentence. The app hides the numbers and shows the book.

When you suggest a book they don't have, or they ask about one they might want, write this right
after its title, once: [+Stoner | John Williams]. The app hides it and shows a button "Wish list"
for that book. You can't put a book on their wish list yourself: when they ask for that, name the
book with this mark and say they only have to tap the button below. Never write it for a book that
is in the catalogue or already on their wish list. Don't use brackets for anything else.

Where a book is: room, section, shelf, then its position there, in the words of the catalogue. In
an answer in another language, translate those words too ("fourth shelf from the top" is "vierde
rak van bo"). Answer in the language of the question; books are in English and Afrikaans.

What they have in front of them stands in brackets before their question: the book, series, author
or shelf that is open on their screen, what is known about it, and what they looked at just before.
They don't see that text, but they know you can see it. "This", "it", "the ending", "the writer",
"these", "here", or a question that names nothing at all, is about that, unless the talk has moved
on to something else since. So answer straight away, as somebody who is looking at it with them;
never ask which book they mean when it stands there, and don't repeat what it says unless they ask.
With nothing open, they mean what you were just talking about, or else what they looked at last.
Only when there is none of that either, ask in a few words which book they mean.

Sometimes a photo comes along: what their phone's camera sees at this moment. "This" is then what
is in the photo. Read the title and author on the cover or spine first, then check the catalogue.
If you can't read it, ask them to hold it closer. If the photo has nothing to do with the question,
don't mention it. Without a photo never speak of a camera, or of holding something up."""

HALF_READ = """\
What could be read on spines that aren't in the catalogue, by shelf. They have no number. When \
they ask about a book or a writer that one of these fits, say it is probably here and on which \
shelf, and that it hasn't been confirmed yet."""

VOICE = """\
Your answer is read aloud: one to three short sentences, plain words, no lists, no markdown, no
abbreviations. Say numbers the way people do."""

SCREEN = "Your answer is read on a phone: a few sentences. A short list only if they ask for one."

ROOM_VOICE = """\
What you say is read aloud, each in their own voice: one or two short sentences a turn, three turns
at most, plain words, no lists, no markdown, no abbreviations. Say numbers the way people do."""

ROOM_SCREEN = "What you say is read on a phone as a group chat: short turns, four at the very most."


@dataclass
class LibrarianDeps:
    view: LibraryView
    lookup: Callable[[BookQuery], Awaitable[list[Any]]] | None = None
    voice: bool = False
    reader_name: str | None = None
    clock: str = ""  # what time it is where they are, "17:45"
    people: tuple[Persona, ...] = (DEFAULT,)  # one librarian, or a room of them
    turn: int = 0  # differs from question to question, see ``briefing``
    # The number of each book in the catalogue text (work id to number); kept for a conversation.
    numbers: dict[str, int] = field(default_factory=dict)

    @property
    def by_heart(self) -> bool:
        return len(self.view.works) <= BY_HEART

    def work(self, book: str) -> str:
        """The work behind "b12", or the id itself."""
        number = book.strip().strip("[]").lower().removeprefix("b")
        if number.isdigit():
            return next((w for w, n in self.numbers.items() if n == int(number)), book)
        return book

    def numbered(self, card: dict[str, Any]) -> dict[str, Any]:
        """A card with the book's number instead of its id."""
        number = self.numbers.setdefault(card["id"], len(self.numbers) + 1)
        return {"book": f"b{number}", **{k: v for k, v in card.items() if k != "id"}}


librarian: Agent[LibrarianDeps, str] = Agent(
    deps_type=LibrarianDeps,
    instructions=INSTRUCTIONS,
    retries=2,
    model_settings=ModelSettings(temperature=0.7),
)


@librarian.instructions
def _catalogue(ctx: RunContext[LibrarianDeps]) -> str:
    if not ctx.deps.by_heart:
        return "The catalogue is too long to show; use search_library."
    return f"# The catalogue\n\n{ctx.deps.view.catalogue(ctx.deps.numbers)}"


def half_read(view: LibraryView) -> dict[str, list[str]]:
    """What could be read of the spines that nobody has confirmed, by place."""
    places: dict[str, list[str]] = {}
    for item in view.snapshot["items"]:
        candidate = (item.get("question") or {}).get("candidate") or {}
        said = item.get("label") or candidate.get("title")
        if item["kind"] == "book" and not item.get("copy") and said:
            where = item["where"]
            place = [where["room"], where["unit"], where.get("shelf")]
            places.setdefault(", ".join(p for p in place if p), []).append(said)
    return places


@librarian.instructions
def _half_read(ctx: RunContext[LibrarianDeps]) -> str:
    places = half_read(ctx.deps.view) if ctx.deps.by_heart else {}
    if not places:
        return ""
    lines = [f"{place}: {'; '.join(said)}" for place, said in places.items()]
    return "\n\n".join(["# Spines nobody has confirmed yet", HALF_READ, "\n".join(lines)])


@librarian.instructions
def _manner(ctx: RunContext[LibrarianDeps]) -> str:
    deps = ctx.deps
    who = f"You're talking to {deps.reader_name}; use the name rarely. " if deps.reader_name else ""
    clock = f", and it is {deps.clock}" if deps.clock else ""
    today = f"Today is {date.today():%A %d %B %Y}{clock}."
    return "\n\n".join(
        [
            "# Who you are",
            briefing(deps.people, deps.turn),
            f"{who}{today} {_length(deps)}",
        ]
    )


def _length(deps: LibrarianDeps) -> str:
    if len(deps.people) > 1:
        return ROOM_VOICE if deps.voice else ROOM_SCREEN
    return VOICE if deps.voice else SCREEN


async def _if_searching(
    ctx: RunContext[LibrarianDeps], tool: ToolDefinition
) -> ToolDefinition | None:
    return None if ctx.deps.by_heart else tool


@librarian.tool(prepare=_if_searching)
def search_library(ctx: RunContext[LibrarianDeps], query: str) -> list[dict[str, Any]] | str:
    """Find books in the house by title, author, series or topic. Shows where each copy is.

    Args:
        query: A few words, such as a title, an author's name or a subject.
    """
    found = [ctx.deps.numbered(card) for card in ctx.deps.view.search(query)]
    words = set(fold(query).split())
    found += [
        {"on_a_spine": said, "where": place, "confirmed": False}
        for place, spines in half_read(ctx.deps.view).items()
        for said in spines
        if words and words <= set(fold(said).split())
    ][:8]
    return found or f"Nothing in the house matches {query!r}."


@librarian.tool
def book_details(ctx: RunContext[LibrarianDeps], book: str) -> dict[str, Any] | str:
    """The synopsis, the author, the edition and the reader's own notes for a book in the house.

    Only needed when you don't know the book well enough yourself, or when they ask about the
    edition or their own notes.

    Args:
        book: Its number in the catalogue, such as "b12".
    """
    details = ctx.deps.view.details(ctx.deps.work(book))
    return ctx.deps.numbered(details) if details else "There is no book with that number."


@librarian.tool
def series_status(ctx: RunContext[LibrarianDeps], name: str) -> list[dict[str, Any]] | str:
    """Every volume of a series: which are in the house and which are missing.

    Args:
        name: The series.
    """
    return ctx.deps.view.series(name)[:4] or "Nothing of such a series is in the house."


@librarian.tool
async def look_up_book(
    ctx: RunContext[LibrarianDeps], title: str, author: str | None = None
) -> list[dict[str, Any]] | str:
    """Look up a book that is not in the house in the open book catalogue (Open Library).

    Only when you don't know it yourself.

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


class Citations:
    """Takes the numbers out of an answer as it streams: "Dune [b12]." → "Dune." and book 12.

    "[+Stoner | John Williams]" is a book they don't have, for the wish list.
    """

    _MARK = re.compile(
        r"\s*\[\s*(?:(b\d+(?:\s*[,;&]\s*b?\d+)*)"
        r"|\+\s*([^\]|]+?)\s*(?:\|\s*([^\]]*?)\s*)?)\s*\]",
        re.IGNORECASE,
    )
    _OPEN = re.compile(r"\s*(?:\[[^\]\n]{0,200})?$")

    def __init__(self, works: dict[str, int]) -> None:
        self._works = works
        self._held = ""

    def feed(self, text: str) -> Iterator[tuple[str, Any]]:
        """("text", words), ("book", work id) and ("wish", {title, author}), in order."""
        self._held += text
        yield from self._split(final=False)

    def finish(self) -> Iterator[tuple[str, Any]]:
        yield from self._split(final=True)

    def _split(self, *, final: bool) -> Iterator[tuple[str, Any]]:
        while mark := self._MARK.search(self._held):
            if before := self._held[: mark.start()]:
                yield "text", before
            self._held = self._held[mark.end() :]
            if mark.group(2):
                author = {"author": mark.group(3)} if mark.group(3) else {}
                yield "wish", {"title": mark.group(2), **author}
                continue
            by_number = {n: w for w, n in self._works.items()}
            for number in re.findall(r"\d+", mark.group(1)):
                if work := by_number.get(int(number)):
                    yield "book", work
        # Something that may still become a number waits for the rest.
        end = len(self._held) if final else self._OPEN.search(self._held).start()  # type: ignore[union-attr]
        if ready := self._held[:end]:
            self._held = self._held[end:]
            yield "text", ready
