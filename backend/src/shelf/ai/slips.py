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

from shelf.ai.personas import Persona, heard, manner, told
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


# Told how a sentence should go, a model makes that one every time, and told why somebody picks up
# the pencil it writes the reason down. So this is only a measure, and the voice comes from the
# short things that each of them has along (``Persona.lines``).
SHORT = Shape("Ten words at most: hardly any paper left, so only what they think.", 2, 65)
ONE = Shape("One sentence, not a long one: what they think, and no scene.", 1, 110)
TWO = Shape("Two short sentences.", 2, 130)
MORE = Shape("Two or three sentences.", 3)
SHAPES = (*[SHORT] * 2, *[ONE] * 2, *[TWO] * 4, *[MORE] * 4)

# What the answer is, one with each book. Three kinds in one question were three times the plot.
WAYS = (
    "They have a weakness for somebody in it, or something against them, over one small thing "
    "that person says, wears, eats or pays. What it did to them stays out.",
    "They say what they know about it that isn't in it: how it was made, who takes it out, how "
    "that really goes.",
    "They are a little unfair about it, or about somebody in it.",
    "They grumble about it.",
)

INSTRUCTIONS = """\
You write one of the slips of paper that the librarians of a family leave in books: what somebody \
scribbles standing up, for the next one who takes the book out.

Each of the people below has slips of theirs along, from other books. Read those first, until you \
hear how each of them goes. Then one of the owners holds the book up to three of them: "And this \
one?" Whoever is asked has read it and says something back, and that is what goes on the paper. \
What happens in the book is no answer. On Romeo and Juliet:
- "The wall was twelve feet if it was an inch, and he did it in hose."
- "My youngest was the apothecary. She had four lines and a cough."
- "I would not let anybody under thirty near it."

Choose the one that is hardest to imagine from somebody else. What is on their other slips is used \
up, and so is how it was built.

- Small and certain: something in the book, or in how it came to be written, printed or sold, if \
that is what this person has eyes for. Somebody who hasn't read the book, reading this once and \
fast, knows at once what is meant: no riddles, no "he" without saying who, no second sentence that \
has to be worked out. Never how it ends or who dies. Nothing about this copy: the owners know it.
- It goes the way this person talks: how long the sentence is, how blunt or polite, the grammar \
and the words of their own time and place. Their trade, a name from their own world or a famous \
scene of theirs is a badge: leave it out.
- Sentences that are finished. No greeting, no signature, no exclamation marks, no dashes.
- They write "I", never their own name; about their own book too, as somebody who was there.
- In Afrikaans only if the book is, and only by somebody who speaks it.
- What gives a machine away: "it isn't this, it's that"; a moral or a saying; two halves that \
mirror each other; three of anything in a row; somebody's character summed up as in a review; a \
small thing somebody did at home because of the book.

If you don't really know this book, or would be guessing from its title, set known to false. Most \
libraries have books that nobody has anything to say about, and an empty book is better than an \
invented line."""

_WRONG = re.compile(
    r"!|\u2014|\u2013|\bnot (?:just|only|merely)\b|\bless (?:a|an|about)\b|as i always say"
    r"|\bpray (?:do|tell|don't)\b|\bmon ami\b"
    r"|\b(?:haunting|gripping|luminous|masterful|unflinching|masterpiece|page-turner|must-read)\b"
    r"|\b(?:reminds? us|lingers?|stays? with you)\b"
    r"|\b\w+in'(?!\w)|\bain't\b|\ball them\b|\bthem (?:boys|girls|lads)\b",
    re.IGNORECASE,
)
# What anybody could have written about anything: sent back once or twice, and then let through
_EMPTY = re.compile(
    r"\ba (?:good|great) deal\b|^(?:I put the book down|When I had (?:read|finished))\b"
    r"|\bdearly\b|\bI(?:'d| would) give (?:a lot|much|my)\b"
    r"|\bworth (?:ten|a dozen) of\b|\bI hold that\b|(?:^|[.] )Some \w+s are\b"
    r"|^(?:Old|Young|Poor) [A-Z]"
    r"|[.] (?:watch|see (?:who|how|what)|listen to|notice|read (?:on|what)|keep an eye"
    r"|ask yourself)\b|\bI(?:'m| am)(?: \w+)? (?:fond of|sorry for|cross with)\b"
    r"|\bI (?:liked|loved?) (?:that|the)\b"
    r"|\bI keep (?:looking|coming back)\b|\bmy eye\b|\bI look (?:at|for)\b|\bI watch\b"
    r"|\bI go back to\b|\bnobody\b[^.]{0,40}\basks?(?:ed)?\b"
    r"|^(?:That|Those) (?!is|was|were)\w+|^(?:People|Folks?|They|Everybody) (?:all )?(?:say|call)\b"
    r"|^(?:Did you|Do you|You (?:know|noticed)|You(?:'ll| will)? (?:remember|recall))\b"
    r"|\b(?:I needed that|that (?:stopped|did for) me|what (?:worried|stopped|got) me|get over)\b"
    r"|\bI(?:'ve| have) (?:known|met) \w+|\bI(?:'ve| have) seen (?:it|men|people|folk|women)\b"
    r"|\bcourage\b"
    r"|\bI(?:'ve)? had \w+ like that\b"
    r"|\bis what I\b|\bgets me\b"
    r"|\bI(?:'ve| have) (?:done|known|had|been) (?:that|it|one)\b"
    r"|\bfor (?:days|some chapters|a (?:whole |hundred )?(?:pages?|chapter))\b|\bso \w+ that I\b"
    r"|\bmy (?:gran|granny|uncle|aunt|cousin|nephew|niece|neighbour)\b",
    re.IGNORECASE,
)

# A long sentence, and then a few words that shut the door on it: "Thrifty." "About time."
_SHUT = re.compile(r"(?:\S+\s+){7,}\S+[.?] (?:\S+ ){0,2}\S+[.?]$")

Line = Annotated[str, Field(max_length=LONGEST)]


class SlipText(BaseModel):
    known: bool = Field(description="True only if you know this specific book")
    tries: list[str] = Field(
        default=[],
        description="What three different people say back, each as key: line",
    )
    who: str = Field(default="", description="The key of whoever wrote the best one")
    text: Line = Field(
        default="",
        description="The best one, read over, and no longer than was asked",
    )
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
    shape: Shape = TWO
    way: str = WAYS[0]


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
    if re.search(r"[^.?!'\"]$", slip.text.strip()):
        raise ModelRetry("The last sentence isn't finished")
    if reason := wrong_with(f"{slip.text} {slip.under}"):
        raise ModelRetry(f"{reason}. Write another line, don't mend this one")
    if ctx.last_attempt:
        return slip
    if any(re.search(rf"\b{p.called}\b", slip.text) for p in ctx.deps.people if p.key == slip.who):
        raise ModelRetry("Whoever writes it says I, and not their own name")
    if worn := _EMPTY.search(f"{slip.text} {slip.under}"):
        raise ModelRetry(f'"{worn[0]}" is worn out. Say another thing, another way')
    if shape.missed(slip.text) or _SHUT.search(slip.text):
        raise ModelRetry(
            f"That was {len(slip.text)} characters and isn't what was asked. {shape} Take one "
            "thing of it and leave the rest out, a last sentence that shrugs as well"
        )
    return slip


def _who(person: Persona, asked: Asked) -> str:
    """The notes about their own book only in that book: elsewhere they come out as a badge."""
    who = person.character.split("\n\nWhat you have said")[0]
    text = f"{who}\n\n{manner(person)}"
    if person.book and person.book in asked.book:
        text = told(person)
    slips = "\n".join(f"- {slip}" for slip in asked.left if slip.who == person.key)
    slips = f"\n\nSlips of theirs in other books here:\n{slips}" if slips else ""
    return f"{text}\n\n{heard(person)}{slips}"


def _question(asked: Asked) -> str:
    parts = [f"The length: {asked.shape}"]
    parts += [f"## {p.called} (key: {p.key})\n{_who(p, asked)}" for p in asked.people]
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
            f"{other.called} talks, about this book and what {other.called} looks at in it. It "
            "doesn't begin with a word of the slip or play with one, and says no name."
            f"\n{_who(other, asked)}\n\n"
            + (f"How that went in other books:\n{pairs}\n\n" if pairs else "")
            + f"What {other.called} makes of the others colours the tone and isn't said:\n{known}"
        )
    parts.append(
        f'"And this one?" Three of them say something back. {asked.way} The best goes on the '
        f"slip. {asked.shape} Read it over: where it first tells a scene and then what the writer "
        "thinks of it, only the second stays, if need be with a word about whom it is, and "
        "nothing comes from the last part of the book, also not underneath."
    )
    return "\n\n".join(parts)


async def write_slip(asked: Asked, model: Model) -> SlipText | None:
    """The slip, or nothing when the model doesn't know the book."""
    slip = (await _writer.run(_question(asked), deps=asked, model=model)).output
    return slip if slip.known else None
