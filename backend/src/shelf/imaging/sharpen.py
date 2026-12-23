"""Makes the cut-out of a spine sharper than the photo it comes from, for looking at.

The network is Real-ESRGAN's small one (realesr-general-x4v3, BSD licence, next to this file). It
draws clean edges where the photo has soft ones. It can't read: letters that are too small in the
photo don't come back, they only get firmer strokes. So whoever needs the evidence, a reader or a
person with a question, gets the photo.
"""

from __future__ import annotations

import threading
from functools import cache
from pathlib import Path

import cv2
import numpy as np

MODEL = Path(__file__).parent / "models" / "realesr-general-x4v3.onnx"
TALLEST = 1440  # pixels along the spine; about 6 per millimetre
EDGE = 8

_one_at_a_time = threading.Lock()  # the network keeps its last picture


def sharpened(spine: np.ndarray, seen: float | None = None) -> np.ndarray:
    """The same spine, up to four times as large. ``seen``: how many pixels long it was in the
    photo. The network wants a spine at that size, so one that was enlarged first is made small."""
    return _fit(_enlarge(_fit(spine, max(seen, 8)) if seen else spine), TALLEST)


def _fit(image: np.ndarray, long: float) -> np.ndarray:
    scale = long / max(image.shape[:2])
    if scale >= 1:
        return image
    size = max(2, round(image.shape[1] * scale)), max(2, round(image.shape[0] * scale))
    return np.asarray(cv2.resize(image, size, interpolation=cv2.INTER_AREA))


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
