import httpx
import pytest

from shelf.metadata.base import BookQuery, InMemoryCache, MetadataSourceError
from shelf.metadata.openlibrary import (
    SEARCH_FIELDS,
    OpenLibrarySource,
    cover_url_for_id,
    cover_url_for_isbn,
    description_text,
    search_params,
)

OL = "https://openlibrary.org"
SEARCH = f"{OL}/search.json"


def test_cover_urls() -> None:
    assert cover_url_for_id(6646093) == "https://covers.openlibrary.org/b/id/6646093-M.jpg"
    assert cover_url_for_id(6646093, "L").endswith("/b/id/6646093-L.jpg")
    assert cover_url_for_isbn("9780140328721") == (
        "https://covers.openlibrary.org/b/isbn/9780140328721-M.jpg?default=false"
    )


def test_description_text_handles_both_shapes() -> None:
    assert description_text("  plain  ") == "plain"
    assert description_text({"type": "/type/text", "value": "typed"}) == "typed"
    assert description_text({"type": "/type/text"}) is None
    assert description_text(None) is None
    assert description_text("   ") is None


def test_search_params() -> None:
    params = search_params(BookQuery(title="Dune", author="Herbert"), limit=5)
    assert params == {
        "fields": ",".join(SEARCH_FIELDS),
        "limit": "5",
        "title": "Dune",
        "author": "Herbert",
    }
    free = search_params(BookQuery(free_text="PRATCHETT COLOUR OF MAGIC CORGI"), limit=5)
    assert free is not None and free["q"] == "PRATCHETT COLOUR OF MAGIC CORGI"
    assert search_params(BookQuery(isbn="0140328726"), limit=5) is None


async def test_search_maps_work_docs(router, client, load_fixture) -> None:
    router.json("GET", SEARCH, load_fixture("openlibrary_search_colour_of_magic"))
    source = OpenLibrarySource(client)

    results = await source.search(
        BookQuery(title="The Colour of Magic", author="Terry Pratchett", publisher="Corgi")
    )

    assert [c.title for c in results] == [
        "The Colour of Magic",
        "The Colour of Magic",
        "The Color of Money",
    ]
    first = results[0]
    assert first.source == "openlibrary"
    assert first.source_id == first.work_id == "/works/OL453936W"
    assert first.edition_id == "/books/OL2850474M"  # the cover edition
    assert first.authors == ["Terry Pratchett"]
    assert first.publisher == "Corgi"  # picked to match the query's publisher hint
    assert first.publish_year == 1983
    assert first.isbn13 == ["9780861400317", "9780552124751"]
    assert first.isbn10 == ["0861400313", "0552124753"]
    assert first.languages == ["en", "de"]
    assert first.cover_url == "https://covers.openlibrary.org/b/id/6646093-M.jpg"
    assert results[1].subtitle is None  # it would be of any edition, not of the book
    assert results[1].cover_url is None  # cover_i -1 means deleted
    assert results[2].publisher is None

    params = router.requests[0].url.params
    assert params["title"] == "The Colour of Magic"
    assert params["author"] == "Terry Pratchett"
    assert "work_id" not in params["fields"] and "cover_i" in params["fields"]


async def test_search_falls_back_to_plain_query(router, client, load_fixture) -> None:
    router.on(
        "GET",
        SEARCH,
        router.reply(load_fixture("openlibrary_search_empty")),
        router.reply(load_fixture("openlibrary_search_colour_of_magic")),
    )
    results = await OpenLibrarySource(client).search(
        BookQuery(title="Colour of Magik", author="Pratchett")
    )
    assert results
    retry_params = router.requests[1].url.params
    assert retry_params["q"] == "Colour of Magik Pratchett"
    assert "title" not in retry_params and "author" not in retry_params


async def test_search_without_text_uses_isbn(router, client) -> None:
    source = OpenLibrarySource(client)
    assert await source.search(BookQuery()) == []
    assert await source.search(BookQuery(isbn="0140328726")) == []  # 404 from the router
    assert router.calls(f"{OL}/isbn/9780140328721.json")


def _route_fantastic_mr_fox(router, load_fixture) -> None:
    edition_url = f"{OL}/books/OL7353617M.json"
    router.on(
        "GET",
        f"{OL}/isbn/9780140328721.json",
        lambda request: httpx.Response(302, headers={"Location": edition_url}),
    )
    router.json("GET", edition_url, load_fixture("openlibrary_edition_fantastic_mr_fox"))
    router.json(
        "GET", f"{OL}/works/OL45804W.json", load_fixture("openlibrary_work_fantastic_mr_fox")
    )
    router.json("GET", f"{OL}/authors/OL34184A.json", load_fixture("openlibrary_author_roald_dahl"))


async def test_by_isbn_follows_redirect_and_resolves_authors(router, client, load_fixture) -> None:
    _route_fantastic_mr_fox(router, load_fixture)

    results = await OpenLibrarySource(client).by_isbn("0-14-032872-6")

    assert len(results) == 1
    book = results[0]
    assert book.title == "Fantastic Mr. Fox"
    assert book.authors == ["Roald Dahl"]
    assert book.source_id == book.edition_id == "/books/OL7353617M"
    assert book.work_id == "/works/OL45804W"
    assert book.publisher == "Puffin"
    assert book.publish_year == 1988
    assert book.isbn13 == ["9780140328721"]
    assert book.isbn10 == ["0140328726"]
    assert book.languages == ["en"]
    assert book.cover_url == "https://covers.openlibrary.org/b/id/8739161-M.jpg"
    assert book.description and book.description.startswith("Three farmers")


async def test_by_isbn_uses_work_authors_and_isbn_cover_when_edition_lacks_them(
    router, client, load_fixture
) -> None:
    edition = load_fixture("openlibrary_edition_fantastic_mr_fox")
    del edition["authors"], edition["covers"]
    router.json("GET", f"{OL}/isbn/9780140328721.json", edition)
    router.json(
        "GET", f"{OL}/works/OL45804W.json", load_fixture("openlibrary_work_fantastic_mr_fox")
    )
    router.json("GET", f"{OL}/authors/OL34184A.json", load_fixture("openlibrary_author_roald_dahl"))

    source = OpenLibrarySource(client, fetch_descriptions=False)
    [book] = await source.by_isbn("9780140328721")

    assert book.authors == ["Roald Dahl"]
    assert book.cover_url == (
        "https://covers.openlibrary.org/b/isbn/9780140328721-M.jpg?default=false"
    )


async def test_by_isbn_without_descriptions_skips_work_fetch(router, client, load_fixture) -> None:
    _route_fantastic_mr_fox(router, load_fixture)
    [book] = await OpenLibrarySource(client, fetch_descriptions=False).by_isbn("9780140328721")
    assert book.description is None
    assert not router.calls(f"{OL}/works/OL45804W.json")


async def test_by_isbn_not_found_and_invalid(router, client) -> None:
    source = OpenLibrarySource(client)
    assert await source.by_isbn("9780140328721") == []  # router answers 404
    assert await source.by_isbn("0140328727") == []  # bad checksum: no request
    assert len(router.requests) == 1


async def test_work_description_and_describe(router, client, load_fixture) -> None:
    router.json(
        "GET", f"{OL}/works/OL453936W.json", load_fixture("openlibrary_work_colour_of_magic")
    )
    source = OpenLibrarySource(client)
    text = await source.work_description("/works/OL453936W")
    assert text and text.startswith("On a world supported")
    assert await source.work_description("../../etc/passwd") is None

    router.json("GET", SEARCH, load_fixture("openlibrary_search_colour_of_magic"))
    [first, *_] = await source.search(BookQuery(title="The Colour of Magic"))
    assert await source.describe(first) == text


async def test_cache_avoids_repeat_requests(router, client, load_fixture) -> None:
    router.json("GET", SEARCH, load_fixture("openlibrary_search_colour_of_magic"))
    source = OpenLibrarySource(client, cache=InMemoryCache())
    query = BookQuery(title="The Colour of Magic")
    assert await source.search(query) == await source.search(query)
    assert len(router.requests) == 1


async def test_server_errors_raise_after_retries(router, client, no_wait) -> None:
    router.json("GET", SEARCH, {"error": "overloaded"}, status=503)
    with pytest.raises(MetadataSourceError):
        await OpenLibrarySource(client, retry=no_wait).search(BookQuery(title="Dune"))
    assert len(router.requests) == 3


@pytest.mark.live
async def test_live_openlibrary(live_client) -> None:
    source = OpenLibrarySource(live_client)
    [book] = await source.by_isbn("9780140328721")
    assert "Fox" in book.title
    assert book.work_id and book.work_id.startswith("/works/")
    results = await source.search(BookQuery(title="The Colour of Magic", author="Pratchett"))
    assert any("Colour of Magic" in c.title for c in results)
