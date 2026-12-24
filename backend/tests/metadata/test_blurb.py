"""Descriptions from a catalogue, without what a publisher put in to sell the book."""

import pytest

from shelf.metadata.blurb import synopsis, without_selling

EGG = "A boy finds a dragon's egg in the woods."


@pytest.mark.parametrize(
    "selling",
    [
        "The #1 New York Times bestseller.",
        "Winner of the Booker Prize.",
        "It has sold over ten million copies in forty languages.",
        "Jane Doe is the award-winning author of ten novels. She lives in Kent.",
        "From the bestselling author of The Kite Runner comes a story about Kabul.",
        "The novel has been made into a film with Kate Winslet. It was filmed in Wales.",
        "NOW A MAJOR MOTION PICTURE!",
        "DRAGONS WAKE . . . empires fall.",
        "This edition has a new introduction by Zadie Smith.",
        "Paperback, £7.99. Ages 8-12.",
        "E-book extra: a map of the woods.",
        "\u201cA gripping tale. I loved it.\u201d \u2014Lee Child",
        '"Brilliant." --The Guardian',
        "A stunning novel from one of our most original storytellers.",
        "With its dazzling prose, The Egg House is a must-read.",
        "'n Meesterwerk van een van ons mees geliefde skrywers.",
        "Die roman is verfilm en 100 000 eksemplare is verkoop.",
    ],
)
def test_what_sells_goes(selling):
    for text in (f"{selling}\n\n{EGG}", f"{EGG} {selling}"):
        assert without_selling(text, "The Egg House", ["Jane Doe"]) == EGG


@pytest.mark.parametrize(
    "story",
    [
        "Anna wins the prize for the best cake in the village, and her rival is found dead.",
        "The award was never collected. Forty years later a letter arrives.",
        "Evelyn, a retired film star, tells her life to an unknown journalist.",
        "A film crew arrives in the valley. They want to make a movie about the murder.",
        "Bestselling novelist Paul Sheldon wakes up in a strange bed, with both his legs broken.",
        "When her memoir becomes a bestseller, Grace has to explain it to her family.",
        "Joe is about to receive the Nobel Prize in Stockholm. His wife decides to leave him.",
        "Kate dreams of a Pulitzer Prize. Then her editor is shot.",
        "A rare first edition of Don Quixote is stolen. Only two copies exist.",
        "The story behind the making of the film, with the casting and the shooting of it.",
        "Tom is a brilliant surgeon. His wife is a remarkable woman with a secret.",
        "In this house, nobody sleeps. In his last book, the monk left a warning.",
        "He is the greatest thief of all time. Nobody has ever seen his face.",
        "Tom works under-cover. He has one source: a drunk policeman.",
        "\u201cI won the prize,\u201d said Anna. \u201cNobody knew.\u201d She put down the medal.",
        "London, 1888. Dr. Watson meets Mr. Holmes in St. James's Street.",
        "Anna erf 'n plaas. Sy wen die prys vir die beste wyn, maar haar broer wil verkoop.",
        "Hy is 'n bekroonde skrywer wat nie meer kan skryf nie. Sy vrou weet hoekom.",
    ],
)
def test_a_prize_or_a_film_in_the_story_stays(story):
    assert without_selling(story, "The Egg House", ["Jane Doe"]) == story


@pytest.mark.parametrize(
    ("raw", "told"),
    [
        (
            "In this stunning sequel, Kvothe leaves to look for the men who killed his parents.",
            "Kvothe leaves to look for the men who killed his parents.",
        ),
        (
            "Winner of the Pulitzer Prize this novel tells of a mutiny aboard a minesweeper.",
            "This novel tells of a mutiny aboard a minesweeper.",
        ),
        (
            "A spellbinding novel, from the Booker Prize--winning author of Possession, that spans"
            " the Victorian era.",
            "A novel that spans the Victorian era.",
        ),
        (
            "An unforgettable, deeply moving story of a poet who is in prison for murder.",
            "A story of a poet who is in prison for murder.",
        ),
        (
            "Praised by such poets as W. H. Auden, Richard Hughes and C. S. Lewis, this story of a"
            " ring is told in three books. Frodo has to destroy the last one.",
            "Frodo has to destroy the last one.",
        ),
        (
            "In Public Enemies, bestselling author Jane Doe tells how the FBI caught Dillinger.",
            "In Public Enemies, author Jane Doe tells how the FBI caught Dillinger.",
        ),
        (
            "'n Onvergeetlike roman oor twee broers. Jan en Piet boer in die Karoo.",
            "'n Roman oor twee broers. Jan en Piet boer in die Karoo.",
        ),
    ],
)
def test_a_part_of_a_sentence_goes_when_the_rest_stands(raw, told):
    assert synopsis(raw, "openlibrary", "The Egg House", ["Jane Doe"], ["af"]) == (
        told,
        "openlibrary-shortened",
    )


def test_a_sentence_that_leans_on_a_cut_one_goes_too():
    raw = f"{EGG} The acclaimed novelist Jane Doe returns with a new hero. He is a dentist."
    assert without_selling(raw, "The Egg House", ["Jane Doe"]) == EGG


def test_where_a_synopsis_is_from():
    def of(text):
        return synopsis(text, "openlibrary", "The Egg House", ["Jane Doe"], ["en"])

    assert of(EGG) == (EGG, "openlibrary")
    assert of(f'"{EGG}"--Publisher description.') == (EGG, "openlibrary")
    assert of(f"{EGG} A brilliant novel.") == (EGG, "openlibrary-shortened")
    assert of("A brilliant novel. Winner of the Booker Prize.") == (None, None)
    assert of("Also contained in:\n\n- [Eggs](https://openlibrary.org/works/OL1W)") == (None, None)
    assert of("The raven --\nThe gold bug --\nThe bells and other poems.") == (None, None)
