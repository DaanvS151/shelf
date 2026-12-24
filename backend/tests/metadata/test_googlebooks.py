"""Google Books: an extra source for whoever wants it, with a key that must not leak."""

import logging

import pytest

from shelf.metadata.base import BookQuery, InMemoryCache, MetadataSourceError
from shelf.metadata.googlebooks import (
    GOOGLE_BOOKS_URL,
    GOOGLE_FEED_URL,
    GoogleBooksSource,
    GoogleFeedSource,
)

VOLUMES = f"{GOOGLE_BOOKS_URL}/volumes"
KEY = "not-a-real-key"


@pytest.fixture
def colour_of_magic(router, load_fixture):
    router.json("GET", VOLUMES, load_fixture("googlebooks_volumes_colour_of_magic"))


async def test_a_volume_becomes_a_book(client, colour_of_magic):
    book, bare = await GoogleBooksSource(client).search(BookQuery(title="The Colour of Magic"))
    assert (book.title, book.authors) == ("The Colour Of Magic", ["Terry Pratchett"])
    assert (book.publisher, book.publish_year, book.languages) == ("Corgi", 1985, ["en"])
    assert (book.isbn13, book.isbn10) == (["9780552124751"], ["0552124753"])
    assert "turtle, the Disc spins." in book.description  # no HTML left
    assert "Rincewind & Twoflower" in book.description
    assert book.cover_url.startswith("https://books.google.com/")  # they hand out http
    # The second record knows little, the third has no title and is left out.
    assert (bare.publish_year, bare.isbn13, bare.cover_url) == (1983, [], None)


@pytest.mark.parametrize(
    ("asked", "sent"),
    [
        (
            BookQuery(title="Dune: Deluxe Edition", author="F. P. Herbert; Somebody Else"),
            "intitle:Dune inauthor:Herbert",
        ),
        (BookQuery(author="Le Guin, Ursula K."), "inauthor:Le inauthor:Guin inauthor:Ursula"),
        (BookQuery(free_text="PRATCHETT | COLOUR OF MAGIC"), "PRATCHETT COLOUR OF MAGIC"),
        (BookQuery(isbn="0-552-12475-3"), "isbn:9780552124751"),
    ],
    ids=["title and author", "author", "spine text", "isbn"],
)
async def test_how_it_is_asked(router, client, colour_of_magic, asked, sent):
    assert await GoogleBooksSource(client).search(asked)
    assert router.requests[0].url.params["q"] == sent


async def test_nothing_found_is_an_empty_answer(router, client, load_fixture):
    router.json("GET", VOLUMES, load_fixture("googlebooks_empty"))
    assert await GoogleBooksSource(client).search(BookQuery(title="Dune")) == []


async def test_it_is_not_bothered_with_something_that_is_no_isbn(router, client):
    source = GoogleBooksSource(client)
    assert await source.by_isbn("5012345678900") == []
    assert await source.search(BookQuery()) == []
    assert router.requests == []


async def test_a_busy_moment_is_waited_out(router, client, load_fixture, no_wait):
    volumes = load_fixture("googlebooks_volumes_colour_of_magic")
    router.on("GET", VOLUMES, router.reply({}, status=429), router.reply(volumes))
    assert await GoogleBooksSource(client, retry=no_wait).by_isbn("9780552124751")


async def test_a_used_up_quota_is_an_error_and_the_key_stays_secret(
    router, client, no_wait, caplog
):
    router.on("GET", VOLUMES, *(router.reply({}, status=s) for s in (503, 403)))
    source = GoogleBooksSource(client, api_key=KEY, retry=no_wait)
    with caplog.at_level(logging.INFO, "shelf"), pytest.raises(MetadataSourceError) as refused:
        await source.search(BookQuery(title="Dune"))
    assert refused.value.status_code == 403
    assert "HTTP 503" in caplog.text and KEY not in caplog.text + str(refused.value)


async def test_the_key_is_sent_but_not_kept_with_the_answer(router, client, colour_of_magic):
    kept = InMemoryCache()
    dune = BookQuery(title="Dune")
    with_key = await GoogleBooksSource(client, api_key=KEY, cache=kept).search(dune)
    assert router.requests[0].url.params["key"] == KEY
    # Without the key it is still the same question, so the kept answer serves.
    assert await GoogleBooksSource(client, cache=kept).search(dune) == with_key
    assert len(router.requests) == 1


# ------------------------------------------------------------- the feed that needs no key

FEED = f"{GOOGLE_FEED_URL}/volumes"
SKULP = "9781485300694"


def entry(title: str, *numbers: str, **more: str) -> dict:
    """An entry as the feed writes it (the shape is that of a real answer)."""
    said = {name: [{"$t": text}] for name, text in more.items()}
    titles = [{"$t": t} for t in title.split(" | ")]
    names = [{"$t": "an-id"}, *({"$t": f"ISBN:{n}"} for n in numbers)]
    return {
        "title": {"type": "text", "$t": titles[0]["$t"]},
        "link": [
            {
                "rel": "http://schemas.google.com/books/2008/thumbnail",
                "href": "http://books.google.com/books/content?id=an-id&img=1",
            }
        ],
        "dc$title": titles,
        "dc$identifier": names,
        **{f"dc${name}": values for name, values in said.items()},
    }


def feed(router, *entries: dict) -> None:
    router.json("GET", FEED, {"feed": {"openSearch$totalResults": {"$t": "0"}, "entry": entries}})


async def test_the_feed_knows_a_book_by_its_number(router, client):
    more = {"creator": "Hennie Aucamp", "date": "2014-05", "language": "af"}
    feed(router, entry("Skulp [Afrikaans] | verse", "1485300694", SKULP, **more))
    (book,) = await GoogleFeedSource(client).by_isbn("978-1-4853-0069-4")
    assert (book.title, book.subtitle, book.authors) == ("Skulp", "verse", ["Hennie Aucamp"])
    assert (book.publish_year, book.languages, book.isbn13) == (2014, ["af"], [SKULP])
    assert book.cover_url == "https://books.google.com/books/content?id=an-id&img=1"
    assert router.requests[0].url.params["q"] == f"isbn:{SKULP}"


async def test_a_book_with_another_number_is_not_the_one(router, client):
    feed(router, entry("Another Book", "9780552124751"), entry("No Number"))
    assert await GoogleFeedSource(client).by_isbn(SKULP) == []
    feed(router, entry("Another Book", "9780552124751"))
    assert await GoogleFeedSource(client).by_isbn(SKULP) == []


async def test_the_only_answer_counts_when_it_gives_no_number(router, client):
    feed(router, entry("Eeu"))
    (book,) = await GoogleFeedSource(client).by_isbn(SKULP)
    assert (book.title, book.isbn13) == ("Eeu", [SKULP])


async def test_the_feed_without_an_answer(router, client):
    router.json("GET", FEED, {"feed": {"openSearch$totalResults": {"$t": "0"}}})
    source = GoogleFeedSource(client)
    assert await source.by_isbn(SKULP) == []
    assert await source.search(BookQuery(title="Twyfelbos", author="François Loots")) == []
    assert (
        router.requests[-1].url.params["q"] == "intitle:Twyfelbos inauthor:François inauthor:Loots"
    )
