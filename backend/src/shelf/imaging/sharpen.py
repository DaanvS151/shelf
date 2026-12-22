"""Makes the cut-out of a spine sharper than the photo it comes from, for looking at.

The network is Real-ESRGAN's small one (realesr-general-x4v3, BSD licence, next to this file). It
draws clean edges where the photo has soft ones. It can't read: letters that are too small in the
photo don't come back, they only get firmer strokes. So a spine that was seen from afar gets less
of it, and whoever needs the evidence, a reader or a person with a question, gets the photo.
"""

from __future__ import annotations

import threading
from functools import cache
from pathlib import Path

import cv2
import numpy as np

MODEL = Path(__file__).parent / "models" / "realesr-general-x4v3.onnx"
TALLEST = 1440  # pixels along the spine; about 6 per millimetre
FROM_AFAR = 700  # cut-outs shorter than this were enlarged from a photo of the whole bookcase
AFAR_SHRINK, AFAR_SHARE = 0.6, 0.65
EDGE = 8

_one_at_a_time = threading.Lock()  # the network keeps its last picture


def sharpened(spine: np.ndarray) -> np.ndarray:
    """The same spine, up to twice as large."""
    long = max(spine.shape[:2])
    if long >= FROM_AFAR:
        return _fit(_enlarge(spine), min(TALLEST, 2 * long))
    small = cv2.resize(spine, None, fx=AFAR_SHRINK, fy=AFAR_SHRINK, interpolation=cv2.INTER_AREA)
    drawn = _fit(_enlarge(np.asarray(small)), round(1.6 * long))
    height, width = drawn.shape[:2]
    photo = cv2.resize(spine, (width, height), interpolation=cv2.INTER_CUBIC)
    return np.asarray(cv2.addWeighted(drawn, AFAR_SHARE, photo, 1 - AFAR_SHARE, 0))


def _fit(image: np.ndarray, long: int) -> np.ndarray:
    scale = long / max(image.shape[:2])
    if scale >= 1:
        return image
    return np.asarray(cv2.resize(image, None, fx=scale, fy=scale, interpolation=cv2.INTER_AREA))


def _enlarge(image: np.ndarray) -> np.ndarray:
    framed = cv2.copyMakeBorder(image, EDGE, EDGE, EDGE, EDGE, cv2.BORDER_REPLICATE)
    with _one_at_a_time:
        net = _network()
        net.setInput(cv2.dnn.blobFromImage(framed, 1 / 255, swapRB=True))
        out = net.forward()[0]
    big = np.clip(out[::-1].transpose(1, 2, 0) * 255 + 0.5, 0, 255).astype(np.uint8)
    return np.ascontiguousarray(big[4 * EDGE : -4 * EDGE, 4 * EDGE : -4 * EDGE])


@cache
def _network() -> cv2.dnn.Net:
    return cv2.dnn.readNetFromONNX(str(MODEL))
