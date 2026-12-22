"""Quick look: which books are in this picture? For the bookshop and for a book in the hand.

Speed matters more here than on a shelf scan: someone is standing in a shop with a book in
one hand. One model call, only what is needed to recognise the books, no second look.
"""

from __future__ import annotations

from pydantic import BaseModel, Field
from pydantic_ai import Agent, BinaryContent
from pydantic_ai.models import Model
from pydantic_ai.settings import ModelSettings

from shelf.ai.schemas import NormBox

LENS_VERSION = "lens-v1"
MAX_BOOKS = 15

INSTRUCTIONS = f"""\
You recognise books in a photo taken with a phone: a cover held up to the camera, a barcode
side, or a shelf or table in a bookshop.

List the books whose title you can read, the most prominent first, at most {MAX_BOOKS}. If one
book clearly is the subject (held in a hand, filling the picture), list only that one.
Copy title and author as printed, but in normal capitals; leave out slogans, prices and
"bestseller" stickers. Give the series and volume when they are printed or you are certain.
Give the ISBN when you can read it, also from under a barcode. Never guess a book from its
colours; leave it out instead."""


class LensBook(BaseModel):
    title: str
    authors: list[str] = Field(default_factory=list)
    series: str | None = None
    volume: str | None = Field(default=None, description="Number in the series")
    isbn: str | None = None
    language: str | None = Field(default=None, description="ISO 639-1 code")
    confidence: float = Field(ge=0, le=1)
    box: NormBox | None = Field(default=None, description="Where it is in the photo, 0..1000")


class LensReading(BaseModel):
    books: list[LensBook] = Field(default_factory=list)


_agent: Agent[None, LensReading] = Agent(
    output_type=LensReading, instructions=INSTRUCTIONS, retries=2, name="lens"
)


def question(wanted: str | None = None) -> str:
    """What is asked about the photo; ``wanted`` is the book somebody is looking for."""
    if not wanted:
        return "Which books are in this photo?"
    return (
        f"Somebody stands at a shelf and looks for {wanted}. Look at every spine. List that book "
        "first if its title can really be read in this photo, with a tight box round it; leave it "
        "out if it can't. Then list the other books you can read, spread over the whole photo, "
        "each with its box: they tell which shelf this is."
    )


async def read_lens(
    image: bytes,
    model: Model,
    *,
    wanted: str | None = None,
    settings: ModelSettings | None = None,
) -> LensReading:
    result = await _agent.run(
        [question(wanted), BinaryContent(data=image, media_type="image/jpeg")],
        model=model,
        model_settings=settings,
    )
    return result.output
