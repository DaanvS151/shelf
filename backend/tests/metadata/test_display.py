"""Turning catalogue spellings into what people expect to see."""

import pytest

from shelf.metadata.matching import display_title, main_authors, spine_line, tidy_author


@pytest.mark.parametrize(
    ("read", "catalogued", "language", "shown"),
    [
        ("THE IMMORTALITY GENE", "The immortality gene", "en", "The Immortality Gene"),
        ("DA VINCI CODE", "The Da Vinci Code", "en", "The Da Vinci Code"),
        ("Clash of Kings", "A Clash of Kings", "en", "A Clash of Kings"),
        ("Kringe in 'n Bos", "Kringe in 'n bos", "af", "Kringe in 'n Bos"),
        (None, "KRINGE IN 'N BOS", "af", "Kringe in 'n bos"),
        (None, "Tales from King Arthur (Wordsworth)", "en", "Tales from King Arthur"),
        (None, "the age Of radiance: the epic rise", "en", "The Age of Radiance: The Epic Rise"),
        (
            None,
            "Cannery Row / of Mice and Men / the Moon Is Down",
            "en",
            "Cannery Row / Of Mice and Men / The Moon Is Down",
        ),
        (None, "What are you looking at?", "en", "What Are You Looking At?"),
        (
            "THE AGE OF RADIANCE",
            "The age of radiance the epic rise and dramatic fall of the atomic era",
            "en",
            "The Age of Radiance",
        ),
        ("Frankenstein", "Frankenstein; Or, the Modern Prometheus", "en", "Frankenstein"),
        (
            "The Lord of the Rings",
            "The Lord of the Rings: The Return of the King",
            "en",
            "The Lord of the Rings: The Return of the King",
        ),
        ("Mark Twain", "Mark Twain: Novels", "en", "Mark Twain: Novels"),
        (None, "F. Scott Fitzgerald : Classic Works", "en", "F. Scott Fitzgerald: Classic Works"),
        (None, 'Condensations. Contains "Les Miserables" by Hugo', "en", "Condensations"),
    ],
)
def test_display_title(read, catalogued, language, shown):
    assert display_title(read, catalogued, language) == shown


@pytest.mark.parametrize(
    ("raw", "shown"),
    [
        ("Kaplan, Alexander.", "Alexander Kaplan"),
        ("KATHRYN BONELLA", "Kathryn Bonella"),
        ("Austen, Jane, 1775-1817", "Jane Austen"),
        ("J. R. R. TOLKIEN", "J. R. R. Tolkien"),
        ("Martin Luther King Jr.", "Martin Luther King Jr"),
        ("Homer", "Homer"),
        ("VI KEELAND", "Vi Keeland"),
        ("POPE PIUS XI", "Pope Pius XI"),
        ("Ursula K. Le Guin", "Ursula K. Le Guin"),
        ("Dr. Peter J. D'Adamo", "Peter J. D'Adamo"),
        ("Dr. Seuss", "Dr. Seuss"),
    ],
)
def test_tidy_author(raw, shown):
    assert tidy_author(raw) == shown


def test_main_authors_leaves_out_translators_and_typos():
    assert main_authors(["Leo Tolstoy"], ["Leo Tolstoy", "Phillip Breen"]) == ["Leo Tolstoy"]
    assert main_authors(["Brooks"], ["Terry Brooks", "Terry Brroks"]) == ["Terry Brooks"]
    assert main_authors(["Jordan", "Sanderson"], ["Robert Jordan", "Brandon Sanderson"]) == [
        "Robert Jordan",
        "Brandon Sanderson",
    ]
    assert main_authors([], ["George Eliot", "R. Landor", "S. Saunders"]) == ["George Eliot"]
    assert main_authors(["Mikro"], []) == ["Mikro"]


@pytest.mark.parametrize(
    ("spine", "line"),
    [
        ("GRAHAM GREENE | Heinemann", "Graham Greene, Heinemann"),
        ("J.R.R. TOLKIEN | THE HOBBIT", "J.R.R. Tolkien, The Hobbit"),
        ("T.S. ELIOT | FABER", "T.S. Eliot, Faber"),
        ("HENRY VIII | O'BRIEN", "Henry VIII, O'Brien"),
        ("WORLD WAR II", "World War II"),
        ("THE WIVES OF HENRY VIII'S COURT", "The Wives of Henry VIII's Court"),
        ("I'LL MIX IT, DON'T", "I'll Mix It, Don't"),
        ("L\u2019\u00c9TRANGER", "L\u2019\u00c9tranger"),
        ("KRINGE IN 'N BOS", "Kringe in 'n Bos"),
    ],
)
def test_a_spine_without_the_shouting(spine, line):
    assert spine_line(spine) == line
