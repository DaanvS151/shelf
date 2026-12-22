"""From a rough box in a photo to one book, straightened, also when it leans or lies down."""

import math

import cv2
import numpy as np
import pytest

from shelf.domain.types import Box, Orientation
from shelf.imaging.spines import cut_spine, reading_strip, spine_outline, strip_sheet

BLUE, RED, WALL = (140, 60, 30), (40, 40, 170), (70, 75, 80)
GOLD = (90, 200, 240)
STANDING, LEANING, FLAT = Orientation.UPRIGHT, Orientation.LEANING, Orientation.FLAT


def corners(middle: tuple[float, float], thick: float, tall: float, lean: float) -> np.ndarray:
    """A standing book that leans ``lean`` degrees to the right: top left first, clockwise."""
    a = math.radians(lean)
    up = np.array([math.sin(a), -math.cos(a)]) * tall / 2
    right = np.array([math.cos(a), math.sin(a)]) * thick / 2
    m = np.array(middle)
    return np.array([m + up - right, m + up + right, m - up + right, m - up - right])


def paint(photo: np.ndarray, shape: np.ndarray, colour: tuple[int, int, int]) -> None:
    fine = np.round(shape * 16).astype(np.int32)  # sixteenths of a pixel
    cv2.fillConvexPoly(photo, fine, colour, cv2.LINE_AA, 4)


def draw(photo: np.ndarray, book: np.ndarray) -> None:
    """A blue book with a gold title over the first third of its spine."""
    tl, tr, br, bl = book

    def at(across: float, down: float) -> np.ndarray:
        top, bottom = tl + across * (tr - tl), bl + across * (br - bl)
        return top + down * (bottom - top)

    paint(photo, book, BLUE)
    paint(photo, np.array([at(0.2, 0.08), at(0.8, 0.08), at(0.8, 0.3), at(0.2, 0.3)]), GOLD)


def around(book: np.ndarray) -> Box:
    """The upright box a reader draws around it."""
    (x0, y0), (x1, y1) = book.min(axis=0), book.max(axis=0)
    return Box(x0=x0, y0=y0, x1=x1, y1=y1)


def shelf() -> np.ndarray:
    grain = np.random.default_rng(3).normal(0, 4, (800, 900, 3))
    photo = np.clip(np.full((800, 900, 3), WALL) + grain, 0, 255).astype(np.uint8)
    for x in (60, 125, 190, 760, 825):
        paint(photo, corners((x, 480), 58, 560, 0), RED)
    return photo


def share_of(colour: tuple[int, int, int], image: np.ndarray) -> float:
    return float((np.abs(image.astype(int) - colour).sum(axis=2) < 90).mean())


def wall_in(cut: np.ndarray) -> float:
    """How much of a cut-out isn't the book."""
    return 1 - share_of(BLUE, cut) - share_of(GOLD, cut)


# ------------------------------------------------------------------------ outlines


@pytest.mark.parametrize("lean", [-30, -12, -5, 5, 12, 30])
def test_a_leaning_book_is_cut_out_along_its_own_edges(lean):
    photo, book = shelf(), corners((480, 480), 60, 520, lean)
    draw(photo, book)
    spine = spine_outline(photo, around(book), LEANING)
    assert spine.lean_deg == pytest.approx(lean, abs=1)
    assert spine.quad == pytest.approx(book, abs=8)
    assert wall_in(cut_spine(photo, spine)) < 0.1  # the box around it is mostly wall


@pytest.mark.parametrize("lean", [-8, 0, 8])
def test_a_leaning_book_is_found_when_the_reader_calls_it_upright(lean):
    photo, book = shelf(), corners((480, 480), 60, 520, lean)
    draw(photo, book)
    spine = spine_outline(photo, around(book), STANDING)
    assert spine.lean_deg == pytest.approx(lean, abs=1)


def test_a_straight_book_under_a_leaning_one_does_not_straighten_it():
    photo, leaning = shelf(), corners((480, 480), 60, 520, 25)
    paint(photo, corners((560, 640), 40, 180, 0), GOLD)  # bright, in the gap under it
    draw(photo, leaning)
    spine = spine_outline(photo, around(leaning), LEANING)
    assert spine.lean_deg == pytest.approx(25, abs=1.5)
    assert wall_in(cut_spine(photo, spine)) < 0.05


@pytest.mark.parametrize("lean", [0, 5, -8])
def test_a_lying_book_that_slopes_is_straightened(lean):
    photo = shelf()
    book = np.roll(corners((480, 400), 60, 460, 90 + lean), 1, axis=0)  # from its left end
    draw(photo, book)
    spine = spine_outline(photo, around(book), FLAT)
    assert spine.lean_deg == pytest.approx(lean, abs=1)
    cut = cut_spine(photo, spine)
    assert (cut.shape[1], cut.shape[0]) == (pytest.approx(460, abs=8), pytest.approx(60, abs=8))
    assert wall_in(cut) < 0.05


def test_a_cover_facing_out_is_left_as_it_is():
    photo, cover = shelf(), corners((480, 480), 300, 420, 0)
    draw(photo, cover)
    cv2.line(photo, (420, 660), (540, 330), GOLD, 25)  # a slanting picture on the cover
    spine = spine_outline(photo, around(cover), Orientation.FACE_OUT)
    assert (spine.lean_deg, spine.width, spine.height) == (0, 300, 420)


def test_a_box_at_the_edge_of_the_photo_is_no_problem():
    photo, book = shelf(), corners((880, 480), 60, 520, 8)
    draw(photo, book)
    cut = cut_spine(photo, spine_outline(photo, around(book), LEANING))
    assert cut.shape[0] > 400


# ------------------------------------------------------------------------ strips to read


@pytest.mark.parametrize("lean", [0, 20])
def test_the_top_of_a_standing_book_becomes_the_left_of_its_strip(lean):
    photo, book = shelf(), corners((480, 480), 60, 520, lean)
    draw(photo, book)
    strip = reading_strip(cut_spine(photo, spine_outline(photo, around(book), LEANING)), LEANING)
    height, length = strip.shape[:2]
    assert length == 1100  # enlarged: the book was 520 pixels tall
    assert height == pytest.approx(127, abs=12)
    gold = [share_of(GOLD, part) for part in np.array_split(strip, 3, axis=1)]
    assert gold[0] > 0.3 and max(gold[1:]) < 0.02


def test_the_strip_of_a_lying_book_is_not_turned():
    lying = np.full((60, 520, 3), BLUE, np.uint8)
    lying[20:40, 40:170] = GOLD
    strip = reading_strip(lying, FLAT)
    left, right = np.array_split(strip, 2, axis=1)
    assert strip.shape[1] == 1100
    assert share_of(GOLD, left) > 0.1 and share_of(GOLD, right) == 0


def test_a_sheet_shows_every_strip_beside_its_own_number():
    thin, thick = np.full((28, 1100, 3), BLUE, np.uint8), np.full((200, 1100, 3), RED, np.uint8)
    sheet = strip_sheet([(3, thin), (12, thick)])
    top, bottom = sheet[:48], sheet[48:]
    assert share_of(BLUE, top[:, 70:1170]) > 0.55 and share_of(RED, top) == 0
    assert share_of(RED, bottom[:, 70:1170]) > 0.9 and share_of(BLUE, bottom) == 0
    # Both have a yellow number in front, and "12" takes more ink than "3".
    three, twelve = (share_of((60, 230, 255), part[:, :70]) * part.size for part in (top, bottom))
    assert twelve > three > 0
