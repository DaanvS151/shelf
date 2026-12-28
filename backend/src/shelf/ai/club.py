"""The book club: a talk that nobody has arranged.

One model that plays five people lets them speak in turn, each with a verdict of their own. So here
everybody is asked by themselves. Before a book is talked about each of them makes up their mind
about it, alone (``MIND``). One of them answers the question, as a librarian on their own would.
Then the others have heard it, and each says what they would say to that and how much they want to
(``REPLY``). Whoever wants to most gets the word, and the others hear that in turn, until nobody
has anything left to say. Who has been quiet lately needs to want it less (``QUIET``), and who has
talked a lot more (``MUCH``), or the bold ones would always win. Afterwards what has changed between
two of them is written down (``AFTER``), and they know it the next time. So nobody has decided who
agrees with whom: ``regards`` only says how it began between them.

Two of them also take somebody past the shelves. First it is looked up which books those two would
like to show, and what each makes of them (``PLAN``). Before each of those one of them says why they
stopped there (``STOP``), and from there on it goes as it does in the club (``REPLY`` with
``ROUND``).

The app leads the talk (``app/src/lib/club.ts``) and asks for one thing at a time. The preview gives
these same texts to Claude (``app/src/demo/club.ts``).
"""

from __future__ import annotations

import json
from collections.abc import Sequence
from typing import Any, Literal

from pydantic import BaseModel, Field
from pydantic_ai import Agent, ModelRetry, TextOutput
from pydantic_ai.models import Model
from pydantic_ai.settings import ModelSettings

from shelf.ai.personas import GUEST_MANNERS, MANNERS, Persona, company, heard, told
from shelf.ai.regards import regard

MIND = """\
{who}

The book is {book}.{about}

What do you honestly make of it, before anybody else has said a word? Judge it as you judge \
everything: by what you look at first in a book, and by what you have lived through. Out of ten \
books like this you would love two, enjoy three, shrug at three and dislike two. Which is this? \
Nearly every book has something in it for you and something against you, also when you are sure.

Answer as JSON and nothing else:
{{"feels": "loves" | "enjoys" | "shrugs" | "dislikes" | "loathes" | "doesn't know it",
"likes": the one person, scene or thing in it that you take to, in at most ten words,
"minds": the one that you mind or don't believe, in at most ten words,
"life": what in your own life that touches, in at most ten words, or "",
"cares": 0 to 5, how much you would want to talk about it}}
These are notes for yourself, not sentences to say. Only what is really in the book, and nothing \
from its second half. "doesn't know it" when you don't."""

REPLY = """\
{who}

# This evening

You are with {others}. Together you look after a family's books, and you have known each other for \
years. How you treat them, never something to say aloud:
{regards}{since}{thought}{screen}{house}{them}

# What was said

{talk}

# You

{everybody}{last} has just said: "{remark}"

Have you anything to say to that? Often you haven't, and you let the others talk. You have when \
that remark rubs you the wrong way, delights you, isn't true, is unkind to somebody, or leaves out \
what matters to you. \
What you think of the book yourself is no reason: that is a verdict beside theirs, and it can \
wait. You may be talked round by a good reason, or dig in. When the family only wanted a fact, a \
place or something done, or said hello, that is settled now and you have nothing to add. Somebody \
who is sad or in trouble gets kindness, and no quarrel over their head.

Answer as JSON and nothing else:
{{"say": what you say to {last}, or "" when it is nothing,
"wants": 0 to 5, how much you want to say it. 0: nothing to say. 1: only polite, or just your own \
verdict. 3: you would lean forward. 5: nobody could stop you}}

It is about that remark: you pick up one thing in it and object to it, laugh at it, turn it round, \
ask about it, or tell what it reminds you of. One short sentence, or at most thirty words, spoken, \
in your own way of talking, and not about your principles. Somebody who hasn't read the book hears \
it once and knows whom and what you mean. It doesn't end in a saying. Nothing from the second \
half of the book, unless they asked how it ends, no exclamation marks, no dropped letters, and \
nothing that was said already. The first words are what you object to, ask or remember, in words \
of your own, and not a nod to {last}."""

EVERYBODY = """\
They asked all of you, so this time everybody gives their own opinion, in a few words, unless \
somebody has said the same.

"""

# For somebody who has said less lately than the others, and for who has said more.
QUIET = """\
You have hardly said a word lately, and the others would like to hear you. A small thing counts, \
as long as it is yours: standing up for somebody they are hard on, or something you have seen.

"""
MUCH = """\
You have said a good deal lately, more than the others. So this time only something that nobody \
else here would say.

"""

VOTE = """\
{who}

# This evening

You are with {others}. Together you look after a family's books.{thought}{screen}{house}{them}

# What was said

{talk}

# You

They want a vote, and everybody votes without hearing the others. What is yours? Vote as you \
really would. If they don't say on what, it is what you last differed about.

Answer as JSON and nothing else:
{{"say": your vote first, then your reason, in one short sentence of at most fifteen words}}"""

SITTING = """\
# This evening

You are with {others}, who will speak for themselves. Say your own piece and no more than that: at \
most forty words, or seventy when you had to look something up and have to tell them what it is."""
# Right beside the question, where it isn't overlooked.
SHORT = (
    "(You are not alone tonight, so at most forty words this time, or seventy when you had to look "
    "something up.)"
)
THOUGHT = """

What you made of this book when you were alone with it, as notes. Never say them as they stand:
{thought}"""
SINCE = """

What happened between you on other evenings. It counts for more than how it began, and may come \
up in half a sentence when it fits:
{since}"""
SEEN = """

({screen})"""
HOUSE = """

Some of the books in this house, in case you would rather give them another. Whether they have one \
that isn't here you don't know:
{house}"""
THEM = """

What all of you know about the one who asks. It may change what you say, but don't recite it:
{them}"""

AFTER = """\
Below is a talk between a few people who look after a family's books, and somebody of that family \
("They"). The first ones have known each other for years and will meet again. What will two of \
them still remember of each other next month?

Of ten talks seven leave nothing: people tease and contradict each other all the time and have \
forgotten it by breakfast. Something is left when one of them was really talked round, was hurt, \
stood up for another, told something of their own life that the other didn't know, or when two \
found out that they love or can't stand the same thing.{since}

# The talk{book}

{talk}

Answer as JSON and nothing else:
{{"left": [] when nothing is left, or else a list with the one thing that is: \
{{"who": [two names], "what": what happened between them, in at most \
twenty plain words that say who did what}}}}
Only what was really said, and nothing they know already."""
KNOWN = """ What they remember already:
{since}"""

PLAN = """\
Two people who look after a family's books take somebody of that family past one of the \
bookcases, and stop at six books.

# {one}

{first}

# {two}

{second}

# How they get on

{regards}

# The books on these shelves

{books}{them}

# Which six?

Six that these two would like to show somebody, each going by what they look at first in a book \
and by what they have lived through. Only books that at least one of them can say something real \
about: who does what in it, or how it is written. They are six different stops. With two or three \
they are both fond of the book, each for something of their own. One is a book that only one of \
them has read, and the other is curious. One may be a book that neither can stand. Over one, or \
two at the most, they really differ. {one} is for three of them and {two} for the other three. \
Not two by the same writer, and not only the famous ones. If the family has read any of these, \
one or two of those, and for the rest books they haven't read.

Answer as JSON and nothing else, the books in the order of the list:
{{"stops": [{{"n": its number, "title": its title, "first": "{one}" or "{two}", "{one}": \
[feels, why], "{two}": [feels, why]}}]}}
first: who takes it off the shelf, and that one has read it. feels: "loves", "enjoys", "shrugs", \
"dislikes", "loathes" or "hasn't read it". why: what in the book does that to them, a person, a \
scene or a habit of the writer, or what they would like to know of it, in at most twelve words, \
as a note to themselves: "I" and never "he" or "she" for the one whose note it is. Nothing from \
the second half of a book."""

STOP = """\
{who}

# This walk

You and {others} look after a family's books, and you have known each other for years. Now the \
two of you take somebody of that family past their own bookcase, and stop at a few books. How you \
treat {others}, never something to say aloud:
{regards}{since}{them}

# What was said before the last books

{talk}

# You

Now you take {book} off the shelf, and they see it: the title needn't be said.{thought}{screen}

Why did you stop here? Tell them one thing that somebody does in it, so plainly that whoever \
hasn't read it sees it, and what you make of that. Two or three short sentences, at most forty \
words, spoken to them in your own way of talking. Your first words are about somebody in the book \
and what they do. That you are fond of it or can't stand it, they notice from how you tell it: \
never "I love it", "I enjoy", "I don't like". {others} has a say after you. Nothing from the \
second half of the book. No welcome, no "this one", no advice to read it, no exclamation marks, no \
saying at the end, and it doesn't begin the way anybody began before.

Answer as JSON and nothing else:
{{"say": what you say}}"""

# Instead of ``EVERYBODY``, for whoever goes past the shelves with somebody.
ROUND = """\
The two of you are taking them past their own bookcase, and stand before {book}. This time you do \
have something to say, and it needn't be an objection. When you are fond of it too, tell what they \
left out, or what it did to you. When you haven't read it, ask what you would really like to know. \
Only when you truly see it otherwise do you say so, by what somebody in the book does or how it is \
written. Never the words "I love it", "I enjoy" or "I don't like".

"""
WALK = "(Nothing yet: this is the first.)"

FLOOR = {"quiet": QUIET, "much": MUCH}
SAMPLE = 90  # titles of the house, for somebody who would rather give them another book


class Asked(BaseModel):
    """One thing the app wants to know of one of them, or of the talk as a whole."""

    what: Literal["mind", "reply", "vote", "after", "plan", "stop"]
    who: str = Field("", max_length=20)
    others: str = Field("", max_length=120)
    book: str = Field("", max_length=400)
    about: str = Field("", max_length=2000)
    talk: str = Field("", max_length=20_000)
    last: str = Field("", max_length=60)
    remark: str = Field("", max_length=4000)
    thought: str = Field("", max_length=600)
    since: str = Field("", max_length=4000)
    screen: str = Field("", max_length=4000)
    house: bool = Field(False, description="Whether titles of the house go along")
    everybody: bool = Field(False, description="Whether the question was for all of them")
    floor: Literal["quiet", "much", "round"] | None = Field(
        None, description="Said little lately, or a lot; or goes past the shelves with somebody"
    )
    books: str = Field("", max_length=40_000, description="What stands there, a numbered line each")


def words(asked: Asked, house: Sequence[str] = (), them: str = "") -> str:
    """The question as the model gets it. ``them``: what is known about the one who asks."""

    def part(text: str, value: str, name: str) -> str:
        return text.format(**{name: value}) if value else ""

    if asked.what == "after":
        book = f", about {asked.book}" if asked.book else ""
        since = part(KNOWN, asked.since, "since")
        return AFTER.format(since=since, book=book, talk=asked.talk)
    who = company(asked.who)[0]
    turn = len(asked.talk)
    if asked.what == "plan":
        other = company(asked.others)[0]
        return PLAN.format(
            one=who.called,
            two=other.called,
            first=told(who, turn),
            second=told(other, turn),
            regards=f"- {regard(who, other)}\n- {regard(other, who)}",
            books=asked.books,
            them=part(THEM, them, "them"),
        )
    member = f"{GUEST_MANNERS if who.book else MANNERS}\n\n# Who you are\n\n{told(who, turn)}"
    if asked.what == "mind":
        about = f" What the family's catalogue says of it: {asked.about}" if asked.about else ""
        return MIND.format(who=member, book=asked.book, about=about)
    others = [p for p in company(asked.others) if p is not who]
    voice = heard(who, turn, 3)
    parts = {
        "who": f"{member}\n\n{voice}" if voice else member,
        "others": names(others),
        "thought": part(THOUGHT, asked.thought, "thought"),
        "screen": part(SEEN, asked.screen, "screen"),
        "house": part(HOUSE, "; ".join(house), "house"),
        "them": part(THEM, them, "them"),
        "talk": asked.talk,
    }
    if asked.what == "vote":
        return VOTE.format(**parts)
    parts["regards"] = "\n".join(f"- {regard(who, other)}" for other in others)
    parts["since"] = part(SINCE, asked.since, "since")
    if asked.what == "stop":
        return STOP.format(**parts | {"talk": asked.talk or WALK, "book": asked.book})
    floor = (
        ROUND.format(book=asked.book) if asked.floor == "round" else FLOOR.get(asked.floor or "")
    )
    return REPLY.format(
        **parts,
        last=asked.last,
        remark=asked.remark,
        everybody=EVERYBODY if asked.everybody else floor,
    )


def names(people: Sequence[Persona]) -> str:
    *first, last = [p.called for p in people] or [""]
    return f"{', '.join(first)} and {last}" if first else last


def sitting_with(others: Sequence[Persona], thought: str = "", since: str = "") -> str:
    """What the one who answers first is told, instead of what stands in ``REPLY``."""
    text = SITTING.format(others=names(others))
    text += SINCE.format(since=since) if since else ""
    return text + (THOUGHT.format(thought=thought) if thought else "")


def _json(text: str) -> dict[str, Any]:
    try:
        found = json.loads(text[text.index("{") : text.rindex("}") + 1])
    except ValueError as exc:
        raise ModelRetry("Answer with the JSON and nothing else.") from exc
    return found if isinstance(found, dict) else {}


_agent: Agent[None, dict[str, Any]] = Agent(output_type=TextOutput(_json), retries=1, name="club")


async def ask_one(prompt: str, model: Model) -> dict[str, Any]:
    result = await _agent.run(
        prompt, model=model, model_settings=ModelSettings(temperature=0.8, max_tokens=2000)
    )
    return result.output
