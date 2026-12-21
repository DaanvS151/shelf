"""Straight-on views of a bookcase (or one compartment of it) from an angled photo.

An overview photo plus the four corners of the bookcase front gives a homography from photo
pixels to the unit's face frame in millimetres. From that, any compartment can be cut out as
if photographed head-on: good enough for a first reading pass before close-ups exist.
"""

from __future__ import annotations

from collections.abc import Sequence
from typing import NamedTuple

import cv2
import numpy as np

from shelf.domain.types import Box
from shelf.imaging.perspective import Point, quad_to_rect_homography


class View(NamedTuple):
    image: np.ndarray
    to_face: np.ndarray  # homography: view pixels -> face millimetres


def photo_to_face(image_quad: Sequence[Point], face_rect: Sequence[float]) -> np.ndarray:
    """Homography from overview pixels to face millimetres.

    ``image_quad`` are the photo positions (TL, TR, BR, BL) of the face rectangle
    ``(x0, y0, x1, y1)`` in millimetres.
    """
    x0, y0, x1, y1 = face_rect
    shift = np.array([[1, 0, x0], [0, 1, y0], [0, 0, 1]], dtype=float)
    return shift @ quad_to_rect_homography(image_quad, x1 - x0, y1 - y0)


def face_view(
    photo: np.ndarray,
    photo_to_face_h: np.ndarray,
    region: Box,
    *,
    px_per_mm: float = 3.0,
    max_side: int = 2048,
    sharpen: bool = True,
) -> View:
    """Head-on view of ``region`` (face millimetres), upsampled and lightly sharpened."""
    scale = min(px_per_mm, max_side / max(region.width, region.height))
    size = (max(1, round(region.width * scale)), max(1, round(region.height * scale)))
    face_to_view = np.array(
        [[scale, 0, -region.x0 * scale], [0, scale, -region.y0 * scale], [0, 0, 1]], dtype=float
    )
    view = cv2.warpPerspective(
        photo, face_to_view @ photo_to_face_h, size, flags=cv2.INTER_LANCZOS4
    )
    if sharpen:
        blurred = cv2.GaussianBlur(view, (0, 0), scale * 0.8)
        view = cv2.addWeighted(view, 1.6, blurred, -0.6, 0)
    return View(view, np.linalg.inv(face_to_view))
