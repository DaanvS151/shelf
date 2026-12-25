"""The librarian's text handling: numbers in an answer, the catalogue it knows, the personas."""

import json
import re
from pathlib import Path

import pytest

from shelf.ai.librarian import Citations, LibrarianDeps, half_read, perhaps_here, pointers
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


@pytest.mark.parametrize(
    "mark",
    [
        "[+Stoner | John Williams]",
        "[ + Stoner|John Williams ]",
        "[+Stoner by John Williams]",
        "[+Stoner, by John Williams]",
        "[+Stoner - John Williams]",
        "[+*Stoner* | by John Williams]",
        '[+"Stoner" | John Williams]',
        "[Stoner | John Williams]",
        "[Wish list: Stoner | John Williams]",
        "[wish | Stoner | John Williams]",
        "(+Stoner | John Williams)",
    ],
)
def test_a_mark_that_is_nearly_right_is_no_less_a_wish(mark):
    for parts in ([f"Try Stoner {mark}. Now."], list(f"Try Stoner {mark}. Now.")):
        events = pieces(*parts)
        assert said(events) == "Try Stoner. Now."
        assert ("wish", {"title": "Stoner", "author": "John Williams"}) in events


@pytest.mark.parametrize("mark", ["[!Stoner | John Williams]", "[+!Stoner by John Williams]"])
def test_a_book_they_asked_to_put_on_the_list_goes_there_at_once(mark):
    for parts in ([f"Stoner {mark} is on it."], list(f"Stoner {mark} is on it.")):
        events = pieces(*parts)
        assert said(events) == "Stoner is on it."
        assert ("wish", {"title": "Stoner", "author": "John Williams", "put": True}) in events


@pytest.mark.parametrize(
    "mark",
    ["[-Stoner | John Williams]", "[ - Stoner by John Williams]", "[\u2013Stoner|John Williams]"],
)
def test_a_book_they_asked_to_take_off_the_list(mark):
    for parts in ([f"Stoner {mark} is off it."], list(f"Stoner {mark} is off it.")):
        events = pieces(*parts)
        assert said(events) == "Stoner is off it."
        assert ("wish", {"title": "Stoner", "author": "John Williams", "off": True}) in events


@pytest.mark.parametrize(
    ("written", "text", "marks"),
    json.loads(Path(__file__).with_name("loan_marks.json").read_text()),
)
def test_a_loan_they_told_about(written, text, marks):
    """The app reads them the same way: demo/librarian.test.ts goes through the same file."""
    numbers = {"1": 1, "2": 2, "item:5": 5}
    for parts in ([written], list(written)):
        citations = Citations(numbers)
        events = [e for part in parts for e in citations.feed(part)] + [*citations.finish()]
        assert said(events) == text
        found = [
            v | {"book": int(v["book"])} if k == "loan" else f"{k} {v}"
            for k, v in events
            if k != "text"
        ]
        assert found == marks


@pytest.mark.parametrize(
    ("written", "text", "marks"),
    json.loads(Path(__file__).with_name("memory_marks.json").read_text()),
)
def test_what_they_told_about_themselves(written, text, marks):
    """The app reads them the same way: demo/librarian.test.ts goes through the same file."""
    for parts in ([written], list(written), re.findall(r"(?s).{1,7}", written)):
        citations = Citations({"1": 1, "2": 2, "item:5": 5}, {"m-1": 1, "m-2": 2})
        events = [e for part in parts for e in citations.feed(part)] + [*citations.finish()]
        assert said(events) == text
        found = []
        for kind, value in events:
            if kind == "mark":
                found.append({"mark": value | {"book": int(value["book"])}})
            elif kind == "forget" and value.startswith("m-"):
                found.append({"forget": int(value[2:])})
            elif kind != "text":
                words = kind in ("remember", "forget", "wish")
                found.append({kind: value} if words else f"{kind} {value}")
        assert found == marks


def test_half_a_memory_is_never_shown():
    citations = Citations(WORKS, {"m-1": 1})
    assert said(citations.feed("Good. [remember Likes Dune [b1], and")) == "Good."
    assert [*citations.feed(" Emma] Now.")] == [
        ("remember", "Likes Dune, and Emma"),
        ("text", " Now."),
    ]


def test_the_article_of_an_afrikaans_title_is_no_quote():
    for mark in ("[+'n Huis vir Nadia | Dalene Matthee]", '[+"\'n Huis vir Nadia"]'):
        [(_, book)] = [e for e in pieces(mark) if e[0] == "wish"]
        assert book["title"] == "'n Huis vir Nadia"
    assert ("wish", {"title": "Stoner"}) in pieces("[+'Stoner']")


def test_brackets_that_are_no_mark_stay():
    for text in ("Two (both short) here.", "It (book one) is.", "Maps [see the back].", "Or (b"):
        assert said(pieces(*text)) == text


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
    assert "They have 3 books. 2 of them are known, with 2 different titles in them;" in text
    assert "## Loft, top shelf (and 1 more that nobody has named yet)" in text
    line = next(x for x in text.splitlines() if x.startswith("b1 "))
    assert line == (
        "b1 Dune · Frank Herbert · 1965 · Dune 1 · red · 2nd from the left"
        " · they have read it · they gave it 5 of 5"
    )
    lent = "b2 Fiela se Kind · in Afrikaans · LENT TO ANNA SINCE 1 December 2026"
    assert lent.lower() in text.lower()
    assert "## On the wish list, not in the house\nEmma · Jane Austen" in text
    assert "Dune: have 1. Dune; missing 2. Dune Messiah [+Dune Messiah | Frank Herbert]" in text


def with_ornaments():
    home = snapshot()
    where = home["items"][1]["where"] | {"spot": ""}
    things = [("Hedwig", "Wooden owl"), ("Pawn", None), ("Pawn", None), ("Something dark", None)]
    home["items"] += [
        {"id": f"p{n}", "kind": "prop", "shelf": "s1", "where": where, "label": name}
        | ({"is": what} if what else {})
        for n, (name, what) in enumerate(things)
    ]
    return home


def test_ornaments_stand_on_their_shelf_and_are_no_books():
    numbers = {}
    view = LibraryView(with_ornaments())
    text = view.catalogue(numbers)
    line = "Ornaments here, not books: o2 Hedwig (Wooden owl); o3 Pawn (2 of them)"
    assert line in text.split("## Loft, top shelf")[1].split("##")[0]
    assert "Something dark" not in text
    assert text.startswith("They have 3 books. ")
    assert numbers == {"w1": 1, "item:p0": 2, "item:p1": 3, "w2": 4}
    assert [v for k, v in Citations(numbers).feed("The owl [o2], Dune [b1].") if k != "text"] == [
        "p0",
        "w1",
    ]


def test_a_shelf_with_nothing_but_an_owl_is_known_too():
    home = with_ornaments()
    home["items"] = [i for i in home["items"] if i["id"] == "p0"]
    text = LibraryView(home).catalogue()
    assert "## Loft, top shelf\nOrnaments here, not books: o1 Hedwig (Wooden owl)" in text


def test_an_ornament_is_found_by_what_it_is():
    view = LibraryView(with_ornaments())
    [owl] = view.ornaments("where is the owl")
    assert owl["id"] == "p0" and owl["where"] == "Loft, Pine, top shelf"
    assert view.ornaments("dune") == []


def test_how_long_a_book_is_stands_with_it_when_somebody_knows():
    home = snapshot()
    home["works"][0]["pages"] = 600
    [dune] = [line for line in LibraryView(home).catalogue().splitlines() if "b1 " in line]
    assert "· 600 pages ·" in dune
    assert "pages" not in LibraryView(snapshot()).catalogue()


def test_a_book_with_artwork_is_described_as_it_was_printed():
    """The photo was dark, and showed a part of the cover next to the spine."""
    home = snapshot()
    home["copies"][0]["art"] = {"spine": "art/1.webp", "share": [0.25, 0.75], "colour": "#53b0da"}
    assert "· thin, blue ·" in LibraryView(home).catalogue()
    home["items"][0] |= {"flat": True, "box": [0, 160, 200, 200]}
    assert "· blue ·" in LibraryView(home).catalogue()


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
    guess = {"candidate": {"title": "Herman Melville: Treasury", "contents": ["Moby Dick"]}}
    home["items"].append(
        {"id": "i3", "kind": "book", "shelf": "s1", "where": where, "question": guess}
    )
    home["items"].append(
        {"id": "i4", "kind": "prop", "shelf": "s1", "where": where, "label": "Owl"}
    )
    numbers = {"w1": 1}
    assert half_read(LibraryView(home), numbers) == {
        "Loft, Pine, top shelf": [
            "s2 Shantaram",
            "s3 Herman Melville: Treasury (in it: Moby Dick)",
        ]
    }
    assert [v for k, v in Citations(numbers).feed("Moby Dick [s3].") if k == "thing"] == ["i3"]
    assert half_read(LibraryView(snapshot()), {}) == {}


def test_an_unconfirmed_spine_with_the_title_they_ask_for_is_pointed_out():
    where = {"room": "Study", "unit": "Oak bookcase", "shelf": "top"}
    book = {"kind": "book", "shelf": "s1", "where": where}
    melville = {"title": "Herman Melville: Treasury", "contents": ["Moby Dick", "Billy Budd"]}
    home = snapshot()
    home["items"] += [
        {**book, "id": "i1", "label": "The Lost Symbol"},
        {**book, "id": "i2", "label": "A Crown of Swords (The Wheel of Time, Book 7)"},
        {**book, "id": "i3", "question": {"candidate": melville}},
        {**book, "id": "i4", "label": "Dust"},
    ]
    view, numbers = LibraryView(home), {"w-dune": 1}
    here = perhaps_here(view, numbers, "Put lost symbol and MOBY-DICK on my list, please")
    assert here.endswith("probably here: The Lost Symbol [s2]; Moby Dick [s3].)")
    assert "A Crown of Swords" in perhaps_here(view, numbers, "do we have a crown of swords?")
    assert perhaps_here(view, numbers, "Put The Lost World on it. It is dusty.") == ""


def test_what_the_catalogue_has_on_just_this_question_stands_beside_it():
    """demo/librarian.test.ts goes through the same file."""
    told = json.loads(Path(__file__).with_name("pointers.json").read_text())
    view = LibraryView(told["snapshot"])
    assert set(told["says"]) <= set(view.catalogue().splitlines())
    for asked, lines in told["asked"]:
        numbers = {}
        view.catalogue(numbers)
        assert pointers(view, numbers, asked) == lines, asked


def test_what_is_known_about_them_is_told_as_in_the_app():
    """demo/librarian.test.ts goes through the same file."""
    told = json.loads(Path(__file__).with_name("about_them.json").read_text())
    view = LibraryView(told["snapshot"])
    numbers, memories = {}, {}
    assert view.about_them(numbers, memories) == told["alone"]
    assert memories == {"m-1": 1, "m-2": 2}
    assert view.about_them() == told["club"]
    # A number stays with its memory for as long as they talk.
    left = LibraryView({**told["snapshot"], "memories": told["snapshot"]["memories"][1:]})
    assert left.about_them(numbers, memories).startswith("m2 Reads in bed\nThey loved")
    nobody = LibraryView({**told["snapshot"], "me": "somebody else"} | {"memories": []})
    assert nobody.about_them(numbers, memories) == ""


def test_an_empty_wish_list_is_known_to_be_empty():
    text = LibraryView({**snapshot(), "wishlist": []}).catalogue({})
    assert "## On the wish list, not in the house\nNothing." in text


def test_a_volume_that_is_probably_here_is_not_missing():
    home = snapshot()
    volumes = home["series"][0]["volumes"]
    titles = ["Children of Dune", "Heretics of Dune", "Chapterhouse: Dune", "Sisterhood of Dune"]
    volumes += [{"title": t, "number": n} for n, t in enumerate(titles, 3)]
    home["items"][1] |= {"label": "Children of Dune (Dune, Book 3)"}
    by_somebody_else = {"label": "Omnibus", "text": "Sisterhood of Dune | Brian Clark"}
    home["items"].append(home["items"][1] | {"id": "i3"} | by_somebody_else)
    two = {"id": "w3", "title": "Heretics of Dune / Chapterhouse: Dune", "authors": ["a1"]}
    home["works"].append(two)
    home["copies"].append({"id": "c3", "work": "w3", "status": "on_shelf"})
    [dune] = LibraryView(home).series("Dune")
    assert dune["have"] == ["1. Dune"]
    assert dune["probably_here_not_confirmed"] == titles[:3]
    assert dune["missing"] == ["2. Dune Messiah", "Sisterhood of Dune"]
    text = LibraryView(home).catalogue({})
    assert "have 1. Dune; probably here, not confirmed Children of Dune, Heretics" in text


@pytest.mark.parametrize(
    ("on", "said"),
    [
        (None, "they have read it ·"),
        ("2026-12-24", "they have read it, finished 24 December 2026 ·"),
        ("2019-05", "they have read it, finished in May 2019 ·"),
        ("2019", "they have read it, finished in 2019 ·"),
        ("long ago", "they have read it, long ago ·"),
    ],
)
def test_the_catalogue_says_when_they_read_it(on, said):
    house = snapshot()
    for state in house["states"]:
        state["finished"] = on
    assert said in LibraryView(house).catalogue({})
