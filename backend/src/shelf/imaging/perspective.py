"""Recover the real proportions of a flat rectangle (a bookcase front) from one photo.

Given the four corners of a rectangle seen in perspective, and assuming square pixels with
the optical axis at the image centre, the focal length and the rectangle's width/height
ratio follow from the geometry (Zhang & He, "Whiteboard scanning and image enhancement").
That means "add a bookcase" needs four taps and at most one measurement.
"""

from __future__ import annotations

import math
from collections.abc import Sequence
from typing import NamedTuple

import numpy as np

Point = tuple[float, float]

# The main camera of a phone sits around 0.7 to 0.8 image widths. From a photo taken almost
# straight on, or a finger that lands a little beside a corner, a very different lens can come
# out. So the lens found in the photo counts for as much as the four taps can really tell.
MIN_FOCAL_WIDTHS = 0.3
MAX_FOCAL_WIDTHS = 3.0
TYPICAL_FOCAL_WIDTHS = 0.74
LENSES_DIFFER = 0.12  # how much phones differ, as a share of the focal length
TAP_IS_OFF = 0.002  # how far a tap lands beside a corner, in image widths


class FrontView(NamedTuple):
    aspect: float  # width / height of the real rectangle
    focal_px: float
    focal_from_photo: bool  # False when mostly a typical focal length had to be assumed


def _aspect_for_focal(n2: np.ndarray, n3: np.ndarray, focal: float) -> float:
    """|n2| / |n3| after undoing the camera intrinsics (principal point at the origin)."""
    w = np.array([1 / focal, 1 / focal, 1.0])
    return float(np.linalg.norm(n2 * w) / np.linalg.norm(n3 * w))


def _sides(corners: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
    """Direction of the top and of the left side; the corners are relative to the centre."""
    tl, tr, br, bl = np.column_stack([corners, np.ones(4)])
    # Notation of the paper: m1 = TL, m2 = TR, m3 = BL, m4 = BR.
    k2 = np.dot(np.cross(tl, br), bl) / np.dot(np.cross(tr, br), bl)
    k3 = np.dot(np.cross(tl, br), tr) / np.dot(np.cross(bl, br), tr)
    return k2 * tr - tl, k3 * bl - tl


def _lens(corners: np.ndarray, long_side: int) -> float | None:
    """The focal length that makes the corners square, as log(image widths)."""
    n2, n3 = _sides(corners)
    denominator = n2[2] * n3[2]
    if abs(denominator) < 1e-9:
        return None
    f2 = -(n2[0] * n3[0] + n2[1] * n3[1]) / denominator / long_side**2
    return math.log(f2) / 2 if MIN_FOCAL_WIDTHS**2 <= f2 <= MAX_FOCAL_WIDTHS**2 else None


def front_view(quad: Sequence[Point], image_width: int, image_height: int) -> FrontView:
    """Proportions of the rectangle whose corners (TL, TR, BR, BL) are ``quad`` in pixels."""
    corners = np.asarray(quad, dtype=float) - [image_width / 2, image_height / 2]
    long_side = max(image_width, image_height)
    typical = math.log(TYPICAL_FOCAL_WIDTHS)
    lens, trust = _lens(corners, long_side), 0.0
    if lens is not None:
        doubt = 0.0  # variance of the lens when every tap is a little off
        for n in range(8):
            moved = [corners.copy(), corners.copy()]
            for m, way in zip(moved, (1, -1), strict=True):
                m.flat[n] += way * TAP_IS_OFF * long_side
            there, back = (_lens(m, long_side) for m in moved)
            doubt += ((there - back) / 2) ** 2 if there is not None and back is not None else 1.0
        trust = LENSES_DIFFER**2 / (LENSES_DIFFER**2 + doubt)
    focal = math.exp(typical + trust * ((lens or typical) - typical)) * long_side
    return FrontView(_aspect_for_focal(*_sides(corners), focal), focal, trust > 0.5)


def quad_to_rect_homography(quad: Sequence[Point], width: float, height: float) -> np.ndarray:
    """Homography taking image pixels to a ``width`` x ``height`` rectangle (e.g. in mm)."""
    src = np.asarray(quad, dtype=float)
    dst = np.array([[0, 0], [width, 0], [width, height], [0, height]], dtype=float)
    rows = []
    for (x, y), (u, v) in zip(src, dst, strict=True):
        rows.append([x, y, 1, 0, 0, 0, -u * x, -u * y, -u])
        rows.append([0, 0, 0, x, y, 1, -v * x, -v * y, -v])
    _, _, vt = np.linalg.svd(np.asarray(rows))
    h = vt[-1].reshape(3, 3)
    return h / h[2, 2]
