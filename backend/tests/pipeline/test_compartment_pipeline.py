"""End-to-end (model-free) path: readings from two overlapping photos -> positions -> diff."""

from shelf.ai.schemas import CompartmentReading, NormBox, ShelfItem
from shelf.domain.diff import KnownCopy, diff_scan
from shelf.domain.geometry import rect_compartment
from shelf.domain.types import Box, ItemKind, Orientation
from shelf.pipeline.compartment import (
    assign_compartments,
    describe,
    merge_overlapping,
    observations,
    ordered_ids,
    place_reading,
)

# Overview frame: two side-by-side compartments, each 1000 x 500.
LEFT = rect_compartment("L", "A-2-3", Box(x0=0, y0=0, x1=1000, y1=500))
RIGHT = rect_compartment("R", "A-2-4", Box(x0=1000, y0=0, x1=2000, y1=500))


def it(index, title, box, orientation=Orientation.UPRIGHT, kind=ItemKind.BOOK, conf=0.9, group=0):
    return ShelfItem(
        index=index, group=group, item_kind=kind, orientation=orientation,
        visible_text=title or "", title=title, confidence=conf,
        box=NormBox(x0=box[0], y0=box[1], x1=box[2], y1=box[3]),
    )


def scale_and_shift(sx, sy, tx, ty):
    return [[sx, 0, tx], [0, sy, ty], [0, 0, 1]]


def test_two_overlapping_photos_become_one_ordered_compartment_each():
    # Photo 1 covers x 0..1200 of the frame (image 2400x1000 px, scale 0.5).
    photo1 = CompartmentReading(items=[
        it(0, "The Lovely Bones", (40, 300, 300, 360), Orientation.FLAT),
        it(1, "Q & A", (40, 360, 300, 420), Orientation.FLAT),
        it(2, "Grolier Classics", (500, 100, 560, 480)),
        it(3, None, (600, 300, 700, 480), kind=ItemKind.NON_BOOK),  # plant pot
        it(4, "Canterbury Tales", (900, 100, 980, 480), conf=0.6),  # in the right compartment
    ])
    # Photo 2 covers x 800..2000: sees Canterbury Tales again, plus two more books.
    photo2 = CompartmentReading(items=[
        it(0, "The Complete Canterbury Tales", (200, 100, 266, 480), conf=0.95),
        it(1, "Dune", (400, 100, 440, 480)),
        it(2, "The Republic", (445, 100, 480, 480)),
    ])
    items = place_reading(photo1, capture_id="c1", image_width=2400, image_height=1000,
                          homography=scale_and_shift(0.5, 0.5, 0, 0))
    items += place_reading(photo2, capture_id="c2", image_width=2400, image_height=1000,
                           homography=scale_and_shift(0.5, 0.5, 800, 0))

    merged = merge_overlapping(items)
    titles = [m.reading.title for m in merged]
    assert titles.count("The Complete Canterbury Tales") == 1 and "Canterbury Tales" not in titles
    canterbury = next(m for m in merged if m.reading.title == "The Complete Canterbury Tales")
    assert canterbury.merged_from == ["c1:4"]

    by_comp = assign_compartments(merged, [LEFT, RIGHT])
    left_titles = [by_comp["L"][i].reading.title for i in range(len(by_comp["L"]))]
    assert set(left_titles) == {"The Lovely Bones", "Q & A", "Grolier Classics", None}

    order = [next(i for i in merged if i.id == x).reading.title for x in ordered_ids(by_comp["R"])]
    assert order == ["The Complete Canterbury Tales", "Dune", "The Republic"]

    positions = describe(by_comp["L"], LEFT)
    assert positions["c1:0"] == "on top of the stack on the left in A-2-3"

    keys = {"The Lovely Bones": "work:lb", "Q & A": "work:qa", "Grolier Classics": "work:gr",
            "The Complete Canterbury Tales": "work:ct", "Dune": "work:du"}
    obs = observations(by_comp, lambda i: [keys[i.reading.title]] if i.reading.title in keys else [])
    assert all(o.observation_id != "c1:3" for o in obs)  # the pot is a prop, not a book

    library = [
        KnownCopy(copy_id="lb", identity_keys=["work:lb"], compartment_id="L", order=0),
        KnownCopy(copy_id="qa", identity_keys=["work:qa"], compartment_id="L", order=1),
        KnownCopy(copy_id="gr", identity_keys=["work:gr"], compartment_id="L", order=2),
        KnownCopy(copy_id="ct", identity_keys=["work:ct"], compartment_id="R", order=0),
        KnownCopy(copy_id="du", identity_keys=["work:du"], compartment_id="L", order=3),
        KnownCopy(copy_id="gone", identity_keys=["work:gone"], compartment_id="R", order=1),
    ]
    report = diff_scan(library, obs, scope=["L", "R"])
    assert report.summary({"L": "A-2-3", "R": "A-2-4"}) == [
        "A-2-3: 1 moved to A-2-4, 3 unchanged",
        "A-2-4: 1 moved in from A-2-3, 1 not seen, 1 need identifying, 1 unchanged",
    ]
