"""The colour of the light, taken out of photographed spines."""

import numpy as np
import pytest

from shelf.imaging.cast import GAMMA, edge_of, from_hex, gains, in_white_light

PINE = "#9a6640"
PAPER = np.array([0.6, 0.54, 0.46])
CLOTH = np.array([0.03, 0.05, 0.12])


def seen(colour, light, size=(40, 60)):
    """A plain thing photographed in this light, as a picture (blue, green, red)."""
    shown = np.clip(np.array(colour) * light, 0, 1) ** (1 / GAMMA) * 255
    return np.full((*size, 3), np.round(shown[::-1]), np.uint8)


def shelf(light):
    spine = np.vstack([seen(CLOTH, light, (80, 60)), seen(PAPER, light, (20, 60))])
    return seen(from_hex(PINE), light)[0], [spine]


@pytest.mark.parametrize("light", [(1.0, 0.8, 0.45), (0.6, 0.8, 0.95)])
def test_yellow_and_blue_light_go(light):
    edge, spines = shelf(light)
    gain = gains(edge, PINE, spines)
    paper = in_white_light(spines[0], gain)[-1, 0].astype(float)
    was, real = spines[0][-1, 0].astype(float), seen(PAPER, (0.8, 0.8, 0.8))[0, 0].astype(float)
    assert np.abs(paper - real).max() < 0.35 * np.abs(was - real).max()


def test_white_light_stays():
    edge, spines = shelf((0.8, 0.8, 0.8))
    assert gains(edge, PINE, spines) == pytest.approx((1, 1, 1), abs=0.05)


def test_a_red_set_keeps_its_colour():
    edge, _ = shelf((0.8, 0.8, 0.8))
    assert gains(edge, PINE, [seen((0.4, 0.05, 0.03), (0.8, 0.8, 0.8))]) == pytest.approx(
        (1, 1, 1), abs=0.05
    )


def test_nothing_is_done_without_knowing_the_bookcase():
    edge, spines = shelf((1, 0.7, 0.3))
    assert gains(edge, None, spines) == gains(None, PINE, spines) == (1, 1, 1)
    assert gains(edge // 40, PINE, spines) == (1, 1, 1)  # too dark to tell


def test_the_edge_is_found_in_a_slanted_photo():
    photo = np.zeros((400, 600, 3), np.uint8)
    photo[300:320] = (10, 120, 200)
    corners = [([0, 0, 100, 100], [[100, 100], [300, 100], [300, 300], [100, 300]])]
    edge = edge_of(photo, corners, (10, 102, 90, 108))
    assert edge is not None and (edge == (10, 120, 200)).all()
    assert edge_of(photo, corners, (900, 102, 990, 108)) is None  # outside the picture
