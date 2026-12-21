"""Locate a compartment close-up inside a unit's overview photo.

Used to assign captures to compartments automatically and to de-duplicate books that
appear in two overlapping photos. SIFT features are matched at a few close-up scales
(the overview shows each compartment small); a RANSAC homography is accepted only if its
footprint is a plausible near-rectangle, otherwise a rotation+scale+translation fit is used.
"""

from __future__ import annotations

import math
from enum import StrEnum

import cv2
import numpy as np
from pydantic import BaseModel
from shapely.geometry import Polygon

DEFAULT_WIDTHS = (300, 450, 650)  # close-up widths (px) to try when matching
RATIO_TEST = 0.75
MIN_INLIERS = 12
MAX_CORNER_DEVIATION_DEG = 20.0  # how far from 90 degrees a footprint corner may be


class AlignMethod(StrEnum):
    HOMOGRAPHY = "homography"
    SIMILARITY = "similarity"


class Alignment(BaseModel):
    method: AlignMethod
    homography: list[list[float]]  # close-up pixels -> overview pixels
    quad: list[tuple[float, float]]  # close-up corners in overview pixels (TL, TR, BR, BL)
    inliers: int
    matches: int

    @property
    def confidence(self) -> float:
        return min(1.0, self.inliers / 60) * (self.inliers / max(self.matches, 1))

    def polygon(self) -> Polygon:
        return Polygon(self.quad)


_sift = None


def _detector() -> cv2.SIFT:
    global _sift
    if _sift is None:
        _sift = cv2.SIFT_create(nfeatures=20000)
    return _sift


def _grey(img: np.ndarray) -> np.ndarray:
    return img if img.ndim == 2 else cv2.cvtColor(img, cv2.COLOR_BGR2GRAY)


def overview_features(overview: np.ndarray) -> tuple[list, np.ndarray]:
    """Compute overview features once and reuse them for every close-up."""
    return _detector().detectAndCompute(_grey(overview), None)


def _corner_angles(quad: np.ndarray) -> list[float]:
    angles = []
    for i in range(4):
        p0, p1, p2 = quad[i - 1], quad[i], quad[(i + 1) % 4]
        v1, v2 = p0 - p1, p2 - p1
        cos = float(np.dot(v1, v2) / (np.linalg.norm(v1) * np.linalg.norm(v2) + 1e-9))
        angles.append(math.degrees(math.acos(max(-1.0, min(1.0, cos)))))
    return angles


def plausible_quad(quad: np.ndarray, expected_aspect: float) -> bool:
    """Convex, near-rectangular, and with roughly the close-up's aspect ratio."""
    poly = Polygon(quad)
    if not poly.is_valid or poly.area <= 0 or not poly.equals(poly.convex_hull):
        return False
    if any(abs(a - 90) > MAX_CORNER_DEVIATION_DEG for a in _corner_angles(quad)):
        return False
    width = (np.linalg.norm(quad[1] - quad[0]) + np.linalg.norm(quad[2] - quad[3])) / 2
    height = (np.linalg.norm(quad[3] - quad[0]) + np.linalg.norm(quad[2] - quad[1])) / 2
    aspect = width / max(height, 1e-9)
    return 0.7 < aspect / expected_aspect < 1.4


def align_to_overview(
    closeup: np.ndarray,
    overview: np.ndarray | None = None,
    *,
    overview_feats: tuple[list, np.ndarray] | None = None,
    widths: tuple[int, ...] = DEFAULT_WIDTHS,
) -> Alignment | None:
    """Find where ``closeup`` sits in the overview. Returns None if it can't be placed."""
    if overview_feats is None:
        if overview is None:
            raise ValueError("give overview or overview_feats")
        overview_feats = overview_features(overview)
    kov, dov = overview_feats
    if dov is None or len(kov) < MIN_INLIERS:
        return None
    grey = _grey(closeup)
    h, w = grey.shape
    corners = np.float32([[0, 0], [w, 0], [w, h], [0, h]]).reshape(-1, 1, 2)
    matcher = cv2.BFMatcher(cv2.NORM_L2)

    best: Alignment | None = None
    for target in widths:
        scale = min(1.0, target / w)
        small = cv2.resize(grey, None, fx=scale, fy=scale, interpolation=cv2.INTER_AREA)
        kp, desc = _detector().detectAndCompute(small, None)
        if desc is None or len(kp) < MIN_INLIERS:
            continue
        pairs = matcher.knnMatch(desc, dov, k=2)
        good = [
            m for m, n in (p for p in pairs if len(p) == 2) if m.distance < RATIO_TEST * n.distance
        ]
        if len(good) < MIN_INLIERS:
            continue
        src = np.float32([kp[m.queryIdx].pt for m in good]).reshape(-1, 1, 2) / scale
        dst = np.float32([kov[m.trainIdx].pt for m in good]).reshape(-1, 1, 2)

        candidate: Alignment | None = None
        H, mask = cv2.findHomography(src, dst, cv2.RANSAC, 5.0)
        if H is not None and mask is not None and int(mask.sum()) >= MIN_INLIERS:
            quad = cv2.perspectiveTransform(corners, H).reshape(-1, 2)
            if plausible_quad(quad, w / h):
                candidate = Alignment(
                    method=AlignMethod.HOMOGRAPHY,
                    homography=H.tolist(),
                    quad=[tuple(map(float, p)) for p in quad],
                    inliers=int(mask.sum()),
                    matches=len(good),
                )
        if candidate is None:
            A, amask = cv2.estimateAffinePartial2D(
                src, dst, method=cv2.RANSAC, ransacReprojThreshold=5.0
            )
            if A is not None and amask is not None and int(amask.sum()) >= MIN_INLIERS:
                H = np.vstack([A, [0, 0, 1]])
                quad = cv2.perspectiveTransform(corners, H).reshape(-1, 2)
                candidate = Alignment(
                    method=AlignMethod.SIMILARITY,
                    homography=H.tolist(),
                    quad=[tuple(map(float, p)) for p in quad],
                    inliers=int(amask.sum()),
                    matches=len(good),
                )
        if candidate and (best is None or candidate.inliers > best.inliers):
            best = candidate
    return best


def overlap_fraction(a: Alignment, b: Alignment) -> float:
    """Share of the smaller footprint covered by the other (0 = disjoint, 1 = contained)."""
    pa, pb = a.polygon(), b.polygon()
    smaller = min(pa.area, pb.area)
    return pa.intersection(pb).area / smaller if smaller > 0 else 0.0
