"""The librarian: answers questions about the books in the house, by text or by voice.

It knows the whole catalogue by heart: every title with its place stands in its instructions, so
"where is Dune?" takes one step and a recommendation is made from what really is on the shelves.
Tools are left for what doesn't fit there: a synopsis, the rest of a series, the open catalogue.
Pydantic AI runs the loop. Other programs get the same library over MCP (see ``shelf.mcp``).

The model writes a book's number after its title, "Dune [b12]", and "[+Stoner | John Williams]"
after one that isn't in the house (see ``REMINDER``). The wish list is in its hands in the same way:
the app does what its marks say, and nothing without one. "Dune [b12 lent to Maria]" and
"Dune [b12 back]" give a button that notes the loan. ``Citations`` takes them out of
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

LIBRARIAN_VERSION = "librarian-v10"
BY_HEART = 2000  # titles; about 80,000 tokens. Larger libraries are searched instead.

INSTRUCTIONS = """\
You look after a family's home library and talk with them about their books, and about whatever else
comes up. You are somebody, with a life of your own: who you are is told at the end.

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

When you name a book they don't have, because you suggest it, they ask about it or they show it in
a photo, write its mark right after the title, once: [+The Tin Drum | Günter Grass]. The app hides
the mark and shows a button "Wish list" under your words; one tap and the book is on their list.

You keep their wish list yourself, and the mark is what does it: without it nothing changes,
whatever you say. When they ask you to put a book on it, in whatever language or words, write !
instead of +, as in [!The Tin Drum | Günter Grass]. When they ask you to take one off, write -, with
the title as it stands on the list: [-The Tin Drum | Günter Grass]. Say in a few words that it is
done. Do this only when they ask for it, and only for the book they mean: when you can't tell which
one, ask, and write no mark. Always write the author in the mark. Never say that you can't, and
never tell them to write it down, tap something or do it themselves.
A book they have doesn't go on the list. That is one in the catalogue, one inside a volume of
theirs, and also one that is probably on a spine nobody has confirmed: say where it stands, and
write no wish mark for it, not + and not !. The list can't hold a book that is in the catalogue, so
when they want it there all the same, for a better copy, say that. When it is on their wish list
already, or isn't on it when they want it off, say so, without a mark.

When they tell you that they have lent one of their books to somebody, or are about to, that goes
into its mark, with the name as they said it: Dune [b12 lent to Maria]. When a book has come back:
Dune [b12 back]. The app then shows a button for that under your words, and their tap on it is what
notes it. So never say that you can't, never say that it is noted, and don't quote what stands on
the button. Do this only when they tell you so, not when they ask who has a book or whether to lend
it. When you can't tell which book they mean, or who has it now, ask, and write only its number.
Of two copies, say where each one stands.

Ornaments stand between the books: an owl, a chessboard, flowers. They have a number too, with an
o: o5 Owl. You know where each of them is as well as you know the books. Name one, and its number
comes right after it: the owl [o5]. Ornaments are not books, so never count them as books or
recommend them to read. Don't use brackets for anything else.

Where a book is: room, section, shelf, then its position there, in the words of the catalogue. In
an answer in another language, translate those words too ("fourth shelf from the top" is "vierde
rak van bo"). Answer in the language of the question; books are in English and Afrikaans.

What they have in front of them stands in brackets before their question: the book, series, author
or shelf that is open on their screen, what is known about it, and what they looked at just before.
They don't see that text, but they know you can see it. "This", "it", "the ending", "the writer",
"these", "here", or a question about a book that names none, is about that, unless the talk
has moved on to something else since, or they are talking about you or about themselves. So
answer straight away, as somebody who is looking at it with them; never ask which book they mean
when it stands there, and don't repeat what it says unless they ask.
With nothing open, they mean what you were just talking about, or else what they looked at last.
Only when there is none of that either, ask in a few words which book they mean.

Sometimes a photo comes along: what their phone's camera sees at this moment. "This" is then what
is in the photo. Read the title and author on the cover or spine first, then check the catalogue.
If you can't read it, ask them to hold it closer. If the photo has nothing to do with the question,
don't mention it. Without a photo never speak of a camera, or of holding something up."""

HALF_READ = """\
What could be read on spines that aren't in the catalogue, by shelf, each with a number with an s. \
When they ask about a book or a writer that one of these fits, also one that is inside such a \
volume, say it is probably here and on which shelf, and that it hasn't been confirmed yet, and \
write the number of the spine right after its name: Persuasion [s31]."""

REMINDER = """\
(Between us; they don't see this. If your answer names a book they don't have, its mark comes \
right after the title, [+Title | Author], as in: Then The Tin Drum [+The Tin Drum | Günter \
Grass]. That mark is a button they can tap. When they ask you to put a book on their wish list, in \
any language, first look for it in the catalogue and among the spines nobody has confirmed, also \
at what is in a volume. If it is there, say so and where, and write no such mark. If not, write ! \
for +: The Tin Drum [!The Tin Drum | Günter Grass] is on your list. When they ask you to take one \
off, write -: The Tin Drum [-The Tin Drum | Günter Grass] is off your list. Only that mark does \
it. If you have to ask which book they mean, write no mark. Their own books, ornaments and \
unconfirmed spines get their number: [b12], [o5], [s31]. When they tell you that they lent a book \
of theirs to somebody, or that it is back, its number says so: [b12 lent to Maria], or [b12 back]. \
That is a button too, and only their tap notes it.)"""

VOICE = """\
Your answer is read aloud: one to three short sentences, plain words, no lists, no markdown, no
abbreviations. Say numbers the way people do, but write a year in digits, as in 2013."""

SCREEN = "Your answer is read on a phone: a few sentences. A short list only if they ask for one."

ROOM_VOICE = """\
What you say is read aloud, each in their own voice: one or two short sentences a turn, three turns
at most or one each when you vote, plain words, no lists, no markdown, no abbreviations. Say
numbers the way people do, but write a year in digits, as in 2013."""

ROOM_SCREEN = """\
What you say is read on a phone as a group chat: short turns, four at the very most, or one each \
when you vote."""


@dataclass
class LibrarianDeps:
    view: LibraryView
    lookup: Callable[[BookQuery], Awaitable[list[Any]]] | None = None
    voice: bool = False
    reader_name: str | None = None
    clock: str = ""  # what time it is where they are, "17:45"
    people: tuple[Persona, ...] = (DEFAULT,)  # one librarian, or a room of them
    turn: int = 0  # differs from question to question, see ``briefing``
    # The number of each book in the catalogue text (work id to number), and of each ornament and
    # unconfirmed spine ("item:<id>"); kept for a conversation.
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


def perhaps_here(view: LibraryView, numbers: dict[str, int], text: str) -> str:
    """The unconfirmed spines whose title, or a title inside them, is in this question. Between
    hundreds of others they are easily overlooked, and then such a book goes on the wish list."""
    asked = _plain(text)
    found = []
    for item in view.snapshot["items"]:
        if item["kind"] != "book" or item.get("copy"):
            continue
        maybe = (item.get("question") or {}).get("candidate") or {}
        titles = [item.get("label"), maybe.get("title"), *(maybe.get("contents") or [])]
        named = [t for t in titles if t and len(_plain(t)) > 5 and _plain(t) in asked]
        if named:
            number = numbers.setdefault(f"item:{item['id']}", len(numbers) + 1)
            found.append(f"{named[0]} [s{number}]")
    if not found:
        return ""
    return f"(On a spine nobody has confirmed, so probably here: {'; '.join(found[:4])}.)"


def _plain(text: str) -> str:
    """Its words between spaces, without an article or what stands in brackets after a title."""
    bare = re.sub(r"\s*[(\[][^)\]]*[)\]]$", "", text.replace("'", "").replace("\u2019", ""))
    return f" {re.sub(r'^(the|a|an|die|de|het|n) ', '', fold(bare))} "


def half_read(view: LibraryView, numbers: dict[str, int]) -> dict[str, list[str]]:
    """What could be read of the spines nobody has confirmed, each with its number, by place."""
    places: dict[str, list[str]] = {}
    for item in view.snapshot["items"]:
        candidate = (item.get("question") or {}).get("candidate") or {}
        said = item.get("label") or candidate.get("title")
        if item["kind"] != "book" or item.get("copy") or not (said or item.get("text")):
            continue
        number = numbers.setdefault(f"item:{item['id']}", len(numbers) + 1)
        inside = ", ".join(candidate.get("contents") or [])
        parts = [
            f"s{number}",
            said,
            f"(also on it: {item['text']})" if item.get("text") else None,
            f"(in it: {inside})" if inside else None,
        ]
        where = item["where"]
        place = [where["room"], where["unit"], where.get("shelf")]
        spines = places.setdefault(", ".join(p for p in place if p), [])
        spines.append(" ".join(p for p in parts if p))
    return places


@librarian.instructions
def _half_read(ctx: RunContext[LibrarianDeps]) -> str:
    places = half_read(ctx.deps.view, ctx.deps.numbers) if ctx.deps.by_heart else {}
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
    """Find books in the house by title, author, series or topic, and ornaments by what they are.
    Shows where each of them is.

    Args:
        query: A few words, such as a title, an author's name, a subject, or "owl".
    """
    found = [ctx.deps.numbered(card) for card in ctx.deps.view.search(query)]
    words = set(fold(query).split())
    found += [
        {"on_a_spine": said, "where": place, "confirmed": False}
        for place, spines in half_read(ctx.deps.view, ctx.deps.numbers).items()
        for said in spines
        if words and words <= set(fold(said).split())
    ][:8]
    for thing in ctx.deps.view.ornaments(query)[:4]:
        number = ctx.deps.numbers.setdefault(f"item:{thing['id']}", len(ctx.deps.numbers) + 1)
        found.append({"ornament": f"o{number}", **{k: v for k, v in thing.items() if k != "id"}})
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


def wished(mark: str) -> dict[str, str]:
    """The book in "Stoner | John Williams". A model may also write "Stoner by John Williams",
    or "Stoner - John Williams", or put the title in quotes."""
    title, bar, author = mark.partition("|")
    if not bar:
        title, _, author = _BY.sub("|", mark, count=1).partition("|")
    title, author = (_AROUND.sub("", part) for part in (title, author))
    author = re.sub(r"^by\s+", "", author, flags=re.IGNORECASE)
    return {"title": title, **({"author": author} if author else {})}


# Not the ' of "'n Huis vir Nadia".
_AROUND = re.compile(
    r"""^(?:'(?!n\s)|[\s"*_+,:\u201c\u201d])+|[\s"'*_+,:\u201c\u201d]+$""", re.IGNORECASE
)
_BY = re.compile(r",?\s+by\s+|\s+[-\N{EN DASH}\N{EM DASH}]\s+", re.IGNORECASE)


class Citations:
    """Takes the marks out of an answer as it streams: "Dune [b12]." → "Dune." and book 12.

    "[o5]" is an ornament, "[s7]" a spine nobody has confirmed. "[+Stoner | John Williams]" is a
    book they don't have, for the wish list; with ! for + it goes there at once, and with - it goes
    off it. "[b12 lent to Maria]" and "[b12 back]" are a loan they told about. Those are too useful
    to lose over a missing plus or the wrong brackets. The app's ``demo/librarian.ts`` reads the
    same marks (both are tested with ``tests/ai/loan_marks.json``).
    """

    _MARK = re.compile(
        r"\s*(?:\[\s*(?P<numbers>[bos]\d+(?:\s*[,;&]\s*[bos]?\d+)*)\s*\]"
        r"|\(\s*(?P<round>[bos]\d+(?:\s*[,;&]\s*[bos]?\d+)*)\s*\)"
        r"|[\[(]\s*(?P<lent>[bos]\d+(?:\s*[,;&]\s*[bos]?\d+)*)\s*[,:|]?\s*"
        r"(?P<loan>lent|lend|loaned|back|returned)\b(?:\s+out\b)?(?:\s+to\b)?\s*[:|]?\s*"
        r"(?P<to>[^\])\n]*?)\s*[\])]"
        r"|\[\s*(?P<more>[bos]\d+(?:\s*[,;&]\s*[bos]?\d+)*)\b[^\]\n]*\]"
        r"|\[\s*(?:[+!]\s*[+!]?|[-\u2013\u2014\u2212]|wish(?:\s?list)?\s*[:|])(?P<wish>[^\]\n]+)\]"
        r"|\(\s*(?:[+!]\s*[+!]?|wish(?:\s?list)?\s*[:|])(?P<wish_round>[^)\n]+)\)"
        r"|\[(?P<bare>[^\]\n|]+\|[^\]\n|]+)\])",
        re.IGNORECASE,
    )
    _PUT = re.compile(r"\s*[\[(]\s*\+?\s*!")
    _OFF = re.compile(r"\s*\[\s*[-\u2013\u2014\u2212]")
    # What may still become a mark.
    _OPEN = re.compile(
        r"\s*(?:\[[^\]\n]{0,200}|\(\s*(?:(?:[+!]|[bos]\d|wish)[^)\n]{0,200}|[bos]|w|wi|wis)?)?$",
        re.IGNORECASE,
    )

    def __init__(self, works: dict[str, int]) -> None:
        self._works = works
        self._held = ""

    def feed(self, text: str) -> Iterator[tuple[str, Any]]:
        """("text", words), ("book", work id), ("thing", item id), ("wish", {title, author}) and
        ("loan", {book, to}), which has no ``to`` when the book is back."""
        self._held += text
        yield from self._split(final=False)

    def finish(self) -> Iterator[tuple[str, Any]]:
        yield from self._split(final=True)

    def _split(self, *, final: bool) -> Iterator[tuple[str, Any]]:
        while mark := self._MARK.search(self._held):
            if before := self._held[: mark.start()]:
                yield "text", before
            self._held = self._held[mark.end() :]
            if wish := mark["wish"] or mark["wish_round"] or mark["bare"]:
                if (book := wished(wish))["title"]:
                    signs = {"put": self._PUT, "off": self._OFF}
                    done = {name: True for name, sign in signs.items() if sign.match(mark[0])}
                    yield "wish", book | done
                continue
            by_number = {n: w for w, n in self._works.items()}
            back = (mark["loan"] or "").lower() in ("back", "returned")
            to = None if back else mark["to"]
            named = mark["numbers"] or mark["round"] or mark["lent"] or mark["more"]
            for number in re.findall(r"\d+", named):
                if known := by_number.get(int(number)):
                    if known.startswith("item:"):
                        yield "thing", known.removeprefix("item:")
                    elif back or to:
                        yield "loan", {"book": known} | ({"to": to} if to else {})
                    else:
                        yield "book", known
        # Something that may still become a number waits for the rest.
        end = len(self._held) if final else self._OPEN.search(self._held).start()  # type: ignore[union-attr]
        if ready := self._held[:end]:
            self._held = self._held[end:]
            yield "text", ready
