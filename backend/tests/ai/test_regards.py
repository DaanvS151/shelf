"""What the librarians make of each other."""

import re

from shelf.ai.personas import PERSONAS
from shelf.ai.regards import CALLS, NO_OPINION, REGARDS, knows, regard

WITH_A_MIND = set(PERSONAS) - {"plain"}


def test_everybody_thinks_something_of_everybody_else():
    assert set(REGARDS) == WITH_A_MIND
    for who, others in REGARDS.items():
        assert set(others) - {"plain"} == WITH_A_MIND - {who}
    assert all(who in PERSONAS and set(names) <= set(PERSONAS) for who, names in CALLS.items())


def test_it_is_written_as_they_are():
    lines = [line for others in REGARDS.values() for line in others.values()]
    assert len(set(lines)) == len(lines)
    for line in lines:
        assert not re.search(r"[!\u2013\u2014]", line), line
        assert len(line) < 260


def test_somebody_alone_knows_the_others_too():
    text = knows(PERSONAS["nell"])
    assert all(line in text for who, line in REGARDS["nell"].items() if who != "plain")
    assert "Nell on Nell" not in text
    assert knows(PERSONAS["plain"]) == ""


def test_a_name_is_told_where_it_is_another_one():
    nemo, vimes, plain = (PERSONAS[key] for key in ("nemo", "vimes", "plain"))
    assert regard(nemo, vimes).endswith('If a name falls, it is "Commander".')
    assert NO_OPINION in regard(plain, vimes)
