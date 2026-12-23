"""The colour of the light a shelf was photographed in, to take it out of the spines.

A lamp above and a window below make one photo yellow at the top and blue at the bottom, and the
spines cut out of it too. In the 3D room its own light falls on them once more. Two things tell
what the light was: the front edge of the shelf, which is of one material all over the bookcase and
gets the same light as the spines above it, and the lightest parts of those spines, mostly paper
and pale letters. Either can be wrong (a varnished edge that mirrors a window, a set bound in gold),
so only what both say is taken out.
"""

from __future__ import annotations

from collections.abc import Iterable, Sequence

import cv2
import numpy as np

PAPER = np.array([1.12, 1.0, 0.85])  # against green; old paper is never quite white
LIGHTEST = (0.90, 0.98)  # which part of the pixels is taken for it; above that is glare
DARK = 0.0035  # below this a photo has only noise
MOST = 2.0

GAMMA = 2.2
Colour = tuple[float, float, float]


def linear(bgr: np.ndarray) -> np.ndarray:
    """Rows of pixels as light: red, green, blue, from 0 to 1."""
    return (np.asarray(bgr, float).reshape(-1, 3)[:, ::-1] / 255) ** GAMMA


def from_hex(colour: str) -> np.ndarray:
    return linear(np.array([int(colour[n : n + 2], 16) for n in (5, 3, 1)]))[0]


def edge_of(
    photo: np.ndarray,
    corners: Iterable[tuple[Sequence[float], Sequence[Sequence[float]]]],
    edge: Sequence[float],
) -> np.ndarray | None:
    """What the photo shows of a shelf's front edge ``(x0, y0, x1, y1)`` in face millimetres.

    ``corners`` are the boxes of things on that shelf with their four corners in the photo.
    """
    face: list[tuple[float, float]] = []
    seen: list[Sequence[float]] = []
    for (x0, y0, x1, y1), quad in corners:
        face += [(x0, y0), (x1, y0), (x1, y1), (x0, y1)]
        seen += quad
    if len(face) < 4:
        return None
    to_photo, _ = cv2.findHomography(np.array(face, float), np.array(seen, float), cv2.RANSAC, 12)
    if to_photo is None:
        return None
    x, y = np.meshgrid(np.linspace(edge[0], edge[2], 120), np.linspace(edge[1], edge[3], 6))
    at = cv2.perspectiveTransform(np.stack([x, y], -1).reshape(-1, 1, 2), to_photo).reshape(-1, 2)
    at = np.round(at).astype(int)
    inside = ((at >= 0) & (at < [photo.shape[1], photo.shape[0]])).all(axis=1)
    return photo[at[inside][:, 1], at[inside][:, 0]] if inside.mean() > 0.2 else None


def gains(edge: np.ndarray | None, material: str | None, spines: Sequence[np.ndarray]) -> Colour:
    """How many times stronger red, green and blue should be in the pictures of these spines."""
    if edge is None or material is None or not spines:
        return (1.0, 1.0, 1.0)
    board = np.median(linear(edge), axis=0)
    pixels = np.concatenate([linear(s) for s in spines])
    light = pixels @ [0.21, 0.72, 0.07]
    first, last = np.quantile(light, LIGHTEST)
    paper = pixels[(light >= first) & (light <= last)].mean(axis=0)
    if min(board[1], paper[1]) < DARK:
        return (1.0, 1.0, 1.0)
    told = [
        np.log(np.maximum(seen / seen[1] / real, 1e-3))
        for seen, real in ((board, from_hex(material) / from_hex(material)[1]), (paper, PAPER))
    ]
    agreed = np.where(told[0] * told[1] > 0, np.sign(told[0]) * np.minimum(*np.abs(told)), 0)
    r, g, b = np.clip(np.exp(-agreed), 1 / MOST, MOST)
    return (float(r), float(g), float(b))


def in_white_light(bgr: np.ndarray, gain: Colour) -> np.ndarray:
    if gain == (1.0, 1.0, 1.0):
        return bgr
    table = np.arange(256)[:, None] * np.array(gain[::-1]) ** (1 / GAMMA)
    return cv2.LUT(bgr, np.clip(np.round(table), 0, 255).astype(np.uint8)[None].transpose(1, 0, 2))
