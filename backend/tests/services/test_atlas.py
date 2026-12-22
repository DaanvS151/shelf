"""The picture with all spines of a bookcase."""

import cv2
import numpy as np
import pytest

from shelf.services.atlas import FAR, SHARP, atlas_for, pack
from shelf.storage import FileKind, Storage


def test_nothing_overlaps_and_everything_fits():
    rng = np.random.default_rng(1)
    sizes = [(int(w), int(h)) for w, h in rng.integers(4, 400, (300, 2))]
    places, height = pack(sizes, 1024, 2)
    taken = np.zeros((height, 1024), np.uint8)
    for (w, h), (x, y) in zip(sizes, places, strict=True):
        assert x >= 2 and x + w + 2 <= 1024 and y >= 2
        taken[y - 2 : y + h + 2, x - 2 : x + w + 2] += 1
    assert taken.max() == 1
    assert taken.mean() > 0.6  # no great waste


def test_too_wide_is_an_error():
    with pytest.raises(ValueError):
        pack([(2000, 10)], 1024, 2)


@pytest.fixture
def storage(tmp_path):
    return Storage(tmp_path)


def item(storage, n, box, colour, **more):
    w, h = round((box[2] - box[0]) * 3), round((box[3] - box[1]) * 3)
    key = storage.put_image(FileKind.SPINE, np.full((h, w, 3), colour, np.uint8), 95)
    return {"id": f"i{n}", "image": key, "box": box, **more}


def test_each_spine_is_where_the_index_says(storage):
    items = [
        item(storage, 1, [0, 0, 30, 200], (0, 0, 200)),
        item(storage, 2, [40, 0, 240, 35], (0, 200, 0), flat=True),
        item(storage, 3, [250, 0, 280, 200], (200, 0, 0), far=True),
        {"id": "i4", "box": [0, 0, 1, 1]},  # never photographed
    ]
    atlas = atlas_for(storage, items)
    sheet = cv2.imread(str(storage.path(atlas["image"])))
    assert sheet.shape[:2] == (atlas["height"], atlas["width"])
    assert set(atlas["at"]) == {"i1", "i2", "i3"}
    for key, colour in (("i1", (0, 0, 200)), ("i2", (0, 200, 0)), ("i3", (200, 0, 0))):
        x, y, w, h = atlas["at"][key]
        assert np.abs(sheet[y : y + h, x : x + w].astype(int) - colour).max() < 40
    assert atlas["at"]["i1"][3] == pytest.approx(200 * SHARP, abs=2)
    assert atlas["at"]["i3"][3] == pytest.approx(200 * FAR, abs=2)


def test_a_spine_from_the_published_cover_stands_upright_and_is_sharp(storage):
    art = storage.put_image(FileKind.ART, np.full((900, 150, 3), (10, 120, 60), np.uint8), 95)
    lying = item(storage, 1, [0, 0, 240, 40], (0, 200, 0), flat=True, far=True, copy="c")
    atlas = atlas_for(storage, [lying], [{"id": "c", "art": {"spine": art}}])
    x, y, w, h = atlas["at"]["i1"]
    assert h == pytest.approx(240 * SHARP, abs=2) and w == pytest.approx(40 * SHARP, abs=2)
    sheet = cv2.imread(str(storage.path(atlas["image"])))
    assert np.abs(sheet[y : y + h, x : x + w].astype(int) - (10, 120, 60)).max() < 40


def test_it_is_made_once_and_again_when_a_spine_changes(storage):
    items = [item(storage, 1, [0, 0, 30, 200], (0, 0, 200))]
    first = atlas_for(storage, items)
    path = storage.path(first["image"])
    made = path.stat().st_mtime_ns
    assert atlas_for(storage, items) == first and path.stat().st_mtime_ns == made
    items[0] = item(storage, 1, [0, 0, 30, 200], (9, 99, 200))
    assert atlas_for(storage, items)["image"] != first["image"]


def test_a_missing_file_does_not_break_the_rest(storage):
    items = [
        item(storage, 1, [0, 0, 30, 200], (0, 0, 200)),
        item(storage, 2, [0, 0, 9, 90], (1, 2, 3)),
    ]
    storage.path(items[1]["image"]).unlink()
    assert set(atlas_for(storage, items)["at"]) == {"i1"}
