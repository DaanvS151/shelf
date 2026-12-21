"""Capture-quality checks for shelf photos: blur, exposure, glare, tilt, resolution.

``assess_quality`` gives the phone a fast verdict (``ok`` / ``warn`` / ``retake``) with
short reasons the user can act on while still standing at the shelf. All measurements
except resolution run on a copy resized to ``ANALYSIS_LONG_SIDE`` so that thresholds
mean the same thing for a 3 MP preview and a 50 MP original.

Thresholds were calibrated on the sample photos in ``datasets/samples`` (dark painted
and wooden shelves, gilt leather spines, a wall lamp): none of them is ``retake``.
"""

from __future__ import annotations

import math
from enum import StrEnum

import cv2
import numpy as np
from pydantic import BaseModel, computed_field

from shelf.domain.types import Box
from shelf.imaging.io import resize_to_long_side

# --- Analysis frame -------------------------------------------------------------------
ANALYSIS_LONG_SIDE = 1280  # px; every measurement below (except megapixels) uses this

# --- Sharpness: variance of the Laplacian, per block, high percentile -------------------
# Dark empty shelf space has no detail, so a global variance would punish sparse
# compartments; instead take the variance in an 8x8 grid of blocks and use a high
# percentile, i.e. "how sharp is the detailed part of the picture".
SHARPNESS_GRID = 8
SHARPNESS_PERCENTILE = 90.0
SHARPNESS_WARN_BELOW = 600.0
SHARPNESS_RETAKE_BELOW = 200.0

# --- Exposure (luminance in 0..255 on the analysis frame) -------------------------------
CLIP_LEVEL = 250  # luminance at or above this counts as a clipped highlight
CRUSH_LEVEL = 8  # luminance at or below this counts as a crushed shadow
DARK_WARN_BELOW = 0.12  # mean luminance, 0..1
DARK_RETAKE_BELOW = 0.06
BRIGHT_WARN_ABOVE = 0.75
CLIPPED_WARN_ABOVE = 0.03  # fraction of pixels
CLIPPED_RETAKE_ABOVE = 0.15
CRUSHED_WARN_ABOVE = 0.45

# --- Glare: small, bright, colourless blobs, much brighter than their surroundings ------
GLARE_MIN_VALUE = 250  # HSV value (max channel)
GLARE_MAX_SATURATION = 80  # HSV saturation; specular highlights are near-white
GLARE_BACKGROUND_KERNEL = 21  # px, median filter giving the local background level
GLARE_MIN_LOCAL_CONTRAST = 40  # value above local background; excludes white paper
GLARE_MIN_BLOB_PX = 12  # smaller specks (tiny glints in gilt lettering) are harmless
GLARE_MAX_BLOB_FRACTION = 0.002  # larger bright areas are lamps/windows, not glare
GLARE_CLUSTER_RADIUS_PX = 12  # blobs closer than this belong to one glare region
GLARE_MIN_CLUSTER_PX = 60  # total blob area for a cluster to count as a glare region
GLARE_WARN_REGIONS = 2
GLARE_RETAKE_FRACTION = 0.005  # fraction of the frame covered by glare blobs

# --- Tilt: dominant angle of long near-horizontal lines (shelf edges, stacked books) ---
# Standard Hough over horizontal edges only, restricted to +-TILT_SEARCH_DEG; a line's
# votes are the edge pixels along its whole length, so gaps between books do not matter.
TILT_SEARCH_DEG = 25.0
TILT_ANGLE_STEP_DEG = 0.25
TILT_MIN_VOTES_FRACTION = 0.2  # edge pixels on a line, as a fraction of frame width
TILT_MAX_LINES = 30  # strongest lines that vote on the angle
TILT_MIN_LINES = 4  # fewer lines than this: not enough evidence, tilt is unknown
TILT_WARN_DEG = 5.0
CANNY_LOW, CANNY_HIGH = 50, 150

# --- Resolution -----------------------------------------------------------------------
MEGAPIXELS_WARN_BELOW = 8.0
MEGAPIXELS_RETAKE_BELOW = 1.0


class Verdict(StrEnum):
    """Overall capture verdict, ordered from best to worst."""

    OK = "ok"
    WARN = "warn"
    RETAKE = "retake"


_SEVERITY_ORDER = {Verdict.OK: 0, Verdict.WARN: 1, Verdict.RETAKE: 2}


class IssueKind(StrEnum):
    """Which check raised a quality issue."""

    BLUR = "blur"
    UNDEREXPOSED = "underexposed"
    OVEREXPOSED = "overexposed"
    CRUSHED_SHADOWS = "crushed_shadows"
    GLARE = "glare"
    TILT = "tilt"
    LOW_RESOLUTION = "low_resolution"


class QualityIssue(BaseModel):
    """One problem found in a capture, with a message the user can act on."""

    kind: IssueKind
    severity: Verdict
    message: str


class QualityReport(BaseModel):
    """Measurements and verdict for one photo.

    ``glare_regions`` are in the pixel coordinates of the assessed image.
    ``tilt_degrees`` is positive when horizontal lines rise to the right (content
    rotated counter-clockwise); ``None`` when there were too few long lines to tell.
    """

    width: int
    height: int
    megapixels: float
    sharpness: float
    mean_luminance: float
    clipped_highlights: float
    crushed_shadows: float
    glare_regions: list[Box]
    glare_fraction: float
    tilt_degrees: float | None
    issues: list[QualityIssue]

    @computed_field
    @property
    def verdict(self) -> Verdict:
        """Worst severity among the issues (``ok`` when there are none)."""
        return max(
            (i.severity for i in self.issues),
            key=_SEVERITY_ORDER.__getitem__,
            default=Verdict.OK,
        )

    @computed_field
    @property
    def reasons(self) -> list[str]:
        """Human-readable messages, worst first."""
        ordered = sorted(self.issues, key=lambda i: -_SEVERITY_ORDER[i.severity])
        return [i.message for i in ordered]


def assess_quality(img: np.ndarray) -> QualityReport:
    """Measure a BGR photo and decide whether it is good enough to scan."""
    h, w = img.shape[:2]
    small = resize_to_long_side(img, ANALYSIS_LONG_SIDE)
    grey = _grey(small)
    mean, clipped, crushed = measure_exposure(grey)
    glare_small, glare_fraction = _glare(small)
    sx, sy = w / small.shape[1], h / small.shape[0]
    report = QualityReport(
        width=w,
        height=h,
        megapixels=round(w * h / 1e6, 2),
        sharpness=measure_sharpness(grey),
        mean_luminance=mean,
        clipped_highlights=clipped,
        crushed_shadows=crushed,
        glare_regions=[b.scaled(sx, sy) for b in glare_small],
        glare_fraction=glare_fraction,
        tilt_degrees=estimate_tilt(grey),
        issues=[],
    )
    report.issues = _judge(report)
    return report


def measure_sharpness(img: np.ndarray) -> float:
    """High-percentile block variance of the Laplacian on the analysis frame.

    Resolution-independent for whole photos (the image is first resized to
    ``ANALYSIS_LONG_SIDE``); not meaningful for small crops, which get upsampled.
    """
    grey = _grey(resize_to_long_side(img, ANALYSIS_LONG_SIDE))
    lap = cv2.Laplacian(grey, cv2.CV_64F)
    rows = np.array_split(np.arange(lap.shape[0]), SHARPNESS_GRID)
    cols = np.array_split(np.arange(lap.shape[1]), SHARPNESS_GRID)
    variances = [lap[r[0] : r[-1] + 1, c[0] : c[-1] + 1].var() for r in rows for c in cols]
    return round(float(np.percentile(variances, SHARPNESS_PERCENTILE)), 1)


def measure_exposure(img: np.ndarray) -> tuple[float, float, float]:
    """Return (mean luminance in 0..1, clipped-highlight fraction, crushed-shadow fraction)."""
    grey = _grey(img)
    mean = float(grey.mean()) / 255.0
    clipped = float(np.count_nonzero(grey >= CLIP_LEVEL)) / grey.size
    crushed = float(np.count_nonzero(grey <= CRUSH_LEVEL)) / grey.size
    return round(mean, 4), round(clipped, 5), round(crushed, 4)


def find_glare_regions(img: np.ndarray) -> list[Box]:
    """Boxes (in ``img`` pixel coordinates) around clusters of specular highlights."""
    small = resize_to_long_side(img, ANALYSIS_LONG_SIDE)
    boxes, _ = _glare(small)
    sx, sy = img.shape[1] / small.shape[1], img.shape[0] / small.shape[0]
    return [b.scaled(sx, sy) for b in boxes]


def estimate_tilt(img: np.ndarray) -> float | None:
    """Vote-weighted median angle (degrees) of the strongest near-horizontal lines.

    Positive means lines rise to the right (content rotated counter-clockwise; rotate
    by ``-tilt`` in ``cv2.getRotationMatrix2D`` terms to level it). Returns ``None``
    when fewer than ``TILT_MIN_LINES`` lines are found.
    """
    grey = _grey(resize_to_long_side(img, ANALYSIS_LONG_SIDE))
    lines = _horizontal_lines(grey)
    if lines.shape[0] < TILT_MIN_LINES:
        return None
    angles = 90.0 - np.degrees(lines[:, 1])  # theta is the normal's angle; 90 = horizontal
    return round(_weighted_median(angles, lines[:, 2]), 2) + 0.0  # no "-0.0"


# --- Internals ------------------------------------------------------------------------


def _grey(img: np.ndarray) -> np.ndarray:
    return img if img.ndim == 2 else cv2.cvtColor(img, cv2.COLOR_BGR2GRAY)


def _glare(small: np.ndarray) -> tuple[list[Box], float]:
    """Glare boxes in ``small``'s coordinates, and the fraction of pixels that are glare."""
    labels, stats = _glare_blobs(small)
    blob_ids = np.flatnonzero(stats[:, cv2.CC_STAT_AREA] > 0)
    if blob_ids.size == 0:
        return [], 0.0
    cluster_of = _cluster_of_blobs(labels, stats.shape[0])[blob_ids]
    n_clusters = int(cluster_of.max()) + 1
    areas = stats[blob_ids, cv2.CC_STAT_AREA]
    cluster_area = np.bincount(cluster_of, weights=areas, minlength=n_clusters)
    x0, y0 = stats[blob_ids, cv2.CC_STAT_LEFT], stats[blob_ids, cv2.CC_STAT_TOP]
    x1 = x0 + stats[blob_ids, cv2.CC_STAT_WIDTH]
    y1 = y0 + stats[blob_ids, cv2.CC_STAT_HEIGHT]
    boxes: list[Box] = []
    for cid in np.flatnonzero(cluster_area >= GLARE_MIN_CLUSTER_PX):
        m = cluster_of == cid
        boxes.append(
            Box(
                x0=float(x0[m].min()),
                y0=float(y0[m].min()),
                x1=float(x1[m].max()),
                y1=float(y1[m].max()),
            )
        )
    glare_px = float(cluster_area[cluster_area >= GLARE_MIN_CLUSTER_PX].sum())
    return boxes, round(glare_px / (small.shape[0] * small.shape[1]), 5)


def _glare_blobs(small: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
    """Label image of glare-sized blobs and their stats (rejected blobs: label 0, area 0)."""
    hsv = cv2.cvtColor(small, cv2.COLOR_BGR2HSV)
    sat, val = hsv[..., 1], hsv[..., 2]
    background = cv2.medianBlur(val, GLARE_BACKGROUND_KERNEL)
    contrast = val.astype(np.int16) - background.astype(np.int16)
    mask = (val >= GLARE_MIN_VALUE) & (sat <= GLARE_MAX_SATURATION)
    mask &= contrast >= GLARE_MIN_LOCAL_CONTRAST
    n, labels, stats, _ = cv2.connectedComponentsWithStats(mask.astype(np.uint8), connectivity=8)
    areas = stats[:, cv2.CC_STAT_AREA]
    max_area = GLARE_MAX_BLOB_FRACTION * small.shape[0] * small.shape[1]
    keep = (areas >= GLARE_MIN_BLOB_PX) & (areas <= max_area)
    keep[0] = False
    stats = stats.astype(np.int64)
    stats[~keep, cv2.CC_STAT_AREA] = 0
    return np.where(keep, np.arange(n), 0)[labels], stats


def _cluster_of_blobs(labels: np.ndarray, n_labels: int) -> np.ndarray:
    """Cluster id for every blob label: blobs within the cluster radius share an id."""
    r = GLARE_CLUSTER_RADIUS_PX
    kernel = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (2 * r + 1, 2 * r + 1))
    grown = cv2.dilate((labels > 0).astype(np.uint8), kernel)
    _, clusters = cv2.connectedComponents(grown, connectivity=8)
    fg = labels > 0
    cluster_of = np.zeros(n_labels, dtype=np.int64)
    cluster_of[labels[fg]] = clusters[fg]  # every pixel of a blob is in the same cluster
    return cluster_of


def _horizontal_lines(grey: np.ndarray) -> np.ndarray:
    """Rows of (rho, theta, votes) for the strongest near-horizontal lines, strongest first."""
    blurred = cv2.GaussianBlur(grey, (0, 0), 1.0)
    edges = cv2.Canny(blurred, CANNY_LOW, CANNY_HIGH)
    # Keep edge pixels whose gradient is mostly vertical, i.e. roughly horizontal edges:
    # spine sides and lettering strokes then do not compete with shelf edges.
    gx = cv2.Sobel(blurred, cv2.CV_16S, 1, 0)
    gy = cv2.Sobel(blurred, cv2.CV_16S, 0, 1)
    edges[np.abs(gy) <= np.abs(gx)] = 0
    found = cv2.HoughLinesWithAccumulator(
        edges,
        1,
        math.radians(TILT_ANGLE_STEP_DEG),
        int(TILT_MIN_VOTES_FRACTION * grey.shape[1]),
        min_theta=math.radians(90.0 - TILT_SEARCH_DEG),
        max_theta=math.radians(90.0 + TILT_SEARCH_DEG),
    )
    if found is None or found.size == 0:
        return np.empty((0, 3))
    return found.reshape(-1, 3).astype(np.float64)[:TILT_MAX_LINES]


def _weighted_median(values: np.ndarray, weights: np.ndarray) -> float:
    order = np.argsort(values)
    cumulative = np.cumsum(weights[order])
    idx = int(np.searchsorted(cumulative, cumulative[-1] / 2.0))
    return float(values[order][idx])


def _judge(r: QualityReport) -> list[QualityIssue]:
    exposure = _check_exposure(r)
    overexposed = any(i.kind is IssueKind.OVEREXPOSED for i in exposure)
    glare = [] if overexposed else _check_glare(r)  # the exposure advice covers it
    return _check_blur(r) + exposure + glare + _check_tilt(r) + _check_resolution(r)


def _issue(kind: IssueKind, severity: Verdict, message: str) -> list[QualityIssue]:
    return [QualityIssue(kind=kind, severity=severity, message=message)]


def _check_blur(r: QualityReport) -> list[QualityIssue]:
    if r.sharpness < SHARPNESS_RETAKE_BELOW:
        return _issue(IssueKind.BLUR, Verdict.RETAKE, "Too blurry: hold still or tap to focus")
    if r.sharpness < SHARPNESS_WARN_BELOW:
        return _issue(IssueKind.BLUR, Verdict.WARN, "Slightly blurry: hold still or tap to focus")
    return []


def _check_exposure(r: QualityReport) -> list[QualityIssue]:
    issues: list[QualityIssue] = []
    if r.mean_luminance < DARK_RETAKE_BELOW:
        issues += _issue(IssueKind.UNDEREXPOSED, Verdict.RETAKE, "Too dark: turn on a light")
    elif r.mean_luminance < DARK_WARN_BELOW:
        issues += _issue(IssueKind.UNDEREXPOSED, Verdict.WARN, "Quite dark: add more light")
    elif r.crushed_shadows > CRUSHED_WARN_ABOVE:
        issues += _issue(
            IssueKind.CRUSHED_SHADOWS, Verdict.WARN, "Large areas are pure black: add light"
        )
    pct = round(r.clipped_highlights * 100)
    if r.clipped_highlights > CLIPPED_RETAKE_ABOVE:
        msg = f"Overexposed: {pct}% is blown out, avoid direct light"
        issues += _issue(IssueKind.OVEREXPOSED, Verdict.RETAKE, msg)
    elif r.clipped_highlights > CLIPPED_WARN_ABOVE or r.mean_luminance > BRIGHT_WARN_ABOVE:
        msg = "Too bright: some highlights are blown out, avoid direct light"
        issues += _issue(IssueKind.OVEREXPOSED, Verdict.WARN, msg)
    return issues


def _check_glare(r: QualityReport) -> list[QualityIssue]:
    n = len(r.glare_regions)
    advice = "switch off the lamp or change angle"
    if r.glare_fraction > GLARE_RETAKE_FRACTION:
        return _issue(IssueKind.GLARE, Verdict.RETAKE, f"Heavy glare: {advice}")
    if n >= GLARE_WARN_REGIONS:
        return _issue(IssueKind.GLARE, Verdict.WARN, f"Glare in {n} spots: {advice}")
    return []


def _check_tilt(r: QualityReport) -> list[QualityIssue]:
    if r.tilt_degrees is None or abs(r.tilt_degrees) < TILT_WARN_DEG:
        return []
    msg = f"Shelf is tilted {abs(r.tilt_degrees):.0f}°: hold the phone level"
    return _issue(IssueKind.TILT, Verdict.WARN, msg)


def _check_resolution(r: QualityReport) -> list[QualityIssue]:
    hint = "use the full-resolution original"
    if r.megapixels < MEGAPIXELS_RETAKE_BELOW:
        msg = f"Resolution too low ({r.megapixels:.1f} MP): {hint}"
        return _issue(IssueKind.LOW_RESOLUTION, Verdict.RETAKE, msg)
    if r.megapixels < MEGAPIXELS_WARN_BELOW:
        msg = f"Low resolution ({r.megapixels:.1f} MP): {hint}"
        return _issue(IssueKind.LOW_RESOLUTION, Verdict.WARN, msg)
    return []
