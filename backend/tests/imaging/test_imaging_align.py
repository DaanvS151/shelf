"""Alignment of compartment close-ups into the bookcase overview, on the real sample photos.

Expected regions were read off the overview by eye (overview pixels, 2576 x 1450).
"""

import pytest

from shelf.imaging.align import align_to_overview, overlap_fraction, overview_features
from shelf.imaging.io import load_image

EXPECTED_CENTRES = {
    # name: (x range, y range) that the footprint centre must fall in
    "a-lovely-bones.jpg": ((1450, 1800), (850, 1060)),
    "a-collins-dover.jpg": ((1180, 1520), (850, 1050)),
    "a-graham-greene.jpg": ((970, 1330), (470, 690)),
    "a-die-uile.jpg": ((740, 1040), (480, 690)),
    "a-angels-game.jpg": ((930, 1320), (270, 510)),
    "a-sherlock-box.jpg": ((1430, 1650), (60, 290)),
    "a-cookbooks.jpg": ((1600, 2000), (40, 300)),
}


@pytest.fixture(scope="module")
def overview_feats(samples_dir):
    return overview_features(load_image(samples_dir / "a-overview.jpg"))


@pytest.mark.parametrize("name", sorted(EXPECTED_CENTRES))
def test_closeup_lands_in_its_compartment(name, samples_dir, overview_feats):
    alignment = align_to_overview(load_image(samples_dir / name), overview_feats=overview_feats)
    assert alignment is not None
    cx, cy = alignment.polygon().centroid.coords[0]
    (x0, x1), (y0, y1) = EXPECTED_CENTRES[name]
    assert x0 <= cx <= x1 and y0 <= cy <= y1, (name, alignment.method, cx, cy)


def test_neighbouring_photos_overlap_and_distant_ones_do_not(samples_dir, overview_feats):
    get = lambda n: align_to_overview(load_image(samples_dir / n), overview_feats=overview_feats)  # noqa: E731
    lovely, collins, angels = (
        get("a-lovely-bones.jpg"),
        get("a-collins-dover.jpg"),
        get("a-angels-game.jpg"),
    )
    assert overlap_fraction(lovely, collins) > 0.02  # Canterbury Tales appears in both
    assert overlap_fraction(lovely, angels) == 0.0


def test_unrelated_photo_from_the_other_bookcase_is_not_placed_confidently(
    samples_dir, overview_feats
):
    alignment = align_to_overview(
        load_image(samples_dir / "b-monte-cristo.jpg"), overview_feats=overview_feats
    )
    assert alignment is None or alignment.confidence < 0.3
