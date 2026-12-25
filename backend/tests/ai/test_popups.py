"""What a model writes down for a pop-up book, and what of it reaches the app."""

from __future__ import annotations

import json
import re
from pathlib import Path
from typing import Any

import pytest
from pydantic import ValidationError
from pydantic_ai import UnexpectedModelBehavior
from pydantic_ai.messages import ModelResponse, TextPart
from pydantic_ai.models.function import FunctionModel

from shelf.ai import popups
from shelf.ai.popups import EXAMPLE, QUESTION, WORDS, Asked, Recipe, _find, words, write_popup
from shelf.ai.slips import wrong_with

APP = Path(__file__).parents[3] / "app/src/popup"
SAY = "Ishmael signs on to a whaling ship with a harpooner he met in bed."
DUNE = Asked("Dune", "Frank Herbert", "science fiction", "A boy moves to a planet of sand.")


def opening(**more: Any) -> dict[str, Any]:
    return {"place": "sea", "say": SAY, **more}


def kept(**more: Any) -> dict[str, Any]:
    """How an opening with this in it is stored."""
    return Recipe.model_validate({"openings": [opening(**more)] * 2}).kept()["openings"][0]


def test_words_the_app_has_no_paper_for_are_left_out_and_the_rest_stays() -> None:
    there = kept(
        time="Night",
        weather="hail",
        things=[
            {"what": "Red ships", "at": "far left", "colour": "dark red"},
            {"what": "trombone"},
            {"what": "candle", "at": "nowhere", "colour": "beige"},
            "old book",
            7,
        ],
        people=[{"what": "young man", "skin": "dark", "colour": None}, {"what": "kangaroo rider"}],
    )
    assert there == {
        "place": "sea",
        "time": "night",
        "things": [
            {"what": "Red ships", "at": "left", "colour": "red"},
            {"what": "candle"},
            {"what": "old book"},
        ],
        "people": [{"what": "young man", "skin": "dark"}],
        "say": SAY,
    }


def test_somebody_keeps_the_looks_and_the_poses_that_can_be_cut() -> None:
    danny = {"who": "Danny", "what": "man", "does": "Running", "holds": "an old book"}
    there = kept(people=[danny | {"looks": ["a black skullcap", "side curls", "a kind heart", 7]}])
    looks = ["skullcap", "side curls"]
    assert there["people"] == [danny | {"does": "running", "holds": "book", "looks": looks}]
    plain = kept(people=[{"what": "man", "does": "juggling", "holds": "fog", "looks": "tall"}])
    assert plain["people"] == [{"what": "man"}]
    assert len(kept(people=[{"what": "man", "looks": WORDS["looks"]}])["people"][0]["looks"]) == 5


def test_no_more_than_can_be_seen() -> None:
    there = kept(things=["trombone", *["ship"] * 6], people=["man"] * 5)
    assert (len(there["things"]), len(there["people"])) == (4, 3)
    assert kept(things=None, people="man") == {"place": "sea", "say": SAY}


def test_an_opening_in_a_place_we_havent_got_goes_and_two_are_enough() -> None:
    nowhere = {"place": "trombone", "say": "Short."}
    several = [opening(), nowhere, "?", opening(place="Dark forest")]
    recipe = Recipe.model_validate({"openings": several})
    assert [o.place for o in recipe.openings] == ["sea", "forest"]
    assert len(Recipe.model_validate({"openings": [opening()] * 5}).openings) == 3
    for few in ([opening()], [opening(), nowhere], [nowhere] * 3):
        with pytest.raises(ValidationError, match="at least 2 openings"):
            Recipe.model_validate({"openings": few})


def test_nobody_knows_it_is_an_answer_and_no_answer_isnt() -> None:
    assert Recipe.model_validate({"openings": []}).kept() == {"openings": []}
    with pytest.raises(ValidationError):
        Recipe.model_validate({})


@pytest.mark.parametrize("say", ["Too short.", "long " * 49, None])
def test_what_is_told_has_to_fit(say: str | None) -> None:
    with pytest.raises(ValidationError):
        Recipe.model_validate({"openings": [opening(say=say)] * 2})
    assert kept(say=f" {SAY}\n")["say"] == SAY


def model(*answers: Any) -> tuple[FunctionModel, list[str]]:
    """It gives these answers one by one, and what it was asked."""
    coming, asked = list(answers), []

    def answer(messages: Any, info: Any) -> ModelResponse:
        asked.append(str([part.content for part in messages[-1].parts]))
        said = coming.pop(0)
        return ModelResponse([TextPart(said if isinstance(said, str) else json.dumps(said))])

    return FunctionModel(answer), asked


async def test_it_hears_what_was_wrong_and_writes_it_again() -> None:
    good = {"openings": [opening(), opening(place="forest")]}
    writer, asked = model(
        {"openings": [opening(), opening(say="Too short.")]},
        {"openings": [opening(), opening(say=SAY.replace(".", "!"))]},
        f"Here it is:\n```json\n{json.dumps(good)}\n```",
    )
    assert (await write_popup(DUNE, writer)).kept() == good
    assert "A boy moves to a planet of sand." in asked[0]
    assert "openings.1.say" in asked[1] and "at least 40" in asked[1]
    assert "gives a machine away" in asked[2]


async def test_a_small_blemish_is_better_than_no_book_and_nonsense_isnt() -> None:
    loud = {"openings": [opening(say=SAY.replace(".", "!"))] * 2}
    assert len((await write_popup(DUNE, model(*[loud] * 3)[0])).openings) == 2
    with pytest.raises(UnexpectedModelBehavior):
        await write_popup(DUNE, model(*["I love this one."] * 3)[0])


async def test_a_book_it_doesnt_know_has_no_openings() -> None:
    assert (await write_popup(DUNE, model({"openings": []})[0])).openings == []


def test_the_question_has_the_book_and_every_word_in_it() -> None:
    text = words(DUNE)
    assert "Dune, by Frank Herbert\nKind: science fiction\n" in text
    assert all(f"- {place}: {when}" in text for place, when in WORDS["places"].items())
    for kind in ("things", "people", "does", "holds", "looks"):
        assert ", ".join(WORDS[kind]) in text
    assert not re.search(r"\{\w*\}|\{\{", text)
    assert "by an unknown writer\nKind: nothing\n" in words(Asked("Dune"))
    for known in (popups.COLOURS, popups.TIMES, popups.WEATHERS, popups.SIDES, popups.SKINS):
        assert all(re.search(rf"\b{word}\b", QUESTION) for word in known)


def test_the_example_keeps_to_the_rules_itself() -> None:
    """Also when the app has made a new list of words: then all of its words are still there."""
    example = json.loads(EXAMPLE)
    assert Recipe.model_validate(example).kept() == example
    for scene in example["openings"]:
        assert 90 <= len(scene["say"]) <= 210 and not wrong_with(scene["say"])
        assert {thing["what"] for thing in scene["things"]} <= set(WORDS["things"])
        assert {one["what"] for one in scene["people"]} <= set(WORDS["people"])
    assert len({(scene["place"], scene["time"]) for scene in example["openings"]}) == 3


def test_the_app_knows_the_same_colours_times_and_weathers() -> None:
    source = (APP / "recipe.ts").read_text() + (APP / "mood.ts").read_text()
    for name in ("SIDES", "COLOURS", "TIMES", "WEATHERS"):
        [listed] = re.findall(rf"const {name} = \[(.*?)\]", source)
        assert tuple(re.findall(r"'(\w+)'", listed)) == getattr(popups, name)


def test_a_word_with_a_capital_letter_in_the_list_is_found_too() -> None:
    assert _find("Letter A", ["scarf", "letter A"]) == "letter A"
