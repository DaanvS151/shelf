"""Which printing's cover to show."""

from shelf.metadata.openlibrary import EditionRecord
from shelf.services.enrich import covers_like_ours


def edition(title: str, publisher: str, language: str | None, cover: int) -> EditionRecord:
    return EditionRecord(title, [publisher], [language] if language else [], [cover])


NIGHT_CIRCUS = [
    edition("El circo de la noche", "Umbriel", "es", 1),
    edition("Night Circus", "Knopf Doubleday", "en", 2),
    edition("The Night Circus", "Vintage Classics", None, 3),
    edition("The Night Circus", "Harvill Secker", "en", 4),
    edition("Il circo della notte", "Bur", None, 5),
]


def test_our_own_printing_comes_first_and_translations_never():
    assert covers_like_ours(NIGHT_CIRCUS, "The Night Circus", "en", "Harvill Secker") == [4, 2, 3]
    assert covers_like_ours(NIGHT_CIRCUS, "The Night Circus", None, None) == [2, 3, 4]


def test_same_title_in_another_language_is_left_out():
    editions = [edition("Lolita", "Anagrama", "es", 1), edition("Lolita", "Penguin", "en", 2)]
    assert covers_like_ours(editions, "Lolita", "en", "Penguin Classics") == [2]
    assert covers_like_ours([], "Lolita", "en", None) == []
