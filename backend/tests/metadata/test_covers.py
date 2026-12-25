"""Finding the cover of any book, and not taking "no cover" for one."""

import cv2
import httpx
import numpy as np
import pytest

from shelf.domain.types import BookCandidate
from shelf.metadata.covers import _SHEETS, addresses, as_cover, cover_link, fetch_cover

ISBN, OTHER = "9780552166591", "9780141439518"


def jpeg(image: np.ndarray) -> bytes:
    return cv2.imencode(".jpg", image)[1].tobytes()


FRONT = jpeg(np.random.default_rng(1).integers(0, 255, (300, 200, 3), np.uint8))


def sheet(n: int) -> bytes:
    big = cv2.resize(_SHEETS[n].astype(np.uint8), (128, 190), interpolation=cv2.INTER_NEAREST)
    noise = np.random.default_rng(2).integers(-6, 6, big.shape)  # as letters would
    return jpeg(np.clip(big.astype(int) + noise, 0, 255).astype(np.uint8))


@pytest.mark.parametrize(
    ("url", "link"),
    [
        ("https://covers.openlibrary.org/b/id/42-M.jpg", f"/api/cover?ol=42&isbn={ISBN}"),
        (
            "https://books.google.com/books/content?id=a-B_1&printsec=frontcover",
            f"/api/cover?google=a-B_1&isbn={ISBN}",
        ),
        ("http://192.168.1.1/restart", f"/api/cover?isbn={ISBN}"),
        (None, f"/api/cover?isbn={ISBN}"),
    ],
)
def test_the_app_gets_an_address_of_ours(url, link):
    book = BookCandidate(source="x", title="Mort", isbn13=[ISBN], cover_url=url)
    assert cover_link(book) == link


def test_the_scanned_number_goes_first_and_a_book_nobody_numbered_has_none():
    assert cover_link(BookCandidate(source="x", title="Mort", isbn13=[ISBN]), OTHER) == (
        f"/api/cover?isbn={OTHER}&isbn={ISBN}"
    )
    assert cover_link(BookCandidate(source="manual", title="Ouma se resepte")) is None


@pytest.mark.parametrize("n", [0, 1])
def test_a_sheet_that_says_there_is_no_cover_is_none(n):
    assert as_cover(sheet(n)) is None
    assert as_cover(FRONT) is not None


async def test_the_next_one_is_asked_when_one_has_no_cover():
    asked = []

    def answer(request: httpx.Request) -> httpx.Response:
        asked.append(request.url.host)
        if request.url.host == "covers.openlibrary.org":
            return httpx.Response(404)
        if request.url.params.get("id"):
            return httpx.Response(200, content=sheet(1))
        return httpx.Response(200, content=FRONT)

    async with httpx.AsyncClient(transport=httpx.MockTransport(answer)) as client:
        assert await fetch_cover(client, addresses(42, "abc", [ISBN])) is not None
    assert asked == ["covers.openlibrary.org"] * 2 + ["books.google.com"] * 2


async def test_no_cover_when_they_are_all_away():
    def away(request: httpx.Request) -> httpx.Response:
        raise httpx.ConnectError("away")

    async with httpx.AsyncClient(transport=httpx.MockTransport(away)) as client:
        assert await fetch_cover(client, addresses(None, None, [ISBN])) is None
