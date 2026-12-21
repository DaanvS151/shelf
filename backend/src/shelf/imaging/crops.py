"""Cropping, reading-direction rotation and tiling of shelf photos.

Boxes are :class:`shelf.domain.types.Box` in image pixel coordinates, with ``x1``/``y1``
exclusive (a box ``(0, 0, w, h)`` covers the whole image).
"""

from __future__ import annotations

import math
from collections.abc import Iterable
from dataclasses import dataclass

import cv2
import numpy as np

from shelf.domain.types import Box, TextDirection

DEFAULT_PAD_FRACTION = 0.03
DEFAULT_TILE_OVERLAP = 0.15

# Rotation that makes text in each direction read left-to-right, upright.
#  - TOP_TO_BOTTOM (English spines): the text is horizontal text turned 90 degrees
#    clockwise (first letter at the top, letter tops pointing right), so undo it by
#    turning the crop 90 degrees counter-clockwise.
#  - BOTTOM_TO_TOP (many continental European / Afrikaans spines): horizontal text turned
#    counter-clockwise (first letter at the bottom, letter tops pointing left), so turn
#    the crop clockwise.
_ROTATION: dict[TextDirection, int | None] = {
    TextDirection.HORIZONTAL: None,
    TextDirection.TOP_TO_BOTTOM: cv2.ROTATE_90_COUNTERCLOCKWISE,
    TextDirection.BOTTOM_TO_TOP: cv2.ROTATE_90_CLOCKWISE,
}
READING_DIRECTIONS: tuple[TextDirection, ...] = tuple(_ROTATION)


@dataclass(frozen=True, slots=True)
class Tile:
    """One tile of a larger image.

    ``image`` is a view into the source array (do not modify it in place); ``box`` is
    the tile's extent in source-image pixels.
    """

    image: np.ndarray
    box: Box
    row: int
    col: int

    def to_source(self, box: Box) -> Box:
        """Map a box from this tile's pixel coordinates to source-image coordinates."""
        return Box(
            x0=box.x0 + self.box.x0,
            y0=box.y0 + self.box.y0,
            x1=box.x1 + self.box.x0,
            y1=box.y1 + self.box.y0,
        )


def crop_bounds(box: Box, shape: tuple[int, ...], pad_frac: float = DEFAULT_PAD_FRACTION) -> Box:
    """Integer pixel rectangle that :func:`crop_box` cuts for ``box``.

    The box is grown by ``pad_frac`` of its own width (left and right) and height (top
    and bottom), expanded outwards to whole pixels and clamped to the image.

    Raises:
        ValueError: If the padded box does not overlap the image.
    """
    height, width = shape[:2]
    pad_x, pad_y = box.width * pad_frac, box.height * pad_frac
    x0 = max(0, math.floor(box.x0 - pad_x))
    y0 = max(0, math.floor(box.y0 - pad_y))
    x1 = min(width, math.ceil(box.x1 + pad_x))
    y1 = min(height, math.ceil(box.y1 + pad_y))
    if x1 <= x0 or y1 <= y0:
        raise ValueError(f"box {box} does not overlap a {width}x{height} image")
    return Box(x0=x0, y0=y0, x1=x1, y1=y1)


def crop_box(img: np.ndarray, box: Box, pad_frac: float = DEFAULT_PAD_FRACTION) -> np.ndarray:
    """Copy of the region of ``img`` under ``box``, padded and clamped (see crop_bounds)."""
    b = crop_bounds(box, img.shape, pad_frac)
    return img[int(b.y0) : int(b.y1), int(b.x0) : int(b.x1)].copy()


def rotate_to_horizontal(crop: np.ndarray, direction: TextDirection) -> np.ndarray:
    """Rotate a crop so text running in ``direction`` reads left-to-right, upright.

    Raises:
        ValueError: For ``TextDirection.UNKNOWN``.
    """
    if direction not in _ROTATION:
        raise ValueError(f"cannot rotate for text direction {direction!r}")
    code = _ROTATION[direction]
    return crop if code is None else cv2.rotate(crop, code)


def reading_variants(
    crop: np.ndarray, directions: Iterable[TextDirection] = READING_DIRECTIONS
) -> dict[TextDirection, np.ndarray]:
    """The crop rotated for each candidate text direction (UNKNOWN is not a direction).

    Use when the direction of a spine's title is not known: send every variant to the
    reader (or a model) and keep the best reading.
    """
    return {d: rotate_to_horizontal(crop, d) for d in directions}


def make_tiles(
    img: np.ndarray, rows: int, cols: int, overlap_frac: float = DEFAULT_TILE_OVERLAP
) -> list[Tile]:
    """Split ``img`` into a ``rows`` x ``cols`` grid of overlapping tiles, row-major.

    Neighbouring tiles overlap by ``overlap_frac`` of a tile's size, so an object cut
    by one tile edge appears whole in a neighbour. Tiles cover the image exactly.
    """
    if rows < 1 or cols < 1:
        raise ValueError(f"rows and cols must be >= 1, got {rows}x{cols}")
    if not 0.0 <= overlap_frac < 1.0:
        raise ValueError(f"overlap_frac must be in [0, 1), got {overlap_frac}")
    height, width = img.shape[:2]
    tiles = []
    for r, (y0, y1) in enumerate(_spans(height, rows, overlap_frac)):
        for c, (x0, x1) in enumerate(_spans(width, cols, overlap_frac)):
            box = Box(x0=x0, y0=y0, x1=x1, y1=y1)
            tiles.append(Tile(image=img[y0:y1, x0:x1], box=box, row=r, col=c))
    return tiles


def _spans(length: int, n: int, overlap: float) -> list[tuple[int, int]]:
    """``n`` overlapping integer intervals covering ``[0, length)``."""
    if n > length:
        raise ValueError(f"cannot cut {length} px into {n} tiles")
    size = length / (n - (n - 1) * overlap)
    stride = size * (1.0 - overlap)
    spans = [(round(i * stride), min(length, round(i * stride + size))) for i in range(n)]
    spans[-1] = (spans[-1][0], length)
    return spans
