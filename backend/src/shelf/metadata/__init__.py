"""Book metadata: ISBN handling, open metadata sources, fuzzy matching and resolution.

Sources: Open Library (search, editions, descriptions, covers), Wikidata (series and
reading order) and Google Books, for somebody who waits with a barcode or a title. All
are reached through one shared ``httpx.AsyncClient`` (see :func:`create_http_client`) and
combined by :class:`MetadataResolver`. See each module's docstring for what the source
really answers.
"""

from shelf.metadata.base import (
    AsyncCache,
    BookQuery,
    DescriptionSource,
    InMemoryCache,
    MetadataSource,
    MetadataSourceError,
    RetryPolicy,
    SourceHttp,
    create_http_client,
)
from shelf.metadata.googlebooks import GoogleBooksSource, GoogleFeedSource
from shelf.metadata.isbn import extract_isbns, normalize_isbn, to_isbn10, to_isbn13
from shelf.metadata.matching import dedupe_candidates, rank_candidates
from shelf.metadata.openlibrary import OpenLibrarySource
from shelf.metadata.resolver import MetadataResolver, ResolveResult, default_sources
from shelf.metadata.wikidata import WikidataSource

__all__ = [
    "AsyncCache",
    "BookQuery",
    "DescriptionSource",
    "GoogleBooksSource",
    "GoogleFeedSource",
    "InMemoryCache",
    "MetadataResolver",
    "MetadataSource",
    "MetadataSourceError",
    "OpenLibrarySource",
    "ResolveResult",
    "RetryPolicy",
    "SourceHttp",
    "WikidataSource",
    "create_http_client",
    "dedupe_candidates",
    "default_sources",
    "extract_isbns",
    "normalize_isbn",
    "rank_candidates",
    "to_isbn10",
    "to_isbn13",
]
