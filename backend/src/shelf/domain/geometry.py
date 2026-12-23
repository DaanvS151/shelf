"""Location geometry: compartments, grouping items into runs and stacks, and describing positions.

Coordinates are in a unit's *face frame*: a 2D plane on the front of a bookcase, in
millimetres, origin at the top-left, y pointing down. Compartments are polygons in that
frame, so odd shapes (triangles under a sloping roof) work the same as rectangles.

Positions are stored as geometry (box + orientation). Ordinal descriptions such as
"3rd from the top of the stack on the left" are always derived, never stored.
"""

from __future__ import annotations

from collections.abc import Sequence
from enum import StrEnum
from math import copysign, cos, radians, sin

from pydantic import BaseModel, Field
from shapely.geometry import Point, Polygon
from shapely.geometry import box as shapely_box

from shelf.domain.types import Box, ItemKind, Orientation


class Compartment(BaseModel):
    id: str
    label: str  # e.g. "A-2-3"
    polygon: list[tuple[float, float]] = Field(min_length=3)

    def shape(self) -> Polygon:
        return Polygon(self.polygon)

    @property
    def bounds(self) -> Box:
        x0, y0, x1, y1 = self.shape().bounds
        return Box(x0=x0, y0=y0, x1=x1, y1=y1)


# A lying book less askew than this lies flat; from here on it is propped against something
# (app lib/geometry.ts).
ASKEW = 12


class PlacedItem(BaseModel):
    id: str
    box: Box
    orientation: Orientation = Orientation.UPRIGHT
    lean_deg: float = 0.0
    kind: ItemKind = ItemKind.BOOK

    @property
    def size(self) -> list[int]:
        return size_of(self.box, self.lean_deg, self.orientation == Orientation.FLAT)

    @property
    def foot(self) -> float:
        """Where it stands, from left to right: the head of a leaning book may be anywhere."""
        x, half, lean = self.box.center[0], self.size[1] / 2, radians(self.lean_deg)
        if self.orientation == Orientation.FLAT:
            return x + (copysign(half * cos(lean), lean) if lean else 0.0)
        return x - half * sin(lean)


class GroupKind(StrEnum):
    RUN = "run"  # items standing side by side, read left to right
    STACK = "stack"  # items lying flat on top of each other, read top to bottom


class Group(BaseModel):
    kind: GroupKind
    item_ids: list[str]  # in reading order: left->right for runs, top->bottom for stacks
    box: Box


def size_of(box: Box, lean_deg: float = 0.0, flat: bool = False) -> list[int]:
    """How thick and how tall a book is, however it stands in its box (app lib/geometry.ts)."""
    w, h = box.x1 - box.x0, box.y1 - box.y0
    c, s = cos(radians(abs(lean_deg))), sin(radians(abs(lean_deg)))
    if lean_deg and (d := c * c - s * s) >= 0.2:
        thick, tall = (w * c - h * s) / d, (h * c - w * s) / d
        if thick > 2 and tall > 2:
            w, h = thick, tall
    return [round(h), round(w)] if flat else [round(w), round(h)]


def _lies(item: PlacedItem, items: Sequence[PlacedItem]) -> bool:
    """In a stack, or by itself. A book fallen against its neighbours is still one of their row."""
    return item.orientation == Orientation.FLAT and (
        abs(item.lean_deg) <= ASKEW
        or any(
            o is not item and o.orientation == Orientation.FLAT and _sits_on(item.box, o.box)
            for o in items
        )
    )


def rect_compartment(id: str, label: str, box: Box) -> Compartment:
    """Convenience constructor for an ordinary rectangular compartment."""
    return Compartment(
        id=id,
        label=label,
        polygon=[(box.x0, box.y0), (box.x1, box.y0), (box.x1, box.y1), (box.x0, box.y1)],
    )


def assign_compartment(item_box: Box, compartments: Sequence[Compartment]) -> Compartment | None:
    """Return the compartment an item belongs to.

    The compartment containing the item's centre wins; otherwise the one with the largest
    overlap. Returns None when the item overlaps no compartment at all.
    """
    cx, cy = item_box.center
    centre = Point(cx, cy)
    for comp in compartments:
        if comp.shape().covers(centre):
            return comp
    item_shape = shapely_box(item_box.x0, item_box.y0, item_box.x1, item_box.y1)
    best: Compartment | None = None
    best_area = 0.0
    for comp in compartments:
        area = comp.shape().intersection(item_shape).area
        if area > best_area:
            best, best_area = comp, area
    return best


def _x_overlap_ratio(a: Box, b: Box) -> float:
    overlap = min(a.x1, b.x1) - max(a.x0, b.x0)
    if overlap <= 0:
        return 0.0
    return overlap / min(a.width, b.width)


def _union(boxes: Sequence[Box]) -> Box:
    return Box(
        x0=min(b.x0 for b in boxes),
        y0=min(b.y0 for b in boxes),
        x1=max(b.x1 for b in boxes),
        y1=max(b.y1 for b in boxes),
    )


def _y_overlap_ratio(a: Box, b: Box) -> float:
    overlap = min(a.y1, b.y1) - max(a.y0, b.y0)
    if overlap <= 0:
        return 0.0
    return overlap / max(min(a.height, b.height), 1e-9)


def _median(values: Sequence[float]) -> float:
    ordered = sorted(values)
    return ordered[len(ordered) // 2]


def _stacks(flats: Sequence[PlacedItem]) -> list[Group]:
    """Piles of flat books: strong horizontal overlap and no big vertical hole in between."""
    parent = {i.id: i.id for i in flats}

    def find(x: str) -> str:
        while parent[x] != x:
            parent[x] = parent[parent[x]]
            x = parent[x]
        return x

    for a_idx, a in enumerate(flats):
        for b in flats[a_idx + 1 :]:
            if _x_overlap_ratio(a.box, b.box) >= 0.5:
                parent[find(a.id)] = find(b.id)
    piles: dict[str, list[PlacedItem]] = {}
    for item in flats:
        piles.setdefault(find(item.id), []).append(item)

    groups: list[Group] = []
    for members in piles.values():
        members.sort(key=lambda m: m.box.center[1])
        max_hole = 2.0 * _median([m.size[0] for m in members])
        current = [members[0]]
        for item in members[1:]:
            if item.box.y0 - max(m.box.y1 for m in current) > max_hole:
                groups.append(_group(GroupKind.STACK, current))
                current = [item]
            else:
                current.append(item)
        groups.append(_group(GroupKind.STACK, current))
    return groups


def group_items(items: Sequence[PlacedItem], run_gap_factor: float = 1.5) -> list[Group]:
    """Group the items of one compartment into upright runs and flat stacks.

    - Flat items whose horizontal extents overlap substantially form one stack.
    - Upright, leaning, fallen and face-out items form runs, in the order of their feet; a run
      is broken by a stack between items or by a horizontal gap larger than ``run_gap_factor``
      times the median thickness.
    - Books standing at clearly different heights (a second layer on top of a stack, or a
      double-height compartment) form separate runs.

    Groups are returned top level first, left to right within a level.
    """
    flats = [i for i in items if _lies(i, items)]
    groups = _stacks(flats)
    standing = sorted((i for i in items if i not in flats), key=lambda m: m.foot)
    if standing:
        max_gap = run_gap_factor * _median([m.size[0] for m in standing])
        stack_boxes = [g.box for g in groups]
        runs: list[list[PlacedItem]] = []
        for item in standing:
            home: list[PlacedItem] | None = None
            for run in runs:
                last = run[-1]
                if _y_overlap_ratio(last.box, item.box) < 0.5:
                    continue
                gap = item.box.x0 - last.box.x1
                stack_between = any(
                    last.foot < sb.center[0] < item.foot and _y_overlap_ratio(sb, item.box) >= 0.3
                    for sb in stack_boxes
                )
                if gap <= max_gap and not stack_between:
                    home = run
            if home is None:
                runs.append([item])
            else:
                home.append(item)
        groups += [_group(GroupKind.RUN, run) for run in runs]

    return sorted(groups, key=lambda g: (_levels_above(g, groups), g.box.center[0]))


def _sits_on(upper: Box, lower: Box) -> bool:
    """True when ``upper`` is a separate layer above ``lower``."""
    return (
        _x_overlap_ratio(upper, lower) >= 0.3
        and _y_overlap_ratio(upper, lower) < 0.3
        and upper.center[1] < lower.center[1]
    )


def _levels_above(group: Group, groups: Sequence[Group]) -> int:
    above = [g for g in groups if g is not group and _sits_on(g.box, group.box)]
    return 1 + max(_levels_above(g, groups) for g in above) if above else 0


def _group(kind: GroupKind, members: list[PlacedItem]) -> Group:
    return Group(
        kind=kind,
        item_ids=[m.id for m in members],
        box=_union([m.box for m in members]),
    )


def reading_order(groups: Sequence[Group]) -> list[str]:
    """Flatten groups into one sequence: as ``group_items`` ordered them, items in group order."""
    return [item_id for g in groups for item_id in g.item_ids]


def ordinal(n: int) -> str:
    """1 -> '1st', 2 -> '2nd', 11 -> '11th', 23 -> '23rd'."""
    suffix = "th" if 10 <= n % 100 <= 20 else {1: "st", 2: "nd", 3: "rd"}.get(n % 10, "th")
    return f"{n}{suffix}"


def _horizontal_zone(group: Group, comp_box: Box) -> str:
    cx = group.box.center[0]
    third = comp_box.width / 3
    if cx < comp_box.x0 + third:
        return "on the left"
    if cx > comp_box.x1 - third:
        return "on the right"
    return "in the middle"


def _level(group: Group, groups: Sequence[Group]) -> str:
    """'upper ' or 'lower ' when groups lie on top of each other, else ''."""
    if any(g is not group and _sits_on(group.box, g.box) for g in groups):
        return "upper "
    if any(g is not group and _sits_on(g.box, group.box) for g in groups):
        return "lower "
    return ""


def _group_phrase(group: Group, groups: Sequence[Group], compartment: Compartment) -> str:
    """The stack on the left, the upper row in the middle, or the 2nd row, counted from the left."""
    noun = "stack" if group.kind == GroupKind.STACK else "row"
    level = _level(group, groups)
    comp_box = compartment.bounds
    zone = _horizontal_zone(group, comp_box)
    alike = sorted(
        (g for g in groups if g.kind == group.kind and _level(g, groups) == level),
        key=lambda g: g.box.center[0],
    )
    clash = any(g is not group and _horizontal_zone(g, comp_box) == zone for g in alike)
    if clash:
        k = next(i for i, g in enumerate(alike) if g is group) + 1
        return f"the {ordinal(k)} {level}{noun}"
    return f"the {level}{noun} {zone}"


def describe_position(item_id: str, groups: Sequence[Group], compartment: Compartment) -> str:
    """Human-readable position of an item inside a compartment.

    Examples: "2nd from the top of the stack on the left in A-2-3",
    "far right of the row on the right in A-2-3", "3rd from the left in A-1-4",
    "standing on its own in A-3-1".
    """
    group = next((g for g in groups if item_id in g.item_ids), None)
    if group is None:
        raise KeyError(f"{item_id} is not in any group")
    label = compartment.label
    idx = group.item_ids.index(item_id)
    count = len(group.item_ids)
    several_groups = len(groups) > 1

    if count == 1:
        pos = "lying flat on its own" if group.kind == GroupKind.STACK else "standing on its own"
        if several_groups:
            return f"{pos} {_horizontal_zone(group, compartment.bounds)} in {label}"
        return f"{pos} in {label}"

    if group.kind == GroupKind.STACK:
        if idx == 0:
            pos = "on top"
        elif idx == count - 1:
            pos = "at the bottom"
        else:
            pos = f"{ordinal(idx + 1)} from the top"
        return f"{pos} of {_group_phrase(group, groups, compartment)} in {label}"

    if idx == 0:
        pos = "far left"
    elif idx == count - 1:
        pos = "far right"
    elif idx <= count - 1 - idx:
        pos = f"{ordinal(idx + 1)} from the left"
    else:
        pos = f"{ordinal(count - idx)} from the right"
    if several_groups:
        return f"{pos} of {_group_phrase(group, groups, compartment)} in {label}"
    return f"{pos} in {label}"
