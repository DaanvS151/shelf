"""What a librarian is told after somebody's round through their books, and what comes back."""

import json
import re
from pathlib import Path

import pytest

from shelf.ai import taste
from shelf.ai.personas import PERSONAS
from shelf.services.library_view import LibraryView

# The preview makes the same lists: demo/taste.test.ts goes through the same file.
EXAMPLE = json.loads(Path(__file__).with_name("taste_lists.json").read_text())
VIEW = LibraryView(EXAMPLE["library"])


def test_every_mark_goes_along_and_only_their_own():
    assert taste.marks(VIEW).splitlines() == EXAMPLE["marks"]
    assert taste.known(VIEW).splitlines() == EXAMPLE["known"]


@pytest.mark.parametrize("who", ["nell", "vimes", "nobody of that name", ""])
def test_one_of_them_says_it_and_no_bracket_is_left_open(who):
    text = taste.words(who, VIEW)
    assert PERSONAS.get(who, PERSONAS["nell"]).character in text
    assert not re.search(r"\{\w*\}|\{\{", text)
    assert not re.search(r"[\u2013\u2014]", text.partition("# This time")[2])


def test_without_marks_it_says_so():
    text = taste.words("nell", LibraryView({**EXAMPLE["library"], "states": [], "memories": []}))
    assert text.count("\n\nNothing.\n\n") == 2


def test_of_many_books_some_from_the_whole_list():
    works = [{"id": f"w{n}", "title": f"Book {n}"} for n in range(130)]
    states = [{"work": w["id"], "user": "me", "status": "read"} for w in works]
    library = {**EXAMPLE["library"], "works": works, "states": states}
    named = [int(n) for n in re.findall(r"Book (\d+)", taste.marks(LibraryView(library)))]
    assert 40 <= len(named) <= 60 and named[0] == 0 and named[-1] > 125
