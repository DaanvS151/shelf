"""When two titles are the same book: articles, subtitles, series in brackets, volume numbers."""

import pytest

from shelf.domain.types import BookCandidate
from shelf.metadata.matching import author_similarity, same_work
from shelf.services.lens import bare_title


def same_book(one: str, other: str) -> bool:
    """Whether two sources mean the same book by one author, whichever is asked first."""
    a = BookCandidate(source="openlibrary", title=one, authors=["A. Writer"])
    b = BookCandidate(source="wikidata", title=other, authors=["A. Writer"])
    assert same_work(a, b) == same_work(b, a)
    return same_work(a, b)


@pytest.mark.parametrize(
    ("catalogued", "called"),
    [
        ("Midnight Tides (Malazan Book of the Fallen, Book 5)", "Midnight Tides"),
        ("Dune (Dune Chronicles #1)", "Dune"),
        ("Storm Front (The Dresden Files, vol. 1)", "Storm Front"),
        ("The Eye of the World (Book One of The Wheel of Time)", "The Eye of the World"),
        ("Magician (Riftwar series)", "Magician"),
        # Brackets that belong to the title, or are all there is.
        ("I Am America (And So Can You!)", "I Am America (And So Can You!)"),
        ("(Book 5)", "(Book 5)"),
        ("Dune", "Dune"),
    ],
)
def test_the_series_in_brackets_is_not_part_of_the_title(catalogued, called):
    assert bare_title(catalogued) == called


@pytest.mark.parametrize(
    ("one", "other"),
    [
        ("The Hobbit", "HOBBIT"),
        ("Hobbit, The", "The Hobbit"),
        ("'n Droë wit seisoen", "Droe Wit Seisoen"),
        ("Die Swerfjare van Poppie Nongena", "Swerfjare van Poppie Nongena"),
        ("Het Achterhuis", "Achterhuis"),
        ("Le Petit Prince", "Petit Prince"),
        ("Sapiens", "Sapiens: A Brief History of Humankind"),
        ("Frankenstein", "Frankenstein; or, The Modern Prometheus"),
        ("Dune", "Dune (Dune Chronicles, Book 1)"),
        ("Catch-22", "Catch 22"),
        ("The Green Mile: Part Two", "The Green Mile: Part 2"),
        ("The Glass Heron: Volume II", "The Glass Heron: Volume 2"),
        ("The Colour Purple", "The Color Purple"),
    ],
)
def test_one_book_however_it_is_written(one, other):
    assert same_book(one, other)


@pytest.mark.parametrize(
    ("one", "other"),
    [
        ("Dune", "Dune Messiah"),
        ("The Lord of the Rings", "The Lord of the Flies"),
        ("The Green Mile: Part One", "The Green Mile: Part Two"),
        ("The Glass Heron: Volume I", "The Glass Heron: Volume II"),
        ("Henry IV, Part 1", "Henry IV, Part 2"),
        ("World Book Encyclopedia 12", "World Book Encyclopedia 13"),
        ("Emma", "Gemma"),
        ("Brighton Rock", "Brighton Rock and Other Stories"),
    ],
)
def test_two_books_however_alike(one, other):
    assert not same_book(one, other)


@pytest.mark.parametrize(
    ("one", "other"),
    [
        ("The Lord of the Rings: The Two Towers", "The Lord of the Rings: The Return of the King"),
        ("A Song of Ice and Fire: A Clash of Kings", "A Song of Ice and Fire: A Storm of Swords"),
        ("Star Wars: Heir to the Empire", "Star Wars: Dark Force Rising"),
    ],
)
def test_two_volumes_catalogued_under_their_series(one, other):
    assert not same_book(one, other)


@pytest.mark.parametrize(
    ("spine", "catalogue"),
    [
        ("TOLKIEN", "J. R. R. Tolkien"),
        ("JRR TOLKIEN", "John Ronald Reuel Tolkien"),
        ("Le Guin, Ursula K.", "Ursula K. Le Guin"),
        ("C J LANGENHOVEN", "C. J. Langenhoven"),
        ("Emile Zola", "Émile Zola"),
        ("Dalene Mathee", "Dalene Matthee"),
    ],
)
def test_one_writer_however_the_spine_spells_it(spine, catalogue):
    assert author_similarity(spine, catalogue) >= 0.9


@pytest.mark.parametrize(
    ("one", "other"),
    [
        ("Christopher Tolkien", "J. R. R. Tolkien"),
        ("Tabitha King", "Stephen King"),
        ("Martin Amis", "Kingsley Amis"),
        ("Brian Herbert", "Frank Herbert"),
    ],
)
def test_relatives_are_not_the_same_writer(one, other):
    assert author_similarity(one, other) < 0.75
