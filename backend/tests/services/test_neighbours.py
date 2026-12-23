"""A spine that nobody can read, in a row that moved: its neighbours tell which book it is."""

from dataclasses import replace

import pytest

from shelf.db.models import CopyStatus
from tests.services.test_scans import rig  # noqa: F401
from tests.virtual_shelf import VBook, VirtualShelf, row

pytestmark = pytest.mark.db

# Who wrote it, how thick it is, and what gives it a look of its own.
BOOKS = {
    "Ivanhoe": ("Walter Scott", 30, "Dune"),
    "Utopia": ("Thomas More", 22, "Emma"),
    "Candide": ("Voltaire", 34, "Stoner"),
    "Aeneid": ("Virgil", 36, "Aeneid"),
    "Ramayana": ("Valmiki", 32, "Ramayana"),
    "Dracula": ("Bram Stoker", 26, "Beloved"),
    "Faust": ("Goethe", 40, "Mort"),
    "Iliad": ("Homer", 28, "Iliad"),
    "Odyssey": ("Emily Wilson", 24, "Odyssey"),
    "Walden": ("Henry David Thoreau", 38, "Walden"),
    "Hamlet": ("William Shakespeare", 20, "Hamlet"),
}
HAD = ["Ivanhoe", "Utopia", "Candide", "Dracula", "Faust", "Iliad", "Odyssey"]
LONG = [*HAD[:3], "Aeneid", "Ramayana", *HAD[3:]]
REST = row("A-1-2", *(f"{t} / Somebody" for t in ("Zadig", "Nana", "Trilby", "Pamela")))


def shelf(titles: list[str], like: dict[str, str] | None = None) -> VirtualShelf:
    """These books in a row; "?Utopia" is Utopia, but nobody can read that. ``like``: a book that
    looks just like another one."""
    out, x = [], 20
    for name in titles:
        title = name.strip("?")
        _, w, look = BOOKS[(like or {}).get(title, title)]
        book = VBook(title, BOOKS[title][0], "A-1-1", x, w=w, look=look)
        out.append(book if name == title else replace(book, title=None, author=None))
        x += w + 3
    return VirtualShelf([*out, *REST])


async def after(rig, titles: list[str], had=HAD, like=None) -> list[str | None]:  # noqa: F811
    """What a photo of this row makes of the shelf."""
    await rig.overview(shelf(had, like))
    await rig.scan(shelf(had, like))
    await rig.scan(shelf(titles, like))
    return [t or "?" for t in rig.shelf_titles("A-1-1")]


@pytest.mark.parametrize(
    ("now", "gone"),
    [
        (["Ivanhoe", "Utopia", "Candide", "Faust", "?Iliad", "Odyssey"], "Dracula"),
        (["Ivanhoe", "Utopia", "Dracula", "?Faust", "?Iliad", "Odyssey"], "Candide"),
        (["Ivanhoe", "Utopia", "Candide", "?Faust", "Iliad", "Odyssey"], "Dracula"),
        (["Ivanhoe", "Utopia", "Candide", "Faust", "Iliad", "?Odyssey"], "Dracula"),
        (["Aeneid", "?Ivanhoe", *HAD[1:]], None),
        (["Ivanhoe", "Utopia", "Aeneid", "Ramayana", "?Candide", *HAD[3:]], None),
    ],
    ids=[
        "one was taken out",
        "two next to each other",
        "next to the gap",
        "at the end",
        "at the start, with a new one before it",
        "with new ones before it",
    ],
)
async def test_it_is_still_that_book(rig, now, gone):  # noqa: F811
    assert await after(rig, now) == [t.strip("?") for t in now]
    for title in HAD:
        gone_or_not = CopyStatus.MISSING if title == gone else CopyStatus.ON_SHELF
        assert rig.status_of(title) == [gone_or_not], title


@pytest.mark.parametrize(
    ("now", "like"),
    [
        (["?Iliad", "Odyssey"], {}),
        (["?Iliad", "?Odyssey"], {}),
        (["Walden", "Hamlet", "?Dracula", "Faust", "Iliad", "Odyssey"], {}),
        (["Walden", "Hamlet", "Dracula", "?Faust", "Iliad", "Odyssey"], {}),
        (
            ["Walden", "Hamlet", "Dracula", "?Faust", "?Iliad", "Odyssey"],
            {"Faust": "Dracula", "Iliad": "Dracula"},
        ),
    ],
    ids=[
        "two taken out",
        "at the end",
        "next to new ones",
        "past new ones",
        "three that look alike",
    ],
)
async def test_it_may_have_moved_far(rig, now, like):  # noqa: F811
    now = [*LONG[:5], *now]
    assert await after(rig, now, LONG, like) == [t.strip("?") for t in now]


async def test_in_the_evening_everything_is_darker(rig):  # noqa: F811
    await rig.overview(shelf(LONG))
    await rig.scan(shelf(LONG))
    now = shelf([*LONG[:5], "?Iliad", "?Odyssey"])
    now.picture()[:] = now.picture() * 0.6
    await rig.scan(now)
    assert rig.shelf_titles("A-1-1") == [*LONG[:5], "Iliad", "Odyssey"]


async def test_next_to_one_that_was_never_read(rig):  # noqa: F811
    had = ["Ivanhoe", "Utopia", "Candide", "Dracula", "Faust", "?Iliad", "Odyssey"]
    now = ["Ivanhoe", "Utopia", "Candide", "Faust", "?Iliad", "?Odyssey"]
    assert await after(rig, now, had) == ["Ivanhoe", "Utopia", "Candide", "Faust", "?", "Odyssey"]


@pytest.mark.parametrize(
    ("now", "like"),
    [
        (["Ivanhoe", "Utopia", "?Ramayana", *HAD[3:]], {}),
        ([*HAD[:6], "?Aeneid"], {}),
        (["Ivanhoe", "Aeneid", "Ramayana", "?Candide", *HAD[3:]], {"Utopia": "Candide"}),
        (["Ivanhoe", "Utopia", "Candide", "?Faust", "Iliad", "Odyssey"], {"Dracula": "Faust"}),
    ],
    ids=["another in between", "a new one at the end", "like two of them", "like the one gone"],
)
async def test_it_is_left_unread_when_it_may_be_another(rig, now, like):  # noqa: F811
    assert await after(rig, now, like=like) == ["?" if t[0] == "?" else t for t in now]


@pytest.mark.parametrize(("words", "is_it"), [("Penguin Modern Classics", False), ("Homer", True)])
async def test_words_that_are_on_another_book(rig, words, is_it):  # noqa: F811
    await rig.overview(shelf(LONG))
    await rig.scan(shelf(LONG))
    moved = [
        replace(b, title=None, author=words) if b.title == "Iliad" else b
        for b in shelf([t for t in LONG if t != "Dracula"]).books
    ]
    await rig.scan(VirtualShelf(moved))
    assert ("Iliad" in rig.shelf_titles("A-1-1")) is is_it


async def test_a_photo_from_afar_does_not_guess(rig):  # noqa: F811
    await rig.overview(shelf(LONG))
    await rig.scan(shelf(LONG))
    now = [t.replace("Iliad", "?Iliad") for t in LONG if t != "Dracula"]
    await rig.overview(shelf(now), read=True)
    assert "Iliad" not in rig.shelf_titles("A-1-1")


async def test_what_was_guessed_from_afar_is_no_proof(rig):  # noqa: F811
    await rig.overview(shelf(LONG), read=True)
    await rig.scan(shelf([t.replace("Iliad", "?Iliad") for t in LONG if t != "Dracula"]))
    assert "Iliad" not in rig.shelf_titles("A-1-1")
