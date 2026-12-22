"""Names for the colours of spines, so a voice can say "the dark red one"."""

from __future__ import annotations

import math

_HUES = [  # upper end in degrees of the OKLCH hue, name
    (12, "pink"),
    (42, "red"),
    (75, "orange"),
    (112, "yellow"),
    (182, "green"),
    (218, "teal"),
    (285, "blue"),
    (330, "purple"),
    (360, "pink"),
]


def _oklch(hex_colour: str) -> tuple[float, float, float]:
    def linear(channel: int) -> float:
        c = channel / 255
        return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4

    r, g, b = (linear(int(hex_colour[i : i + 2], 16)) for i in (1, 3, 5))
    long = (0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b) ** (1 / 3)
    medium = (0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b) ** (1 / 3)
    short = (0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b) ** (1 / 3)
    light = 0.2104542553 * long + 0.7936177850 * medium - 0.0040720468 * short
    a = 1.9779984951 * long - 2.4285922050 * medium + 0.4505937099 * short
    b2 = 0.0259040371 * long + 0.7827717662 * medium - 0.8086757660 * short
    return light, math.hypot(a, b2), math.degrees(math.atan2(b2, a)) % 360


def colour_name(hex_colour: str) -> str:
    """ "#7a2e2b" → "dark red". Greys and near-greys are named by how light they are."""
    light, strength, hue = _oklch(hex_colour)
    if light < 0.3 and strength < 0.05:
        return "black"
    if light > 0.8 and 0.012 < strength < 0.09 and 40 < hue < 112:
        return "cream"
    if strength < 0.035:
        return "white" if light > 0.88 else "pale grey" if light > 0.72 else "grey"
    name = next(name for end, name in _HUES if hue <= end)
    if name in ("orange", "yellow") and (light < 0.62 or strength < 0.09):
        return "dark brown" if light < 0.42 else "brown" if light < 0.68 else "tan"
    if name == "pink" and light < 0.5:
        name = "red"
    if light < 0.42:
        return f"dark {name}"
    if light > 0.78 and strength < 0.09:
        return f"pale {name}"
    return name
