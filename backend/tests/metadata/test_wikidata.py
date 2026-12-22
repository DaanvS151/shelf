from urllib.parse import parse_qs

import httpx
import pytest

from shelf.domain.types import BookCandidate, SeriesRef
from shelf.metadata.base import BookQuery, MetadataSourceError
from shelf.metadata.wikidata import (
    SPARQL_JSON,
    WIKIDATA_SPARQL_URL,
    WikidataSource,
    candidates_from_bindings,
    isbn_query,
    label_languages,
    label_variants,
    ordinal_number,
    qid_from_uri,
    series_members_query,
    series_sort_key,
    sparql_string,
    titles_query,
)


def _sparql_sent(request: httpx.Request) -> str:
    return parse_qs(request.content.decode())["query"][0]


def test_sparql_string_escapes() -> None:
    assert sparql_string('Say "hi"\n\\') == '"Say \\"hi\\"\\n\\\\"'


def test_label_languages_keeps_english_first_and_drops_junk() -> None:
    assert label_languages(["af", "nl"]) == "en,mul,af,nl"
    assert label_languages(['en" } DROP', "de"]) == "en,mul,de"


def test_isbn_query_lists_hyphenations_for_both_properties() -> None:
    sparql = isbn_query("0-14-032872-6")
    assert sparql is not None
    assert '"978-0-14-032872-1"' in sparql and '"9780140328721"' in sparql
    assert '"0-14-032872-6"' in sparql and '"0140328726"' in sparql
    assert "wdt:P212 ?isbn13" in sparql and "wdt:P957 ?isbn10" in sparql
    assert "pq:P1545" in sparql and "wdt:P1545" in sparql and "ps:P179" in sparql
    assert "wdt:P629" in sparql
    assert isbn_query("0140328727") is None


def test_isbn_query_979_has_no_isbn10_branch() -> None:
    sparql = isbn_query("9791032305690")
    assert sparql is not None
    assert "P957" not in sparql


def test_titles_query_asks_for_many_titles_and_quotes_them() -> None:
    sparql = titles_query(['Say "hi" } DROP', "The Last Wish"], ["af"])
    assert sparql is not None
    assert '"Say \\"hi\\" } DROP"@en' in sparql
    assert '"The Last Wish"@af' in sparql and '"The Last Wish"@mul' in sparql
    assert "FILTER NOT EXISTS { ?member wdt:P179 ?item . }" in sparql
    assert titles_query([" "]) is None


def test_label_variants_cover_the_usual_capitalisations() -> None:
    assert "The Name of the Wind" in label_variants("The name of the wind")
    assert "The Name of the Wind" in label_variants("The Name Of The Wind")
    assert "Fiela se kind" in label_variants("Fiela se Kind")


def test_series_members_query_validates_qid() -> None:
    assert "VALUES ?series { wd:Q48906 }" in series_members_query("Q48906")
    with pytest.raises(ValueError):
        series_members_query("Q1 } DROP")


def test_qid_from_uri() -> None:
    assert qid_from_uri("http://www.wikidata.org/entity/Q42") == "Q42"
    assert qid_from_uri("http://www.wikidata.org/.well-known/genid/abc") is None
    assert qid_from_uri(None) is None


@pytest.mark.parametrize(
    ("position", "expected"),
    [("3", 3.0), ("3.5", 3.5), ("2,5", 2.5), ("Book Two", 2.0), ("IV", 4.0), ("xii", 12.0),
     ("Part 1a", 1.0), ("prequel", None), (None, None)],
)  # fmt: skip
def test_ordinal_number(position: str | None, expected: float | None) -> None:
    assert ordinal_number(position) == expected


def test_candidates_from_bindings_groups_rows(load_fixture) -> None:
    rows = load_fixture("wikidata_isbn_colour_of_magic")["results"]["bindings"]
    [book] = candidates_from_bindings(rows, isbn="0552124753")
    assert book.source == "wikidata"
    assert book.source_id == book.work_id == "Q1194193"
    assert book.edition_id == "Q90000001"
    assert book.title == "The Colour of Magic"
    assert book.authors == ["Terry Pratchett"]
    assert book.publish_year == 1983
    assert book.isbn13 == ["9780552124751"] and book.isbn10 == ["0552124753"]
    assert book.series == [
        SeriesRef(name="Discworld", position="1", source="wikidata", source_id="Q48906"),
        SeriesRef(name="Rincewind", position="1", source="wikidata", source_id="Q2000002"),
    ]


async def test_by_isbn_posts_sparql(router, client, load_fixture) -> None:
    router.json("POST", WIKIDATA_SPARQL_URL, load_fixture("wikidata_isbn_colour_of_magic"))
    [book] = await WikidataSource(client).by_isbn("9780552124751")
    assert book.series[0].name == "Discworld"
    request = router.requests[0]
    assert request.headers["Accept"] == SPARQL_JSON
    assert '"978-0-552-12475-1"' in _sparql_sent(request)


async def test_by_isbn_invalid_makes_no_request(router, client) -> None:
    assert await WikidataSource(client).by_isbn("123") == []
    assert router.requests == []


async def test_search_keeps_only_plausible_matches(router, client, load_fixture) -> None:
    router.json("POST", WIKIDATA_SPARQL_URL, load_fixture("wikidata_search_colour_of_magic"))
    source = WikidataSource(client)

    results = await source.search(
        BookQuery(title="THE COLOUR OF MAGIC", author="Pratchett", languages=["en"])
    )

    # The other book of that name fails the author check; the unlabeled item is dropped.
    assert [c.title for c in results] == ["The Colour of Magic"]
    assert results[0].series[0].position == "1"
    assert '"The Colour of Magic"@en' in _sparql_sent(router.requests[0])


async def test_many_titles_take_one_request(router, client, load_fixture) -> None:
    router.json("POST", WIKIDATA_SPARQL_URL, load_fixture("wikidata_search_colour_of_magic"))
    source = WikidataSource(client)
    found = await source.by_titles(["The colour of magic", "Mort", "Mort"])
    assert "The Colour of Magic" in [c.title for c in found["The colour of magic"]]
    assert "Mort" not in found and len(router.requests) == 1
    assert await source.search(BookQuery()) == []


async def test_series_members_sorted_by_ordinal(router, client, load_fixture) -> None:
    router.json("POST", WIKIDATA_SPARQL_URL, load_fixture("wikidata_series_discworld"))
    members = await WikidataSource(client).series_members("Q48906")
    assert [(c.title, c.series[0].position) for c in members] == [
        ("The Colour of Magic", "1"),
        ("The Light Fantastic", "2"),
        ("Equal Rites", "3"),
        ("Guards! Guards!", "8"),
        ("The Discworld Companion", None),  # no ordinal: sorted last
    ]
    assert all(c.series[0].source_id == "Q48906" for c in members)


def test_series_sort_key_falls_back_to_year_then_title() -> None:
    def book(title: str, year: int | None, position: str | None = None) -> BookCandidate:
        ref = SeriesRef(name="S", position=position, source="wikidata", source_id="Q1")
        return BookCandidate(source="wikidata", title=title, publish_year=year, series=[ref])

    books = [book("B", 1990), book("A", 1990), book("C", 1980), book("Z", None, "1")]
    ordered = sorted(books, key=lambda c: series_sort_key(c, "Q1"))
    assert [b.title for b in ordered] == ["Z", "C", "A", "B"]


async def test_unexpected_payload_is_an_error(router, client) -> None:
    router.json("POST", WIKIDATA_SPARQL_URL, {"oops": True})
    with pytest.raises(MetadataSourceError, match="unexpected SPARQL result shape"):
        await WikidataSource(client).by_isbn("9780552124751")


async def test_empty_results(router, client, load_fixture) -> None:
    router.json("POST", WIKIDATA_SPARQL_URL, load_fixture("wikidata_empty"))
    assert await WikidataSource(client).by_isbn("9780552124751") == []


@pytest.mark.live
async def test_live_wikidata(live_client) -> None:
    source = WikidataSource(live_client)
    results = await source.search(BookQuery(title="The Colour of Magic", author="Terry Pratchett"))
    discworld = [s for c in results for s in c.series if s.name == "Discworld"]
    assert discworld, results
    members = await source.series_members(discworld[0].source_id or "")
    assert len(members) > 30
    assert members[0].series[0].position == "1"
