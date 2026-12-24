"""A short description for books no open database describes, written by a model.

Shown in the app with a "written by AI" mark, and only when the model says it knows the book.
"""

from __future__ import annotations

from pydantic import BaseModel, Field
from pydantic_ai import Agent
from pydantic_ai.models import Model

INSTRUCTIONS = """\
You write the back-cover note for a book in someone's home library: two or three plain
sentences on who it is about, where, and what goes wrong, or on what it explains. No praise, no
questions, and not a word about the ending.
Write in English, also for books in other languages.

Only write about a book you actually know. If you are not sure which book this is, or you
would be guessing from its title, set known to false and leave the note empty. A missing note
is fine; an invented one is not."""


class BookNote(BaseModel):
    known: bool = Field(description="True only if you know this specific book")
    note: str = Field(default="", description="Two or three sentences, or empty")


_agent: Agent[None, BookNote] = Agent(output_type=BookNote, instructions=INSTRUCTIONS, retries=2)


async def describe_book(
    title: str, authors: list[str], year: int | None, model: Model
) -> str | None:
    about = f"Title: {title}\nAuthor: {', '.join(authors) or 'unknown'}"
    if year:
        about += f"\nFirst published: {year}"
    result = await _agent.run(about, model=model)
    note = " ".join(result.output.note.split())
    return note if result.output.known and len(note) > 40 else None
