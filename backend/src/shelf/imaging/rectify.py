"""Perspective rectification of a quadrilateral (e.g. a shelf compartment's front face).

A photo taken at an angle shows a compartment as a quadrilateral; warping it to a
rectangle makes shelf lines horizontal and lets positions be measured along the shelf.
"""

from __future__ import annotations

from collections.abc import Sequence
from typing import NamedTuple

import cv2
import numpy as np

from shelf.domain.types import Box

Point = tuple[float, float]
_MIN_AREA_PX = 1.0
_MIN_W = 1e-12  # homogeneous w below this means the point is at infinity


class Rectified(NamedTuple):
    """A rectified image and the homography that produced it."""

    image: np.ndarray
    homography: np.ndarray  # 3x3, source pixel coords -> rectified pixel coords

    @property
    def inverse(self) -> np.ndarray:
        """3x3 homography from rectified pixel coords back to source pixel coords."""
        return np.linalg.inv(self.homography)


def order_corners(corners: Sequence[Point] | np.ndarray) -> np.ndarray:
    """Return the 4 corners as a float32 ``(4, 2)`` array ordered TL, TR, BR, BL.

    Corners are sorted clockwise around their centroid (image coordinates, y down)
    and the list is started at the corner nearest the top-left (smallest ``x + y``).

    Raises:
        ValueError: If there are not exactly 4 finite points or the quad is degenerate
            or not convex.
    """
    pts = np.asarray(corners, dtype=np.float64).reshape(-1, 2)
    if pts.shape != (4, 2) or not np.isfinite(pts).all():
        raise ValueError(f"need exactly 4 finite (x, y) corners, got {pts.tolist()}")
    centre = pts.mean(axis=0)
    angles = np.arctan2(pts[:, 1] - centre[1], pts[:, 0] - centre[0])
    clockwise = pts[np.argsort(angles)]
    start = int(np.argmin(clockwise.sum(axis=1)))
    ordered = np.roll(clockwise, -start, axis=0)
    _check_convex(ordered)
    return ordered.astype(np.float32)


def rectify_quad(
    img: np.ndarray,
    corners: Sequence[Point] | np.ndarray,
    out_w: int | None = None,
    out_h: int | None = None,
) -> Rectified:
    """Warp the quadrilateral ``corners`` (any order) of ``img`` to an upright rectangle.

    Without ``out_w``/``out_h`` the output takes the longer of each pair of opposite
    edges; with only one given, the other follows the quad's estimated aspect ratio.
    The quad's TL corner maps to pixel (0, 0) and BR to (out_w - 1, out_h - 1).
    """
    src = order_corners(corners)
    w, h = _output_size(src, out_w, out_h)
    dst = np.array([[0, 0], [w - 1, 0], [w - 1, h - 1], [0, h - 1]], dtype=np.float32)
    homography = cv2.getPerspectiveTransform(src, dst)
    warped = cv2.warpPerspective(img, homography, (w, h), flags=cv2.INTER_LINEAR)
    return Rectified(image=warped, homography=homography)


def map_points(points: Sequence[Point] | np.ndarray, homography: np.ndarray) -> np.ndarray:
    """Apply a 3x3 homography to ``(N, 2)`` points; returns float64 ``(N, 2)``.

    Raises:
        ValueError: If a point maps to infinity (it lies on the horizon line), or the
            points lie on both sides of the horizon line.
    """
    pts = np.asarray(points, dtype=np.float64).reshape(-1, 2)
    h = np.asarray(homography, dtype=np.float64).reshape(3, 3)
    projected = np.c_[pts, np.ones(len(pts))] @ h.T
    w = projected[:, 2]
    if np.any(np.abs(w) < _MIN_W):
        raise ValueError("a point maps to infinity under this homography")
    if np.any(w > 0) and np.any(w < 0):
        raise ValueError("points lie on both sides of the homography's horizon line")
    return projected[:, :2] / w[:, None]


def map_box_through_homography(box: Box, homography: np.ndarray) -> Box:
    """Axis-aligned bounding box of ``box``'s four corners mapped through ``homography``."""
    corners = [(box.x0, box.y0), (box.x1, box.y0), (box.x1, box.y1), (box.x0, box.y1)]
    mapped = map_points(corners, homography)
    (x0, y0), (x1, y1) = mapped.min(axis=0), mapped.max(axis=0)
    return Box(x0=float(x0), y0=float(y0), x1=float(x1), y1=float(y1))


def _output_size(src: np.ndarray, out_w: int | None, out_h: int | None) -> tuple[int, int]:
    tl, tr, br, bl = src.astype(np.float64)
    # +1: the corners map to the centres of the outermost output pixels.
    est_w = max(np.linalg.norm(tr - tl), np.linalg.norm(br - bl)) + 1.0
    est_h = max(np.linalg.norm(bl - tl), np.linalg.norm(br - tr)) + 1.0
    if out_w is not None and out_h is not None:
        w, h = out_w, out_h
    elif out_w is not None:
        w, h = out_w, round(out_w * est_h / est_w)
    elif out_h is not None:
        w, h = round(out_h * est_w / est_h), out_h
    else:
        w, h = round(est_w), round(est_h)
    if w < 2 or h < 2:
        raise ValueError(f"output size {w}x{h} is too small")
    return int(w), int(h)


def _check_convex(quad: np.ndarray) -> None:
    area = _shoelace_area(quad)
    if area < _MIN_AREA_PX:
        raise ValueError(f"corners are degenerate (area {area:.2f} px)")
    edges = np.roll(quad, -1, axis=0) - quad
    following = np.roll(edges, -1, axis=0)
    cross = edges[:, 0] * following[:, 1] - edges[:, 1] * following[:, 0]
    if not ((cross > 0).all() or (cross < 0).all()):
        raise ValueError("corners do not form a convex quadrilateral")


def _shoelace_area(poly: np.ndarray) -> float:
    x, y = poly[:, 0], poly[:, 1]
    return 0.5 * abs(float(np.dot(x, np.roll(y, -1)) - np.dot(np.roll(x, -1), y)))
