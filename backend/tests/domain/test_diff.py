from shelf.domain.diff import (
    AssignmentKind,
    KnownCopy,
    Observation,
    assign_copies,
    diff_scan,
    lcs,
)
from shelf.domain.types import Box


def placed(copy_id: str, comp: str, order: int, *keys: str) -> KnownCopy:
    return KnownCopy(
        copy_id=copy_id,
        identity_keys=list(keys) or [f"work:{copy_id}"],
        compartment_id=comp,
        order=order,
    )


def seen(obs_id: str, comp: str, order: int, *keys: str) -> Observation:
    return Observation(
        observation_id=obs_id, compartment_id=comp, order=order, identity_keys=list(keys)
    )


def shelf(comp: str, *copy_ids: str) -> list[KnownCopy]:
    return [placed(c, comp, i) for i, c in enumerate(copy_ids)]


def scan(comp: str, *copy_ids: str, prefix: str = "o") -> list[Observation]:
    return [seen(f"{prefix}{comp}{i}", comp, i, f"work:{c}") for i, c in enumerate(copy_ids)]


def test_lcs():
    assert lcs(list("abcde"), list("acde")) == list("acde")
    assert lcs(list("abc"), list("cab")) in (list("ab"), list("c"))
    assert lcs([], list("abc")) == []


def test_nothing_changed():
    library = shelf("A-1", "a", "b", "c")
    report = diff_scan(library, scan("A-1", "a", "b", "c"), scope=["A-1"])
    comp = report.compartments["A-1"]
    assert comp.unchanged == ["a", "b", "c"]
    assert not report.has_changes
    assert report.summary() == ["A-1: 3 unchanged"]


def test_removing_one_book_does_not_make_the_rest_look_moved():
    library = shelf("A-1", "a", "b", "c", "d", "e")
    report = diff_scan(library, scan("A-1", "a", "c", "d", "e"), scope=["A-1"])
    comp = report.compartments["A-1"]
    assert comp.unchanged == ["a", "c", "d", "e"]
    assert comp.moved_within == []
    assert comp.not_seen == ["b"]


def test_book_moved_within_compartment():
    library = shelf("A-1", "a", "b", "c", "d")
    report = diff_scan(library, scan("A-1", "b", "c", "a", "d"), scope=["A-1"])
    comp = report.compartments["A-1"]
    assert sorted(comp.unchanged) == ["b", "c", "d"]
    assert comp.moved_within == ["a"]


def test_book_moved_between_scanned_compartments():
    library = shelf("A-1", "a", "b", "c") + shelf("A-2", "x", "y")
    observations = scan("A-1", "a", "c") + scan("A-2", "x", "b", "y")
    report = diff_scan(library, observations, scope=["A-1", "A-2"])
    a1, a2 = report.compartments["A-1"], report.compartments["A-2"]
    assert a1.not_seen == []
    assert [(m.copy_id, m.to_compartment_id) for m in a1.moved_out] == [("b", "A-2")]
    assert [(m.copy_id, m.from_compartment_id) for m in a2.moved_in] == [("b", "A-1")]
    labels = {"A-1": "A-1-1", "A-2": "A-1-2"}
    assert report.summary(labels) == [
        "A-1-1: 1 moved to A-1-2, 2 unchanged",
        "A-1-2: 1 moved in from A-1-1, 2 unchanged",
    ]


def test_book_moved_in_from_a_compartment_outside_the_scan():
    library = shelf("A-1", "a", "b") + shelf("B-3", "z")
    report = diff_scan(library, scan("A-1", "a", "z", "b"), scope=["A-1"])
    comp = report.compartments["A-1"]
    assert [(m.copy_id, m.from_compartment_id) for m in comp.moved_in] == [("z", "B-3")]
    assert "B-3" not in report.compartments  # not scanned, so not reported on


def test_new_book_and_unidentified_item():
    library = shelf("A-1", "a", "b")
    observations = [
        seen("o1", "A-1", 0, "work:a"),
        seen("o2", "A-1", 1, "isbn:9780000000001"),
        seen("o3", "A-1", 2),  # nothing readable
        seen("o4", "A-1", 3, "work:b"),
    ]
    report = diff_scan(library, observations, scope=["A-1"])
    comp = report.compartments["A-1"]
    assert comp.unchanged == ["a", "b"]
    assert [n.observation_id for n in comp.new_items] == ["o2"]
    assert comp.new_items[0].another_copy is False
    assert comp.unidentified == ["o3"]
    assert report.summary() == ["A-1: 1 new, 1 need identifying, 2 unchanged"]


def test_known_copy_without_position_is_found():
    library = [*shelf("A-1", "a"), KnownCopy(copy_id="lent", identity_keys=["work:lent"])]
    report = diff_scan(library, scan("A-1", "a", "lent"), scope=["A-1"])
    assert report.compartments["A-1"].found == ["lent"]


def test_duplicate_copies_keep_their_own_positions():
    # Two copies of Uncle Tom's Cabin (same work, different editions) on different shelves.
    library = [
        placed("rd", "A-2", 4, "edition:readers-digest", "work:uncle-tom"),
        placed("coronet", "A-5", 9, "edition:coronet", "work:uncle-tom"),
    ]
    # Rescan sees work-level identifications only.
    observations = [
        seen("o-a5", "A-5", 9, "work:uncle-tom"),
        seen("o-a2", "A-2", 4, "work:uncle-tom"),
    ]
    assignments = {a.observation_id: a.copy_id for a in assign_copies(library, observations)}
    assert assignments == {"o-a2": "rd", "o-a5": "coronet"}
    report = diff_scan(library, observations, scope=["A-2", "A-5"])
    assert not report.has_changes


def test_edition_match_beats_work_match():
    library = [
        placed("pb", "A-1", 0, "edition:paperback", "work:promise"),
        placed("hb", "A-3", 0, "edition:hardback", "work:promise"),
    ]
    # Seen in A-1 but clearly identified as the hardback: it moved.
    obs = [seen("o1", "A-1", 0, "edition:hardback", "work:promise")]
    (a,) = assign_copies(library, obs)
    assert a.copy_id == "hb"


def test_extra_copy_of_owned_book_is_flagged_as_another_copy():
    library = shelf("A-1", "potok")
    observations = [seen("o1", "A-1", 0, "work:potok"), seen("o2", "A-1", 1, "work:potok")]
    report = diff_scan(library, observations, scope=["A-1"])
    comp = report.compartments["A-1"]
    assert comp.unchanged == ["potok"]
    assert len(comp.new_items) == 1 and comp.new_items[0].another_copy is True


def test_direct_copy_match_wins():
    library = [
        placed("v1", "B-1", 0, "work:langenhoven-set"),
        placed("v2", "B-1", 1, "work:langenhoven-set"),
    ]
    observations = [
        Observation(observation_id="x", compartment_id="B-1", order=0, copy_id="v2"),
        Observation(observation_id="y", compartment_id="B-1", order=1, copy_id="v1"),
    ]
    assignments = assign_copies(library, observations)
    assert [(a.observation_id, a.copy_id, a.kind) for a in assignments] == [
        ("x", "v2", AssignmentKind.EXISTING),
        ("y", "v1", AssignmentKind.EXISTING),
    ]
    comp = diff_scan(library, observations, scope=["B-1"]).compartments["B-1"]
    assert comp.moved_within  # the two volumes swapped places


def test_empty_scan_of_a_compartment_reports_everything_not_seen():
    library = shelf("A-1", "a", "b")
    report = diff_scan(library, [], scope=["A-1"])
    assert report.compartments["A-1"].not_seen == ["a", "b"]


def _at(x0: float) -> Box:
    return Box(x0=x0, y0=0, x1=x0 + 30, y1=200)


def test_a_nudge_is_not_a_move_but_a_real_swap_is():
    library = [
        KnownCopy(copy_id="a", identity_keys=["work:a"], compartment_id="X", order=0, box=_at(0)),
        KnownCopy(copy_id="b", identity_keys=["work:b"], compartment_id="X", order=1, box=_at(30)),
        KnownCopy(copy_id="c", identity_keys=["work:c"], compartment_id="X", order=2, box=_at(400)),
    ]

    def seen(order: list[tuple[str, float]]):
        return [
            Observation(
                observation_id=k,
                compartment_id="X",
                order=n,
                identity_keys=[f"work:{k}"],
                box=_at(x),
            )
            for n, (k, x) in enumerate(order)
        ]

    nudged = diff_scan(library, seen([("b", 5), ("a", 36), ("c", 400)]), ["X"]).compartments["X"]
    assert nudged.moved_within == [] and sorted(nudged.unchanged) == ["a", "b", "c"]
    moved = diff_scan(library, seen([("c", 0), ("a", 30), ("b", 60)]), ["X"]).compartments["X"]
    assert moved.moved_within == ["c"]


def test_books_outside_the_photo_are_not_reported_missing():
    library = [
        KnownCopy(copy_id="a", identity_keys=["work:a"], compartment_id="X", order=0, box=_at(0)),
        KnownCopy(copy_id="b", identity_keys=["work:b"], compartment_id="X", order=1, box=_at(700)),
    ]
    report = diff_scan(library, [], ["X"], covered=lambda c: c.box is not None and c.box.x1 < 400)
    assert report.compartments["X"].not_seen == ["a"]


def test_a_first_look_at_a_shelf_finds_second_copies_not_moves():
    library = [KnownCopy(copy_id="c1", identity_keys=["work:w1"], compartment_id="A", order=0)]
    seen = [
        Observation(observation_id="o1", compartment_id="B", order=0, identity_keys=["work:w1"])
    ]
    report = diff_scan(library, seen, {"B"}, first_look={"B"})
    assert [n.another_copy for n in report.compartments["B"].new_items] == [True]
    # Scanned before: then it did move.
    report = diff_scan(library, seen, {"B"})
    assert [m.copy_id for m in report.compartments["B"].moved_in] == ["c1"]
    # A was looked at as well, and the book is gone from there.
    report = diff_scan(library, seen, {"A", "B"}, first_look={"B"})
    assert [m.copy_id for m in report.compartments["B"].moved_in] == ["c1"]
