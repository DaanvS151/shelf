"""Turn a detected box into the book's real outline, a clean spine image, and reading strips.

The reader returns axis-aligned boxes. That is fine for books standing straight or lying
flat, but a leaning book fills its box diagonally. Here the lean is measured from the image
(the long edges of the spine dominate the gradients), and the true rectangle is solved from
the box: a rectangle of thickness t and length l leaning by a has the bounding box

    W = t cos a + l |sin a|,   H = l cos a + t |sin a|
"""

from __future__ import annotations

import math
from collections.abc import Sequence
from typing import NamedTuple

import cv2
import numpy as np

from shelf.domain.types import Box, Orientation

MAX_LEAN_DEG = 50.0
MAX_SLANT_DEG = 75.0  # a book that slid down until it lies nearly flat
MIN_LEAN_DEG = 1.5  # smaller tilts are treated as straight
MIN_LEAN_FLAT_DEG = 2.5  # flat books: perspective alone gives a degree or two
FLAT_MAX_LEAN_DEG = 12.0
THICKEST_SPINE = 0.30  # thickness / length of the fattest books
THINNEST_SPINE = 0.03
STRIP_LENGTH = 1100  # pixels along the spine on a reading sheet
STRIPS_PER_SHEET = 12


class Spine(NamedTuple):
    """The outline of one item in the photo."""

    quad: np.ndarray  # TL, TR, BR, BL as seen, float pixels
    lean_deg: float  # positive: top leans to the right (standing), right end lower (flat)
    width: float  # rectified width in pixels, as seen
    height: float  # rectified height in pixels, as seen


def measure_lean(
    grey: np.ndarray, *, standing: bool, limit_deg: float, dead_zone_deg: float = 0.0
) -> float:
    """Dominant tilt of an item's long edges, in degrees (0 = perfectly straight).

    ``dead_zone_deg`` ignores near-straight edges: used when the item is known to lean, so a
    bright straight neighbour inside the box cannot win.
    """
    if min(grey.shape[:2]) < 8:
        return 0.0
    smooth = cv2.GaussianBlur(grey, (0, 0), 1.2)
    gx = cv2.Sobel(smooth, cv2.CV_32F, 1, 0, ksize=3)
    gy = cv2.Sobel(smooth, cv2.CV_32F, 0, 1, ksize=3)
    if not standing:  # long edges run left-right: swap axes so the same maths applies
        gx, gy = gy, -gx
    magnitude = cv2.magnitude(gx, gy)
    angle = np.degrees(np.arctan2(gy, gx))
    angle = (angle + 90.0) % 180.0 - 90.0
    strong = magnitude > np.percentile(magnitude, 70)
    keep = (np.abs(angle) <= limit_deg) & (np.abs(angle) >= dead_zone_deg) & strong
    if np.count_nonzero(keep) < 50:
        return 0.0
    bins = np.arange(-limit_deg, limit_deg + 0.5, 0.5)
    hist, _ = np.histogram(angle[keep], bins=bins, weights=magnitude[keep])
    hist = np.convolve(hist, np.array([1, 2, 3, 2, 1]) / 9.0, mode="same")
    peak = int(np.argmax(hist))
    return float((bins[peak] + bins[peak + 1]) / 2)


def lean_for_ratio(box_ratio: float, spine_ratio: float) -> float:
    """Lean (degrees) at which a spine with thickness/length ``spine_ratio`` fills a box.

    ``box_ratio`` is the box's short-axis / long-axis size: W / H for a standing book.
    """
    tangent = (box_ratio - spine_ratio) / (1 - spine_ratio * box_ratio)
    return math.degrees(math.atan(max(0.0, tangent)))


def _rotated_quad(box: Box, lean_deg: float, *, standing: bool) -> Spine | None:
    a = math.radians(lean_deg)
    c, s = math.cos(a), abs(math.sin(a))
    w, h = box.width, box.height
    denominator = c * c - s * s
    if denominator < 0.05:
        return None
    if standing:
        thickness, length = (w * c - h * s) / denominator, (h * c - w * s) / denominator
        if thickness < 0.12 * w or length < 0.4 * h:
            return None
        along = np.array([math.sin(a), -math.cos(a)])  # bottom -> top
        across = np.array([math.cos(a), math.sin(a)])  # left -> right
        centre = np.array(box.center)
        half_l, half_t = along * length / 2, across * thickness / 2
        quad = [
            centre + half_l - half_t,
            centre + half_l + half_t,
            centre - half_l + half_t,
            centre - half_l - half_t,
        ]
        return Spine(np.array(quad, dtype=np.float32), lean_deg, thickness, length)
    thickness, length = (h * c - w * s) / denominator, (w * c - h * s) / denominator
    if thickness < 0.12 * h or length < 0.4 * w:
        return None
    along = np.array([math.cos(a), math.sin(a)])  # left -> right
    down = np.array([-math.sin(a), math.cos(a)])
    centre = np.array(box.center)
    half_l, half_t = along * length / 2, down * thickness / 2
    quad = [
        centre - half_l - half_t,
        centre + half_l - half_t,
        centre + half_l + half_t,
        centre - half_l + half_t,
    ]
    return Spine(np.array(quad, dtype=np.float32), lean_deg, length, thickness)


def spine_outline(image: np.ndarray, box: Box, orientation: Orientation) -> Spine:
    """The item's outline inside ``box`` (pixels), following its lean."""
    straight = Spine(
        np.array(
            [[box.x0, box.y0], [box.x1, box.y0], [box.x1, box.y1], [box.x0, box.y1]],
            dtype=np.float32,
        ),
        0.0,
        box.width,
        box.height,
    )
    if orientation == Orientation.FACE_OUT or min(box.width, box.height) < 6:
        return straight
    standing = orientation != Orientation.FLAT
    h, w = image.shape[:2]
    x0, y0 = max(0, int(box.x0)), max(0, int(box.y0))
    x1, y1 = min(w, math.ceil(box.x1)), min(h, math.ceil(box.y1))
    crop = image[y0:y1, x0:x1]
    if crop.size == 0:
        return straight
    grey = crop if crop.ndim == 2 else cv2.cvtColor(crop, cv2.COLOR_BGR2GRAY)
    # The box shape bounds the lean: a thin spine must lean a lot to fill a wide box.
    ratio = box.width / box.height if standing else box.height / box.width
    most = MAX_LEAN_DEG if standing else FLAT_MAX_LEAN_DEG
    limit = min(most, lean_for_ratio(ratio, THINNEST_SPINE) + 1.0)
    least = lean_for_ratio(ratio, THICKEST_SPINE) if orientation == Orientation.LEANING else 0.0
    lean = measure_lean(
        grey, standing=standing, limit_deg=limit, dead_zone_deg=min(least, 0.8 * limit)
    )
    if orientation == Orientation.LEANING and abs(lean) < least:
        return _slanted(crop, box) or straight  # straight, in a box this wide, it can't be
    if abs(lean) < (MIN_LEAN_DEG if standing else MIN_LEAN_FLAT_DEG):
        return straight
    turned = _rotated_quad(box, lean, standing=standing)
    if turned is None and orientation == Orientation.LEANING:
        turned = _slanted(crop, box)
    return turned or straight


def _slanted(crop: np.ndarray, box: Box) -> Spine | None:
    """The outline of a book that leans, when its edges are too soft to measure.

    How far it leans follows from how thick it is, because together they fill the box. So every
    thickness is tried, to both sides, and the two long edges that show best win. That works in
    a photo of a whole bookcase, where a spine is no more than a few blurred pixels.
    """
    lab = crop if crop.ndim == 2 else cv2.cvtColor(crop, cv2.COLOR_BGR2LAB)
    lab = cv2.GaussianBlur(lab, (0, 0), 1.2).astype(np.float32)
    gx, gy = cv2.Sobel(lab, cv2.CV_32F, 1, 0, ksize=3), cv2.Sobel(lab, cv2.CV_32F, 0, 1, ksize=3)
    gx, gy = np.atleast_3d(gx), np.atleast_3d(gy)
    width, height = box.width, box.height
    centre = np.array([width / 2, height / 2])
    best: tuple[float, Spine | None] = (0.0, None)
    thickest = 0.62 * width if width < height else 0.4 * height
    for thickness in np.linspace(max(3.0, 0.04 * min(width, height)), thickest, 36):
        lean = _lean_that_fits(width, height, thickness)
        length = (height - thickness * math.sin(lean)) / math.cos(lean)
        if length < 2.2 * thickness:
            continue
        for side in (1, -1):
            up = np.array([math.sin(lean) * side, -math.cos(lean)]) * length / 2
            across = np.array([math.cos(lean), math.sin(lean) * side]) * thickness / 2
            edges = [
                _edge_strength(gx, gy, centre + up + s * across, centre - up + s * across)
                for s in (-1, 1)
            ]
            score = min(edges) + 0.35 * max(edges)
            if score > best[0]:
                quad = [centre + up - across, centre + up + across]
                quad += [centre - up + across, centre - up - across]
                corners = np.array(quad, dtype=np.float32) + np.float32([box.x0, box.y0])
                degrees = side * math.degrees(lean)
                best = (score, Spine(corners, degrees, float(thickness), float(length)))
    return best[1]


def _lean_that_fits(width: float, height: float, thickness: float) -> float:
    """The angle, in radians, at which a book this thick is exactly as wide and tall as the box."""
    low, high = 0.0, math.radians(MAX_SLANT_DEG)
    for _ in range(24):
        lean = (low + high) / 2
        length = (height - thickness * math.sin(lean)) / math.cos(lean)
        if thickness * math.cos(lean) + length * math.sin(lean) < width:
            low = lean
        else:
            high = lean
    return (low + high) / 2


def _edge_strength(gx: np.ndarray, gy: np.ndarray, a: np.ndarray, b: np.ndarray) -> float:
    """How much the picture changes from one side of a line to the other, all along it."""
    t = np.linspace(0.05, 0.95, 70)[:, None]
    points = a * (1 - t) + b * t
    along = (b - a) / max(float(np.linalg.norm(b - a)), 1e-6)
    x = np.clip(points[:, 0].round().astype(int), 0, gx.shape[1] - 1)
    y = np.clip(points[:, 1].round().astype(int), 0, gx.shape[0] - 1)
    change = np.linalg.norm(gx[y, x] * -along[1] + gy[y, x] * along[0], axis=1)
    # A bright letter on the line is no edge: what counts is that it goes on.
    return float(np.minimum(change, np.percentile(change, 85)).mean())


def cut_spine(image: np.ndarray, spine: Spine, *, max_long_side: int | None = None) -> np.ndarray:
    """The item cut out and straightened, oriented as seen on the shelf."""
    width, height = max(2.0, spine.width), max(2.0, spine.height)
    scale = min(1.0, max_long_side / max(width, height)) if max_long_side else 1.0
    out_w, out_h = max(2, round(width * scale)), max(2, round(height * scale))
    target = np.array([[0, 0], [out_w, 0], [out_w, out_h], [0, out_h]], dtype=np.float32)
    h = cv2.getPerspectiveTransform(spine.quad, target)
    flags = cv2.INTER_AREA if scale < 0.6 else cv2.INTER_CUBIC
    return cv2.warpPerspective(
        image, h, (out_w, out_h), flags=flags, borderMode=cv2.BORDER_REPLICATE
    )


def reading_strip(
    spine_image: np.ndarray, orientation: Orientation, length: int = STRIP_LENGTH
) -> np.ndarray:
    """Spine turned so its long side is horizontal and enlarged to a fixed length.

    Standing spines are turned counter-clockwise: the usual top-to-bottom lettering then
    reads left to right (bottom-to-top lettering ends up upside down).
    """
    strip = spine_image
    if orientation != Orientation.FLAT and strip.shape[0] > strip.shape[1]:
        strip = cv2.rotate(strip, cv2.ROTATE_90_COUNTERCLOCKWISE)
    scale = length / strip.shape[1]
    height = int(np.clip(round(strip.shape[0] * scale), 28, 420))
    interpolation = cv2.INTER_AREA if scale < 1 else cv2.INTER_CUBIC
    strip = cv2.resize(strip, (length, height), interpolation=interpolation)
    if scale > 1.2:
        blurred = cv2.GaussianBlur(strip, (0, 0), 1.0 + 0.6 * scale)
        strip = cv2.addWeighted(strip, 1.7, blurred, -0.7, 0)
    return strip


def strip_sheet(strips: Sequence[tuple[int, np.ndarray]]) -> np.ndarray:
    """Stack numbered strips into one image: a yellow number, then the spine."""
    gutter = 70
    width = gutter + max(s.shape[1] for _, s in strips) + 10
    rows = []
    for number, strip in strips:
        row = np.full((max(strip.shape[0], 34) + 14, width, 3), 24, np.uint8)
        y = (row.shape[0] - strip.shape[0]) // 2
        row[y : y + strip.shape[0], gutter : gutter + strip.shape[1]] = strip
        cv2.putText(
            row,
            str(number),
            (8, row.shape[0] // 2 + 11),
            cv2.FONT_HERSHEY_SIMPLEX,
            0.95,
            (60, 230, 255),
            2,
            cv2.LINE_AA,
        )
        rows.append(row)
    return np.vstack(rows)
