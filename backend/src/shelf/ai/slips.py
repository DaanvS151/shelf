"""A slip of paper in a book: one line from the librarian who has something to say about it, and
sometimes a few words underneath from another.

How it should read is in docs/VOICES.md; what matters most of that is in ``INSTRUCTIONS``, because
a model only knows what it is told.
"""

from __future__ import annotations

import re
from collections.abc import Sequence
from dataclasses import dataclass
from typing import Annotated

from pydantic import BaseModel, Field
from pydantic_ai import Agent, ModelRetry, RunContext
from pydantic_ai.models import Model

from shelf.ai.personas import Persona, told
from shelf.ai.regards import regard

LONGEST = 160  # characters; more doesn't fit on the paper


@dataclass(frozen=True)
class Shape:
    told: str
    sentences: int
    longest: int = LONGEST

    def __str__(self) -> str:
        return f"{self.told} At most {self.longest} characters."

    def missed(self, text: str) -> bool:
        return len(text) > self.longest or len(re.findall(r"[.?](?=\s|$)", text)) > self.sentences


# Left alone, a model builds every slip the same: what happens in the book, a full stop, and what
# they once did themselves. So each one is told how it goes, and measured.
SHORT = Shape("A few words, ten at most.", 2, 65)
ONE = Shape(
    "One sentence about something in the book that they mind or like, and it stops.", 1, 110
)
LONG = Shape("One sentence that wanders on, with an and or a because in it.", 1)
TASTE = Shape("One thing in it that pleased them, or annoyed them. Not both.", 2, 110)
LENT = Shape("What somebody said who had this book before.", 2, 140)
SHAPES = (*[SHORT] * 2, *[ONE] * 3, *[LONG] * 3, *[TASTE] * 3, LENT)

INSTRUCTIONS = """\
You write one of the slips of paper that the librarians of a family leave in books: what somebody \
scribbles standing up, for the next one who takes the book out. It is a person who has read this \
book and has a pencil.

First choose who writes it: the one of the people below who would really have something to say \
about this book. Then write down what they would.

- How long it is and how it is built is said with each book, and it is measured. Asked for ten \
words you write ten: "The whale turns up with thirty pages to go." What doesn't fit is left out. \
No greeting, no signature, no opening, no end.
- Nearly always it is only about the book. Something small that is really in it: the cow in \
flannel, how often the nephew asks to go home. If the line fits another book as well, it is no good.
- Who writes shows in what they notice, like and can't stand. Not in their trade, a name from \
their own world, a famous scene of theirs or their way of being funny: that is a badge, and a \
plain good line that two of them could have written is better.
- A fact anybody could copy out of a summary is no slip. It is told by somebody, in their own \
words and temper: cross with the priest, sorry for the horse, bored by the war. They aren't \
always amusing, and don't say "I liked" or "couldn't stand" each time.
- These are worn out: what happens in the book and then "I once did the same" or "I would have"; \
a long sentence and then three words that shut the door; a silly summary of the plot; "nobody \
asks"; telling people where to start or what to notice.
- True. Never how it ends or who dies. Nothing about where the book stands.
- What gives a machine away: "it isn't this, it's that"; a moral or a neat line at the end; two \
halves that mirror each other; three of anything in a row; a rhetorical question; "reminds us", \
"lingers", "haunting", "gripping". No exclamation marks, no dashes, no catchphrases.
- About their own book they write "I", as somebody who was there.
- In Afrikaans only if the book is, and only by somebody who speaks it.

If you don't really know this book, or would be guessing from its title, set known to false. Most \
libraries have books that nobody has anything to say about, and an empty book is better than an \
invented line."""

_WRONG = re.compile(
    r"!|\u2014|\u2013|\bnot (?:just|only|merely)\b|\bless (?:a|an|about)\b|as i always say"
    r"|\b(?:haunting|gripping|luminous|masterful|unflinching|masterpiece|page-turner|must-read)\b"
    r"|\b(?:reminds? us|lingers?|stays? with you)\b",
    re.IGNORECASE,
)
# How a slip ends when there was nothing to say
_POINTS = re.compile(
    r"[.] (?:watch|see (?:who|how|what)|listen to|notice|read (?:on|what)|keep an eye|ask yourself)"
    r"\b",
    re.IGNORECASE,
)

Line = Annotated[str, Field(max_length=LONGEST)]


class SlipText(BaseModel):
    known: bool = Field(description="True only if you know this specific book")
    who: str = Field(default="", description="The key of whoever writes it")
    text: Line = Field(
        default="", description="The slip, no longer than its shape says; often ten words"
    )
    under: Line = Field(default="", description="What the other scribbles underneath, if asked for")


@dataclass(frozen=True)
class Asked:
    """One book, those who may write in it, and who reads it over their shoulder."""

    book: str
    people: Sequence[Persona]
    second: Persona | None = None
    agrees: bool = True
    before: Sequence[str] = ()  # the last slips, so that this one is different
    shape: Shape = ONE


def wrong_with(text: str) -> str | None:
    """What can be seen from the outside; the rest is taste."""
    if found := _WRONG.search(text):
        return f'"{found[0]}" gives a machine away'
    return None


_writer: Agent[Asked, SlipText] = Agent(
    deps_type=Asked, output_type=SlipText, instructions=INSTRUCTIONS, retries=2
)


@_writer.output_validator
def _in_order(ctx: RunContext[Asked], slip: SlipText) -> SlipText:
    shape = ctx.deps.shape
    if not slip.known:
        return slip
    if slip.who not in {p.key for p in ctx.deps.people}:
        raise ModelRetry("who must be the key of one of the people")
    if not slip.text.strip():
        raise ModelRetry("write the slip, or set known to false")
    if wrong_with(slip.under) and not wrong_with(slip.text) and ctx.last_attempt:
        return slip.model_copy(update={"under": ""})  # the line itself is good
    if reason := wrong_with(f"{slip.text} {slip.under}"):
        raise ModelRetry(f"{reason}. Write another line, don't mend this one")
    if not ctx.last_attempt and (shape.missed(slip.text) or _POINTS.search(slip.text)):
        raise ModelRetry(
            f"That was {len(slip.text)} characters and isn't the shape. {shape} Take one thing "
            "of it and leave the rest out, also what they think of it"
        )
    return slip


def _who(person: Persona, book: str) -> str:
    """The notes about their own book only in that book: elsewhere they come out as a badge."""
    if person.book and person.book in book:
        return told(person)
    return f"{person.character}\n\nA copy of {person.called} goes wrong {person.wrong}"


def _question(asked: Asked) -> str:
    parts = [f"The shape of this slip: {asked.shape}"]
    parts += [f"## {p.called} (key: {p.key})\n{_who(p, asked.book)}" for p in asked.people]
    if asked.before:
        lines = "\n".join(f"- {line}" for line in asked.before)
        parts.append(f"Slips in other books. Begin and build yours differently:\n{lines}")
    parts.append(f"The book:\n{asked.book}")
    if other := asked.second:
        mood = f"agrees {other.agrees}" if asked.agrees else f"disagrees {other.differs}"
        known = "\n".join(f"- {regard(other, p)}" for p in asked.people)
        parts.append(
            f"Another has read it and scribbles a few words underneath: {other.called}, who {mood} "
            "They add what else struck them. They don't correct, don't say a name, and don't pick "
            "up a word from the slip and turn it. Shorter than the slip, and no yes or no first."
            f"\n{_who(other, asked.book)}\n\n"
            f"What {other.called} makes of the others colours the tone and isn't said:\n{known}"
        )
    parts.append(f"Write the slip. {asked.shape}")
    return "\n\n".join(parts)


async def write_slip(asked: Asked, model: Model) -> SlipText | None:
    """The slip, or nothing when the model doesn't know the book."""
    slip = (await _writer.run(_question(asked), deps=asked, model=model)).output
    return slip if slip.known else None
