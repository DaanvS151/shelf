"""A slip of paper in a book: what a librarian tells whoever takes it out, and sometimes a few words
underneath from another.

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

from shelf.ai.personas import Persona, manner, told
from shelf.ai.regards import regard

LONGEST = 240  # characters; more doesn't fit on the paper

INSTRUCTIONS = """\
You write one of the notes that the librarians of a family leave in books. Somebody takes the book \
off the shelf, finds the note, and has never read the book. After the note they know something \
that helps them decide: what it is about, what it is like to read, who would enjoy it, or which \
book to read before it.

These are good notes:
- Macbeth, by Granny: "Three witches tell a man that he's going to be king. His wife talks him \
into murdering the old king, and after that he has to keep on murdering. People blame the witches \
for it. I blame him and his wife."
- Lolita, by Vimes, who hates it: "The man who tells this has ruined a girl of twelve, and he uses \
beautiful sentences so that you'll feel sorry for him. I didn't. Clever people say it's a great \
book. I'd have locked him up on page one."
- A Memory of Light, by Nell: "This is the last of fourteen fantasy novels, and you'd be lost if \
you began here. Start with The Eye of the World, which you've got."
- Stardust, by Jo: "A boy promises to fetch a fallen star for the girl he loves. When he finds it, \
the star is a young woman with a broken leg, and she's furious with him. It's a fairy tale for \
grown-ups, and a funny one."

This is a bad one, because nobody can tell what it means or why it is there: "I started a \
catalogue of the books in the footnotes. I got to about forty."

- Two to four plain, whole sentences, 100 to 230 characters. Say who somebody is before you say \
anything about them.
- The person who writes has an opinion, and it shows in what they pick and in one thing they say. \
They may dislike the book: then the note says so and why. They talk the way they always do, \
without a saying of theirs and without a story about their own life.
- No hints, no riddles, no joke that has to be worked out, no moral at the end.
- Everything about the book is true and you are sure of it. Never how it ends.
- No greeting, no signature, no exclamation marks, no dashes. They write "I", never their own name.
- In Afrikaans only if the book is, and only by somebody who speaks it.

If you don't really know this book, or would be guessing from its title, set known to false. An \
empty book is better than an invented note."""

_WRONG = re.compile(
    r"!|\u2014|\u2013|\bnot (?:just|only|merely)\b|\bless (?:a|an|about)\b|as i always say"
    r"|\bpray (?:do|tell|don't)\b|\bmon ami\b"
    r"|\b(?:haunting|gripping|luminous|masterful|unflinching|masterpiece|page-turner|must-read)\b"
    r"|\b(?:reminds? us|lingers?|stays? with you)\b"
    r"|\b\w+in'(?!\w)|\bain't\b|\ball them\b|\bthem (?:boys|girls|lads)\b",
    re.IGNORECASE,
)
Line = Annotated[str, Field(max_length=LONGEST)]


class SlipText(BaseModel):
    known: bool = Field(description="True only if you know this specific book")
    who: str = Field(default="", description="The key of whoever writes it")
    text: Line = Field(default="", description="The note")
    under: Line = Field(default="", description="What the other scribbles underneath, if asked for")


@dataclass(frozen=True)
class Left:
    """A slip that is in another book already."""

    who: str
    text: str
    book: str = ""
    under: str = ""  # by whom, and what: "Nell: He paid cash."

    def __str__(self) -> str:
        return f'"{self.text}"{f" ({self.book})" if self.book else ""}'


@dataclass(frozen=True)
class Asked:
    """One book, those who may write in it, and who reads it over their shoulder."""

    book: str
    people: Sequence[Persona]
    second: Persona | None = None
    agrees: bool = True
    left: Sequence[Left] = ()  # their slips in other books: nothing shows better how they go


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
    if not slip.known:
        return slip
    if slip.who not in {p.key for p in ctx.deps.people}:
        raise ModelRetry("who must be the key of one of the people")
    if not slip.text.strip():
        raise ModelRetry("write the slip, or set known to false")
    if wrong_with(slip.under) and not wrong_with(slip.text) and ctx.last_attempt:
        return slip.model_copy(update={"under": ""})  # the line itself is good
    if re.search(r"[^.?!'\"]$", slip.text.strip()):
        raise ModelRetry("The last sentence isn't finished")
    if reason := wrong_with(f"{slip.text} {slip.under}"):
        raise ModelRetry(f"{reason}. Write another line, don't mend this one")
    if ctx.last_attempt:
        return slip
    if any(re.search(rf"\b{p.called}\b", slip.text) for p in ctx.deps.people if p.key == slip.who):
        raise ModelRetry("Whoever writes it says I, and not their own name")
    return slip


def _who(person: Persona, asked: Asked) -> str:
    """The notes about their own book only in that book: elsewhere they come out as a badge."""
    who = person.character.split("\n\nWhat you have said")[0]
    text = f"{who}\n\n{manner(person)}"
    if person.book and person.book in asked.book:
        text = told(person)
    slips = "\n".join(f"- {slip}" for slip in asked.left if slip.who == person.key)
    slips = f"\n\nSlips of theirs in other books here:\n{slips}" if slips else ""
    return f"{text}{slips}"


def _question(asked: Asked) -> str:
    parts = [f"## {p.called} (key: {p.key})\n{_who(p, asked)}" for p in asked.people]
    parts.append(f"The book:\n{asked.book}")
    if other := asked.second:
        mood = f"agrees {other.agrees}" if asked.agrees else f"disagrees {other.differs}"
        known = "\n".join(f"- {regard(other, p)}" for p in asked.people)
        pairs = "\n".join(
            f"- {slip} And under it, {slip.under}" for slip in asked.left if slip.under
        )
        parts.append(
            f"Another has read the slip and scribbles something underneath: {other.called}, who "
            f"{mood} It is said to whoever left the slip, as at a table and the way "
            f"{other.called} talks: one short sentence that anybody understands who has just read "
            "the note. It says no name."
            f"\n{_who(other, asked)}\n\n"
            + (f"How that went in other books:\n{pairs}\n\n" if pairs else "")
            + f"What {other.called} makes of the others colours the tone and isn't said:\n{known}"
        )
    parts.append(
        "Who of them has most to tell about this book? That one writes the note. Read it over as "
        "somebody who doesn't know the book: every sentence has to make sense at once."
    )
    return "\n\n".join(parts)


async def write_slip(asked: Asked, model: Model) -> SlipText | None:
    """The slip, or nothing when the model doesn't know the book."""
    slip = (await _writer.run(_question(asked), deps=asked, model=model)).output
    return slip if slip.known else None
