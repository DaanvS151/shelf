"""A shelf to look at again and again: whole, with a ruler, or one spine at a time.

The first reader gets one look at a photo. Whoever wants to know more points at a spine, from
end to end, and gets it straight and large, cut from the photo itself and not from a copy. That
works for a book that leans, lies askew, or was outlined wrongly the first time.

All positions are millimetres from the top left corner of the picture of the shelf, so they
stay the same whichever photo is used, and say at once how thick and tall a book is.
"""

from __future__ import annotations

import math
from collections.abc import Sequence
from dataclasses import dataclass

import cv2
import numpy as np

from shelf.domain.types import Box

MARGIN_MM = 8.0  # of the shelf's frame around the books
VIEW_WIDTH = 1900  # pixels of the whole shelf
VIEW_HEIGHT = 1300
STRIP = 1500  # pixels along a spine
RULER = 34
_FONT = cv2.FONT_HERSHEY_SIMPLEX


@dataclass(frozen=True)
class Line:
    """A spine, by the middle of its two ends and its thickness."""

    x0: float
    y0: float
    x1: float
    y1: float
    thick: float

    @property
    def length(self) -> float:
        return math.hypot(self.x1 - self.x0, self.y1 - self.y0)

    def quad(self) -> np.ndarray:
        """Corners: start of the line above and below it, seen along the line. TL, TR, BR, BL."""
        a, b = np.array([self.x0, self.y0]), np.array([self.x1, self.y1])
        along = (b - a) / max(self.length, 1e-6)
        side = np.array([-along[1], along[0]]) * self.thick / 2
        return np.array([a - side, b - side, b + side, a + side])


def line_of(corners: Sequence[Sequence[float]], *, flat: bool) -> Line:
    """The line through an outline (TL, TR, BR, BL): down a standing book, along a lying one."""
    tl, tr, br, bl = (np.array(p, dtype=float) for p in corners)
    if flat:
        a, b, thick = (tl + bl) / 2, (tr + br) / 2, np.linalg.norm(bl - tl)
    else:
        a, b, thick = (tl + tr) / 2, (bl + br) / 2, np.linalg.norm(tr - tl)
    return Line(*map(float, (*a, *b)), thick=float(thick))


class ShelfPicture:
    """One shelf in one photo of it."""

    def __init__(self, photo: np.ndarray, to_face: np.ndarray, shelf: Box) -> None:
        self.photo = photo
        self.region = Box(
            x0=shelf.x0 - MARGIN_MM,
            y0=shelf.y0 - MARGIN_MM,
            x1=shelf.x1 + MARGIN_MM,
            y1=shelf.y1 + MARGIN_MM,
        )
        shift = np.array([[1, 0, -self.region.x0], [0, 1, -self.region.y0], [0, 0, 1]], dtype=float)
        self.to_shelf = shift @ np.asarray(to_face, dtype=float)  # photo pixels -> mm here
        self.from_shelf = np.linalg.inv(self.to_shelf)

    # -- positions

    def here(self, box: Box) -> Box:
        """A box on the bookcase, in this picture."""
        return Box(
            x0=box.x0 - self.region.x0,
            y0=box.y0 - self.region.y0,
            x1=box.x1 - self.region.x0,
            y1=box.y1 - self.region.y0,
        )

    def on_the_bookcase(self, points: np.ndarray) -> np.ndarray:
        return np.asarray(points, dtype=float) + np.array([self.region.x0, self.region.y0])

    def in_the_photo(self, points: np.ndarray) -> np.ndarray:
        flat = np.asarray(points, dtype=np.float64).reshape(-1, 1, 2)
        return cv2.perspectiveTransform(flat, self.from_shelf).reshape(-1, 2)

    def detail(self, line: Line) -> float:
        """Photo pixels per millimetre across the spine: under 1 only large letters survive."""
        middle = np.array([[(line.x0 + line.x1) / 2, (line.y0 + line.y1) / 2]])
        side = (line.quad()[3] - line.quad()[0]) / max(line.thick, 1e-6) * 5
        a, b = self.in_the_photo(np.vstack([middle - side, middle + side]))
        return float(np.linalg.norm(b - a) / 10)

    # -- pictures

    def whole(self, numbers: Sequence[tuple[int, Line]] = ()) -> np.ndarray:
        """The shelf head-on, with a ruler in centimetres' steps, and a number on every spine."""
        w, h = self.region.width, self.region.height
        scale = min(VIEW_WIDTH / w, VIEW_HEIGHT / h)
        grow = np.array([[scale, 0, RULER], [0, scale, RULER], [0, 0, 1]], dtype=float)
        size = (round(w * scale) + RULER, round(h * scale) + RULER)
        view = cv2.warpPerspective(self.photo, grow @ self.to_shelf, size, flags=cv2.INTER_LANCZOS4)
        view = _crisp(view, scale / 2)
        view[:RULER], view[:, :RULER] = 24, 24
        for n, long in enumerate((w, h)):
            for mm in range(0, int(long), 10):
                at, big = round(mm * scale) + RULER, mm % 50 == 0
                a, b = (at, RULER - (12 if big else 5)), (at, RULER)
                cv2.line(view, a if n == 0 else a[::-1], b if n == 0 else b[::-1], (200,) * 3, 1)
                if big:
                    where = (at + 2, 14) if n == 0 else (0, at + 12)
                    cv2.putText(view, str(mm), where, _FONT, 0.42, (230,) * 3, 1, cv2.LINE_AA)
        for number, line in numbers:
            # At the foot of a standing book and the end of a lying one, clear of most titles.
            x, y = line.x0 + 0.97 * (line.x1 - line.x0), line.y0 + 0.97 * (line.y1 - line.y0)
            at = (int(x * scale) + RULER - 8 * len(str(number)), int(y * scale) + RULER + 6)
            for colour, width in (((0, 0, 0), 4), ((60, 230, 255), 1)):
                cv2.putText(view, str(number), at, _FONT, 0.55, colour, width, cv2.LINE_AA)
        return view

    def along(
        self,
        line: Line,
        *,
        part: tuple[float, float] = (0.0, 1.0),
        upright: bool = False,
    ) -> np.ndarray:
        """One spine, straight and large: once as the line runs, once turned round. ``upright``
        shows it as it stands, for words that are printed across. ``part`` is a stretch of it,
        as fractions of its length."""
        first, last = min(part), max(part)
        a, b = np.array([line.x0, line.y0]), np.array([line.x1, line.y1])
        ends = [a + (b - a) * (first - 0.02), a + (b - a) * (last + 0.02)]
        cut = Line(*map(float, (*ends[0], *ends[1])), thick=line.thick * 1.16)
        scale = STRIP / max(cut.length, 1.0)
        if cut.thick * scale > 520:
            scale = 520 / cut.thick
        width, height = round(cut.length * scale), max(24, round(cut.thick * scale))
        target = np.array([[0, 0], [width, 0], [width, height], [0, height]], dtype=np.float32)
        corners = self.in_the_photo(cut.quad()).astype(np.float32)
        h = cv2.getPerspectiveTransform(corners, target)
        grown = scale / max(self.detail(line), 1e-3)
        flags = cv2.INTER_AREA if grown < 0.6 else cv2.INTER_LANCZOS4
        strip = cv2.warpPerspective(
            self.photo, h, (width, height), flags=flags, borderMode=cv2.BORDER_REPLICATE
        )
        strip = _crisp(_lit(strip), grown)
        if upright:
            # The line runs down a standing book, so it was turned to lie; stand it up again.
            return cv2.rotate(strip, cv2.ROTATE_90_CLOCKWISE)
        gap = np.full((10, width, 3), 24, np.uint8)
        return np.vstack([strip, gap, cv2.rotate(strip, cv2.ROTATE_180)])


def _lit(image: np.ndarray) -> np.ndarray:
    """Dark spines in a dark corner get the light they need."""
    lab = cv2.cvtColor(image, cv2.COLOR_BGR2LAB)
    light = lab[..., 0].astype(np.float32)
    low, high = np.percentile(light, (1, 99.5))
    lab[..., 0] = np.clip((light - low) / max(high - low, 45) * 235 + 10, 0, 255)
    return cv2.cvtColor(lab, cv2.COLOR_LAB2BGR)


def _crisp(image: np.ndarray, grown: float) -> np.ndarray:
    if grown < 1.2:
        return image
    blurred = cv2.GaussianBlur(image, (0, 0), min(12.0, 0.6 + 0.5 * grown))
    return cv2.addWeighted(image, 1.6, blurred, -0.6, 0)


# ------------------------------------------------------------------- finding the real edges

SNAP_SCALE = 3.0  # pixels per mm while looking for edges
END_REACH = 7.0  # mm that an end may be off


def snug(picture: ShelfPicture, line: Line, *, reach: float | None = None) -> Line:
    """The same spine with its edges where they are in the photo, whatever its slant.

    A person or a model points at a spine to within some millimetres. Each long side is then
    moved and turned a little until the brightness changes most along it, and the ends after
    that. When there is no clear edge nearby, that side stays where it was.
    """
    reach = reach or float(np.clip(0.28 * line.thick, 2.5, 7.0))
    around = reach + 3
    s = SNAP_SCALE
    cut = Line(line.x0, line.y0, line.x1, line.y1, line.thick + 2 * around)
    longer = _stretched(cut, END_REACH + 3)
    size = (max(8, round(longer.length * s)), max(8, round(longer.thick * s)))
    target = np.array([[0, 0], [size[0], 0], size, [0, size[1]]], dtype=np.float32)
    corners = picture.in_the_photo(longer.quad()).astype(np.float32)
    patch = cv2.warpPerspective(
        picture.photo,
        cv2.getPerspectiveTransform(corners, target),
        size,
        flags=cv2.INTER_CUBIC,
        borderMode=cv2.BORDER_REPLICATE,
    )
    lab = cv2.GaussianBlur(cv2.cvtColor(patch, cv2.COLOR_BGR2LAB), (0, 0), 1.0).astype(np.float32)
    # Colour tells two spines apart where they are equally bright.
    across = np.linalg.norm(cv2.Sobel(lab, cv2.CV_32F, 0, 1, ksize=3), axis=2)
    down = np.linalg.norm(cv2.Sobel(lab, cv2.CV_32F, 1, 0, ksize=3), axis=2)
    margin = (END_REACH + 3) * s
    x = np.linspace(margin + 0.06 * line.length * s, margin + 0.94 * line.length * s, 80)
    upper = _edge(across, x, around * s, reach * s)
    lower = _edge(across, x, (around + line.thick) * s, reach * s)
    if min(low - up for up, low in zip(upper, lower, strict=True)) < 0.5 * line.thick * s:
        return line  # both sides found the same edge
    # The two sides of a book run alongside each other.
    slope = ((upper[1] - upper[0]) + (lower[1] - lower[0])) / 2
    middles = ((upper[0] + upper[1]) / 2, (lower[0] + lower[1]) / 2)
    thick = middles[1] - middles[0]
    y_mid, x_mid = sum(middles) / 2, (x[0] + x[-1]) / 2
    slope /= x[-1] - x[0]

    def y_at(at: float) -> float:
        return y_mid + slope * (at - x_mid)

    ends = []
    for at, inward in ((margin, 1), (margin + line.length * s, -1)):
        rows = np.linspace(y_at(at) - 0.4 * thick, y_at(at) + 0.4 * thick, 24)
        ends.append(_end(down, at, rows, END_REACH * s, inward))
    if ends[1] - ends[0] < 0.6 * line.length * s:
        ends = [margin, margin + line.length * s]
    back = np.linalg.inv(cv2.getPerspectiveTransform(longer.quad().astype(np.float32), target))
    points = np.array([[[e, y_at(e)]] for e in ends], dtype=np.float64)
    (a, b) = cv2.perspectiveTransform(points, back).reshape(-1, 2)
    return Line(*map(float, (*a, *b)), thick=thick / s * math.cos(math.atan(slope)))


def _stretched(line: Line, by: float) -> Line:
    a, b = np.array([line.x0, line.y0]), np.array([line.x1, line.y1])
    along = (b - a) / max(line.length, 1e-6) * by
    return Line(*map(float, (*(a - along), *(b + along))), thick=line.thick)


def _edge(strength: np.ndarray, x: np.ndarray, y: float, reach: float) -> tuple[float, float]:
    """The strongest straight edge near height ``y``: its height at the first and last x."""
    steps = np.arange(-reach, reach + 0.5, 1.0)
    t = np.linspace(0, 1, len(x))
    first, last = np.meshgrid(steps, steps, indexing="ij")
    rows = y + first[..., None] * (1 - t) + last[..., None] * t
    inside = np.clip(rows.round().astype(int), 0, strength.shape[0] - 1)
    cols = np.clip(x.round().astype(int), 0, strength.shape[1] - 1)
    found = strength[inside, cols]
    # An edge runs all along the book; a line of lettering doesn't.
    score = np.minimum(found, np.percentile(found, 90)).mean(axis=-1)
    score = score * (1 - 0.25 * (np.abs(first) + np.abs(last)) / (2 * reach))
    here = score[len(steps) // 2, len(steps) // 2]
    best = np.unravel_index(int(np.argmax(score)), score.shape)
    if score[best] < 1.15 * here:
        return y, y
    return y + float(first[best]), y + float(last[best])


def _end(strength: np.ndarray, at: float, rows: np.ndarray, reach: float, inward: int) -> float:
    steps = np.arange(-reach, reach + 0.5, 1.0)
    cols = np.clip((at + steps).round().astype(int), 0, strength.shape[1] - 1)
    ys = np.clip(rows.round().astype(int), 0, strength.shape[0] - 1)
    score = np.median(strength[ys][:, cols], axis=0) * (1 - 0.3 * np.abs(steps) / reach)
    best = int(np.argmax(score))
    return at + float(steps[best]) if score[best] > 1.3 * score[len(steps) // 2] else at
