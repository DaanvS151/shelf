"""Wikidata adapter: series membership and reading order via the SPARQL endpoint.

Wikidata is the open source for "which series is this book in, and which number?":

- ``P179`` (part of the series) with ``P1545`` (series ordinal) as a qualifier on that
  statement, or (less often) ``P1545`` as a direct statement on the work;
- ``P212`` (ISBN-13) and ``P957`` (ISBN-10) usually sit on *edition* items, linked to the
  work by ``P629`` (edition or translation of);
- ``P50`` (author) or ``P2093`` (author name string), ``P577`` (publication date).

Queries go to ``https://query.wikidata.org/sparql`` as form-encoded POSTs and come back in
the standard SPARQL 1.1 JSON results format (``results.bindings``; labels via the
``wikibase:label`` service).

Wikidata stores ISBNs hyphenated (``978-0-14-032872-1``) and the right hyphenation needs
range tables, so ISBN lookups send every possible hyphenation in a ``VALUES`` block (see
:func:`shelf.metadata.isbn.hyphenation_variants`).

Title lookups match labels exactly, many titles per query. That answers in well under a
second, where full-text search inside SPARQL (MWAPI) regularly timed out when tried in
December 2026. Exact is enough here because titles have been through Open Library first;
authors are then checked on our side with the fuzzy matcher.
"""

from __future__ import annotations

import re
from collections.abc import Sequence
from dataclasses import dataclass, field
from typing import Any

import httpx

from shelf.domain.types import BookCandidate, SeriesRef
from shelf.metadata.base import AsyncCache, BookQuery, MetadataSourceError, RetryPolicy, SourceHttp
from shelf.metadata.isbn import hyphenation_variants, to_isbn10, to_isbn13
from shelf.metadata.matching import score_candidate
from shelf.metadata.text import fold, parse_year, unique

WIKIDATA_SPARQL_URL = "https://query.wikidata.org/sparql"
ENTITY_PREFIX = "http://www.wikidata.org/entity/"
DEFAULT_LABEL_LANGUAGES: tuple[str, ...] = ("en", "mul")
SPARQL_JSON = "application/sparql-results+json"
ROW_LIMIT = 500
TITLES_PER_QUERY = 25
_SMALL_WORDS = {
    *("a", "an", "the", "of", "and", "or", "in", "on", "at", "to", "for", "from", "by", "with"),
    *("as", "is", "se", "die", "van", "der", "den", "het", "een", "und", "das", "le", "la"),
    *("les", "de", "du", "des", "et", "en"),
}

_QID = re.compile(r"^Q[1-9]\d*$")
_LANGUAGE = re.compile(r"^[a-z]{2,3}(?:-[a-z0-9]+)*$")
_ROMAN = re.compile(r"^(x{0,3})(ix|iv|v?i{0,3})$")
_NUMBER = re.compile(r"\d+(?:[.,]\d+)?")
_WORD_NUMBERS = {
    word: float(i)
    for i, words in enumerate(
        [
            (),
            ("one", "first"),
            ("two", "second"),
            ("three", "third"),
            ("four", "fourth"),
            ("five", "fifth"),
            ("six", "sixth"),
            ("seven", "seventh"),
            ("eight", "eighth"),
            ("nine", "ninth"),
            ("ten", "tenth"),
            ("eleven", "eleventh"),
            ("twelve", "twelfth"),
        ]
    )
    for word in words
}

_SELECT_VARS = (
    "?item ?work ?workLabel ?author ?authorLabel ?authorName ?series ?seriesLabel ?ordinal ?pubDate"
)

# Expects ?item bound to a work or edition item; binds ?work and the detail variables.
# Run the steps in the order they are written. Left to itself the query planner sometimes
# starts from every work with an author, which takes minutes instead of a tenth of a second.
_AS_WRITTEN = '  hint:Query hint:optimizer "None" .'
_WORK_DETAILS = """
  OPTIONAL { ?item wdt:P629 ?parentWork . }
  BIND(COALESCE(?parentWork, ?item) AS ?work)
  OPTIONAL { ?work wdt:P50 ?author . }
  OPTIONAL { ?work wdt:P2093 ?authorName . }
  OPTIONAL {
    ?work p:P179 ?seriesStatement .
    ?seriesStatement ps:P179 ?series .
    OPTIONAL { ?seriesStatement pq:P1545 ?qualifierOrdinal . }
  }
  OPTIONAL { ?work wdt:P1545 ?directOrdinal . }
  BIND(COALESCE(?qualifierOrdinal, ?directOrdinal) AS ?ordinal)
  OPTIONAL { ?work wdt:P577 ?pubDate . }"""


# --------------------------------------------------------------------------- query text


def sparql_string(text: str) -> str:
    """Quote ``text`` as a SPARQL string literal (escaping quotes, backslashes, newlines)."""
    escaped = (
        text.replace("\\", "\\\\")
        .replace('"', '\\"')
        .replace("\n", "\\n")
        .replace("\r", "\\r")
        .replace("\t", "\\t")
    )
    return f'"{escaped}"'


def label_languages(hints: Sequence[str] = ()) -> str:
    """Language list for the label service: English and ``mul``, then the query's own hints.

    A query covers many titles at once, so a hint for one French book must not turn the
    names of everybody else's series into French.
    """
    codes = [c for c in (*DEFAULT_LABEL_LANGUAGES, *hints) if _LANGUAGE.match(c)]
    return ",".join(unique(codes))


def _label_service(languages: Sequence[str]) -> str:
    langs = label_languages(languages)
    return f'  SERVICE wikibase:label {{ bd:serviceParam wikibase:language "{langs}" . }}'


def _values(var: str, values: Sequence[str]) -> str:
    return f"VALUES {var} {{ {' '.join(sparql_string(v) for v in values)} }}"


def isbn_query(isbn: str, languages: Sequence[str] = ()) -> str | None:
    """SPARQL finding the work (and its series) for an ISBN, or ``None`` if invalid."""
    isbn13 = to_isbn13(isbn)
    if isbn13 is None:
        return None
    branches = [
        f"{{ {_values('?isbn13', [isbn13, *hyphenation_variants(isbn13, form=13)])}\n"
        "    ?item wdt:P212 ?isbn13 . }"
    ]
    isbn10 = to_isbn10(isbn13)
    if isbn10 is not None:
        branches.append(
            f"{{ {_values('?isbn10', [isbn10, *hyphenation_variants(isbn10, form=10)])}\n"
            "    ?item wdt:P957 ?isbn10 . }"
        )
    return (
        f"SELECT {_SELECT_VARS} WHERE {{\n"
        f"  {' UNION '.join(branches)}\n"
        f"{_WORK_DETAILS}\n"
        f"{_label_service(languages)}\n"
        f"}}\nLIMIT {ROW_LIMIT}"
    )


def label_variants(title: str) -> list[str]:
    """Ways a title may be capitalised as a Wikidata label."""
    title = " ".join(title.split())
    words = (title.lower() if title.isupper() else title).split(" ")
    heading = " ".join(
        w if i and w.lower() in _SMALL_WORDS else w[:1].upper() + w[1:] for i, w in enumerate(words)
    )
    small = " ".join(
        w.lower() if i and w.lower() in _SMALL_WORDS else w for i, w in enumerate(words)
    )
    return unique([title, heading, small, title[:1].upper() + title[1:].lower()])


def titles_query(titles: Sequence[str], languages: Sequence[str] = ()) -> str | None:
    """SPARQL finding works by exact title, for many titles at once."""
    codes = label_languages(languages).split(",")
    labels = [
        f"{sparql_string(variant)}@{code}"
        for title in unique([t for t in titles if t.strip()])
        for variant in label_variants(title)
        for code in codes
    ]
    if not labels:
        return None
    return (
        f"SELECT ?label {_SELECT_VARS} WHERE {{\n"
        f"{_AS_WRITTEN}\n"
        f"  VALUES ?label {{ {' '.join(labels)} }}\n"
        "  ?item rdfs:label ?label .\n"
        "  FILTER EXISTS { ?item wdt:P50|wdt:P2093 ?anyAuthor . }\n"
        "  FILTER NOT EXISTS { ?member wdt:P179 ?item . }\n"
        f"{_WORK_DETAILS}\n"
        f"{_label_service(languages)}\n"
        f"}}\nLIMIT {ROW_LIMIT * 4}"
    )


def series_members_query(series_qid: str, languages: Sequence[str] = ()) -> str:
    """SPARQL listing every work in a series with its ordinal. Editions are excluded."""
    if not _QID.match(series_qid):
        raise ValueError(f"not a Wikidata item id: {series_qid!r}")
    return (
        f"SELECT ?work ?workLabel ?author ?authorLabel ?authorName "
        f"?series ?seriesLabel ?ordinal ?pubDate WHERE {{\n"
        f"{_AS_WRITTEN}\n"
        f"  VALUES ?series {{ wd:{series_qid} }}\n"
        "  ?seriesStatement ps:P179 ?series .\n"
        "  ?work p:P179 ?seriesStatement .\n"
        "  FILTER NOT EXISTS { ?work wdt:P629 ?editionOf . }\n"
        "  OPTIONAL { ?seriesStatement pq:P1545 ?qualifierOrdinal . }\n"
        "  OPTIONAL { ?work wdt:P1545 ?directOrdinal . }\n"
        "  BIND(COALESCE(?qualifierOrdinal, ?directOrdinal) AS ?ordinal)\n"
        "  OPTIONAL { ?work wdt:P50 ?author . }\n"
        "  OPTIONAL { ?work wdt:P2093 ?authorName . }\n"
        "  OPTIONAL { ?work wdt:P577 ?pubDate . }\n"
        f"{_label_service(languages)}\n"
        f"}}\nLIMIT {ROW_LIMIT}"
    )


# --------------------------------------------------------------------------- results


def binding_value(binding: dict[str, Any], var: str) -> str | None:
    """The ``value`` of one variable in a SPARQL JSON result row, if bound."""
    cell = binding.get(var)
    value = cell.get("value") if isinstance(cell, dict) else None
    return value if isinstance(value, str) and value else None


def qid_from_uri(uri: str | None) -> str | None:
    """``"http://www.wikidata.org/entity/Q42"`` -> ``"Q42"``; ``None`` for anything else."""
    if not uri or not uri.startswith(ENTITY_PREFIX):
        return None
    qid = uri.removeprefix(ENTITY_PREFIX)
    return qid if _QID.match(qid) else None


def _label(binding: dict[str, Any], var: str) -> str | None:
    """A label, or ``None`` when the label service fell back to the bare QID."""
    label = binding_value(binding, var)
    return None if label is None or _QID.match(label) else label.strip()


@dataclass
class _WorkRows:
    """Everything the result rows say about one work (rows multiply over OPTIONALs)."""

    qid: str
    title: str | None = None
    items: list[str] = field(default_factory=list)
    authors: dict[str, str] = field(default_factory=dict)
    author_names: list[str] = field(default_factory=list)
    series: dict[str, tuple[str | None, str | None]] = field(default_factory=dict)
    years: set[int] = field(default_factory=set)

    def add(self, row: dict[str, Any]) -> None:
        self.title = self.title or _label(row, "workLabel")
        if (item := qid_from_uri(binding_value(row, "item"))) and item not in self.items:
            self.items.append(item)
        if (author := qid_from_uri(binding_value(row, "author"))) and (
            label := _label(row, "authorLabel")
        ):
            self.authors.setdefault(author, label)
        if (name := binding_value(row, "authorName")) and name not in self.author_names:
            self.author_names.append(name)
        if series := qid_from_uri(binding_value(row, "series")):
            label, ordinal = self.series.get(series, (None, None))
            self.series[series] = (
                label or _label(row, "seriesLabel"),
                ordinal or binding_value(row, "ordinal"),
            )
        if (year := parse_year(binding_value(row, "pubDate"))) is not None:
            self.years.add(year)

    def to_candidate(self, *, isbn: str | None = None) -> BookCandidate | None:
        if not self.title:
            return None
        edition = next((item for item in self.items if item != self.qid), None)
        return BookCandidate(
            source="wikidata",
            source_id=self.qid,
            title=self.title,
            authors=list(self.authors.values()) or self.author_names,
            publish_year=min(self.years) if self.years else None,
            isbn13=[i for i in [to_isbn13(isbn)] if i],
            isbn10=[i for i in [to_isbn10(isbn)] if i],
            work_id=self.qid,
            edition_id=edition,
            series=[
                SeriesRef(name=label, position=ordinal, source="wikidata", source_id=qid)
                for qid, (label, ordinal) in self.series.items()
                if label
            ],
        )


def candidates_from_bindings(
    bindings: Sequence[dict[str, Any]], *, isbn: str | None = None
) -> list[BookCandidate]:
    """Group SPARQL rows by work into candidates, keeping first-seen (search rank) order.

    ``isbn`` (for ISBN lookups) is recorded on every candidate so it can be merged with
    other sources' records of the same edition.
    """
    works: dict[str, _WorkRows] = {}
    for row in bindings:
        qid = qid_from_uri(binding_value(row, "work"))
        if qid is not None:
            works.setdefault(qid, _WorkRows(qid)).add(row)
    candidates = (rows.to_candidate(isbn=isbn) for rows in works.values())
    return [c for c in candidates if c is not None]


def ordinal_number(position: str | None) -> float | None:
    """Numeric value of a series ordinal: ``"3"``, ``"3.5"``, ``"Book Two"``, ``"IV"``."""
    if not position:
        return None
    if match := _NUMBER.search(position):
        return float(match.group().replace(",", "."))
    for token in fold(position).split():
        if token in _WORD_NUMBERS:
            return _WORD_NUMBERS[token]
        if _ROMAN.match(token):
            return float(_roman_value(token))
    return None


def _roman_value(token: str) -> int:
    values = {"i": 1, "v": 5, "x": 10}
    total = 0
    for current, following in zip(token, [*token[1:], ""], strict=True):
        value = values[current]
        total += -value if following and values[following] > value else value
    return total


def series_sort_key(candidate: BookCandidate, series_qid: str) -> tuple[Any, ...]:
    """Sort key for reading order: ordinal, then publication year, then title."""
    position = next(
        (s.position for s in candidate.series if s.source_id == series_qid),
        None,
    )
    number = ordinal_number(position)
    year = candidate.publish_year
    return (
        number is None,
        number or 0.0,
        position or "",
        year is None,
        year or 0,
        fold(candidate.title),
    )


# --------------------------------------------------------------------------- source


class WikidataSource:
    """:class:`~shelf.metadata.base.MetadataSource` for works and their series on Wikidata."""

    name: str = "wikidata"

    def __init__(
        self,
        client: httpx.AsyncClient,
        *,
        cache: AsyncCache | None = None,
        endpoint: str = WIKIDATA_SPARQL_URL,
        min_relevance: float = 0.65,
        max_concurrency: int = 2,
        retry: RetryPolicy | None = None,
    ) -> None:
        self._http = SourceHttp(
            client, self.name, max_concurrency=max_concurrency, retry=retry, cache=cache
        )
        self._endpoint = endpoint
        self._min_relevance = min_relevance

    async def search(self, query: BookQuery) -> list[BookCandidate]:
        """Find works by exact title; keep those whose author plausibly matches too."""
        if not query.title:
            return await self.by_isbn(query.isbn) if query.isbn else []
        found = (await self.by_titles([query.title], languages=query.languages)).get(
            query.title, []
        )
        return [c for c in found if score_candidate(query, c) >= self._min_relevance]

    async def by_titles(
        self, titles: Sequence[str], *, languages: Sequence[str] = ()
    ) -> dict[str, list[BookCandidate]]:
        """Works for each title, in as few requests as possible. Authors are not checked."""
        found: dict[str, list[BookCandidate]] = {}
        wanted = unique([t for t in titles if t.strip()])
        for start in range(0, len(wanted), TITLES_PER_QUERY):
            batch = wanted[start : start + TITLES_PER_QUERY]
            sparql = titles_query(batch, languages)
            rows = await self._select(sparql) if sparql else []
            by_label: dict[str, list[dict[str, Any]]] = {}
            for row in rows:
                by_label.setdefault(binding_value(row, "label") or "", []).append(row)
            for title in batch:
                mine = [r for v in label_variants(title) for r in by_label.get(v, [])]
                if mine:
                    found[title] = candidates_from_bindings(mine)
        return found

    async def by_isbn(self, isbn: str) -> list[BookCandidate]:
        """Find the work (with series) for an ISBN via its edition item."""
        sparql = isbn_query(isbn)
        if sparql is None:
            return []
        return candidates_from_bindings(await self._select(sparql), isbn=isbn)

    async def series_members(
        self, series_qid: str, *, languages: Sequence[str] = ()
    ) -> list[BookCandidate]:
        """All works in a series (e.g. ``"Q..."`` from ``SeriesRef.source_id``), in order."""
        rows = await self._select(series_members_query(series_qid, languages))
        members = candidates_from_bindings(rows)
        return sorted(members, key=lambda c: series_sort_key(c, series_qid))

    async def _select(self, sparql: str) -> list[dict[str, Any]]:
        payload = await self._http.post_form_json(
            self._endpoint, data={"query": sparql}, headers={"Accept": SPARQL_JSON}
        )
        try:
            bindings = payload["results"]["bindings"]
        except (KeyError, TypeError) as exc:
            raise MetadataSourceError(self.name, "unexpected SPARQL result shape") from exc
        return [b for b in bindings if isinstance(b, dict)]
