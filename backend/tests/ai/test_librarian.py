"""The librarian's text handling: numbers in an answer, the catalogue it knows, the personas."""

import re

import pytest

from shelf.ai.librarian import Citations, LibrarianDeps, half_read
from shelf.services.library_view import LibraryView

WORKS = {"w-dune": 1, "w-emma": 2, "w-kim": 13}


def pieces(*parts):
    out, citations = [], Citations(WORKS)
    for part in parts:
        out += citations.feed(part)
    return [*out, *citations.finish()]


def said(events):
    return "".join(value for kind, value in events if kind == "text")


@pytest.mark.parametrize(
    "parts",
    [
        ("Dune [b1] is upstairs.",),
        ("Dune", " ", "[", "b", "1", "]", " is upstairs."),
        ("Dune [", "b1] is ", "upstairs."),
        ("Dune [B1] is upstairs.",),
    ],
)
def test_numbers_never_show_however_the_text_arrives(parts):
    events = pieces(*parts)
    assert said(events) == "Dune is upstairs."
    assert ("book", "w-dune") in events


def test_books_come_right_after_their_title():
    events = pieces("Emma [b2], then Dune [b1].")
    assert events == [
        ("text", "Emma"),
        ("book", "w-emma"),
        ("text", ", then Dune"),
        ("book", "w-dune"),
        ("text", "."),
    ]


def test_several_numbers_and_unknown_ones():
    assert [v for k, v in pieces("Both [b1, b13] and [b99].") if k == "book"] == ["w-dune", "w-kim"]
    assert said(pieces("An aside [sic] stays.")) == "An aside [sic] stays."
    assert said(pieces("Unfinished [b1")) == "Unfinished [b1"


def test_a_book_they_do_not_have_is_for_the_wish_list():
    events = pieces("Try Stoner [+Stoner | John", " Williams]. Or Ulysses [+Ulysses].")
    assert said(events) == "Try Stoner. Or Ulysses."
    assert [v for k, v in events if k == "wish"] == [
        {"title": "Stoner", "author": "John Williams"},
        {"title": "Ulysses"},
    ]


def snapshot():
    shelf = {"id": "s1", "name": "top shelf"}
    where = {"room": "Loft", "unit": "Pine", "shelf": "top shelf", "spot": "2nd from the left"}
    return {
        "me": "u1",
        "rooms": [{"id": "r1", "name": "Loft"}],
        "units": [{"id": "u", "room": "r1", "name": "Pine", "compartments": [shelf]}],
        "authors": [{"id": "a1", "name": "Frank Herbert"}],
        "works": [
            {"id": "w1", "title": "Dune", "authors": ["a1"], "year": 1965},
            {"id": "w2", "title": "Fiela se Kind", "authors": []},
        ],
        "copies": [
            {"id": "c1", "work": "w1", "status": "on_shelf"},
            {
                "id": "c2",
                "work": "w2",
                "status": "lent",
                "language": "af",
                "loan": {"to": "Anna", "since": "2026-12-01"},
            },
        ],
        "items": [
            {
                "id": "i1",
                "copy": "c1",
                "kind": "book",
                "shelf": "s1",
                "box": [10, 0, 41, 200],
                "colour": "#c8102e",
                "where": where,
            },
            {"id": "i2", "kind": "book", "shelf": "s1", "where": where},
        ],
        "series": [
            {
                "id": "x",
                "name": "Dune",
                "volumes": [
                    {"title": "Dune", "position": "1", "number": 1.0, "work": "w1"},
                    {"title": "Dune Messiah", "position": "2", "number": 2.0},
                ],
            }
        ],
        "states": [{"user": "u1", "work": "w1", "status": "read", "rating": 5}],
        "wishlist": [{"id": "l1", "title": "Emma", "authors": ["Jane Austen"]}],
    }


def test_the_catalogue_says_everything_once():
    numbers = {}
    text = LibraryView(snapshot()).catalogue(numbers)
    assert "2 titles read so far; 1 more books stand on the shelves" in text
    assert "## Loft, top shelf (and 1 not read yet)" in text
    line = next(x for x in text.splitlines() if x.startswith("b1 "))
    assert line == (
        "b1 Dune · Frank Herbert · 1965 · Dune 1 · 31 mm thick, red · 2nd from the left"
        " · they have read it · they gave it 5 of 5"
    )
    assert "b2 Fiela se Kind · in Afrikaans · LENT TO ANNA SINCE 2026-12-01".lower() in text.lower()
    assert "## On the wish list, not in the house\nEmma · Jane Austen" in text
    assert "Dune: have 1. Dune; missing 2. Dune Messiah" in text


def test_a_book_with_artwork_is_described_as_it_was_printed():
    """The photo was dark, and showed a part of the cover next to the spine."""
    home = snapshot()
    home["copies"][0]["art"] = {"spine": "art/1.webp", "share": [0.25, 0.75], "colour": "#53b0da"}
    assert "· 16 mm thick, blue ·" in LibraryView(home).catalogue()
    home["items"][0] |= {"flat": True, "box": [0, 160, 200, 200]}
    assert "· 20 mm thick, blue ·" in LibraryView(home).catalogue()


def test_books_keep_their_number_during_a_conversation():
    numbers = {"w2": 1}
    text = LibraryView(snapshot()).catalogue(numbers)
    assert numbers == {"w2": 1, "w1": 2}
    assert re.search(r"^b2 Dune ·", text, re.MULTILINE)
    deps = LibrarianDeps(view=LibraryView(snapshot()), numbers=numbers)
    assert deps.work("b2") == "w1" and deps.work("[B1]") == "w2" and deps.work("w1") == "w1"


def test_half_read_spines_are_known_as_not_confirmed():
    home = snapshot()
    home["items"][1]["label"] = "Shantaram"
    where = home["items"][1]["where"]
    guess = {"candidate": {"title": "The Great Hunt"}}
    home["items"].append(
        {"id": "i3", "kind": "book", "shelf": "s1", "where": where, "question": guess}
    )
    home["items"].append(
        {"id": "i4", "kind": "prop", "shelf": "s1", "where": where, "label": "Owl"}
    )
    assert half_read(LibraryView(home)) == {
        "Loft, Pine, top shelf": ["Shantaram", "The Great Hunt"]
    }
    assert half_read(LibraryView(snapshot())) == {}
