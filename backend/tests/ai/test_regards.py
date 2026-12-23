"""What the librarians make of each other, and how a cue becomes words."""

import re
from pathlib import Path

import pytest

from shelf.ai.personas import OVERHEARD, PERSONAS, TALKS, briefing, company
from shelf.ai.regards import (
    AGREEING,
    BETWEEN_US,
    CALLS,
    KNOWS,
    MOVES,
    NEITHER,
    REGARDS,
    ROUND,
    SHORT,
    VOTE,
    WAYS,
)
from shelf.ai.regards import between_us as words

APP = Path(__file__).parents[3] / "app/src"
WITH_A_MIND = set(PERSONAS) - {"plain"}


def test_everybody_thinks_something_of_everybody_else():
    assert set(REGARDS) == WITH_A_MIND
    for who, others in REGARDS.items():
        assert set(others) - {"plain"} == WITH_A_MIND - {who}
    assert all(who in PERSONAS and set(names) <= set(PERSONAS) for who, names in CALLS.items())


def test_it_is_written_as_they_are():
    lines = [line for others in REGARDS.values() for line in others.values()]
    assert len(set(lines)) == len(lines)
    for line in [*lines, *MOVES.values(), ROUND, VOTE, KNOWS]:
        assert not re.search(r"[!\u2013\u2014]", line), line
        assert len(line) < 1300
    assert max(map(len, lines)) < 260


def test_they_have_all_been_overheard_and_a_room_hears_some_of_its_own():
    said = [turn.split(":")[0].split(" to ") for talk in OVERHEARD for turn in talk.split("\n")[1:]]
    called = {p.called for p in PERSONAS.values()}
    assert {names[0] for names in said} == called - {"The librarian"}
    assert {name for names in said for name in names} <= called
    assert not re.search(r"[!\u2013\u2014]", "".join(OVERHEARD))
    talks = [talk for talk in OVERHEARD if talk in briefing(company("jo,poirot,becky"), 1)]
    assert len(talks) == TALKS and all(re.search(r"\n(Jo|Poirot|Becky)\b", t) for t in talks)
    assert "How it goes" not in briefing(company("jo"))


def test_the_app_only_asks_for_what_is_written_here():
    cue = (APP / "lib/cue.ts").read_text()
    leans = cue[cue.index("LEANS") : cue.index("/** How a round can go")]
    known = dict(re.findall(r"^  (\w+): \{ (.*) \},$", leans, re.M))
    assert {how for how, lean in known.items() if "against" not in lean} == set(AGREEING)
    assert set(known) | set(NEITHER) == set(MOVES)
    assert all(f":{how}:" in cue for how in NEITHER)


def test_a_round_says_who_answers_and_who_answers_them():
    room = company("atticus,vimes,granny")
    round_ = words("atticus,vimes:flat:atticus:short,granny:sides:vimes", room)
    assert round_.startswith(BETWEEN_US)
    first, second, third = [line for line in round_.splitlines() if line.startswith("- ")]
    assert first.startswith("- Atticus answers, about")
    assert second.startswith(f"- Vimes to Atticus{SHORT}:")
    assert REGARDS["vimes"]["atticus"] in second and PERSONAS["vimes"].differs in second
    assert third.startswith("- Granny to Vimes: Granny is with Atticus, and lets Vimes know")
    assert SHORT not in third
    for who in room:  # beside the question it counts most
        assert f"A copy of {who.called} goes wrong {who.wrong}" in round_
    assert "{" not in round_


def test_not_every_first_answer_is_built_the_same():
    room = company("atticus,vimes,granny")
    cues = [
        f"{a},{b}:{how}:{a}"
        for a, b in (("atticus", "vimes"), ("granny", "atticus"))
        for how in MOVES
    ]
    first = [words(cue, room).splitlines()[1].split(":", 1)[1] for cue in cues]
    assert len({line.replace("Granny", "Atticus") for line in first}) == len(WAYS)


def test_only_what_somebody_there_makes_of_somebody_there_goes_along():
    room = company("atticus,vimes")
    round_ = words("atticus,vimes:backs:atticus,granny:sides:vimes,vimes:nonsense:atticus", room)
    told = [line for others in REGARDS.values() for line in others.values() if line in round_]
    assert told == [REGARDS["vimes"]["atticus"]]
    assert "Granny" not in round_


def test_somebody_can_judge_what_was_said_before():
    round_ = words("granny:rules:vimes,vimes:ruled:granny", company("granny,vimes"))
    assert "Granny answers." not in round_
    assert "Disagrees" not in round_ and "Agrees" not in round_  # that is up to them
    assert round_.count("\n- ") == 2


def test_in_a_vote_everybody_has_a_turn():
    assert "Nell, Theo" in words("nell:votes,theo:votes", company("nell,theo"))


def test_somebody_alone_knows_the_others_too():
    assert REGARDS["nell"]["theo"] in words("nell:knows:theo", company("nell"))
    assert "No opinion" in words("plain:knows:theo", company("plain"))


@pytest.mark.parametrize(
    "cue", ["", "nell", ",,::", "theo:knows:nell", "nell:knows:nobody", "x:y:z"]
)
def test_a_cue_that_says_nothing_adds_nothing(cue):
    assert words(cue, company("nell")) == ""
