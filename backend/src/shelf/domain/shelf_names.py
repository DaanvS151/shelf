"""What people call each part of a bookcase: "middle section, third shelf from the top".

Read off the geometry, so it holds for any furniture: a tall shelf in the middle, a slanted
roof, sections with different numbers of shelves. Shelves are counted the way someone in front
of the bookcase would count them, within their own section.
"""

from __future__ import annotations

from collections.abc import Sequence
from typing import Literal

from shelf.domain.geometry import Compartment as Shape

_NTH = ("", "first", "second", "third", "fourth", "fifth", "sixth", "seventh", "eighth")
_NTH += ("ninth", "tenth", "eleventh", "twelfth")

# Neighbours share an edge or overlap a little when they were marked by hand on a photo.
_TOUCHING = 0.2


def shelf_names(shapes: Sequence[Shape]) -> dict[str, str]:
    """A name for every compartment of one unit, by id. Empty when there is only one."""
    names: dict[str, str] = {}
    sections = _side_by_side(shapes, "x")
    for s, section in enumerate(sections):
        shelves = _side_by_side(section, "y")
        for n, shelf in enumerate(shelves):
            parts = sorted(shelf, key=lambda c: c.bounds.x0)
            for p, shape in enumerate(parts):
                words = (
                    _across(s, len(sections), "section"),
                    _down(n, len(shelves)),
                    _across(p, len(parts), "half" if len(parts) == 2 else "part"),
                )
                names[shape.id] = ", ".join(w for w in words if w)
    return names


def _side_by_side(shapes: Sequence[Shape], axis: Literal["x", "y"]) -> list[list[Shape]]:
    """Split into groups that don't overlap along an axis: the sections, or the shelves."""

    def span(shape: Shape) -> tuple[float, float]:
        b = shape.bounds
        return (b.x0, b.x1) if axis == "x" else (b.y0, b.y1)

    groups: list[list[Shape]] = []
    reach = float("-inf")
    for shape in sorted(shapes, key=span):
        start, end = span(shape)
        if groups and reach - start > _TOUCHING * (end - start):
            groups[-1].append(shape)
        else:
            groups.append([shape])
        reach = max(reach, end)
    return groups


def _across(n: int, count: int, what: str) -> str:
    if count == 1:
        return ""
    if count == 2:
        return f"{('left', 'right')[n]} {what}"
    if count == 3:
        return f"{('left', 'middle', 'right')[n]} {what}"
    if n in (0, count - 1):
        return f"far {'left' if n == 0 else 'right'} {what}"
    if n <= count - 1 - n:
        return f"{_nth(n + 1)} {what} from the left"
    return f"{_nth(count - n)} {what} from the right"


def _down(n: int, count: int) -> str:
    if count == 1:
        return ""
    if n == 0:
        return "top shelf"
    if n == count - 1:
        return "bottom shelf"
    return f"{_nth(n + 1)} shelf from the top"


def _nth(n: int) -> str:
    return _NTH[n] if n < len(_NTH) else f"{n}th"
