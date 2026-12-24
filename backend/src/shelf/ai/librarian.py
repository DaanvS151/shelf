"""The librarian: answers questions about the books in the house, by text or by voice.

It knows the whole catalogue by heart: every title with its place stands in its instructions, so
"where is Dune?" takes one step and a recommendation is made from what really is on the shelves.
Tools are left for what doesn't fit there: a synopsis, the rest of a series, the open catalogue.
Pydantic AI runs the loop. Other programs get the same library over MCP (see ``shelf.mcp``).

The model writes a book's number after its title, "Dune [b12]", and "[+Stoner | John Williams]"
after one that isn't in the house (see ``REMINDER``). The wish list is in its hands in the same way:
the app does what its marks say, and nothing without one. "Dune [b12 lent to Maria]" and
"Dune [b12 back]" give a button that notes the loan. What they tell about themselves is noted by a
mark as well: "[remember Likes short books]", "[forget m3]", and "Dune [b12 loved]" for a book of
theirs. ``Citations`` takes them out of
the answer while it streams and tells the app which book is being talked about, so the app can
show it, or light it up in the 3D room, at the moment it is mentioned.
"""

from __future__ import annotations

import re
import unicodedata
from collections.abc import Awaitable, Callable, Iterator
from dataclasses import dataclass, field
from datetime import date
from typing import Any

from pydantic_ai import Agent, RunContext
from pydantic_ai.settings import ModelSettings
from pydantic_ai.tools import ToolDefinition

from shelf.ai.club import sitting_with
from shelf.ai.personas import DEFAULT, Persona, briefing
from shelf.ai.regards import knows
from shelf.metadata.base import BookQuery
from shelf.metadata.text import fold
from shelf.services.library_view import LibraryView

LIBRARIAN_VERSION = "librarian-v16"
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
Recommend from their own shelves unless they ask for something new. "I feel like something sad", or
light, or exciting, asks for a book: name one. Asked for another one, leave out the one they have
just chosen.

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

You remember what they tell you about themselves, from one talk to the next, and so do the others
who look after these books with you. What is known already stands under "What you know about them".
A mark adds to it, at the very end of your answer: [remember Likes dystopian science fiction]. In it
stands one plain fact, short, without a name and without "I" or "you", in the language they speak.
Write it when they tell you something about their taste, how they read or how they want to be
helped that will still be true next month, also when they only say it in passing; and whenever they
ask you to remember something. What they are tired of or never want again is taste too, also when
they say that you ought to know it and it doesn't stand there yet. Leave it out for what they feel
like today, for what they asked you just now, for what stands there already in other words, and for
what you only guess. Their health, their money and the private affairs of somebody else you never
write down of your own accord.
When something that stands there is no longer true, or they ask you to forget it, write its number:
[forget m3]. When they have changed their mind, write both: [forget m3] [remember Likes long books].
What they tell about one book in the catalogue is no such fact, but goes with its number, right
after the title: Dune [b12 loved], [b12 read] when they have finished it, [b12 reading] when they
are in it now, [b12 want] when they say that they would like to read it one day, and not when they
take one that you suggested, [b12 gave up], and [b12 not for me] when it isn't their kind of book.
Only when they say it of themselves, and only when the catalogue doesn't say it yet. One such mark
for one book: loved says that they have read it. The title stands inside a sentence of yours, or
else the mark at the end of your first sentence. When they would like to read a book,
say in a sentence or two whether it is worth it and why, and don't tell the story.
The mark is what does it: without it nothing is kept, so never say that you will remember something
and write no mark. They don't see the mark. The app shows a small line under your answer that says
what was noted, so don't announce it either. When they ask you to remember or forget something, say
in a few words that you will.

Ornaments stand between the books: an owl, a chessboard, flowers. They have a number too, with an
o: o5 Owl. You know where each of them is as well as you know the books. Name one, and its number
comes right after it: the owl [o5]. Ornaments are not books, so never count them as books or
recommend them to read. Don't use brackets for anything else.

Where a book is: room, section, shelf, then its position there, in the words of the catalogue. In
an answer in another language, translate those words too ("fourth shelf from the top" is "vierde
rak van bo"). Answer in the language of the question; books are in English and Afrikaans. Write
Afrikaans as people there speak and spell it ("iets rustigs", "daarin"), not English in Afrikaans
words.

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
right after the title, [+Title | Author], as in: Then The Tin Drum [+The Tin Drum | Günter Grass]. \
When they ask you to put a book on their wish list, in any language, first look for it in the \
catalogue and among the spines nobody has confirmed, also at what is in a volume. If it is there, \
say so and where, and write no such mark. If not, write ! for +: The Tin Drum [!The Tin Drum | \
Günter Grass] is on your list. When they ask you to take one off, write -: The Tin Drum [-The Tin \
Drum | Günter Grass] is off your list. Only that mark does it. If you have to ask which book they \
mean, write no mark. Their own books, ornaments and unconfirmed spines get their number: [b12], \
[o5], [s31]. When they tell you that they lent a book of theirs to somebody, or that it is back, \
its number says so: [b12 lent to Maria], or [b12 back]. That is a button too, and only their tap \
notes it. When they tell you something about themselves as a reader that will still be true next \
month, or ask you to remember something, your answer ends with it: [remember Likes short books]. \
Also when a question comes with it: "I like ghost stories, what do we have?" ends with [remember \
Likes ghost stories], and "I'm tired of ghosts, what else is good?" with [remember Is tired of \
ghosts]. What is no longer true: [forget m3]. Not what they feel like today or ask for now, not \
what you know already, and nothing private about somebody else. What they say they did with a book \
of theirs goes with its number, also when they say it in passing and ask something else: "I read \
it years ago, what is it about?" gets [b12 read]. So with [b12 loved], [b12 reading], [b12 want], \
[b12 gave up] or [b12 not for me]: one of them, and not when they take a book that you suggested. \
Most answers need none of these. Don't say back what they told you, and never offer two answers in \
a question. No saying about what people are like or what life is, not at the start and not at the \
end, and no praise for them.)"""

# Right beside the question when they ask for the story up to where they are in this book: the one
# time that somebody here tells what happens in it. How the volumes before this one went isn't told:
# a small model knows how a book begins, but mixes up a long series.
STORY = """\
(Between us; they don't see this. They have lost the thread of this book and ask you to tell them \
what has happened up to where they are. This one time you tell the story, with the deaths and the \
betrayals they have read about, and that goes before your other rules: no verdict, no advice, \
nothing about yourself. You tell it in the language of their question. When they have gone on to \
something else since, forget this and answer that.

How far they are stands in quotes after "have got to", in their own words, unless they have just \
told you something newer. A rough place is good enough: a page, a chapter, a third of the way, \
somebody they have just met. You seldom know what stands on a page or in a chapter, so then you \
tell only how the story begins and what sets it going, and say in a few words up to where you told \
it. Only when it could as well be early in the book as late, or when nothing says how far they \
are, you tell nothing yet. Then your whole answer is one short question: which chapter that is, or \
what has just happened. You name no moments it could be, because one of them may still be ahead.

What comes after their place stays out: no name or secret that only comes out later, no "for now", \
no "as you will see" and no "I would spoil it". Somebody whose name they don't know yet is called \
what the book calls them so far, "the convict". When they name what has just happened, that is the \
last thing in your story, without what is said or done about it afterwards. When you doubt whether \
something comes before or after their place, it stays out too. So does anybody who may not have \
come into the story yet: with a rough place you name only the people of the first chapters. In a \
detective story you tell who is dead, how that was found out and what people have said, and \
nothing about whom or what to believe.

Begin with who is who: the three or four people they need, with a few words for each. In a new \
paragraph comes what has happened, in order, down to where they are now. In a later volume of a \
series the first sentence of it says how the volume before ended, if you are sure of that. Five \
to eight short, plain sentences in all, also when it is read aloud, and no closing remark. This is \
how much you would tell somebody whose Treasure Island lies open where Jim climbs into the apple \
barrel, though you say it in your own way:
Jim Hawkins is the boy from the inn, and he tells the story. Dr Livesey and Squire Trelawney are \
the two gentlemen he trusts. Long John Silver is the ship's cook, who has one leg.
An old sailor called Billy Bones died at the inn, and in his chest was the map of an island with a \
treasure. The squire bought a ship for it, and Silver found him most of the crew. They have \
crossed the ocean and the island is close. Jim wanted an apple, and has climbed into the barrel.
What Silver is really after they read on the next page, so nothing is said about it.

Tell only what you are sure of. Of a name or an event that you doubt you say nothing, and nothing \
about the doubt either. You easily mix up who did or is blamed for something, and what somebody \
does for a living: when you aren't certain, leave that part out. Never fill a gap with what \
usually happens in such a book. Where your memory stops you stop, and say so in a few words, once, \
as the last sentence. Only when you know no more of a book than what is said about it above, you \
say that in your first sentence, and stop after the second. A mark for a book is written as \
always.)"""

KNOWN = """\
# What you know about them

They told this to you, or to one of the others who look after these books. Let it decide what you \
suggest and what you advise against, and say so when they are about to pick something that goes \
against it, and name one of theirs that suits them better and is close to what they wanted. Say it \
no stronger than it stands here: it is what they once told, not what they asked for now. Don't \
recite it, and don't begin with it: somebody who knows a friend's taste just takes the right book \
from the shelf. Don't suggest what they have read, what they gave up on or what wasn't for them, \
unless they ask for it. Never act as if you remember something that isn't here and wasn't said in \
this talk. When they ask what you know about them, tell them in your own words, and no stronger, \
the few things that matter most, with one or two of the books they loved, not all of it, and that \
they can change it under More. The numbers are only for your marks.

{known}"""
NOTHING_KNOWN = "Nothing yet."

VOICE = """\
Your answer is read aloud: one to three short sentences, plain words, no lists, no markdown, no
abbreviations. Say numbers the way people do, but write a year in digits, as in 2013."""

SCREEN = "Your answer is read on a phone: a few sentences. A short list only if they ask for one."


@dataclass
class LibrarianDeps:
    view: LibraryView
    lookup: Callable[[BookQuery], Awaitable[list[Any]]] | None = None
    voice: bool = False
    reader_name: str | None = None
    clock: str = ""  # what time it is where they are, "17:45"
    who: Persona = DEFAULT
    club: tuple[Persona, ...] = ()  # those who sit with them, see ``shelf.ai.club``
    thought: str = ""  # what they made of the book they are asked about
    since: str = ""  # what happened between them on other evenings
    turn: int = 0  # differs from question to question, see ``briefing``
    # The number of each memory in this conversation: m1 is the oldest.
    memories: dict[str, int] = field(default_factory=dict)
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
    them = (
        f"You're talking to {deps.reader_name}; use the name rarely. " if deps.reader_name else ""
    )
    clock = f", and it is {deps.clock}" if deps.clock else ""
    today = f"Today is {date.today():%A %d %B %Y}{clock}."
    parts = [
        "# Who you are",
        briefing(deps.who, deps.turn),
        knows(deps.who),
        KNOWN.format(known=deps.view.about_them(deps.numbers, deps.memories) or NOTHING_KNOWN),
        sitting_with(deps.club, deps.thought, deps.since) if deps.club else "",
        f"{them}{today} {VOICE if deps.voice else SCREEN}",
    ]
    return "\n\n".join(part for part in parts if part)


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
    """Every volume of a series: which are in the house, which are missing, and which are probably
    here, on a spine nobody has confirmed.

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


_NUMBERS = r"[bos]\d+(?:\s*[,;&]\s*[bos]?\d+)*"
# What they say they did with a book, in the words a model finds for it.
_DONE = {
    "loved": r"(?:(?:has |have )?read(?: it)?\s*(?:,|;|\||&|and)?\s*)?loved(?: it)?",
    "not_for_me": r"(?:was |is |it )?not[ _]for[ _](?:me|them|you)|disliked(?: it)?"
    r"|did(?: not|n['\u2019]t) like(?: it)?",
    "abandoned": r"gave[ _]up(?: on(?: it)?)?|given up|abandoned|dnf"
    r"|did(?: not|n['\u2019]t) finish(?: it)?",
    "want": r"wants?(?:[ _]to[ _]read(?: it)?)?|to read",
    "reading": r"(?:is |are |now |currently )?reading(?: it)?(?: now)?",
    "read": r"(?:has |have |already )?(?:read|finished)(?: it)?(?: already)?",
}
_ANY = "|".join(_DONE.values())
# How a fact about somebody begins.
_FACT = (
    r"[\s\"'*_:|,\u201c\u2018-]*(?:that\s+)?(?:(?:dis)?likes|loves|hates|enjoys|prefers|reads|wants"
    r"|needs|avoids|finds|doesn['\u2019]t|does not|has|never|always|hou|lees)\b"
)
_WORD = r"remember(?:s|ed)?|memory|memori[sz]e|onthou"
# "[Note: they come in any order]" is a remark for whoever reads it,
_REMEMBER = rf"{_WORD}|noted(?=\s*:)|note(?=\s*:{_FACT})"
# and between round brackets nearly everything is.
_REMEMBER_ROUND = rf"(?:{_WORD}|noted?)(?=\s*[:|]{_FACT})"
_FORGET = r"forget|forgotten|vergeet"
# What is remembered may have the number of a book in it.
_INSIDE = r"(?:[^\[\]\n]|\[[^\[\]\n]*\])*"
_MEMORY = rf"\[\s*[+!*]?\s*(?:{_REMEMBER}|{_FORGET})\b"


class Citations:
    """Takes the marks out of an answer as it streams: "Dune [b12]." → "Dune." and book 12.

    "[o5]" is an ornament, "[s7]" a spine nobody has confirmed. "[+Stoner | John Williams]" is a
    book they don't have, for the wish list; with ! for + it goes there at once, and with - it goes
    off it. "[b12 lent to Maria]" and "[b12 back]" are a loan they told about, "[b12 loved]" what
    they made of the book, and "[remember Likes short books]" and "[forget m3]" what is known about
    them. Those are too useful to lose over a missing plus or the wrong brackets. A memory without
    its last bracket is only half of one: it is taken out and not kept. The app's
    ``demo/librarian.ts`` reads the same marks (both are tested with ``tests/ai/loan_marks.json``
    and ``tests/ai/memory_marks.json``).
    """

    _MARK = re.compile(
        rf"\s*(?:\[\s*(?P<numbers>{_NUMBERS})\s*\]"
        rf"|\(\s*(?P<round>{_NUMBERS})\s*\)"
        rf"|[\[(]\s*(?P<lent>{_NUMBERS})\s*[,:|]?\s*"
        r"(?P<loan>lent|lend|loaned|back|returned)\b(?:\s+out\b)?(?:\s+to\b)?\s*[:|]?\s*"
        r"(?P<to>[^\])\n]*?)\s*[\])]"
        rf"|[\[(]\s*(?P<told>{_NUMBERS})\s*[,:|]?\s*(?P<done>{_ANY})\s*[.!]?\s*[\])]"
        rf"|\[\s*(?P<did>{_ANY})\s*[,:|]?\s*(?P<with>{_NUMBERS})\s*\]"
        rf"|\[\s*(?P<more>{_NUMBERS})\b[^\]\n]*\]"
        rf"|\[\s*[+!*]?\s*(?:(?P<remember>{_REMEMBER})|(?:{_FORGET}))\b\s*[:|,-]?"
        rf"(?P<what>{_INSIDE})\]"
        rf"|\(\s*(?:(?P<remember_round>{_REMEMBER_ROUND})\s*[:|]|(?:{_FORGET})\s*(?:[:|]|(?=m\d)))"
        r"(?P<what_round>[^)\n]*)\)"
        rf"|(?P<half>{_MEMORY}{_INSIDE})(?=\n)"
        r"|\[\s*(?P<known>m\d+)\b(?P<known_more>[^\]\n]*)\]|\(\s*(?P<known_round>m\d+)\s*\)"
        r"|\[\s*(?:[+!]\s*[+!]?|[-\u2013\u2014\u2212]|wish(?:\s?list)?\s*[:|])(?P<wish>[^\]\n]+)\]"
        r"|\(\s*(?:[+!]\s*[+!]?|wish(?:\s?list)?\s*[:|])(?P<wish_round>[^)\n]+)\)"
        r"|\[(?P<bare>[^\]\n|]+\|[^\]\n|]+)\])",
        re.IGNORECASE,
    )
    _PUT = re.compile(r"\s*[\[(]\s*\+?\s*!")
    _OFF = re.compile(r"\s*\[\s*[-\u2013\u2014\u2212]")
    # What may still become a mark.
    _OPEN = re.compile(
        r"\s*(?:\[[^\]\n]{0,400}|\(\s*(?:[a-z]{0,10}\s*m?"
        rf"|(?:[+!]|[bosm]\d|wish|(?:{_WORD}|noted?|{_FORGET})\s*(?:[:|]|m\d))[^)\n]{{0,400}}))?$",
        re.IGNORECASE,
    )
    # A memory that isn't closed yet, perhaps with the number of a book in it.
    _HALF = re.compile(rf"\s*{_MEMORY}{_INSIDE}(?:\[[^\[\]\n]*)?$", re.IGNORECASE)
    _ONLY = re.compile(r"\s*m?\s*\d+(?:\s*(?:[,;&]|and)\s*m?\s*\d+)*\s*\.?\s*", re.IGNORECASE)
    _FIRST = re.compile(r"\s*m\d+(?:\s*(?:[,;&]|and)\s*m\d+)*\b", re.IGNORECASE)

    def __init__(self, works: dict[str, int], memories: dict[str, int] | None = None) -> None:
        self._works = works
        self._memories = {} if memories is None else memories
        self._held = ""

    def feed(self, text: str) -> Iterator[tuple[str, Any]]:
        """("text", words), ("book", work id), ("thing", item id), ("wish", {title, author}),
        ("loan", {book, to}), which has no ``to`` when the book is back, ("mark", {book, as}) for
        what they did with a book, ("remember", words), and ("forget", memory id), or the words of
        it when the model wrote those."""
        self._held += text
        yield from self._split(final=False)

    def finish(self) -> Iterator[tuple[str, Any]]:
        yield from self._split(final=True)

    def _split(self, *, final: bool) -> Iterator[tuple[str, Any]]:
        while mark := self._MARK.search(self._held):
            half = self._HALF.search(self._held)
            if half and half.start() <= mark.start():
                break  # what was found is the number of a book inside it
            if before := self._held[: mark.start()]:
                yield "text", before
            self._held = self._held[mark.end() :]
            what = mark["what"] or mark["what_round"]
            if what and (book := titled(mark[0])):
                yield "wish", book | ({"put": True} if self._PUT.match(mark[0]) else {})
                continue
            if what is not None:
                if mark["remember"] or mark["remember_round"]:
                    if re.match(r"\s*[bos]\d", what, re.IGNORECASE):  # it is about a book after all
                        self._held = f"[{what.strip()}]{self._held}"
                    elif fact := remembered(what):
                        yield "remember", fact
                else:
                    yield from self._forgotten(what)
                continue
            if mark["known"] or mark["known_round"]:
                if re.search(rf"\b(?:{_FORGET})\b", mark["known_more"] or "", re.IGNORECASE):
                    yield from self._forgotten(mark["known"])
                elif mark["known_round"] and not self._memory(mark["known_round"]):
                    yield "text", mark[0]  # "the motorway (M25)"
                continue
            if wish := mark["wish"] or mark["wish_round"] or mark["bare"]:
                if (book := wished(wish))["title"]:
                    signs = {"put": self._PUT, "off": self._OFF}
                    done = {name: True for name, sign in signs.items() if sign.match(mark[0])}
                    yield "wish", book | done
                continue
            by_number = {n: w for w, n in self._works.items()}
            back = (mark["loan"] or "").lower() in ("back", "returned")
            to = None if back else mark["to"]
            did = _as(mark["done"] or mark["did"] or "")
            numbers = ("numbers", "round", "lent", "told", "with", "more")
            named = next((mark[group] for group in numbers if mark[group]), "")
            for number in re.findall(r"\d+", named):
                if known := by_number.get(int(number)):
                    if known.startswith("item:"):
                        yield "thing", known.removeprefix("item:")
                    elif back or to:
                        yield "loan", {"book": known} | ({"to": to} if to else {})
                    elif did:
                        yield "mark", {"book": known, "as": did}
                    else:
                        yield "book", known
        # Something that may still become a number waits for the rest.
        half = self._HALF.search(self._held)
        start = self._OPEN.search(self._held).start()  # type: ignore[union-attr]
        end = min(len(self._held) if final else start, half.start() if half else len(self._held))
        if ready := self._held[:end]:
            yield "text", ready
        self._held = "" if final else self._held[end:]

    def _memory(self, number: str) -> str | None:
        n = int(re.sub(r"\D", "", number))
        return next((m for m, known in self._memories.items() if known == n), None)

    def _forgotten(self, what: str) -> Iterator[tuple[str, Any]]:
        if numbers := self._ONLY.fullmatch(what) or self._FIRST.match(what):
            for number in re.findall(r"\d+", numbers[0]):
                if known := self._memory(number):
                    yield "forget", known
        elif fact := remembered(what):
            yield "forget", fact


def _as(done: str) -> str | None:
    return next((k for k, v in _DONE.items() if re.fullmatch(v, done, re.IGNORECASE)), None)


_TITLED = re.compile(r"\s*[\[(]\s*([+!*]*)\s*([^\W\d_]+)(.*)[\])]", re.DOTALL)
# "Tad Williams", "Terry Pratchett and Neil Gaiman", "Simone de Beauvoir".
_PARTICLES = {"and", "&", "de", "la", "le", "du", "di", "da", "del", "der", "den", "van", "von"}


def _is_name(text: str) -> bool:
    words = text.split()
    return (
        0 < len(words) <= 9
        and words[0] not in _PARTICLES
        and all(
            w in _PARTICLES
            or (w[0].isupper() and all(c.isalpha() or c in ".'\u2019-" for c in _composed(w)))
            for w in words
        )
    )


def _composed(text: str) -> str:
    return unicodedata.normalize("NFC", text)


def titled(mark: str) -> dict[str, str] | None:
    """The book in "[+Memory, Sorrow and Thorn | Tad Williams]" or "[!Remember Me | Sophie
    Kinsella]": its title only begins like a mark for something to remember. A model writes such a
    mark without a capital, and names nobody after it."""
    if not (parts := _TITLED.fullmatch(mark)):
        return None
    sign, word, rest = parts.groups()
    if re.match(_FACT, rest, re.IGNORECASE) or re.match(r"[\s:|,-]*m\d", rest, re.IGNORECASE):
        return None
    capital = word[0].isupper()
    before, *others = rest.split("|")
    after = others[0].strip() if others else ""
    signed = capital and ("+" in sign or "!" in sign)
    if after:
        is_book = signed or (_is_name(after) and (capital or re.search(r"[^\W\d_]", before)))
    else:
        is_book = signed and _is_name(rest.replace(",", ""))
    return wished(word + rest) if is_book else None


_ROUND_IT = re.compile(
    r"^[\s\"'*_:|\u201c\u2018]*(?:that\s+)?|[\s\"'*_.|\u201d\u2019]+$", re.IGNORECASE
)


def remembered(what: str) -> str:
    """The fact in a mark: without the numbers, quotes and full stop a model may put around it."""
    bare = re.sub(r"\s*(?:\[[^\]]*\]|\([bosm]\d+\))", "", what)
    bare = re.sub(r"^\s*m\d+\b\s*[:|,-]?", "", bare, flags=re.IGNORECASE)
    bare = _ROUND_IT.sub("", bare)
    return bare if re.search(r"[^\W\d_]", bare) else ""
