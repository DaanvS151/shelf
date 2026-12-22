"""The detective: which books are these, when a first look could not tell?

A reader sees each photo once and each spine alone. The detective gets a whole shelf and may
look as often as it likes: it points along a spine and sees it straight and large, searches
book data, asks what else an author wrote, and lets the books explain each other. One volume
that can be read gives away the other two of a trilogy.

What it comes up with is an idea, not yet a fact. So there is a second step, the line-up. A
fresh pair of eyes gets the same spines, and for each a few titles in random order: the
detective's idea, its rivals and other books by the same author. It is not told which is which,
and "none of these" is always an answer. Only an idea that is picked out again counts for much.
"""

from __future__ import annotations

import logging
import random
import string
from collections.abc import Sequence
from dataclasses import dataclass, field
from typing import Any

from pydantic import BaseModel, Field
from pydantic_ai import Agent, BinaryContent, ModelRetry, RunContext, ToolReturn, UsageLimits
from pydantic_ai.exceptions import UnexpectedModelBehavior, UsageLimitExceeded
from pydantic_ai.models import Model

from shelf.ai.verifier import BookLookup, CatalogLookup
from shelf.domain.types import BookCandidate, ItemKind
from shelf.imaging.closer import Line, ShelfPicture
from shelf.imaging.io import encode_jpeg
from shelf.metadata.text import fold

logger = logging.getLogger(__name__)

DETECTIVE_VERSION = "detective-v2"
AT_ONCE = 14  # spines per run: more, and the last ones get less attention
PER_LINE_UP = 6  # spines a witness looks at in one go
OPTIONS = 5  # titles to choose from, besides "none of these"
LOOKS_EACH = 5  # looks and searches per spine, on average
ENOUGH = "That was the last look. Give your answer now, with what you have seen."
LIMITS = UsageLimits(request_limit=60, tool_calls_limit=200)  # for a model that doesn't listen

INSTRUCTIONS = """\
You are a book detective: bookseller, librarian and typographer in one. You work on photos of
shelves in a home library with English and Afrikaans books and some Dutch, French and German
ones: novels, fantasy, classics, cookery, science, religion, art, reference works, publishers'
sets. A quick reader left spines without a name. Work out as many as honestly possible.

Positions are millimetres, as on the rulers along the picture of the shelf. A spine is a line
from the middle of one end to the middle of the other, plus its thickness: for a standing book
from top to foot, for a lying one from left to right.

How to work:
1. Look at the whole shelf first. Which spines share a design: a publisher, a series, a set, an
   author? One volume that can be read often gives away its neighbours.
2. Look at each spine with look_at_spine. Where the outline is wrong, which is usual for books
   that lean, measure the two ends on the rulers yourself and use look_along.
3. Read letter by letter. Say what you really see, with ? for a letter you can't make out. Then
   think which book it can be. The number of letters and the shape of the words must fit, the
   size must fit the kind of edition, and the design the publisher and the period. Think of two
   or three rivals, and why it isn't them.
4. Check spelling and author with search_books, and an author's other titles with books_by. A
   clear title that no database knows is still a clear title: common for Afrikaans and old sets.
5. Not every strip is a book. A dim one against the side wall, with bands at the same heights as
   its neighbour, is a reflection; next to a spine you may see the cover or the pages of the same
   book.
6. Try again with hard ones: the other direction, one end at a time, standing up for words that
   are printed across. When it can't be read, say so. A wrong title makes somebody buy a book
   twice, or not at all.

confidence is the probability that title and author are both exactly right:
- 0.95: the letters of the title can be read;
- 0.85: most letters, or the shapes of the words, and with author, design and neighbours only
  one book is left;
- 0.7: likely, but a rival is possible;
- 0.5: a real idea, no more;
- lower: leave title empty and fill in what you do know, such as author, publisher or language.
Never raise it because a title would fit nicely. When only the author can be read, leave title
empty, unless it plainly is one volume sold under that name.

Give an answer for every number you are asked about, and a corrected line whenever the outline is
more than 3 mm off. Books marked as certain are there to help you; leave them out."""

LINE_UP_INSTRUCTIONS = """\
You are a careful witness. You see spines of books, photographed from some way off, each with a
few titles that somebody thinks it may be. Usually at most one is right, and often none is.
For each spine first write down the letters you can make out yourself, ? for unclear ones.
Then compare letter by letter: number of words, length of each word, tall and low letters,
where author and title stand. Choose a title only when what you see speaks for it and against
the others. If the picture could be any of them, or none, choose "none". confidence is the
probability that your choice is right."""


# ------------------------------------------------------------------------- what comes out


class Idea(BaseModel):
    title: str
    authors: list[str] = Field(default_factory=list)


class Clue(BaseModel):
    """What the detective makes of one spine. The first four have to be filled in: a model that
    may leave them out does, and then a title it read well counts for nothing."""

    seen: str = Field(description="Letters really seen, blocks apart with |, ? unclear")
    title: str | None = Field(description="In the language of the spine; null when unreadable")
    authors: list[str]
    confidence: float = Field(ge=0, le=1, description="That title and authors are both right")
    kind: ItemKind = ItemKind.BOOK
    subtitle: str | None = None
    volume: str | None = None
    set_name: str | None = None
    series: str | None = None
    publisher: str | None = None
    language: str | None = Field(default=None, description="ISO 639-1 code")
    contents: list[str] = Field(default_factory=list, description="Works listed on an omnibus")
    why: str = Field(default="", description="One plain sentence for the owner of the book")
    others: list[Idea] = Field(default_factory=list, description="Rivals that can't be excluded")
    line: tuple[float, float, float, float, float] | None = Field(
        default=None, description="Corrected x0, y0, x1, y1, thickness in mm"
    )

    def place(self) -> Line | None:
        return Line(*self.line) if self.line and self.line[4] > 0 else None


class Finding(Clue):
    n: int = Field(description="The yellow number of the spine")


class Overlooked(Clue):
    after_n: int | None = Field(default=None, description="It stands right after this number")


class ShelfFindings(BaseModel):
    about: str = Field(default="", description="What kind of shelf this is, in one line")
    items: list[Finding] = Field(default_factory=list)
    missed: list[Overlooked] = Field(
        default_factory=list, description="Books in the picture without a number, with their line"
    )
    same_book: list[list[int]] = Field(
        default_factory=list, description="Numbers that are one and the same book"
    )


class Choice(BaseModel):
    n: int
    letters: str = Field(description="What you can make out yourself, before choosing")
    choice: str = Field(description="The letter of the title, or none")
    confidence: float = Field(ge=0, le=1)


class LineUpAnswer(BaseModel):
    choices: list[Choice]


# --------------------------------------------------------------------------- looking around


@dataclass(frozen=True)
class OnShelf:
    """One numbered thing on the shelf, as far as it is known."""

    n: int
    line: Line
    how: str  # upright, flat, leaning...
    known: str | None = None  # certain, from close by or from a person
    guess: str | None = None  # from an earlier look
    colour: str | None = None

    def describe(self) -> str:
        line = self.line
        ends = f"({line.x0:.0f}, {line.y0:.0f}) to ({line.x1:.0f}, {line.y1:.0f})"
        text = f"{self.n}: {self.how}, {ends}, {line.length:.0f} long, {line.thick:.0f} thick"
        if self.colour:
            text += f", {self.colour}"
        if self.known:
            return f"{text}. Certain: {self.known}"
        return f"{text}. Earlier guess: {self.guess}" if self.guess else text


@dataclass
class Case:
    """Everything the detective can reach."""

    picture: ShelfPicture
    items: dict[int, OnShelf]
    books: BookLookup
    catalog: CatalogLookup | None = None
    searches: dict[str, list[BookCandidate]] = field(default_factory=dict)
    asked: list[int] = field(default_factory=list)  # the numbers this run is about
    looks: int = 0  # how many this run still has

    def spent(self) -> bool:
        """Counts a look. A model that keeps looking until it is cut off has no answer at all."""
        self.looks -= 1
        return self.looks < 0


def _photo(image: Any) -> BinaryContent:
    return BinaryContent(data=encode_jpeg(image, 88), media_type="image/jpeg")


def _brief(books: Sequence[BookCandidate]) -> list[dict[str, Any]]:
    out = []
    for b in books:
        entry = {
            "title": b.title,
            "subtitle": b.subtitle,
            "authors": b.authors[:3],
            "year": b.publish_year,
            "editions": b.popularity,
            "series": [f"{s.name} {s.position or ''}".strip() for s in b.series[:2]],
        }
        out.append({k: v for k, v in entry.items() if v})
    return out


def make_detective() -> Agent[Case, ShelfFindings]:
    agent: Agent[Case, ShelfFindings] = Agent(
        deps_type=Case,
        output_type=ShelfFindings,
        instructions=INSTRUCTIONS,
        retries=2,
        name="detective",
    )

    @agent.output_validator
    def complete(ctx: RunContext[Case], found: ShelfFindings) -> ShelfFindings:
        """Asks once more for what was skipped; what is still missing then stays unread."""
        if ctx.retry:
            return found
        left = sorted(set(ctx.deps.asked) - {f.n for f in found.items})
        unsure = [f.n for f in found.items if f.title and f.confidence == 0]
        if left:
            raise ModelRetry(f"Give an answer for these numbers too: {left}. Repeat the others.")
        if unsure:
            raise ModelRetry(
                f"You named {unsure} with confidence 0. Give the probability that the name is "
                "right, or leave the title null. Repeat the others."
            )
        return found

    @agent.tool
    def look_at_spine(ctx: RunContext[Case], n: int, upright: bool = False) -> ToolReturn | str:
        """A numbered spine, straight and large: once as it runs, once turned round.

        Args:
            n: The number in the picture of the shelf.
            upright: Show it standing instead, for words that are printed across the spine.
        """
        if ctx.deps.spent():
            return ENOUGH
        item = ctx.deps.items.get(n)
        if item is None:
            return f"There is no number {n}."
        return _view(ctx.deps.picture, item.line, upright=upright)

    @agent.tool
    def look_along(
        ctx: RunContext[Case],
        x0: float,
        y0: float,
        x1: float,
        y1: float,
        thickness: float,
        part_from: float = 0.0,
        part_to: float = 1.0,
        upright: bool = False,
    ) -> ToolReturn | str:
        """The picture along any line you point at, straight and large, in mm as on the rulers.

        Args:
            x0: Start of the line.
            y0: Start of the line.
            x1: End of the line. From start to end is the direction of reading.
            y1: End of the line.
            thickness: Across the line.
            part_from: To enlarge a stretch: where it starts, 0 to 1.
            part_to: Where the stretch ends, 0 to 1.
            upright: Show it standing, for words that are printed across the spine.
        """
        if ctx.deps.spent():
            return ENOUGH
        line = Line(x0, y0, x1, y1, thickness)
        if line.length < 5 or thickness < 2 or part_to - part_from < 0.05:
            return "That is too small to look at."
        return _view(ctx.deps.picture, line, part=(part_from, part_to), upright=upright)

    @agent.tool
    async def search_books(
        ctx: RunContext[Case], title: str | None = None, author: str | None = None
    ) -> list[dict[str, Any]] | str:
        """Search the open book databases by title, author, or both."""
        if ctx.deps.spent():
            return ENOUGH
        if not (title or author):
            return []
        return _brief((await _search(ctx.deps, title, author))[:8])

    @agent.tool
    async def books_by(ctx: RunContext[Case], author: str) -> list[str] | str:
        """Titles by one author, best known first, to compare with the words on a spine."""
        if ctx.deps.spent():
            return ENOUGH
        found = await _search(ctx.deps, None, author)
        return list(dict.fromkeys(b.title for b in found))[:40]

    @agent.tool
    async def search_my_library(ctx: RunContext[Case], query: str) -> list[dict[str, Any]] | str:
        """What this household has already, for instance other volumes of a set."""
        if ctx.deps.spent():
            return ENOUGH
        if ctx.deps.catalog is None:
            return []
        return _brief((await ctx.deps.catalog.search(query))[:6])

    return agent


def _view(
    picture: ShelfPicture,
    line: Line,
    *,
    part: tuple[float, float] = (0.0, 1.0),
    upright: bool = False,
) -> ToolReturn:
    detail = picture.detail(line)
    said = f"{detail:.1f} photo pixels per mm"
    if detail < 1:
        said += ": only large letters and the shapes of words survive"
    return ToolReturn(
        return_value=said, content=[_photo(picture.along(line, part=part, upright=upright))]
    )


async def _search(case: Case, title: str | None, author: str | None) -> list[BookCandidate]:
    key = f"{fold(title or '')}|{fold(author or '')}"
    if key not in case.searches:
        case.searches[key] = await case.books.search(title=title, author=author, isbn=None)
    return case.searches[key]


async def investigate(
    case: Case,
    wanted: Sequence[int],
    model: Model,
    *,
    agent: Agent[Case, ShelfFindings] | None = None,
) -> ShelfFindings:
    """Look into the numbers in ``wanted``, a handful at a time. What the first runs found
    helps the later ones."""
    agent = agent or make_detective()
    whole = _photo(case.picture.whole([(i.n, i.line) for i in case.items.values()]))
    plain = _photo(case.picture.whole())
    together = ShelfFindings()
    for start in range(0, len(wanted), AT_ONCE):
        batch = list(wanted[start : start + AT_ONCE])
        case.asked, case.looks = batch, 10 + LOOKS_EACH * len(batch)
        so_far = {f.n: f for f in together.items if f.title and f.confidence >= 0.7}
        listed = [
            f"{item.describe()}. You found: {so_far[item.n].title}"
            if item.n in so_far
            else item.describe()
            for item in case.items.values()
        ]
        prompt = [
            "The shelf with its numbers:",
            whole,
            "The same shelf without them:",
            plain,
            "What stands there:\n" + "\n".join(listed),
            f"Look into these numbers: {', '.join(map(str, batch))}. You have {case.looks} looks "
            "and searches in all: spend them where there is something to read.",
        ]
        try:
            result = await agent.run(prompt, model=model, deps=case, usage_limits=LIMITS)
        except (UsageLimitExceeded, UnexpectedModelBehavior) as exc:
            # These spines stay as they are. The others have nothing to do with it.
            logger.warning("the detective gave no answer about %s: %s", batch, exc)
            continue
        found = result.output
        together.about = together.about or found.about
        together.items += [f for f in found.items if f.n in batch]
        together.missed += [m for m in found.missed if not _is_there(m, case, together.missed)]
        together.same_book += [s for s in found.same_book if s not in together.same_book]
    return together


def _is_there(new: Overlooked, case: Case, others: Sequence[Overlooked]) -> bool:
    """Every run sees the whole shelf, so it may report the same overlooked book again."""
    line = new.place()
    if line is None:
        return True  # nobody could find it again
    lines = [i.line for i in case.items.values()] + [o.place() for o in others]
    return any(o is not None and same_place(line, o) for o in lines)


def same_place(a: Line, b: Line) -> bool:
    """Do two lines run through one book?"""
    middle = ((a.x0 + a.x1) / 2 - (b.x0 + b.x1) / 2, (a.y0 + a.y1) / 2 - (b.y0 + b.y1) / 2)
    turned = abs((a.x1 - a.x0) * (b.x1 - b.x0) + (a.y1 - a.y0) * (b.y1 - b.y0)) / max(
        a.length * b.length, 1e-6
    )
    apart = (middle[0] ** 2 + middle[1] ** 2) ** 0.5
    return turned > 0.85 and apart < 0.6 * min(a.thick, b.thick)


# ---------------------------------------------------------------------------- the line-up


@dataclass(frozen=True)
class Suspect:
    """One idea to test: the spine, the idea and what else it could be."""

    n: int
    line: Line
    idea: Idea
    rivals: tuple[Idea, ...] = ()


def _same(a: Idea, b: Idea) -> bool:
    return fold(a.title) == fold(b.title)


async def rivals_for(finding: Finding, case: Case, shelf: Sequence[Finding]) -> tuple[Idea, ...]:
    """Look-alikes for the line-up: the detective's own doubts, then other books by the author
    with a title about as long, then titles from elsewhere on the shelf."""
    assert finding.title is not None
    idea = Idea(title=finding.title, authors=finding.authors)
    pool = list(finding.others)
    if finding.authors:
        same_author = [
            Idea(title=b.title, authors=b.authors[:2] or finding.authors)
            for b in await _search(case, None, finding.authors[0])
        ]
        same_author.sort(key=lambda i: abs(len(i.title) - len(finding.title or "")))
        pool += same_author[:3]
    pool += [
        Idea(title=f.title, authors=f.authors)
        for f in sorted(shelf, key=lambda f: abs(len(f.title or "") - len(finding.title or "")))
        if f.title and f.n != finding.n
    ]
    rivals: list[Idea] = []
    for other in pool:
        if not _same(other, idea) and not any(_same(other, r) for r in rivals):
            rivals.append(other)
    return tuple(rivals[: OPTIONS - 1])


@dataclass(frozen=True)
class Verdict:
    """What the line-up said about one idea."""

    picked: bool  # the idea itself was chosen
    other: Idea | None  # another title was
    confidence: float
    letters: str


async def line_up(
    picture: ShelfPicture, suspects: Sequence[Suspect], model: Model, *, seed: str = ""
) -> dict[int, Verdict]:
    """Let a fresh pair of eyes choose, without knowing what was expected."""
    agent: Agent[None, LineUpAnswer] = Agent(
        output_type=LineUpAnswer, instructions=LINE_UP_INSTRUCTIONS, retries=2, name="line-up"
    )
    out: dict[int, Verdict] = {}
    for start in range(0, len(suspects), PER_LINE_UP):
        batch = suspects[start : start + PER_LINE_UP]
        prompt: list[Any] = []
        rows: dict[int, dict[str, Idea]] = {}
        for s in batch:
            options = [s.idea, *s.rivals]
            random.Random(f"{seed}:{s.n}:{s.idea.title}").shuffle(options)
            rows[s.n] = dict(zip(string.ascii_uppercase, options, strict=False))
            listed = "\n".join(
                f"{letter}. {o.title}" + (f" ({', '.join(o.authors[:2])})" if o.authors else "")
                for letter, o in rows[s.n].items()
            )
            prompt += [
                f"Spine {s.n}. {s.line.length:.0f} x {s.line.thick:.0f} mm.",
                _photo(picture.along(s.line)),
                f"Is it one of these?\n{listed}\nnone: none of these, or it can't be told",
            ]
        answer = (await agent.run(prompt, model=model)).output
        for c in answer.choices:
            suspect = next((s for s in batch if s.n == c.n), None)
            if suspect is None:
                continue
            chosen = rows[c.n].get(c.choice.strip().rstrip(".").upper()[:1])
            if c.choice.strip().lower().startswith("none"):
                chosen = None
            out[c.n] = Verdict(
                picked=chosen is not None and _same(chosen, suspect.idea),
                other=chosen if chosen is not None and not _same(chosen, suspect.idea) else None,
                confidence=c.confidence,
                letters=c.letters,
            )
    return out


def weigh(confidence: float, verdict: Verdict | None) -> float:
    """The detective's own confidence after the line-up. Two looks at one blurred photo aren't
    independent, so being picked out again helps a little; not being picked out hurts a lot."""
    if verdict is None:
        return min(confidence, 0.75)
    if verdict.picked:
        both = (confidence + verdict.confidence) / 2
        return round(min(0.97, max(confidence, min(both, confidence + 0.1))), 2)
    if verdict.other is not None:
        return round(min(confidence, 0.6) * (1 - 0.6 * verdict.confidence), 2)
    return round(confidence * (0.95 if confidence >= 0.93 else 0.7), 2)
