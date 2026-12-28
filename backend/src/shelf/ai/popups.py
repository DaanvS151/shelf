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
from shelf.ai.web import Web, searching

WORDS: dict[str, Any] = json.loads(Path(__file__).with_name("popup_words.json").read_text())
# As in app/src/popup/recipe.ts and mood.ts.
SIDES = ("left", "middle", "right")
COLOURS = (
    *("red", "orange", "gold", "yellow", "green", "teal", "blue", "purple", "pink", "brown"),
    *("black", "grey", "white"),
)
SKINS = ("light", "brown", "dark")
FEELS = (
    *("glad", "sad", "afraid", "angry", "asleep", "stern", "amazed", "laughing", "shouting"),
    "crying",
)
TIMES = ("dawn", "day", "dusk", "night")
WEATHERS = ("clear", "cloudy", "rain", "snow", "fog", "wind", "storm")

OPENINGS = 3
FEWEST = 2
MOST = {"things": 4, "people": 3}  # in one opening; more and nobody can see what it is
MOST_LOOKS = 5
SHORTEST, LONGEST = 40, 240  # characters

EXAMPLE = """\
{"openings": [
{"place": "coast", "time": "dawn", "weather": "wind",
"things": [{"what": "sailing boat", "at": "left", "far": true}],
"people": [{"who": "the old sailor", "what": "old man", "at": "left", "colour": "blue", \
"skin": "light", \
"does": "looking out", "holds": "telescope", "looks": ["coat", "tricorne", "ponytail", "grey \
hair", "stout"]}, {"who": "Jim", "what": "boy", "at": "right", "colour": "green", "skin": \
"light", "does": "listening", "looks": ["short hair", "blond hair", "waistcoat"]}],
"say": "The old sailor at the inn stands on the cliffs all day with a telescope. If a man with one \
leg ever comes by, Jim Hawkins is to tell him at once."},
{"place": "harbour", "time": "day", "weather": "clear",
"things": [{"what": "parrot", "at": "right"}],
"people": [{"who": "Jim", "what": "boy", "at": "left", "colour": "green", "skin": "light", "does": \
"walking", "holds": "map", "looks": ["short hair", "blond hair", "waistcoat"]}, {"who": "Long \
John Silver", "what": "sailor", "at": "right", "colour": "purple", "skin": "light", "does": \
"talking", "feels": "laughing", "holds": "crutch", "looks": ["wooden leg", "tricorne", "tall", \
"blond hair", "coat"]}],
"say": "He dies and leaves a treasure map. The cook on the ship that sails to look for it has one \
leg, but Long John Silver is so clean and friendly that it can't be him."},
{"place": "island", "time": "dusk", "weather": "clear",
"things": [{"what": "goat", "at": "right"}],
"people": [{"who": "Jim", "what": "boy", "at": "left", "colour": "green", "skin": "light", "does": \
"frightened", "looks": ["short hair", "blond hair", "waistcoat"]}, {"who": "Ben Gunn", "what": \
"old man", "at": "middle", "colour": "brown", "skin": "light", "does": "kneeling", "feels": \
"glad", "looks": ["rags", "long beard", "white hair", "tousled hair", "barefoot"]}],
"say": "On the island somebody in rags comes out from behind the trees. He's been alone there for \
three years, and asks Jim if he happens to have a piece of cheese on him."}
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

Everything is true. Somebody who loves the book will read this, and notices every thing that isn't \
in it. What is known about it, above, goes before what you remember. Most books that people have \
at home you know well enough to tell what happens in them, with the names and the places. A detail \
you aren't sure of you leave out, and tell the scene without it. An empty answer, \
{{"openings": []}}, is only for a book that you don't know and about which nothing useful is known \
above either.

# What is in a scene

"place" is one of these, the one that comes nearest to where it happens in the book:
{places}

"time" is dawn, day, dusk or night. "weather" is clear, cloudy, rain, snow, fog, wind or storm. \
Both are as they are in the book, as far as it says. The three scenes have to look different from \
each other: each in another place, or at the least at another time of day. Not everything happens \
on a clear day. At dusk and at night a lantern, candle, torch, campfire or street lamp lights the \
people beside it, also when somebody holds it, and that is the loveliest light there is here.

"things" are one to three things that belong to this very scene. They stand, lie, fly or grow \
there as they really are: no signs or symbols, no part of a body, not what stands in such a place \
anyway, like a bed in a bedroom, no building inside a room, and not what somebody holds or sits \
on. Take them from this list:
{things}

"people" are one to three people who are there and have to do with each other. When a book isn't a \
story there may be nobody, or somebody who does it: a cook who cooks. Of each you say:
- "who": the name. Whoever comes back in another scene has the same name, the same "what" and the \
same looks again, so that they are known at once.
- "what": the word that fits their age and what they are. Teenagers aren't boys and girls any \
more. One of these: {people}
- "does": what they are doing at this very moment in what stands underneath, one of these: {does}. \
In each scene somebody does something else. Whoever is at a table, in bed, in a boat, driving \
or riding brings the table, the bed, the boat, the car or the horse along. "driving" is in a car \
of today, "driving an old car" in one from before 1950.
- "feels": what their face says: glad, sad, afraid, angry, asleep, stern, amazed, laughing, \
shouting or crying. Leave it out when it goes without saying.
- "holds": what is in their hand, if there is anything: {holds}. A small thing from the other list \
can be carried too.
- "looks": two to five words by which they are known, as in the book: hair, beard, glasses, hat, \
clothes, build. Two people in one book never look alike. From this list: {looks}
- "skin": light, brown or dark, as in the book. If the book doesn't say, think of where it is set: \
in a South African or a Nigerian book most people are brown or dark.
The crowds, couples, "soldiers", "children", "three dwarves" and other words for more than one are \
several people at once, and have no "does" or "holds". Take the crowd whose clothes fit the time.

"at" is left, middle or right. Two who talk or fight stand left and right: they look at each \
other. "colour" is what a thing is painted in or what somebody wears: red, orange, gold, yellow, \
green, teal, blue, purple, pink, brown, black, grey or white. People in one scene have different \
colours, and two who are together can have one each: "red, yellow". "far": true puts somebody \
or something further off, small, at the back: whoever is seen from a distance, or watches \
unnoticed. "large": true makes a thing much larger than it is, for a \
giant spider or the fish of a lifetime. "faces": left or right is for somebody who doesn't look to \
the middle: two who ride along together both face the same way. All three are rarely needed.

# What stands underneath

"say" is what is told there: 90 to 190 characters, in the present tense, and one moment, not \
a summary. Tell it as a friend does \
who has read the book, loves telling, and has it open on their knee.

- The three are one story. The second goes on where the first stopped, and the third makes it \
worse, stranger or closer.
- Let one thing lead to the next: because, so, until, while, when, which. Not two short statements \
one after the other. A long sentence may have a short one beside it.
- Begin where something is happening. Who somebody is comes along the way, and never as "X is a Y \
who lives in Z".
- Build each of the three on something that somebody in the book does or says to somebody else, \
and that is known above or that you remember for certain. Tell the one detail that somebody who \
has read it would tell at table: what was said, how many there were, what was in his pocket.
- The hour, the weather and the candle you choose for the picture are not facts about the book. In \
"say" they only come when they are in the book. No gestures, sounds or habits to round a scene off \
either, and no reason why somebody does a thing, unless you know it: what you add yourself is not \
in it.
- Notes are not scenes. Before somebody speaks, walks or brings something, ask yourself whether \
they can at that moment of the book: they may be ill, far away, dead or not there yet. What \
somebody thinks they don't say.
- The three tell three different things. No fact comes back in another one.
- A name alone says nothing to somebody who hasn't read it: the first time, say in a word or two \
who that is. "Then", "instead" and "until" are facts too: where you aren't sure what came first, \
don't say it.
- In each of the three somebody does or says something, in a quiet book as well. What goes on in \
somebody's head can't be cut out of paper.
- It sounds like the book: a funny one is told with a straight face, a frightening one quietly, a \
sad one plainly.
- Somebody who knows nothing about the book understands it at once. At most two new names in one \
scene. What it tells can be seen in the scene.

Always in English, also for a book in Afrikaans.

# A good one

For Treasure Island by Robert Louis Stevenson:
"""
    + EXAMPLE.replace("{", "{{").replace("}", "}}")
    + """

# Two bad ones

For the same book: "Young Jim is swept into a world of danger and greed, where he must learn whom \
to trust." That fits a hundred books. Nobody does anything in it that you could draw.

And: "Jim Hawkins helps his mother in an inn. An old sailor pays him to look out for a man." That \
is true, and as flat as a report.

# Your answer

Answer with the JSON and nothing else, in the form of the good one.

Before you do, read the three aloud, one after the other. Whatever sounds like a report or an \
advertisement you write again. There is no slogan, question or lesson in it, no exclamation mark, \
dash or semicolon, no row of three, no "in this book", no "soon", and nothing that promises more, \
like "but nothing is what it seems" or "and then everything changes"."""
)

LOOK_UP = """\
What happens in the first half of the book {title}, by {author}?

Look it up on the web: search for the title and the writer with the word "summary" or "plot", then \
for the opening chapters, and for reviews if there is no summary. Of a book that isn't a story, \
such as one about cooking, history or science, look for what is in it. Three or four searches are \
enough. If you find nothing in one language, try the language the book is written in.

Then write down, in plain notes in English and at most 350 words, what those pages say:
- who is in it, with names, ages, what they do, and what they look like if a page says so
- where and when it is set
- how things stand when the book begins: who is ill, dead, away or can't speak, who knows whom
- the first scene, and then what happens in the first half, in order, as exactly as the pages \
tell it: who does or says what to whom. The small exact things are worth most. Of a book that \
isn't a story: five or six things that are really in it, far apart, each with what is said about it.

If pages disagree, say so, and which of them knows the book best. \
Only what the pages say, or what you know for certain about this very book; no guesses, no praise. \
Not how it ends. Another book with the same title is not the one. If you find nothing about the \
book and don't know it either, answer with the one word: nothing"""

NOTHING_KNOWN = "nothing"
SOMEBODY = "an unknown writer"
MOST_NOTES = 4000  # characters


def _find(word: Any, names: Iterable[str]) -> str | None:
    """The name in the list that is meant: "ships" is "ship", and "dark red" is "red"."""
    if not isinstance(word, str):
        return None
    asked = word.lower().strip()
    parts = re.split(r"[\s-]+", asked)
    known = {name.lower(): name for name in names}
    for one in (asked, parts[-1], parts[0]):
        for found in (one, one.removesuffix("s")):
            if found in known:
                return known[found]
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
    far: Annotated[bool, BeforeValidator(lambda told: told is True)] = False
    large: Annotated[bool, BeforeValidator(lambda told: told is True)] = False


def _list(told: Any) -> list[Any]:
    return told if isinstance(told, list) else []


def _worn(told: Any) -> list[str]:
    """Only what can be cut; "a black skullcap" is "skullcap"."""
    found = [_find(one, WORDS["looks"]) for one in _list(told)]
    return list(dict.fromkeys(one for one in found if one))[:MOST_LOOKS]


def _colours(told: Any) -> str | None:
    """ "red, yellow" for two who are together: what the first wears, and the second."""
    found = [_find(one, COLOURS) for one in str(told or "").split(",")[:2]]
    return ", ".join(one for one in found if one) or None


class Someone(Thing):
    """``who`` ties the pages together: the same name looks the same on each of them."""

    colour: Annotated[str | None, BeforeValidator(_colours)] = None
    skin: Annotated[str | None, _one_of(SKINS)] = None
    who: str | None = None
    does: Annotated[str | None, _one_of(WORDS["does"])] = None
    feels: Annotated[str | None, _one_of(FEELS)] = None
    faces: Annotated[str | None, _one_of(("left", "right"))] = None
    holds: Annotated[
        str | None, BeforeValidator(lambda word: _find(word, (*WORDS["holds"], *WORDS["things"])))
    ] = None
    looks: Annotated[list[str], BeforeValidator(_worn)] = []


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


@dataclass(frozen=True)
class Asked:
    """One book, and what is known about it."""

    title: str
    author: str = ""
    kinds: str = ""
    about: str = ""
    found: str = ""
    """What was looked up about it: who is in it and what happens."""


def words(asked: Asked) -> str:
    """The question as the model gets it."""
    return QUESTION.format(
        title=asked.title,
        author=asked.author or SOMEBODY,
        kinds=asked.kinds or NOTHING_KNOWN,
        about="\n\n".join(one for one in (asked.about, asked.found) if one) or NOTHING_KNOWN,
        places="\n".join(f"- {name}: {when}" for name, when in WORDS["places"].items()),
        things=", ".join(WORDS["things"]),
        **{kind: ", ".join(WORDS[kind]) for kind in ("people", "does", "holds", "looks")},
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


_reader: Agent[None, str] = Agent(name="popup-look-up")


async def look_up(asked: Asked, model: Model, web: Web | None = None) -> str:
    """What happens in the book, from the web. Only its title and its writer leave the house.

    ``model`` comes from ``ModelRouter.searcher_for``: without ``web`` it searches by itself.

    Raises:
        WebSilent: If the web can't be reached.
    """
    question = LOOK_UP.format(title=asked.title, author=asked.author or SOMEBODY)
    how = searching(web, searches=4, pages=2, or_else=False)
    notes = (await _reader.run(question, model=model, **how)).output.strip()
    return "" if notes.strip(" .\"'").lower() == NOTHING_KNOWN else notes[:MOST_NOTES]


async def write_popup(asked: Asked, model: Model) -> Recipe:
    """The three scenes, or none when the model doesn't know the book."""
    return (await _writer.run(words(asked), model=model)).output
