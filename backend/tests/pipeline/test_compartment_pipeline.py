"""Model-free path: sightings from two overlapping photos -> positions -> diff."""

from shelf.domain.diff import KnownCopy, diff_scan
from shelf.domain.geometry import rect_compartment
from shelf.domain.types import Box, ItemKind, Orientation
from shelf.pipeline.compartment import (
    Seen,
    describe,
    merge_overlapping,
    observations,
    ordered_ids,
    sort_into_compartments,
)

# Two side-by-side compartments, 1000 x 500 mm each.
LEFT = rect_compartment("L", "A-2-3", Box(x0=0, y0=0, x1=1000, y1=500))
RIGHT = rect_compartment("R", "A-2-4", Box(x0=1000, y0=0, x1=2000, y1=500))


def seen(id, title, box, orientation=Orientation.UPRIGHT, kind=ItemKind.BOOK, conf=0.9, **more):
    x0, y0, x1, y1 = box
    keys = [f"work:{title}"] if title else []
    return Seen(
        id=id,
        capture_id=id.split(":")[0],
        title=title,
        kind=kind,
        orientation=orientation,
        confidence=conf,
        box=Box(x0=x0, y0=y0, x1=x1, y1=y1),
        identity_keys=more.pop("keys", keys),
        **more,
    )


def test_two_overlapping_photos_become_one_ordered_compartment_each():
    flat = Orientation.FLAT
    photo1 = [
        seen("c1:0", "The Lovely Bones", (40, 150, 340, 180), flat),
        seen("c1:1", "Q & A", (40, 181, 340, 210), flat),
        seen("c1:2", "Grolier Classics", (600, 100, 650, 480)),
        seen("c1:3", None, (700, 300, 800, 480), kind=ItemKind.NON_BOOK),  # plant pot
        seen("c1:4", "Canterbury Tales", (1080, 100, 1160, 480), conf=0.95, at_edge=True),
    ]
    photo2 = [
        seen("c2:0", "The Complete Canterbury Tales", (1088, 100, 1172, 480), conf=0.8),
        seen("c2:1", "Dune", (1280, 100, 1320, 480)),
        seen("c2:2", None, (1325, 100, 1360, 480)),
    ]
    merged = merge_overlapping(photo1 + photo2)
    titles = [m.title for m in merged]
    # The whole spine wins over the one cut off at the photo's edge, although it was less sure.
    assert "The Complete Canterbury Tales" in titles and "Canterbury Tales" not in titles
    assert next(m for m in merged if m.id == "c2:0").merged_from == ["c1:4"]

    shelves = sort_into_compartments(merged, [LEFT, RIGHT])
    assert {i.title for i in shelves["L"]} == {
        "The Lovely Bones",
        "Q & A",
        "Grolier Classics",
        None,
    }
    assert ordered_ids(shelves["R"]) == ["c2:0", "c2:1", "c2:2"]
    assert describe(shelves["L"], LEFT)["c1:0"] == "on top of the stack on the left in A-2-3"

    obs = observations(shelves)
    assert all(o.observation_id != "c1:3" for o in obs)  # the pot is a prop, not a book

    def known(copy_id, title, comp, order):
        return KnownCopy(
            copy_id=copy_id, identity_keys=[f"work:{title}"], compartment_id=comp, order=order
        )

    library = [
        known("lb", "The Lovely Bones", "L", 0),
        known("qa", "Q & A", "L", 1),
        known("gr", "Grolier Classics", "L", 2),
        known("ct", "The Complete Canterbury Tales", "R", 0),
        known("du", "Dune", "L", 3),
        known("gone", "Gone", "R", 1),
    ]
    report = diff_scan(library, obs, scope=["L", "R"])
    assert report.summary({"L": "A-2-3", "R": "A-2-4"}) == [
        "A-2-3: 1 moved to A-2-4, 3 unchanged",
        "A-2-4: 1 moved in from A-2-3, 1 not seen, 1 need identifying, 1 unchanged",
    ]


def test_two_copies_side_by_side_stay_two_when_photos_overlap():
    photo1 = [
        seen("c1:0", "Fiela se Kind", (100, 0, 120, 200)),
        seen("c1:1", "Fiela se Kind", (121, 0, 141, 200)),
    ]
    photo2 = [
        seen("c2:0", "Fiela se Kind", (108, 0, 128, 200)),
        seen("c2:1", "Fiela se Kind", (129, 0, 149, 200)),
    ]
    merged = merge_overlapping(photo1 + photo2)
    assert len(merged) == 2
    assert [m.merged_from for m in merged] == [["c2:0"], ["c2:1"]]


def test_without_positions_the_readers_order_and_the_photos_compartment_count():
    items = [
        Seen(id="p:1", capture_id="p", title="B", compartment_id="N", index=1),
        Seen(id="p:0", capture_id="p", title="A", compartment_id="N", index=0),
    ]
    shelves = sort_into_compartments(items, [])
    assert ordered_ids(shelves["N"]) == ["p:0", "p:1"]
