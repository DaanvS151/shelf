from itertools import pairwise

import cv2
import numpy as np
import pytest

from shelf.domain.types import Box, TextDirection
from shelf.imaging.crops import (
    READING_DIRECTIONS,
    crop_bounds,
    crop_box,
    make_tiles,
    reading_variants,
    rotate_to_horizontal,
)

RED, GREEN = (0, 0, 255), (0, 255, 0)


def blob_centre(img: np.ndarray, colour: tuple[int, int, int]) -> tuple[float, float]:
    ys, xs = np.nonzero(np.all(img == colour, axis=2))
    assert xs.size, "colour not found"
    return float(xs.mean()), float(ys.mean())


def rendered_text(text: str = "SHELF 42") -> np.ndarray:
    img = np.zeros((60, 320, 3), np.uint8)
    cv2.putText(img, text, (8, 45), cv2.FONT_HERSHEY_SIMPLEX, 1.4, (255, 255, 255), 3)
    return img


# --- crop_box ---------------------------------------------------------------------------


def test_crop_without_padding_is_exact():
    img = np.arange(300 * 400 * 3, dtype=np.uint32).reshape(300, 400, 3)
    crop = crop_box(img, Box(x0=10, y0=20, x1=110, y1=220), pad_frac=0)
    assert crop.shape[:2] == (200, 100)
    assert np.array_equal(crop, img[20:220, 10:110])


def test_crop_padding_is_relative_to_box_size():
    bounds = crop_bounds(Box(x0=100, y0=100, x1=200, y1=300), (1000, 1000), pad_frac=0.03)
    assert bounds == Box(x0=97, y0=94, x1=203, y1=306)


def test_crop_rounds_fractional_boxes_outwards():
    bounds = crop_bounds(Box(x0=10.4, y0=5.6, x1=20.2, y1=9.1), (100, 100), pad_frac=0)
    assert bounds == Box(x0=10, y0=5, x1=21, y1=10)


def test_crop_is_clamped_to_image():
    img = np.zeros((100, 200, 3), np.uint8)
    crop = crop_box(img, Box(x0=-50, y0=90, x1=30, y1=150), pad_frac=0.1)
    assert crop.shape[:2] == (16, 38)  # y: 90 - 6 = 84 .. clamped 100; x: clamped 0 .. 30 + 8


def test_crop_outside_image_raises():
    with pytest.raises(ValueError):
        crop_box(np.zeros((100, 200, 3), np.uint8), Box(x0=300, y0=10, x1=400, y1=20))


def test_crop_is_a_copy():
    img = np.zeros((50, 50, 3), np.uint8)
    crop = crop_box(img, Box(x0=0, y0=0, x1=10, y1=10))
    crop[:] = 255
    assert img.max() == 0


# --- reading directions -----------------------------------------------------------------


def test_top_to_bottom_spine_marker():
    # An English spine: the title starts at the top and the letters' tops face right.
    spine = np.zeros((300, 60, 3), np.uint8)
    spine[5:45, 20:40] = RED  # first letter, at the top
    spine[:, 54:] = GREEN  # tops of the letters, along the right edge
    out = reading_variants(spine)[TextDirection.TOP_TO_BOTTOM]
    assert out.shape[:2] == (60, 300)  # now a wide, short line of text
    rx, _ = blob_centre(out, RED)
    _, gy = blob_centre(out, GREEN)
    assert rx < 60  # text starts on the left
    assert gy < 10  # letter tops point up


def test_bottom_to_top_spine_marker():
    # A continental spine: the title starts at the bottom and the letters' tops face left.
    spine = np.zeros((300, 60, 3), np.uint8)
    spine[255:295, 20:40] = RED
    spine[:, :6] = GREEN
    out = reading_variants(spine)[TextDirection.BOTTOM_TO_TOP]
    assert out.shape[:2] == (60, 300)
    rx, _ = blob_centre(out, RED)
    _, gy = blob_centre(out, GREEN)
    assert rx < 60
    assert gy < 10


def test_rendered_text_is_recovered_for_each_direction():
    text = rendered_text()
    spines = {
        TextDirection.HORIZONTAL: text,
        TextDirection.TOP_TO_BOTTOM: np.rot90(text, k=-1),  # turned clockwise
        TextDirection.BOTTOM_TO_TOP: np.rot90(text, k=1),  # turned counter-clockwise
    }
    for direction, spine in spines.items():
        variants = reading_variants(np.ascontiguousarray(spine))
        assert np.array_equal(variants[direction], text), direction
        for other, img in variants.items():
            if other is not direction:
                assert not np.array_equal(img, text), (direction, other)


def test_horizontal_variant_is_unchanged_and_unknown_is_not_a_direction():
    crop = rendered_text()
    variants = reading_variants(crop)
    assert set(variants) == set(READING_DIRECTIONS)
    assert TextDirection.UNKNOWN not in variants
    assert variants[TextDirection.HORIZONTAL] is crop
    with pytest.raises(ValueError):
        rotate_to_horizontal(crop, TextDirection.UNKNOWN)


def test_reading_variants_subset():
    crop = rendered_text()
    variants = reading_variants(crop, [TextDirection.TOP_TO_BOTTOM])
    assert list(variants) == [TextDirection.TOP_TO_BOTTOM]


# --- tiles ------------------------------------------------------------------------------


@pytest.mark.parametrize(("rows", "cols", "overlap"), [(2, 3, 0.15), (1, 4, 0.2), (3, 1, 0.0)])
def test_tiles_cover_image_with_requested_overlap(rows, cols, overlap):
    h, w = 1000, 1601
    img = np.zeros((h, w), np.uint8)
    tiles = make_tiles(img, rows, cols, overlap)
    assert len(tiles) == rows * cols
    assert [(t.row, t.col) for t in tiles] == [(r, c) for r in range(rows) for c in range(cols)]
    coverage = np.zeros((h, w), np.int32)
    for t in tiles:
        coverage[int(t.box.y0) : int(t.box.y1), int(t.box.x0) : int(t.box.x1)] += 1
        assert t.image.shape[:2] == (t.box.height, t.box.width)
    assert coverage.min() >= 1
    first_row = [t for t in tiles if t.row == 0]
    for a, b in pairwise(first_row):
        assert a.box.x1 - b.box.x0 == pytest.approx(overlap * a.box.width, abs=1.5)
    assert first_row[-1].box.x1 == w
    assert tiles[-1].box.y1 == h
    sizes = {round(t.box.width) for t in first_row}
    assert max(sizes) - min(sizes) <= 1


def test_tile_images_are_views_and_map_back():
    img = np.zeros((600, 900, 3), np.uint8)
    cv2.rectangle(img, (700, 420), (720, 440), RED, -1)
    tiles = make_tiles(img, 2, 2)
    tile = next(t for t in tiles if t.row == 1 and t.col == 1)
    assert np.shares_memory(tile.image, img)
    ys, xs = np.nonzero(np.all(tile.image == RED, axis=2))
    local = Box(x0=xs.min(), y0=ys.min(), x1=xs.max() + 1, y1=ys.max() + 1)
    assert tile.to_source(local) == Box(x0=700, y0=420, x1=721, y1=441)


def test_single_tile_is_whole_image():
    img = np.zeros((10, 20), np.uint8)
    (tile,) = make_tiles(img, 1, 1)
    assert tile.box == Box(x0=0, y0=0, x1=20, y1=10)


@pytest.mark.parametrize(("rows", "cols", "overlap"), [(0, 1, 0.1), (1, 1, 1.0), (1, 1, -0.1)])
def test_invalid_tiling_raises(rows, cols, overlap):
    with pytest.raises(ValueError):
        make_tiles(np.zeros((10, 10), np.uint8), rows, cols, overlap)


def test_more_tiles_than_pixels_raises():
    with pytest.raises(ValueError):
        make_tiles(np.zeros((3, 10), np.uint8), 4, 1)
