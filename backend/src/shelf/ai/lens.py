"""Quick look: which books are in this picture? For the bookshop and for a book in the hand.

Speed matters more here than on a shelf scan: someone is standing in a shop with a book in
one hand. One model call, only what is needed to recognise the books, no second look.
"""

from __future__ import annotations

from pydantic import BaseModel, Field
from pydantic_ai import Agent, BinaryContent, PromptedOutput
from pydantic_ai.models import Model
from pydantic_ai.settings import ModelSettings

from shelf.ai.schemas import NormBox
from shelf.ai.web import Web, searching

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


class BarcodeSide(LensReading):
    beside: str | None = Field(
        default=None, description="The publisher or series that is named on it, in a few words"
    )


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


def question_about_barcode(isbn: str) -> str:
    return (
        f"This is the book with the barcode {isbn}, often seen from the back. List only that book, "
        "and only if its own title can really be read here: on the cover, on the spine or in the "
        "text about it. The name of a series or publisher is not a title, and neither are other "
        "books that are advertised. Give the full title, with the grade, level or volume."
    )


async def read_barcode_side(image: bytes, isbn: str, model: Model) -> BarcodeSide:
    """Which book a barcode is on, going by what else is in the photo."""
    result = await _agent.run(
        [question_about_barcode(isbn), BinaryContent(data=image, media_type="image/jpeg")],
        model=model,
        output_type=BarcodeSide,
    )
    return result.output


SEARCH_INSTRUCTIONS = """\
You find out which book has a certain ISBN. School books and books of small publishers are in no
open catalogue, but shops, publishers and libraries show the number on the page of the book, or
have it in the address of that page.

Search the web for the number together with the name that was read beside it, if there is one, then
for the number with the word "book", and then for the number alone. Leave out quotation marks. After
four searches without a page that shows this number, stop.

Answer with the one book that those pages show with exactly this number: its full title, with the
grade, level or volume, but without what a shop adds, such as "(Paperback)". Where pages differ,
take what most of them say. Copy the ISBN from the page. Another book of the same series with
another number is not the one. Never answer from memory and never make a book up: without a page
that shows the number, the list of books is empty."""

# The answer comes as text. A model that has to fill in a form does so at once, without searching.
_searcher: Agent[None, LensReading] = Agent(
    output_type=PromptedOutput(LensReading),
    instructions=SEARCH_INSTRUCTIONS,
    retries=2,
    name="isbn-search",
)


async def search_isbn(
    isbn: str, model: Model, beside: str | None = None, web: Web | None = None
) -> LensReading:
    """Which book has this number, by looking on the web. Only the number leaves the house, and
    the name of the publisher or series ``beside`` it.

    ``model`` comes from ``ModelRouter.searcher_for``: without ``web`` it searches by itself.

    Raises:
        WebSilent: If the web can't be reached. A guess would be kept as the book of this number.
    """
    name = " ".join((beside or "").split())[:80]
    asked = f"Which book has ISBN {isbn}?" + (
        f" Beside the number it says: {name}." if name else ""
    )
    # The number may stand further down the page of a shop.
    how = searching(web, searches=4, pages=1, snippet=1500, or_else=False)
    return (await _searcher.run(asked, model=model, **how)).output
