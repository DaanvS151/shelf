"""The cover of any book, looked up at the moment somebody holds it up. Nothing to keep.

Open Library and Google Books both hand out covers by their own number or by ISBN. The app gets
an address of ours, and only when it shows the picture do we ask them, one after the other. A
phone could ask them itself, but where they have no cover they send a sheet that says so.
"""

from __future__ import annotations

import asyncio
import logging
import re
from collections.abc import Iterable
from urllib.parse import urlencode

import cv2
import httpx
import numpy as np

from shelf.domain.types import BookCandidate
from shelf.imaging import load_image
from shelf.metadata.openlibrary import cover_url_for_id, cover_url_for_isbn

logger = logging.getLogger(__name__)

PATH = "/api/cover"
MAX_SIDE = 900
PATIENCE = 8.0  # seconds for one address
_OPENLIBRARY = re.compile(r"^https://covers\.openlibrary\.org/b/id/(\d+)-")
_GOOGLE = re.compile(r"^https://books\.google\.com/books/content\?(?:.*&)?id=([\w-]+)")

# "No cover" at Google Books, on grey and on white: how light it is in 9 rows of 6 places.
_SHEETS = [
    np.frombuffer(bytes.fromhex(rows), np.uint8).reshape(9, 6).astype(int)
    for rows in (
        "9a9c9c9c9c9a9c9e9e9e9e9b9ba2a6a6a29c9ca2abaca19a9c9f9f9fa09c9c9f9f9f9f9c9da0a0a0a09c9b9e"
        "a2a2a09b969797979898",
        "fffffffffffffffffffffffffff6f2f1f6fffffdfaf5fcfffffff0f1fffffdf7f4f3f4fcfbf7f4f5f6fdffff"
        "ffffffffffffffffffff",
    )
]


def cover_link(book: BookCandidate, isbn: str | None = None) -> str | None:
    """Where the app finds the cover of this book, if somebody may have it."""
    asked: list[tuple[str, str]] = []
    if found := _OPENLIBRARY.match(book.cover_url or ""):
        asked.append(("ol", found[1]))
    if found := _GOOGLE.match(book.cover_url or ""):
        asked.append(("google", found[1]))
    numbers = dict.fromkeys(n for n in (isbn, *book.isbn13[:2]) if n)
    asked += [("isbn", n) for n in numbers]
    return f"{PATH}?{urlencode(asked)}" if asked else None


def google_cover(isbn: str) -> str:
    return _google(vid=f"ISBN{isbn}")


def _google(**which: str) -> str:
    # ``fife`` is how wide; without it they send a thumbnail
    return "https://books.google.com/books/content?" + urlencode(
        {**which, "printsec": "frontcover", "img": 1, "zoom": 1, "fife": "w600"}
    )


def addresses(ol: int | None, google: str | None, isbns: Iterable[str]) -> list[str]:
    """Where to look, best first. The number that was scanned is this very printing."""
    isbns = list(isbns)
    return [
        *(cover_url_for_isbn(n) for n in isbns[:1]),
        *([cover_url_for_id(ol) + "?default=false"] if ol else []),
        *([_google(id=google)] if google else []),
        *(google_cover(n) for n in isbns),
        *(cover_url_for_isbn(n) for n in isbns[1:]),
    ]


def as_cover(data: bytes) -> np.ndarray | None:
    """The picture, unless it is none: too small, blank, a sheet that says so or a title page."""
    try:
        image = load_image(data, max_side=MAX_SIDE)
    except ValueError:
        return None
    height, width = image.shape[:2]
    spread = float(image.std())
    blank = spread < 6 or (spread < 12 and float(image.mean()) > 235)
    return None if height < 120 or width < 60 or blank or _is_a_sheet(image) else image


def _is_a_sheet(image: np.ndarray) -> bool:
    if int((image.max(2) - image.min(2)).max()) > 10:
        return False  # it has colour
    grey = cv2.resize(cv2.cvtColor(image, cv2.COLOR_BGR2GRAY), (6, 9), interpolation=cv2.INTER_AREA)
    return any(np.abs(grey.astype(int) - sheet).mean() < 10 for sheet in _SHEETS)


async def fetch_cover(client: httpx.AsyncClient, urls: Iterable[str]) -> np.ndarray | None:
    """The first of these that is a cover."""
    for url in dict.fromkeys(urls):
        try:
            response = await client.get(url, timeout=PATIENCE)
        except httpx.HTTPError as exc:
            logger.info("no cover from %s: %s", httpx.URL(url).host, type(exc).__name__)
            continue
        if response.status_code != 200 or len(response.content) < 2000:
            continue
        image = await asyncio.to_thread(as_cover, response.content)
        if image is not None:
            return image
    return None
