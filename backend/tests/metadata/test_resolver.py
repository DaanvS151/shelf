"""Asking several book sites at once and making one answer of what they say."""

import asyncio

import pytest

from shelf.domain.types import BookCandidate, SeriesRef
from shelf.metadata import BookQuery, MetadataResolver, default_sources
from shelf.metadata.googlebooks import GOOGLE_BOOKS_URL
from shelf.metadata.text import fold
from shelf.metadata.wikidata import WIKIDATA_SPARQL_URL

HERBERT = "Frank Herbert"
ISBN = "9780441013593"
FIRST = [SeriesRef(name="Dune", position="1")]


def book(title: str, *authors: str, **more) -> BookCandidate:
    return BookCandidate(source="", title=title, authors=list(authors), **more)


class Site:
    """A book site that finds titles by a part of them, and remembers what it was asked."""

    def __init__(self, name: str, *books: BookCandidate, trouble: str | None = None) -> None:
        self.name = name
        self.books = [b.model_copy(update={"source": name}) for b in books]
        self.trouble = trouble
        self.asked: list[str] = []

    async def search(self, query: BookQuery) -> list[BookCandidate]:
        await self.hear(query.title or query.free_text)
        return [b for b in self.books if fold(query.title or "") in fold(b.title)]

    async def by_isbn(self, isbn: str) -> list[BookCandidate]:
        await self.hear(isbn)
        return [b for b in self.books if isbn in b.isbn13]

    async def hear(self, question: str) -> None:
        self.asked.append(question)
        if self.trouble == "down":
            raise ConnectionError("no route to host")
        if self.trouble == "hangs":
            await asyncio.Event().wait()


class Storyteller(Site):
    """One that can also tell what a book is about, one book at a time."""

    async def describe(self, candidate: BookCandidate) -> str | None:
        await self.hear(f"about {candidate.title}")
        return f"What {candidate.title} is about."


def resolver(*sites: Site, **settings) -> MetadataResolver:
    return MetadataResolver(sites, source_timeout=0.05, **settings)


def titles(books: list[BookCandidate]) -> list[str]:
    return [b.title for b in books]


async def soon(answer):
    """The answer, if it doesn't wait for a site that hangs."""
    async with asyncio.timeout(5):
        return await answer


# ------------------------------------------------------------------------ order


async def test_the_closest_match_comes_first_whichever_site_has_it():
    first = Site("openlibrary", book("Dune Messiah", HERBERT), book("Children of Dune", HERBERT))
    second = Site("wikidata", book("Dune", HERBERT))
    found = await resolver(first, second).resolve(BookQuery(title="Dune", author="Herbert"))
    assert titles(found)[0] == "Dune"
    assert len(found) == 3


async def test_of_two_namesakes_the_better_known_comes_first_unless_the_author_is_given():
    site = Site(
        "openlibrary",
        book("Dust", "Patricia Cornwell", popularity=30),
        book("Dust", "Hugh Howey", popularity=60),
    )
    by_title = await resolver(site).resolve(BookQuery(title="Dust"))
    assert [b.authors for b in by_title] == [["Hugh Howey"], ["Patricia Cornwell"]]
    by_both = await resolver(site).resolve(BookQuery(title="Dust", author="Cornwell"))
    assert by_both[0].authors == ["Patricia Cornwell"]


async def test_no_more_answers_than_asked_for():
    site = Site("openlibrary", *(book(f"Dune, part {n}", HERBERT) for n in range(1, 9)))
    assert len(await resolver(site).resolve(BookQuery(title="Dune"))) == 5
    assert len(await resolver(site).resolve(BookQuery(title="Dune"), limit=2)) == 2


# ------------------------------------------------------------------------ one book, many sites


@pytest.mark.parametrize("turn", [1, -1], ids=["first", "last"])
async def test_what_the_sites_know_together_becomes_one_book(turn):
    sites = [
        Site("openlibrary", book("Dune", HERBERT, work_id="/works/OL1W", isbn13=[ISBN])),
        Site("googlebooks", book("DUNE", "Herbert, Frank", description="Sand.", work_id="g")),
        Site("wikidata", book("Dune", "F. Herbert", series=FIRST, publish_year=1965)),
    ]
    (dune,) = await resolver(*sites[::turn]).resolve(BookQuery(title="Dune", author=HERBERT))
    # Open Library says which book it is, whether it answers first or last.
    assert (dune.source, dune.work_id, dune.authors) == ("openlibrary", "/works/OL1W", [HERBERT])
    assert (dune.isbn13, dune.description, dune.publish_year) == ([ISBN], "Sand.", 1965)
    assert dune.series == FIRST


async def test_two_books_with_one_title_stay_two():
    here = Site("openlibrary", book("Dust", "Hugh Howey"))
    there = Site("wikidata", book("Dust", "Patricia Cornwell"))
    found = await resolver(here, there).resolve(BookQuery(title="Dust"))
    assert sorted(b.authors[0] for b in found) == ["Hugh Howey", "Patricia Cornwell"]


async def test_the_real_sites_make_one_book_between_them(router, client, load_fixture):
    novel, other = await the_colour_of_magic(router, client, load_fixture)
    assert (novel.title, novel.work_id) == ("The Colour of Magic", "/works/OL453936W")
    assert [(s.name, s.position) for s in novel.series] == [("Discworld", "1")]  # Wikidata
    assert "Rincewind & Twoflower" in novel.description  # Google Books
    assert (other.title, other.authors) == ("The Color of Money", ["Walter Tevis"])


async def test_the_novel_does_not_get_the_subtitle_of_its_graphic_novel(
    router, client, load_fixture
):
    novel, _ = await the_colour_of_magic(router, client, load_fixture)
    assert novel.subtitle != "The Graphic Novel"


async def the_colour_of_magic(router, client, load_fixture, without: str | None = None):
    pages = {
        "openlibrary": ("GET", "https://openlibrary.org/search.json", "search"),
        "wikidata": ("POST", WIKIDATA_SPARQL_URL, "search"),
        "googlebooks": ("GET", f"{GOOGLE_BOOKS_URL}/volumes", "volumes"),
    }
    for name, (method, url, kind) in pages.items():
        if name != without:
            router.json(method, url, load_fixture(f"{name}_{kind}_colour_of_magic"))
    asked = BookQuery(title="The Colour of Magic", author="Terry Pratchett")
    return await MetadataResolver(default_sources(client)).resolve(asked)


# ------------------------------------------------------------------------ sites in trouble


@pytest.mark.parametrize("trouble", ["down", "hangs"])
async def test_a_site_in_trouble_costs_only_its_own_answer(trouble):
    fine = Site("openlibrary", book("Dune", HERBERT))
    poor = Site("wikidata", book("Dune", HERBERT, series=FIRST), trouble=trouble)
    result = await soon(resolver(poor, fine).resolve_detailed(BookQuery(title="Dune")))
    assert titles(result.candidates) == ["Dune"]
    assert list(result.failed_sources) == ["wikidata"]


@pytest.mark.parametrize("missing", ["openlibrary", "wikidata", "googlebooks"])
async def test_the_real_sites_can_miss_any_one_of_them(router, client, load_fixture, missing):
    best, *_ = await the_colour_of_magic(router, client, load_fixture, without=missing)
    assert (best.title.lower(), best.authors) == ("the colour of magic", ["Terry Pratchett"])


async def test_when_every_site_is_down_it_says_so_instead_of_failing():
    sites = Site("openlibrary", trouble="down"), Site("wikidata", trouble="hangs")
    result = await soon(resolver(*sites).resolve_detailed(BookQuery(title="Dune")))
    assert result.candidates == []
    assert set(result.failed_sources) == {"openlibrary", "wikidata"}


async def test_nobody_waits_twice_for_a_site_that_hangs():
    fine = Site("openlibrary", book("Dune", HERBERT, isbn13=[ISBN]))
    poor = Site("wikidata", trouble="hangs")
    found = await soon(resolver(fine, poor).resolve(BookQuery(isbn=ISBN)))
    assert titles(found) == ["Dune"]
    assert poor.asked == [ISBN]


# ------------------------------------------------------------------------ ISBNs


async def test_an_isbn_counts_for_more_than_a_title():
    site = Site("openlibrary", book("Dune", HERBERT, isbn13=[ISBN]), book("June", "Somebody"))
    result = await resolver(site).resolve_detailed(BookQuery(title="June", isbn="0-441-01359-7"))
    assert titles(result.candidates) == ["Dune"]
    assert (result.strategy, result.isbn) == ("isbn", ISBN)


async def test_an_isbn_is_picked_out_of_everything_on_the_spine():
    site = Site("openlibrary", book("Dune", HERBERT, isbn13=[ISBN]))
    text = "HERBERT  DUNE  ACE 1965  ISBN 978-0-441-01359-3"
    assert titles(await resolver(site).resolve(BookQuery(free_text=text))) == ["Dune"]
    assert site.asked == [ISBN]


async def test_an_isbn_nobody_knows_leaves_the_title_to_go_by():
    site = Site("openlibrary", book("Dune", HERBERT))
    result = await resolver(site).resolve_detailed(BookQuery(title="Dune", isbn=ISBN))
    assert titles(result.candidates) == ["Dune"]
    assert (result.strategy, site.asked) == ("search", [ISBN, "Dune"])


async def test_a_site_that_does_not_know_the_isbn_adds_what_it_knows_about_that_book():
    library = Site("openlibrary", book("Dune", HERBERT, isbn13=[ISBN]))
    wikidata = Site("wikidata", book("Dune", HERBERT, series=FIRST), book("Dune Messiah", HERBERT))
    (dune,) = await resolver(library, wikidata).resolve(BookQuery(isbn=ISBN))
    assert (dune.title, dune.series) == ("Dune", FIRST)


async def test_with_nothing_to_go_by_nobody_is_asked():
    site = Site("openlibrary", book("Dune", HERBERT))
    result = await resolver(site).resolve_detailed(BookQuery(title="  ", isbn="12345"))
    assert (result.candidates, result.strategy, site.asked) == ([], "none", [])


# ------------------------------------------------------------------------ synopses


async def test_only_the_best_answer_is_told_about():
    site = Storyteller("openlibrary", book("Dune", HERBERT), book("Dune Messiah", HERBERT))
    dune, messiah = await resolver(site).resolve(BookQuery(title="Dune"))
    assert (dune.description, messiah.description) == ("What Dune is about.", None)


async def test_a_synopsis_that_cannot_be_had_costs_nothing_else():
    silent = Storyteller("openlibrary", trouble="hangs")
    asked = resolver(Site("wikidata", book("Dune", HERBERT)), silent)
    result = await soon(asked.resolve_detailed(BookQuery(title="Dune")))
    assert titles(result.candidates) == ["Dune"]
    assert result.candidates[0].description is None


# --------------------------------------------------------------- the last resort


async def test_the_last_resort_is_only_asked_when_the_others_find_nothing_like_it():
    first = Site("openlibrary", book("Dune", HERBERT))
    last = Site("googlefeed", book("Twyfelbos", "François Loots"), book("Dune", HERBERT))
    ask = resolver(first, last=[last])
    assert titles(await ask.resolve(BookQuery(title="Dune", author=HERBERT))) == ["Dune"]
    assert last.asked == []
    assert titles(await ask.resolve(BookQuery(title="Twyfelbos"))) == ["Twyfelbos"]


async def test_a_number_is_answered_by_whoever_knows_it_without_waiting_for_the_others():
    known = book("Twyfelbos", "François Loots", isbn13=[ISBN])
    slow = Site("openlibrary", trouble="hangs")
    ask = MetadataResolver([slow], last=[Site("googlefeed", known)], grace=0.01)
    assert titles(await soon(ask.resolve(BookQuery(isbn=ISBN)))) == ["Twyfelbos"]


async def test_a_number_nobody_knows_is_no_book():
    ask = resolver(Site("openlibrary", trouble="down"), last=[Site("googlefeed")])
    assert await soon(ask.resolve(BookQuery(isbn=ISBN))) == []
