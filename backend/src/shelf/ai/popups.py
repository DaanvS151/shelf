"""A book as a pop-up book: three scenes of cut paper, with a sentence or two under each.

A model writes down in words what is in a scene, and the app cuts the paper (app/src/popup). So it
can only ask for what the app can cut: ``popup_words.json`` lists that, and is made by the app. A
word that isn't in it is left out and spoils nothing. What is told has to be right.

The preview asks Claude the same question.
"""

from __future__ import annotations

import json
import re
from collections.abc import Iterable
from dataclasses import dataclass
from pathlib import Path
from typing import Annotated, Any

from pydantic import (
    BaseModel,
    BeforeValidator,
    Field,
    ValidationError,
    ValidationInfo,
    field_validator,
)
from pydantic_ai import Agent, ModelRetry, RunContext, TextOutput
from pydantic_ai.models import Model

from shelf.ai.slips import wrong_with

WORDS: dict[str, Any] = json.loads(Path(__file__).with_name("popup_words.json").read_text())
# As in app/src/popup/recipe.ts and mood.ts.
SIDES = ("left", "middle", "right")
COLOURS = (
    *("red", "orange", "gold", "yellow", "green", "teal", "blue", "purple", "pink", "brown"),
    *("black", "grey", "white"),
)
SKINS = ("light", "brown", "dark")
TIMES = ("dawn", "day", "dusk", "night")
WEATHERS = ("clear", "cloudy", "rain", "snow", "fog", "wind", "storm")

OPENINGS = 3
FEWEST = 2
MOST = {"things": 4, "people": 3}  # in one opening; more and nobody can see what it is
SHORTEST, LONGEST = 40, 200  # characters

EXAMPLE = """\
{"openings": [
{"place": "parlour", "time": "night", "weather": "storm",
"things": [{"what": "treasure chest", "at": "right", "colour": "brown"}, \
{"what": "candle", "at": "left"}],
"people": [{"what": "boy", "at": "left", "colour": "green", "skin": "light"},
{"what": "old man", "at": "right", "colour": "blue", "skin": "light"}],
"say": "Jim Hawkins helps his mother in an inn by the sea. An old sailor pays him to look out for \
a man with one leg."},
{"place": "sea", "time": "dawn", "weather": "wind",
"things": [{"what": "ship", "at": "middle", "colour": "red"}, {"what": "barrel", "at": "left"}],
"people": [{"what": "sailor", "at": "right", "colour": "teal", "skin": "light"}],
"say": "Jim finds a treasure map in the old sailor's chest. A ship takes him to the island, and \
its cook has one leg."},
{"place": "forest", "time": "day", "weather": "clear",
"things": [{"what": "tree", "at": "left", "colour": "green"}, {"what": "goat", "at": "middle"}],
"people": [{"what": "boy", "at": "left", "colour": "green", "skin": "light"},
{"what": "man", "at": "right", "colour": "grey", "skin": "light"}],
"say": "Most of the sailors turn out to be pirates, and Jim runs off into the trees. There he \
finds a man who has been alone for three years."}
]}"""

QUESTION = (
    """\
Somebody is holding a book they haven't read. They open it in an app, and three scenes of cut \
paper stand up out of the page, one after the other, each with a sentence or two underneath. \
Afterwards they know what sort of story it is and whether they feel like reading it.

You choose what is in the scenes and write what stands underneath. The app cuts the paper. It can \
only cut what is in the lists below.

# The book

{title}, by {author}
Kind: {kinds}
What is known about it: {about}

# The three openings

1. Where it begins, and with whom.
2. What sets it going.
3. What they are up against. If little happens in the book, what it is like to read.

Everything comes from the first half of the book. Never say how it ends, and don't let on that \
there is a surprise.

A book that isn't a story, such as one about cooking, history, science or exercise, gets three \
things that are really in it: a dish and how it is made, something that happened, an experiment. \
Take three that are far apart, so that they show how much there is in it.

Everything is true. If you don't know this book, use only what is known about it above. If that \
tells you nothing either, answer {{"openings": []}}. An empty answer is better than invented scenes.

# What is in a scene

"place" is one of these, the one that comes nearest to where it happens in the book:
{places}

"time" is dawn, day, dusk or night. "weather" is clear, cloudy, rain, snow, fog, wind or storm. \
Both are as they are in the book, as far as it says. The three scenes have to look different from \
each other: each in another place, or at the least at another time of day.

"things" are two to four things that belong to this very scene, one of them big and one small, \
from this list:
{things}

"people" are one to three people who are there, from this list:
{people}
Take the word that fits their age and what they are. Somebody who comes back in another scene has \
the same word and the same colours again. When a book isn't a story there may be nobody.

"at" is left, middle or right. "colour" is what a thing is painted in or what somebody wears: red, \
orange, gold, yellow, green, teal, blue, purple, pink, brown, black, grey or white. "skin" is \
light, brown or dark, as in the book. If the book doesn't say, think of where it is set: in a \
South African or a Nigerian book most people are brown or dark.

# What stands underneath

"say" is one or two plain, whole sentences, 60 to 160 characters together, in the present tense. \
Tell it as a good picture book does, or a friend who has read it: who it is, by name, and what \
they do or what happens to them. Pick the thing that only happens in this book. It belongs to what \
can be seen in the scene, and somebody who knows nothing about the book understands it at once.

Always in English, also for a book in Afrikaans.

# A good one

For Treasure Island by Robert Louis Stevenson:
"""
    + EXAMPLE.replace("{", "{{").replace("}", "}}")
    + """

# A bad one

For the same book: "Young Jim is swept into a world of danger, greed and adventure, where he must \
learn whom to trust." That fits a hundred books. Nobody does anything in it that you could draw, \
and it ends with a lesson.

# Your answer

Answer with the JSON and nothing else, in the form of the good one.

Before you do, read your sentences over. None of them is a slogan, a question or a lesson. There \
is no exclamation mark and no dash in them, no row of three adjectives, no "in this book", and \
nothing like "but nothing is what it seems"."""
)

NOTHING_KNOWN = "nothing"
SOMEBODY = "an unknown writer"


def _find(word: Any, names: Iterable[str]) -> str | None:
    """The name in the list that is meant: "ships" is "ship", and "dark red" is "red"."""
    if not isinstance(word, str):
        return None
    asked = word.lower().strip()
    parts = re.split(r"[\s-]+", asked)
    known = set(names)
    for one in (asked, parts[-1], parts[0]):
        for found in (one, one.removesuffix("s")):
            if found in known:
                return found
    return None


def _one_of(names: Iterable[str]) -> BeforeValidator:
    return BeforeValidator(lambda word: _find(word, names))


Side = Annotated[str | None, _one_of(SIDES)]
Colour = Annotated[str | None, _one_of(COLOURS)]


class Thing(BaseModel):
    """``what`` stays as it was written: the app looks it up again and knows more words."""

    what: str
    at: Side = None
    colour: Colour = None


class Someone(Thing):
    skin: Annotated[str | None, _one_of(SKINS)] = None


class Opening(BaseModel):
    place: Annotated[str, _one_of(WORDS["places"])]
    time: Annotated[str | None, _one_of(TIMES)] = None
    weather: Annotated[str | None, _one_of(WEATHERS)] = None
    things: list[Thing] = []
    people: list[Someone] = []
    say: Annotated[str, Field(min_length=SHORTEST, max_length=LONGEST)]

    @field_validator("things", "people", mode="before")
    @classmethod
    def _what_can_be_cut(cls, told: Any, info: ValidationInfo) -> list[dict[str, Any]]:
        kind = str(info.field_name)
        names = [part for name in WORDS[kind] for part in (name, name.split()[-1])]
        every = [{"what": one} if isinstance(one, str) else one for one in _list(told)]
        there = [one for one in every if isinstance(one, dict) and _find(one.get("what"), names)]
        return there[: MOST[kind]]

    @field_validator("say", mode="before")
    @classmethod
    def _on_one_line(cls, told: Any) -> Any:
        return " ".join(told.split()) if isinstance(told, str) else told


class Recipe(BaseModel):
    """No openings at all: nobody knows this book."""

    openings: list[Opening]

    @field_validator("openings", mode="before")
    @classmethod
    def _in_a_place_we_have(cls, told: Any) -> Any:
        if not isinstance(told, list) or not told:
            return told
        there = [o for o in told if isinstance(o, dict) and _find(o.get("place"), WORDS["places"])]
        if len(there) < FEWEST:
            raise ValueError(f"at least {FEWEST} openings in a place that is in the list")
        return there[:OPENINGS]

    def kept(self) -> dict[str, Any]:
        """As it is stored and sent, without what is empty."""
        return self.model_dump(exclude_defaults=True)


def _list(told: Any) -> list[Any]:
    return told if isinstance(told, list) else []


@dataclass(frozen=True)
class Asked:
    """One book, and what is known about it."""

    title: str
    author: str = ""
    kinds: str = ""
    about: str = ""


def words(asked: Asked) -> str:
    """The question as the model gets it."""
    return QUESTION.format(
        title=asked.title,
        author=asked.author or SOMEBODY,
        kinds=asked.kinds or NOTHING_KNOWN,
        about=asked.about or NOTHING_KNOWN,
        places="\n".join(f"- {name}: {when}" for name, when in WORDS["places"].items()),
        things=", ".join(WORDS["things"]),
        people=", ".join(WORDS["people"]),
    )


def _read(text: str) -> Recipe:
    try:
        return Recipe.model_validate_json(text[text.index("{") : text.rindex("}") + 1])
    except ValidationError as exc:
        wrong = [f"{'.'.join(map(str, e['loc']))}: {e['msg']}" for e in exc.errors()]
        raise ModelRetry(f"{'; '.join(wrong)}. Answer with the whole JSON again.") from exc
    except ValueError as exc:
        raise ModelRetry("Answer with the JSON and nothing else.") from exc


_writer: Agent[None, Recipe] = Agent(output_type=TextOutput(_read), retries=2, name="popups")


@_writer.output_validator
def _in_order(ctx: RunContext[None], recipe: Recipe) -> Recipe:
    """Whoever can't leave out an exclamation mark after two tries may keep it: the story counts."""
    for opening in recipe.openings if not ctx.last_attempt else ():
        reason = "A question to the reader" if "?" in opening.say else wrong_with(opening.say)
        if reason:
            raise ModelRetry(
                f'{reason}, in: "{opening.say}" Write that one anew and answer with the whole '
                "JSON again."
            )
    return recipe


async def write_popup(asked: Asked, model: Model) -> Recipe:
    """The three scenes, or none when the model doesn't know the book."""
    return (await _writer.run(words(asked), model=model)).output
