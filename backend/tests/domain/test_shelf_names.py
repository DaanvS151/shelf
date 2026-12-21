"""Shelf names, checked against the real bookcases."""

import json
from pathlib import Path

import pytest

from shelf.domain.geometry import Compartment as Shape
from shelf.domain.shelf_names import shelf_names
from shelf.services.house import grid

HOUSE = Path(__file__).parents[3] / "datasets/house/house.json"


def _names(label: str) -> dict[str, str]:
    unit = next(u for u in json.loads(HOUSE.read_text())["units"] if u["label"] == label)
    return shelf_names(
        [
            Shape(id=c["label"], label=c["label"], polygon=[tuple(p) for p in c["polygon"]])
            for c in unit["compartments"]
        ]
    )


@pytest.mark.parametrize(
    ("label", "name"),
    [
        ("A-1-1a", "left section, top shelf, left half"),
        ("A-1-2", "left section, second shelf from the top"),
        ("A-1-7", "left section, bottom shelf"),
        ("A-2-3", "middle section, third shelf from the top"),
        # The middle section has one very tall shelf, so what follows counts one less.
        ("A-2-5b", "middle section, fourth shelf from the top, right half"),
        ("A-3-5a", "right section, fifth shelf from the top, left half"),
        ("B-1-1", "left section, top shelf"),
        ("B-2-3", "right section, third shelf from the top"),
    ],
)
def test_the_real_bookcases(label, name):
    assert _names(label[0])[label] == name


def _grid(rows: list[int]) -> list[str]:
    parts = grid("C", rows, 1200, 1600)
    shapes = [
        Shape(id=c.label, label=c.label, polygon=[tuple(p) for p in c.polygon]) for c in parts
    ]
    names = shelf_names(shapes)
    return [names[s.id] for s in shapes]


def test_new_furniture():
    assert _grid([1, 1, 1]) == ["top shelf", "second shelf from the top", "bottom shelf"]
    assert _grid([1]) == [""]  # a box: the name of the box says it all
    assert _grid([1, 3]) == [
        "top shelf",
        "bottom shelf, left part",
        "bottom shelf, middle part",
        "bottom shelf, right part",
    ]
    cubes = _grid([5, 5])
    assert cubes[:5] == [
        "far left section, top shelf",
        "second section from the left, top shelf",
        "third section from the left, top shelf",
        "second section from the right, top shelf",
        "far right section, top shelf",
    ]
