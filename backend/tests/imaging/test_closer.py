"""One shelf, seen as closely as its photo allows, with books at any angle."""

import math

import cv2
import numpy as np
import pytest

from shelf.domain.types import Box, Orientation
from shelf.imaging.closer import MARGIN_MM, Line, ShelfPicture, line_of, snug
from shelf.imaging.spines import cut_spine, spine_outline
from tests.imaging.test_spines import BLUE, around, corners, draw, share_of, shelf, wall_in

SCALE = 2.0  # photo pixels per mm
TO_FACE = np.diag([1 / SCALE, 1 / SCALE, 1.0])
WHOLE = Box(x0=0, y0=0, x1=450, y1=400)


def picture(*books: np.ndarray) -> ShelfPicture:
    photo = shelf()
    for book in books:
        draw(photo, book)
    return ShelfPicture(photo, TO_FACE, WHOLE)


def on_the_shelf(book: np.ndarray, *, flat: bool = False) -> Line:
    return line_of((book / SCALE + MARGIN_MM).tolist(), flat=flat)


def test_a_line_and_its_outline_say_the_same():
    book = corners((300, 300), 40, 260, 20)
    line = line_of(book.tolist(), flat=False)
    assert (line.thick, line.length) == pytest.approx((40, 260))
    assert line.quad()[[3, 0, 1, 2]] == pytest.approx(book)


def test_positions_go_from_the_photo_to_the_bookcase_and_back():
    p = picture()
    where = np.array([[10.0, 20.0], [300.0, 200.0]])
    assert p.in_the_photo(where) == pytest.approx((p.on_the_bookcase(where)) * SCALE)
    assert p.detail(Line(100, 50, 100, 250, 30)) == pytest.approx(SCALE)


@pytest.mark.parametrize("lean", [-60, -45, -20, 0, 20, 45, 60])
def test_a_rough_line_settles_on_the_edges_of_the_book(lean):
    book = corners((480, 420), 60, 440, lean)
    true = on_the_shelf(book)
    rough = Line(true.x0 + 4, true.y0 - 5, true.x1 - 3, true.y1 + 4, true.thick * 1.2)
    found = snug(picture(book), rough)
    assert (found.x0, found.y0, found.x1, found.y1) == pytest.approx(
        (true.x0, true.y0, true.x1, true.y1), abs=4
    )
    assert found.thick == pytest.approx(true.thick, abs=3)


@pytest.mark.parametrize("lean", [0, 35, 70])
def test_along_shows_nothing_but_the_book(lean):
    book = corners((480, 420), 60, 440, lean)
    strip = picture(book).along(on_the_shelf(book))
    assert strip.shape[1] > 1000  # large enough to read
    upper = strip[: (strip.shape[0] - 10) // 2]
    middle = upper[int(len(upper) * 0.2) : int(len(upper) * 0.8), 60:-60]
    # Dark books are lit, so the colour isn't the same; but it is one colour all over.
    assert np.median(np.abs(middle.astype(int) - np.median(middle, axis=(0, 1))), axis=None) < 6
    assert (
        np.abs(middle.astype(int) - np.median(middle, axis=(0, 1))).sum(axis=2) < 40
    ).mean() > 0.75


def test_every_number_is_written_on_the_whole_shelf():
    book = corners((480, 420), 60, 440, 10)
    p = picture(book)
    plain, numbered = p.whole(), p.whole([(1, on_the_shelf(book))])
    assert plain.shape == numbered.shape
    assert (plain != numbered).any()


@pytest.mark.parametrize("lean", [-65, -50, -45, 45, 50, 65])
def test_a_diagonal_book_is_cut_out_along_its_own_edges(lean):
    """Around 45 degrees a book fills its box the same way whichever way it leans: only its edges
    tell how thick it is and which way it goes."""
    photo, book = shelf(), corners((480, 440), 60, 460, lean)
    draw(photo, book)
    spine = spine_outline(photo, around(book), Orientation.LEANING)
    cut = cut_spine(photo, spine)
    assert share_of(BLUE, cut) > 0.6
    assert wall_in(cut) < 0.2
    across, along = sorted((spine.width, spine.height))
    assert across == pytest.approx(60, abs=8)
    assert along == pytest.approx(460, abs=25)


def test_a_lying_book_that_slopes_keeps_its_slope():
    book = corners((480, 420), 60, 440, 80)  # nearly lying down
    a = math.radians(80)
    assert abs(math.degrees(a) - 90) == pytest.approx(10)
    line = on_the_shelf(book)
    found = snug(picture(book), line)
    assert abs(found.y1 - found.y0) == pytest.approx(abs(line.y1 - line.y0), abs=3)
    assert cv2.contourArea(found.quad().astype(np.float32)) == pytest.approx(
        cv2.contourArea(line.quad().astype(np.float32)), rel=0.12
    )
