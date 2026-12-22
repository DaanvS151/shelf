"""A bookcase photographed from the side: its real proportions, places and straight-on views.

The bookcase is drawn at one pixel to the millimetre and seen through a pinhole camera, so the
right answer is always known.
"""

import math

import cv2
import numpy as np
import pytest

from shelf.domain.types import Box
from shelf.imaging.frontview import face_view, photo_to_face
from shelf.imaging.perspective import front_view

PHOTO = (3000, 4000)  # width and height in pixels
TALL, WIDE, LOW = (900, 2000), (2400, 2000), (1600, 700)  # bookcases, in millimetres


def corners_of(case: tuple[int, int]) -> np.ndarray:
    width, height = case
    return np.array([[0, 0], [width, 0], [width, height], [0, height]], dtype=float)


def seen_from(
    turn: float, tilt: float, roll: float, case: tuple[int, int], lens: float = 0.75
) -> np.ndarray:
    """Where the corners of a bookcase 4.5 metres away end up in the photo.

    ``turn`` is how far to the side the photographer stands, ``lens`` the focal length as a
    share of the photo's long side; all angles in degrees.
    """
    a, b, c = (math.radians(v) for v in (turn, tilt, roll))
    sideways = [[math.cos(a), 0, math.sin(a)], [0, 1, 0], [-math.sin(a), 0, math.cos(a)]]
    upwards = [[1, 0, 0], [0, math.cos(b), -math.sin(b)], [0, math.sin(b), math.cos(b)]]
    askew = [[math.cos(c), -math.sin(c), 0], [math.sin(c), math.cos(c), 0], [0, 0, 1]]
    flat = np.column_stack([corners_of(case) - np.array(case) / 2, np.zeros(4)])
    x, y, z = (np.array(askew) @ upwards @ sideways @ flat.T) + [[0], [0], [4500]]
    pixels = lens * max(PHOTO)
    return np.column_stack([x / z * pixels + PHOTO[0] / 2, y / z * pixels + PHOTO[1] / 2])


@pytest.mark.parametrize("case", [TALL, WIDE, LOW], ids=["tall", "wide", "low"])
@pytest.mark.parametrize(
    ("turn", "tilt", "roll"),
    [(0, 0, 0), (12, 4, 1), (-25, 5, -2), (40, -12, 3), (0, 20, 0), (30, 0, 0)],
    ids=["straight on", "nearly", "left", "far right", "from below", "right and level"],
)
@pytest.mark.parametrize("lens", [0.69, 0.75])
def test_the_proportions_come_out_of_an_angled_photo(case, turn, tilt, roll, lens):
    corners = seen_from(turn, tilt, roll, case, lens)
    width, height = case
    assert front_view(corners, *PHOTO).aspect == pytest.approx(width / height, rel=0.03)


@pytest.mark.xfail(strict=True, reason="any lens between very wide and long telephoto is believed")
@pytest.mark.parametrize(("case", "lens"), [(TALL, 0.75), (LOW, 0.8)], ids=["tall", "low"])
def test_a_finger_a_little_off_does_not_change_the_shape_of_the_bookcase(case, lens):
    corners = seen_from(25, 3, 1, case, lens)
    shapes = []
    for corner in range(4):
        for slip in [(8, 0), (-8, 0), (0, 8), (0, -8)]:  # one pixel on the phone's screen
            tapped = corners.copy()
            tapped[corner] += slip
            shapes.append(front_view(tapped, *PHOTO).aspect)
    width, height = case
    assert shapes == pytest.approx([width / height] * 16, rel=0.1)


# ------------------------------------------------------------------------ straight-on views


SHELF = Box(x0=20, y0=820, x1=880, y1=1180)
BOOK = Box(x0=300, y0=900, x1=360, y1=1180)
RED, CREAM, WOOD = (40, 40, 200), (200, 225, 235), (60, 90, 120)


@pytest.fixture(scope="module")
def bookcase() -> np.ndarray:
    """The tall bookcase from the front: one shelf with a wall of cream behind one red book."""
    front = np.full((2000, 900, 3), WOOD, np.uint8)
    for box, colour in ((SHELF, CREAM), (BOOK, RED)):
        x0, y0, x1, y1 = (int(v) for v in box.model_dump().values())
        front[y0:y1, x0:x1] = colour
    return front


@pytest.fixture(scope="module")
def corners() -> np.ndarray:
    return seen_from(30, 6, 2, TALL)


@pytest.fixture(scope="module")
def photo(bookcase, corners) -> np.ndarray:
    drawn, there = corners_of(TALL).astype(np.float32), corners.astype(np.float32)
    return cv2.warpPerspective(bookcase, cv2.getPerspectiveTransform(drawn, there), PHOTO)


def test_a_shelf_is_cut_out_as_if_seen_from_the_front(bookcase, photo, corners):
    view = face_view(photo, photo_to_face(corners, (0, 0, *TALL)), SHELF, px_per_mm=1)
    straight = bookcase[820:1180, 20:880]
    assert view.image.shape == straight.shape
    unlike = np.abs(view.image.astype(int) - straight).sum(axis=2) > 120
    assert unlike.mean() < 0.02  # a line or two around the edges


def test_what_is_found_in_the_view_can_be_measured_in_millimetres(photo, corners):
    view = face_view(photo, photo_to_face(corners, (0, 0, *TALL)), SHELF)
    red = np.abs(view.image.astype(int) - RED).sum(axis=2) < 100
    rows, columns = np.flatnonzero(red.any(axis=1)), np.flatnonzero(red.any(axis=0))
    edges = np.array([[columns[0], rows[0], 1], [columns[-1] + 1, rows[-1] + 1, 1]], dtype=float)
    found = (edges @ view.to_face.T)[:, :2].ravel()
    assert found == pytest.approx([BOOK.x0, BOOK.y0, BOOK.x1, BOOK.y1], abs=3)


def test_a_large_shelf_is_shrunk_to_what_a_model_takes(photo, corners):
    view = face_view(photo, photo_to_face(corners, (0, 0, *TALL)), SHELF, max_side=600)
    assert view.image.shape[:2] == (251, 600)
