import cv2
import numpy as np
import pytest

from shelf.domain.types import Box
from shelf.imaging.rectify import (
    map_box_through_homography,
    map_points,
    order_corners,
    rectify_quad,
)

RED, GREEN, BLUE, YELLOW = (0, 0, 255), (0, 255, 0), (255, 0, 0), (0, 255, 255)
CARD_W, CARD_H = 400, 200


def card() -> np.ndarray:
    """A 400x200 test card: grid lines plus a coloured square in each corner."""
    img = np.full((CARD_H, CARD_W, 3), 200, np.uint8)
    for x in range(0, CARD_W, 40):
        cv2.line(img, (x, 0), (x, CARD_H - 1), (60, 60, 60), 2)
    for y in range(0, CARD_H, 40):
        cv2.line(img, (0, y), (CARD_W - 1, y), (60, 60, 60), 2)
    img[10:50, 10:50] = RED  # top-left
    img[10:50, 350:390] = GREEN  # top-right
    img[150:190, 350:390] = BLUE  # bottom-right
    img[150:190, 10:50] = YELLOW  # bottom-left
    return img


def photographed_card() -> tuple[np.ndarray, np.ndarray]:
    """The card warped into a 1000x800 'photo' as a skewed quad; returns (photo, quad)."""
    quad = np.array([[180, 150], [820, 230], [760, 610], [140, 520]], np.float32)
    src = np.array([[0, 0], [CARD_W - 1, 0], [CARD_W - 1, CARD_H - 1], [0, CARD_H - 1]])
    h = cv2.getPerspectiveTransform(src.astype(np.float32), quad)
    photo = cv2.warpPerspective(card(), h, (1000, 800), borderValue=(20, 20, 20))
    return photo, quad


def colour_centre(img: np.ndarray, colour: tuple[int, int, int]) -> np.ndarray:
    dist = np.abs(img.astype(int) - np.array(colour)).sum(axis=2)
    ys, xs = np.nonzero(dist < 90)
    assert xs.size > 50
    return np.array([xs.mean(), ys.mean()])


def test_order_corners_any_input_order():
    tl, tr, br, bl = (180, 150), (820, 230), (760, 610), (140, 520)
    for shuffled in ([br, tl, bl, tr], [bl, br, tr, tl], [tr, bl, tl, br]):
        assert order_corners(shuffled).tolist() == [list(tl), list(tr), list(br), list(bl)]


def test_order_corners_of_rotated_rectangle():
    # Rectangle rotated by 30 degrees: TL is the corner nearest the image origin.
    centre, half = (
        np.array([500.0, 500.0]),
        np.array([[-200, -100], [200, -100], [200, 100], [-200, 100]]),
    )
    a = np.radians(30)
    rot = np.array([[np.cos(a), -np.sin(a)], [np.sin(a), np.cos(a)]])
    corners = half @ rot.T + centre
    ordered = order_corners(corners[[2, 0, 3, 1]])
    assert np.allclose(ordered, corners, atol=1e-3)


@pytest.mark.parametrize(
    "corners",
    [
        [(0, 0), (10, 0), (20, 0), (30, 0)],  # collinear
        [(0, 0), (10, 0), (10, 10)],  # three points
        [(0, 0), (100, 0), (30, 30), (0, 100)],  # concave dart
        [(0, 0), (1, 0), (np.nan, 1), (0, 1)],
    ],
)
def test_bad_corners_raise(corners):
    with pytest.raises(ValueError):
        order_corners(corners)


def test_rectify_recovers_the_card():
    photo, quad = photographed_card()
    shuffled = quad[[2, 0, 3, 1]]
    result = rectify_quad(photo, shuffled, out_w=CARD_W, out_h=CARD_H)
    assert result.image.shape == (CARD_H, CARD_W, 3)
    expected = card()
    for colour in (RED, GREEN, BLUE, YELLOW):
        assert np.allclose(
            colour_centre(result.image, colour), colour_centre(expected, colour), atol=3
        )
    diff = np.abs(result.image.astype(int) - expected.astype(int))[5:-5, 5:-5]
    assert diff.mean() < 12


def test_default_output_size_uses_longest_edges():
    img = np.zeros((100, 200, 3), np.uint8)
    result = rectify_quad(img, [(10, 20), (110, 20), (110, 70), (10, 70)])
    assert result.image.shape[:2] == (51, 101)
    skew = rectify_quad(img, [(10, 20), (110, 20), (130, 80), (0, 70)])
    width = max(100, np.hypot(130, 10))
    assert skew.image.shape[1] == round(width + 1)


def test_single_output_dimension_keeps_aspect_ratio():
    img = np.zeros((100, 300, 3), np.uint8)
    corners = [(0, 0), (199, 0), (199, 99), (0, 99)]
    assert rectify_quad(img, corners, out_w=400).image.shape[:2] == (200, 400)
    assert rectify_quad(img, corners, out_h=50).image.shape[:2] == (50, 100)


def test_homography_maps_boxes_between_photo_and_rectified():
    photo, quad = photographed_card()
    result = rectify_quad(photo, quad, out_w=CARD_W, out_h=CARD_H)
    # The quad's own corners land on the output corners.
    assert np.allclose(
        map_points(quad, result.homography), [[0, 0], [399, 0], [399, 199], [0, 199]], atol=1e-3
    )
    # A box around the blue square in the rectified image maps back onto it in the photo.
    blue_rect = Box(x0=350, y0=150, x1=390, y1=190)
    blue_photo = map_box_through_homography(blue_rect, result.inverse)
    cx, cy = colour_centre(photo, BLUE)
    assert blue_photo.x0 < cx < blue_photo.x1 and blue_photo.y0 < cy < blue_photo.y1
    # And forward again (the bounding box of a skewed box can only grow).
    back = map_box_through_homography(blue_photo, result.homography)
    assert back.x0 <= blue_rect.x0 + 1e-6 and back.x1 >= blue_rect.x1 - 1e-6
    assert back.iou(blue_rect) > 0.5


def test_map_box_identity_and_scale():
    box = Box(x0=10, y0=20, x1=30, y1=60)
    assert map_box_through_homography(box, np.eye(3)) == box
    scale = np.diag([2.0, 3.0, 1.0])
    assert map_box_through_homography(box, scale) == box.scaled(2.0, 3.0)


def test_map_points_at_infinity_raises():
    h = np.array([[1.0, 0, 0], [0, 1.0, 0], [1.0, 0, 0]])  # w = x
    with pytest.raises(ValueError, match="infinity"):
        map_points([(0.0, 5.0)], h)
    with pytest.raises(ValueError, match="both sides"):
        map_box_through_homography(Box(x0=-1, y0=0, x1=1, y1=1), h)
