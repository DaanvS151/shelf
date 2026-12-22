"""Books get the spine and cover they were printed with, and keep them for as long as they are
that book."""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any

import cv2
import numpy as np
import pytest

from shelf.services.artwork import load_artwork
from shelf.storage import Storage
from tests.services.test_ops import KINDRED, Home

pytestmark = pytest.mark.db


@pytest.fixture
def home(sessions):
    return Home(sessions)


def make(folder: Path, copy: str, *, spine: bool = True, front: bool = True, **meta: Any) -> None:
    place = folder / copy
    place.mkdir(parents=True, exist_ok=True)
    (place / "meta.json").write_text(json.dumps({"checked": True, "match": "exact", **meta}))
    for name, wanted, size in (
        ("spine.png", spine, (2400, 300, 3)),
        ("front.jpg", front, (900, 600, 3)),
    ):
        if wanted:
            cv2.imwrite(str(place / name), np.full(size, (40, 90, 160), np.uint8))


def load(home: Home, folder: Path) -> dict[str, int]:
    with home.sessions.begin() as db:
        return load_artwork(db, Storage(folder.parent / "pictures"), folder)


def test_a_book_looks_as_it_was_printed(home, tmp_path):
    before, book = home.see(), home.id("Beloved")
    made = tmp_path / "made"
    make(made, book, share=[0.1, 1], flipped=True, finish="cloth", note="not for the app")
    assert load(home, made) == {"spines": 1, "fronts": 1, "skipped": 0}

    after, copy = home.see(), home.copy("Beloved")
    assert after["revision"] > before["revision"]
    assert copy["art"] == {
        "spine": copy["art"]["spine"],
        "share": [0.1, 1],
        "flipped": True,
        "finish": "cloth",
        "colour": copy["art"]["colour"],
    }
    printed = [int(copy["art"]["colour"][n : n + 2], 16) for n in (1, 3, 5)]
    assert np.abs(np.subtract(printed, (160, 90, 40))).max() <= 3  # not the light of the room
    assert copy["match"] == "exact"
    work = next(w for w in after["works"] if w["id"] == copy["work"])
    assert work["cover"] == copy["front"]
    spine = cv2.imread(str(tmp_path / "pictures" / copy["art"]["spine"]))
    assert spine.shape[:2] == (1500, 188)
    # Once more changes nothing, and no phone has to fetch the library again.
    load(home, made)
    assert home.see()["revision"] == after["revision"]


def test_only_what_somebody_checked_is_used(home, tmp_path):
    made = tmp_path / "made"
    make(made, home.id("Beloved"), checked=False)
    make(made, home.id("Stoner"), share=[0.8, 0.2])
    make(made, "00000000-0000-0000-0000-000000000000")
    make(made, "notes")
    make(made, home.id("The Trial"), spine=False)
    assert load(home, made) == {"spines": 0, "fronts": 1, "skipped": 4}
    assert not any("art" in c for c in home.see()["copies"])
    assert home.copy("The Trial")["front"].startswith("art/")


def test_a_book_that_turns_out_to_be_another_loses_its_looks(home, tmp_path):
    book = home.id("Beloved")
    make(tmp_path / "made", book)
    load(home, tmp_path / "made")
    home.op("correct", copy=book, book={**KINDRED})
    assert not {"art", "front", "match"} & set(home.copy("Kindred"))
