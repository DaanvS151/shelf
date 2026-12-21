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
from itertools import pairwise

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


class PlacedItem(BaseModel):
    id: str
    box: Box
    orientation: Orientation = Orientation.UPRIGHT
    kind: ItemKind = ItemKind.BOOK


class GroupKind(StrEnum):
    RUN = "run"  # items standing side by side, read left to right
    STACK = "stack"  # items lying flat on top of each other, read top to bottom


class Group(BaseModel):
    kind: GroupKind
    item_ids: list[str]  # in reading order: left->right for runs, top->bottom for stacks
    box: Box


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


def group_items(items: Sequence[PlacedItem], run_gap_factor: float = 1.5) -> list[Group]:
    """Group the items of one compartment into upright runs and flat stacks.

    - Flat items whose horizontal extents overlap substantially form one stack.
    - Upright, leaning and face-out items form runs; a run is broken by a stack between
      items or by a horizontal gap larger than ``run_gap_factor`` times the median item width.

    Groups are returned left to right.
    """
    flats = [i for i in items if i.orientation == Orientation.FLAT]
    standing = [i for i in items if i.orientation != Orientation.FLAT]

    # Stacks: union-find over flat items with strong horizontal overlap.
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
    stacks: dict[str, list[PlacedItem]] = {}
    for item in flats:
        stacks.setdefault(find(item.id), []).append(item)

    groups: list[Group] = []
    for members in stacks.values():
        members.sort(key=lambda m: m.box.y0)
        groups.append(
            Group(
                kind=GroupKind.STACK,
                item_ids=[m.id for m in members],
                box=_union([m.box for m in members]),
            )
        )

    # Runs: walk standing items left to right, splitting at large gaps or stacks in between.
    standing.sort(key=lambda m: m.box.center[0])
    if standing:
        widths = sorted(m.box.width for m in standing)
        median_width = widths[len(widths) // 2]
        max_gap = run_gap_factor * median_width
        stack_boxes = [g.box for g in groups]

        current: list[PlacedItem] = [standing[0]]
        for prev, item in pairwise(standing):
            gap = item.box.x0 - prev.box.x1
            stack_between = any(
                prev.box.center[0] < sb.center[0] < item.box.center[0] for sb in stack_boxes
            )
            if gap > max_gap or stack_between:
                groups.append(_run(current))
                current = [item]
            else:
                current.append(item)
        groups.append(_run(current))

    groups.sort(key=lambda g: g.box.center[0])
    return groups


def _run(members: list[PlacedItem]) -> Group:
    return Group(
        kind=GroupKind.RUN,
        item_ids=[m.id for m in members],
        box=_union([m.box for m in members]),
    )


def reading_order(groups: Sequence[Group]) -> list[str]:
    """Flatten groups into one sequence: groups left to right, items in group order."""
    ordered = sorted(groups, key=lambda g: g.box.center[0])
    return [item_id for g in ordered for item_id in g.item_ids]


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


def _group_phrase(group: Group, groups: Sequence[Group], compartment: Compartment) -> str:
    """'the stack on the left', or 'the 2nd row from the left' when the zone is ambiguous."""
    noun = "stack" if group.kind == GroupKind.STACK else "row"
    comp_box = compartment.bounds
    zone = _horizontal_zone(group, comp_box)
    same_kind = sorted((g for g in groups if g.kind == group.kind), key=lambda g: g.box.center[0])
    clash = any(g is not group and _horizontal_zone(g, comp_box) == zone for g in same_kind)
    if clash:
        k = next(i for i, g in enumerate(same_kind) if g is group) + 1
        return f"the {ordinal(k)} {noun} from the left"
    return f"the {noun} {zone}"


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
    elif idx < count - 1 - idx:
        pos = f"{ordinal(idx + 1)} from the left"
    else:
        pos = f"{ordinal(count - idx)} from the right"
    if several_groups:
        return f"{pos} of {_group_phrase(group, groups, compartment)} in {label}"
    return f"{pos} in {label}"
