"""Adding bookcases: where the shelves are, and what a description may say."""

import pytest
from pydantic import ValidationError

from shelf.services.house import NewUnit, grid


def heights(compartments):
    return [round(c.polygon[2][1] - c.polygon[0][1]) for c in compartments]


def test_equal_shelves_fill_the_height():
    shelves = grid("C", [1, 2, 1], 800, 1000)
    assert [c.label for c in shelves] == ["C-1", "C-2-1", "C-2-2", "C-3"]
    assert len(set(heights(shelves))) == 1
    assert shelves[0].polygon[0] == [18, 18]
    assert shelves[-1].polygon[2] == [782, 982]
    # Boards of 18 mm lie between them.
    assert shelves[1].polygon[0][1] - shelves[0].polygon[2][1] == pytest.approx(18)
    assert shelves[2].polygon[0][0] - shelves[1].polygon[1][0] == pytest.approx(18)


def test_shelves_follow_the_boards_in_the_photo():
    shelves = grid("C", [1, 1, 1], 800, 1000, [0.5, 0.8])
    top, middle, bottom = heights(shelves)
    assert top == pytest.approx(473, abs=1) and middle > bottom
    assert sum(heights(shelves)) == pytest.approx(1000 - 4 * 18, abs=2)


@pytest.mark.parametrize(
    "boards", [[0.5], [0.8, 0.5], [0.5, 0.5], [0.5, 1.0], [0.3, 0.6, 0.9], [0.001, 0.5]]
)
def test_boards_that_make_no_sense_are_refused(boards):
    with pytest.raises(ValidationError):
        NewUnit(name="Pine", room="Loft", rows=[1, 1, 1], boards=boards)


@pytest.mark.parametrize("rows", [[], [0], [13], [1] * 21])
def test_shelves_that_make_no_sense_are_refused(rows):
    with pytest.raises(ValidationError):
        NewUnit(name="Pine", room="Loft", rows=rows)
