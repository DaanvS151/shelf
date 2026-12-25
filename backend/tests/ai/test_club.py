"""What the book club is told, and what comes back."""

import re

import pytest
from pydantic_ai import ModelRetry
from pydantic_ai.models.test import TestModel

from shelf.ai import club
from shelf.ai.personas import PERSONAS, company
from shelf.ai.regards import REGARDS

VIMES, GRANNY = PERSONAS["vimes"], PERSONAS["granny"]
REPLY = club.Asked(
    what="reply",
    who="granny",
    others="nell,granny,vimes",
    talk="They: Any good?\nVimes: No.",
    last="Vimes",
    remark="No.",
)


def test_somebody_who_replies_knows_who_sits_there_and_what_was_said():
    text = club.words(REPLY)
    assert GRANNY.character in text and VIMES.character not in text
    assert "You are with Nell and Vimes." in text
    assert REGARDS["granny"]["vimes"] in text and REGARDS["granny"]["nell"] in text
    assert REGARDS["vimes"]["granny"] not in text  # what the others think of her she doesn't know
    assert REPLY.talk in text and 'Vimes has just said: "No."' in text
    assert "alone with it" not in text and "other evenings" not in text


def test_what_they_thought_and_remember_goes_along():
    more = {"thought": "loves.", "since": "- They made up.", "screen": "Dune"}
    text = club.words(REPLY.model_copy(update=more), house=["Emma by Jane Austen"])
    assert all(words in text for words in ("loves.", "- They made up.", "(Dune)", "Emma by"))


def test_all_of_them_know_what_the_one_who_asks_told():
    for what in ("reply", "vote"):
        text = club.words(REPLY.model_copy(update={"what": what}), them="- Reads in bed")
        assert "about the one who asks" in text and "- Reads in bed" in text
        assert "about the one who asks" not in club.words(REPLY.model_copy(update={"what": what}))


def test_an_opinion_is_made_alone():
    text = club.words(club.Asked(what="mind", who="vimes", book='"Dune"', about="Sand."))
    assert '"Dune"' in text and "Sand." in text and VIMES.character in text
    assert "Granny" not in text.replace(VIMES.character, "")


@pytest.mark.parametrize("what", ["mind", "reply", "vote", "after", "plan", "stop"])
def test_no_bracket_is_left_open(what):
    text = club.words(REPLY.model_copy(update={"what": what, "book": '"Dune"'}))
    assert not re.search(r"\{\w*\}|\{\{", text)
    assert not re.search(r"[\u2013\u2014]", text)


def test_which_books_two_of_them_quarrel_over_is_asked_of_somebody_who_knows_both():
    asked = club.Asked(what="plan", who="vimes", others="granny", books="1. Dune\n2. Emma")
    text = club.words(asked, them="- Reads in bed")
    assert VIMES.character in text and GRANNY.character in text
    assert REGARDS["granny"]["vimes"] in text and REGARDS["vimes"]["granny"] in text
    assert "1. Dune\n2. Emma" in text and "- Reads in bed" in text
    assert '"Vimes": [feels, why], "Granny": [feels, why]' in text


def test_before_a_book_on_the_shelves_one_tells_and_the_other_answers():
    stop = club.Asked(
        what="stop", who="vimes", others="granny", book='"Dune"', thought="You love it."
    )
    text = club.words(stop)
    assert 'Now you take "Dune" off the shelf' in text and "You love it." in text
    assert club.WALK in text and GRANNY.character not in text
    assert club.WALK not in club.words(stop.model_copy(update={"talk": "Granny: No."}))
    round_ = {"floor": "round", "book": '"Dune"'}
    assert 'stand before "Dune"' in club.words(REPLY.model_copy(update=round_))
    assert "stand before" not in club.words(REPLY)


def test_whoever_answers_first_knows_who_else_is_there():
    text = club.sitting_with(company("vimes,granny"), "loves.", "- They made up.")
    assert "You are with Vimes and Granny" in text
    assert "loves." in text and "They made up." in text


async def test_the_answer_may_have_something_around_it():
    model = TestModel(custom_output_text='Here:\n```json\n{"say": "No.", "wants": 3}\n```')
    assert await club.ask_one("?", model) == {"say": "No.", "wants": 3}
    with pytest.raises(ModelRetry):
        club._json("No.")
