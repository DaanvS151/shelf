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

# Phone main cameras sit around 0.7 to 0.9 image widths; outside this range the estimate is
# ill-conditioned (nearly fronto-parallel views) and we fall back to a typical focal length.
MIN_FOCAL_WIDTHS = 0.45
MAX_FOCAL_WIDTHS = 3.0
TYPICAL_FOCAL_WIDTHS = 0.75


class FrontView(NamedTuple):
    aspect: float  # width / height of the real rectangle
    focal_px: float
    focal_from_photo: bool  # False when a typical focal length had to be assumed


def _aspect_for_focal(n2: np.ndarray, n3: np.ndarray, focal: float) -> float:
    """|n2| / |n3| after undoing the camera intrinsics (principal point at the origin)."""
    w = np.array([1 / focal, 1 / focal, 1.0])
    return float(np.linalg.norm(n2 * w) / np.linalg.norm(n3 * w))


def front_view(quad: Sequence[Point], image_width: int, image_height: int) -> FrontView:
    """Proportions of the rectangle whose corners (TL, TR, BR, BL) are ``quad`` in pixels."""
    cx, cy = image_width / 2, image_height / 2
    tl, tr, br, bl = (np.array([x - cx, y - cy, 1.0]) for x, y in quad)
    # Notation of the paper: m1 = TL, m2 = TR, m3 = BL, m4 = BR.
    k2 = np.dot(np.cross(tl, br), bl) / np.dot(np.cross(tr, br), bl)
    k3 = np.dot(np.cross(tl, br), tr) / np.dot(np.cross(bl, br), tr)
    n2, n3 = k2 * tr - tl, k3 * bl - tl

    long_side = max(image_width, image_height)
    focal = TYPICAL_FOCAL_WIDTHS * long_side
    from_photo = False
    denominator = n2[2] * n3[2]
    if abs(denominator) > 1e-9:
        f2 = -(n2[0] * n3[0] + n2[1] * n3[1]) / denominator
        if f2 > 0 and MIN_FOCAL_WIDTHS <= math.sqrt(f2) / long_side <= MAX_FOCAL_WIDTHS:
            focal, from_photo = math.sqrt(f2), True
    return FrontView(_aspect_for_focal(n2, n3, focal), focal, from_photo)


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
