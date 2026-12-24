"""What a librarian makes of your taste, after a round through the books.

In the app somebody goes through their books and says of each what they thought of it (``/taste``).
At the end one librarian says in a few lines what that shows, and proposes up to four things to
remember. That is one question to the model, with everything they ever marked in it. Nothing is
remembered here: the app shows what was proposed, and only what they keep becomes a memory.

The preview asks Claude the same question (``app/src/demo/taste.ts``); both are tested with
``tests/ai/taste_lists.json``.
"""

from __future__ import annotations

from collections.abc import Sequence

from pydantic import BaseModel, Field

from shelf.ai.personas import GUEST_MANNERS, MANNERS, company, told
from shelf.services.library_view import LibraryView

QUESTION = """\
{who}

# This time

Somebody has gone through the books in their house and tapped what they thought of each one, so \
that you know what to give them next. You now say to them what you make of it.

# What they marked

{marks}

# What you knew already

{known}

# Your answer

Answer as JSON and nothing else:
{{"say": what you say to them,
"remember": [at most four things about their taste worth remembering]}}

"say" is two or three short sentences, at most 45 words together, spoken to them as "you", in your \
own way of talking. First what the books they loved have in common, then what doesn't go with \
them: what wasn't for them, or something in the list that doesn't fit the rest. Name one or two \
books in all that show it. Say it as what you see, not as a fact about them, and stop there.
- Look at what kind of story it is, where it happens and how it is told, not for a word like \
clever or dry, and not at the country a writer comes from: ask what the books they loved do that \
the others don't. Hold it against each loved book: what isn't true of one, you don't say of all.
- What you knew already is no news: say what else those books share.
- Only what the marks show, and more than one book shows it. When there are only a few marks, or \
they point everywhere, you say first that it is too early to tell, and then what you do see.
- "Read" says that they read it, not that they liked it. "Want to read" says that they are \
curious. Only "loved", "not for them" and stars are opinions. Giving up on one book says little.
- It is about books, never about what kind of person they are. No praise for their taste, no \
thanks, no numbers (not "the five you loved"), no question, no promise, and no book that isn't in \
the list.

"remember" is for all librarians, so in plain words, not in your own way of talking. Each is one \
fact about what they like to read or don't, in at most twelve words, without a name and without \
"they": it begins with a word like Likes, Prefers or Dislikes.
- It must help with a book they haven't seen yet: a kind of story, a time, a tone, a length, a \
writer they keep coming back to. Not that they loved one book: that is marked already.
- At least two books show each thing in it, loved or not for them, and not only read. One bad \
thriller and one bad romance are no dislike of either.
- What two books that weren't for them share is one of the facts, and begins with Dislikes.
- With fewer than four loved books, at most one fact about what they like: length or time, never a \
likeness you had to look for.
- Hold each against every book in the list: if it also fits one that wasn't for them, leave it \
out.
- Nothing twice, and nothing you knew already, also not in other words. Two good ones are better \
than four, and when the marks show nothing yet the list is []."""

NOTHING_YET = "Nothing."

# How a mark is called, in this order, and how many of them go along at most.
MARKS = (
    ("loved", "Loved", 60),
    ("not_for_me", "Not for them", 50),
    ("abandoned", "Gave up on", 20),
    ("read", "Read", 60),
    ("reading", "Reading now", 10),
    ("want", "Want to read", 40),
)


class Asked(BaseModel):
    """Who says it. What they marked and what is known about them, the server has itself."""

    who: str = Field("", max_length=20)


def words(who: str, view: LibraryView) -> str:
    """The question as the model gets it."""
    teller = company(who)[0]
    turn = len(view.states)
    manners = GUEST_MANNERS if teller.book else MANNERS
    return QUESTION.format(
        who=f"{manners}\n\n# Who you are\n\n{told(teller, turn)}",
        marks=marks(view) or NOTHING_YET,
        known=known(view) or NOTHING_YET,
    )


def marks(view: LibraryView) -> str:
    """Everything they said about their books, one line for every kind of answer."""
    told: dict[str, list[str]] = {key: [] for key, _, _ in MARKS}
    for work_id, work in view.works.items():
        state = view.states.get(work_id) or {}
        status, stars = state.get("status"), state.get("rating")
        if stars == 5 and status in (None, "read", "unread"):
            status, stars = "loved", None
        elif stars and status in (None, "unread"):
            status = "read"
        if status in told:
            by = "".join(f" by {name}" for name in view.author_names(work_id)[:1])
            told[status].append(f"{work['title']}{by}{f' ({stars} of 5 stars)' if stars else ''}")
    lines = [
        f"{name}: {'; '.join(_spread(told[key], most))}." for key, name, most in MARKS if told[key]
    ]
    return "\n".join(lines)


def known(view: LibraryView) -> str:
    return "\n".join(f"- {memory['text']}" for memory in view.snapshot.get("memories", []))


def _spread(titles: Sequence[str], most: int) -> Sequence[str]:
    """Of a long list some from everywhere in it, and not only the first letters of the alphabet."""
    return titles[:: -(-len(titles) // most)]
