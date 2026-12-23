from math import cos, radians, sin

from shelf.domain.geometry import (
    Compartment,
    GroupKind,
    PlacedItem,
    assign_compartment,
    describe_position,
    group_items,
    ordinal,
    reading_order,
    rect_compartment,
    size_of,
)
from shelf.domain.types import Box, Orientation


def upright(id: str, x0: float, width: float = 30, height: float = 200) -> PlacedItem:
    return PlacedItem(id=id, box=Box(x0=x0, y0=300 - height, x1=x0 + width, y1=300))


def flat(
    id: str, y0: float, x0: float = 10, width: float = 200, thickness: float = 30
) -> PlacedItem:
    return PlacedItem(
        id=id,
        box=Box(x0=x0, y0=y0, x1=x0 + width, y1=y0 + thickness),
        orientation=Orientation.FLAT,
    )


COMP = rect_compartment("c1", "A-2-3", Box(x0=0, y0=0, x1=800, y1=300))


def test_ordinal():
    assert [ordinal(n) for n in (1, 2, 3, 4, 11, 12, 13, 21, 22, 23, 101)] == [
        "1st",
        "2nd",
        "3rd",
        "4th",
        "11th",
        "12th",
        "13th",
        "21st",
        "22nd",
        "23rd",
        "101st",
    ]


def test_assign_compartment_by_centre_and_by_overlap():
    left = rect_compartment("l", "A-1-1a", Box(x0=0, y0=0, x1=400, y1=300))
    right = rect_compartment("r", "A-1-1b", Box(x0=400, y0=0, x1=800, y1=300))
    assert assign_compartment(Box(x0=10, y0=10, x1=50, y1=200), [left, right]).id == "l"
    assert assign_compartment(Box(x0=390, y0=10, x1=480, y1=200), [left, right]).id == "r"
    assert assign_compartment(Box(x0=900, y0=0, x1=950, y1=10), [left, right]) is None


def test_triangular_compartment_under_a_roof_slope():
    # Bookcase B: compartments under the slope are triangles.
    tri = Compartment(id="t", label="B-2-1", polygon=[(0, 300), (300, 300), (300, 0)])
    rect = rect_compartment("r", "B-2-2", Box(x0=0, y0=300, x1=300, y1=600))
    # Item near the tall side is inside the triangle.
    assert assign_compartment(Box(x0=250, y0=150, x1=280, y1=290), [tri, rect]).id == "t"
    # Item whose centre falls outside the triangle but overlaps it a little.
    assert assign_compartment(Box(x0=0, y0=100, x1=60, y1=310), [tri, rect]).id == "t"


def test_stack_and_run_grouping_like_the_lovely_bones_compartment():
    # A flat stack on the left, then upright books on the right.
    items = [
        flat("lovely-bones", 20),
        flat("q-and-a", 50),
        flat("book-thief", 80),
        upright("grolier", 400, width=60),
        upright("dictionary", 465, width=40),
        upright("zola", 510, width=55),
    ]
    groups = group_items(items)
    assert [g.kind for g in groups] == [GroupKind.STACK, GroupKind.RUN]
    assert groups[0].item_ids == ["lovely-bones", "q-and-a", "book-thief"]
    assert groups[1].item_ids == ["grolier", "dictionary", "zola"]
    assert reading_order(groups) == [
        "lovely-bones",
        "q-and-a",
        "book-thief",
        "grolier",
        "dictionary",
        "zola",
    ]


def test_runs_split_by_a_stack_between_them():
    items = [
        upright("a", 10),
        upright("b", 42),
        flat("s1", 200, x0=100, width=180),
        flat("s2", 230, x0=100, width=180),
        upright("c", 300),
        upright("d", 332),
    ]
    groups = group_items(items)
    assert [(g.kind, g.item_ids) for g in groups] == [
        (GroupKind.RUN, ["a", "b"]),
        (GroupKind.STACK, ["s1", "s2"]),
        (GroupKind.RUN, ["c", "d"]),
    ]


def test_runs_split_by_a_large_gap():
    items = [upright("a", 10), upright("b", 42), upright("c", 500), upright("d", 532)]
    groups = group_items(items)
    assert [g.item_ids for g in groups] == [["a", "b"], ["c", "d"]]


def test_two_side_by_side_stacks_are_separate():
    items = [
        flat("l1", 10, x0=0),
        flat("l2", 40, x0=5),
        flat("r1", 10, x0=400),
        flat("r2", 40, x0=405),
    ]
    groups = group_items(items)
    assert [g.item_ids for g in groups] == [["l1", "l2"], ["r1", "r2"]]


def test_describe_positions_in_a_mixed_compartment():
    items = [
        flat("top", 20),
        flat("middle", 50),
        flat("bottom", 80),
        upright("r1", 600),
        upright("r2", 632),
        upright("r3", 664),
        upright("r4", 696),
    ]
    groups = group_items(items)
    d = lambda i: describe_position(i, groups, COMP)  # noqa: E731
    assert d("top") == "on top of the stack on the left in A-2-3"
    assert d("middle") == "2nd from the top of the stack on the left in A-2-3"
    assert d("bottom") == "at the bottom of the stack on the left in A-2-3"
    assert d("r1") == "far left of the row on the right in A-2-3"
    assert d("r2") == "2nd from the left of the row on the right in A-2-3"
    assert d("r3") == "2nd from the right of the row on the right in A-2-3"
    assert d("r4") == "far right of the row on the right in A-2-3"


def test_describe_positions_in_a_single_row():
    items = [upright(f"b{i}", 10 + i * 32) for i in range(10)]
    groups = group_items(items)
    assert describe_position("b0", groups, COMP) == "far left in A-2-3"
    assert describe_position("b2", groups, COMP) == "3rd from the left in A-2-3"
    assert describe_position("b7", groups, COMP) == "3rd from the right in A-2-3"
    assert describe_position("b9", groups, COMP) == "far right in A-2-3"


def test_describe_single_items():
    groups = group_items([upright("solo", 100)])
    assert describe_position("solo", groups, COMP) == "standing on its own in A-2-3"
    groups = group_items([flat("f", 10, x0=0), upright("u", 700)])
    assert describe_position("f", groups, COMP) == "lying flat on its own on the left in A-2-3"


def test_ambiguous_zones_use_ordinals():
    items = [
        flat("a1", 10, x0=0, width=100),
        flat("a2", 40, x0=0, width=100),
        flat("b1", 10, x0=120, width=100),
        flat("b2", 40, x0=120, width=100),
    ]
    groups = group_items(items)
    assert describe_position("b1", groups, COMP) == "on top of the 2nd stack in A-2-3"


def test_books_on_top_of_a_row_form_an_upper_level():
    comp = rect_compartment("c", "A-2-3", Box(x0=0, y0=0, x1=800, y1=700))
    items = [
        PlacedItem(id="r1", box=Box(x0=0, y0=400, x1=40, y1=700)),
        PlacedItem(id="r2", box=Box(x0=42, y0=400, x1=80, y1=700)),
        PlacedItem(id="r3", box=Box(x0=82, y0=400, x1=120, y1=700)),
        PlacedItem(id="s1", box=Box(x0=0, y0=340, x1=200, y1=368), orientation=Orientation.FLAT),
        PlacedItem(id="s2", box=Box(x0=0, y0=370, x1=200, y1=398), orientation=Orientation.FLAT),
        PlacedItem(id="u1", box=Box(x0=500, y0=20, x1=540, y1=320)),
        PlacedItem(id="u2", box=Box(x0=541, y0=20, x1=580, y1=320)),
        PlacedItem(id="l1", box=Box(x0=500, y0=400, x1=540, y1=700)),
        PlacedItem(id="l2", box=Box(x0=541, y0=400, x1=580, y1=700)),
    ]
    groups = group_items(items)
    assert [g.item_ids for g in groups] == [
        ["s1", "s2"],
        ["u1", "u2"],
        ["r1", "r2", "r3"],
        ["l1", "l2"],
    ]
    assert describe_position("s1", groups, comp) == "on top of the upper stack on the left in A-2-3"
    assert describe_position("r2", groups, comp) == (
        "2nd from the left of the lower row on the left in A-2-3"
    )
    assert describe_position("u1", groups, comp) == (
        "far left of the upper row on the right in A-2-3"
    )


def test_two_piles_above_each_other_are_not_one_stack():
    flat = Orientation.FLAT
    items = [
        PlacedItem(id="a", box=Box(x0=0, y0=0, x1=200, y1=30), orientation=flat),
        PlacedItem(id="b", box=Box(x0=0, y0=31, x1=200, y1=60), orientation=flat),
        PlacedItem(id="c", box=Box(x0=0, y0=400, x1=200, y1=430), orientation=flat),
    ]
    assert [g.item_ids for g in group_items(items)] == [["a", "b"], ["c"]]


def test_the_size_of_a_book_is_the_same_whichever_way_it_stands():
    assert size_of(Box(x0=100, y0=50, x1=130, y1=260)) == [30, 210]
    assert size_of(Box(x0=100, y0=230, x1=310, y1=260), flat=True) == [30, 210]
    c, s = cos(radians(15)), sin(radians(15))
    leaning = Box(x0=0, y0=0, x1=30 * c + 210 * s, y1=210 * c + 30 * s)
    assert size_of(leaning, -15) == [30, 210]


def fallen(id: str, foot: float, lean: float, thick: float = 25, tall: float = 200) -> PlacedItem:
    """A book toppled to the left, its foot still on the board; seen as lying, right end lower."""
    c, s = cos(radians(lean)), sin(radians(lean))
    w, h = tall * c + thick * s, tall * s + thick * c
    x1 = foot + thick * s / 2
    box = Box(x0=x1 - w, y0=300 - h, x1=x1, y1=300)
    return PlacedItem(id=id, box=box, orientation=Orientation.FLAT, lean_deg=lean)


def test_books_that_fell_over_like_dominoes_are_still_a_row():
    row = [upright("a", 100), *(fallen(f"f{n}", 330 + n * 40, 40 - n) for n in range(3))]
    [group] = group_items([row[2], row[0], row[3], row[1]])
    assert group.kind == GroupKind.RUN
    assert group.item_ids == ["a", "f0", "f1", "f2"]
    assert describe_position("f0", [group], COMP) == "2nd from the left in A-2-3"


def test_a_pile_with_an_askew_book_on_top_is_a_stack():
    askew = PlacedItem(
        id="top", box=Box(x0=10, y0=120, x1=205, y1=215), orientation=Orientation.FLAT, lean_deg=15
    )
    groups = group_items([askew, flat("b", 216), flat("c", 247)])
    assert [(g.kind, g.item_ids) for g in groups] == [(GroupKind.STACK, ["top", "b", "c"])]


def test_leaning_books_are_ordered_by_their_feet():
    # The first leans far over the second, so its middle is further to the right.
    c, s = cos(radians(35)), sin(radians(35))
    lean = PlacedItem(id="lean", box=Box(x0=0, y0=80, x1=20 * c + 240 * s, y1=300), lean_deg=35)
    assert group_items([upright("small", 40, 20, 60), lean])[0].item_ids[0] == "lean"
