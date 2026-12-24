"""Small text helpers shared by the metadata adapters and the matcher.

Pure functions, no I/O: accent folding, language-code normalisation, year parsing and
light HTML stripping for descriptions.
"""

from __future__ import annotations

import html
import re
import unicodedata
from collections.abc import Collection

# Letters that Unicode decomposition does not reduce to ASCII on its own.
_SPECIAL_FOLDS = str.maketrans(
    {
        "\u00df": "ss",  # sharp s
        "\u00e6": "ae",
        "\u00c6": "AE",
        "\u0153": "oe",
        "\u0152": "OE",
        "\u00f8": "o",  # o with stroke
        "\u00d8": "O",
        "\u0111": "d",  # d with stroke
        "\u0110": "D",
        "\u0142": "l",  # l with stroke
        "\u0141": "L",
        "\u00fe": "th",  # thorn
        "\u00de": "Th",
        "\u00f0": "d",  # eth
        "\u00d0": "D",
        "\u0131": "i",  # dotless i
    }
)
_NON_WORD = re.compile(r"[\W_]+")

# MARC / ISO 639-2 (bibliographic and terminology) codes -> ISO 639-1.
_LANGUAGE_ALIASES: dict[str, str] = {
    "afr": "af",
    "ara": "ar",
    "baq": "eu",
    "bul": "bg",
    "cat": "ca",
    "ces": "cs",
    "chi": "zh",
    "cym": "cy",
    "cze": "cs",
    "dan": "da",
    "deu": "de",
    "dut": "nl",
    "ell": "el",
    "eng": "en",
    "epo": "eo",
    "est": "et",
    "eus": "eu",
    "fas": "fa",
    "fin": "fi",
    "fra": "fr",
    "fre": "fr",
    "ger": "de",
    "gle": "ga",
    "glg": "gl",
    "gre": "el",
    "heb": "he",
    "hin": "hi",
    "hrv": "hr",
    "hun": "hu",
    "ice": "is",
    "ind": "id",
    "isl": "is",
    "ita": "it",
    "jpn": "ja",
    "kor": "ko",
    "lat": "la",
    "lav": "lv",
    "lit": "lt",
    "may": "ms",
    "msa": "ms",
    "nld": "nl",
    "nno": "nn",
    "nob": "nb",
    "nor": "no",
    "per": "fa",
    "pol": "pl",
    "por": "pt",
    "ron": "ro",
    "rum": "ro",
    "rus": "ru",
    "slk": "sk",
    "slo": "sk",
    "slv": "sl",
    "sot": "st",
    "spa": "es",
    "srp": "sr",
    "swa": "sw",
    "swe": "sv",
    "tha": "th",
    "tsn": "tn",
    "tur": "tr",
    "ukr": "uk",
    "vie": "vi",
    "wel": "cy",
    "xho": "xh",
    "zho": "zh",
    "zul": "zu",
}
_LANGUAGE_CODE = re.compile(r"^[a-z]{2,3}$")
_YEAR = re.compile(r"(?<![\d-])(-?)(\d{4})(?!\d)")
_BLOCK_TAGS = re.compile(r"<\s*(?:br|/p|/div|/li)\s*/?\s*>", re.IGNORECASE)
_ANY_TAG = re.compile(r"<[^>]+>")
_BLANK_RUNS = re.compile(r"\n{3,}")
_SPACE_RUNS = re.compile(r"[ \t\u00a0]+")


def strip_diacritics(text: str) -> str:
    """Remove accents and fold special Latin letters: ``"Saša Stanišić"`` -> ``"Sasa Stanisic"``."""
    decomposed = unicodedata.normalize("NFKD", text.translate(_SPECIAL_FOLDS))
    return "".join(ch for ch in decomposed if not unicodedata.combining(ch))


def fold(text: str) -> str:
    """Normalise text for comparison.

    Strips accents, case-folds, maps ``&`` to ``and`` and turns every run of punctuation or
    whitespace into a single space. Letters of non-Latin scripts are kept.
    """
    folded = strip_diacritics(text).casefold().replace("&", " and ")
    return _NON_WORD.sub(" ", folded).strip()


def normalize_language(code: str | None) -> str | None:
    """Map a language code to ISO 639-1 where we know it.

    Accepts ISO 639-1 (``"en"``), MARC / ISO 639-2 (``"eng"``, ``"ger"``), Open Library
    paths (``"/languages/eng"``) and BCP 47 tags (``"en-GB"``). Unknown but well-formed
    codes are returned lower-cased; anything else gives ``None``.
    """
    if not code:
        return None
    value = code.strip().rsplit("/", 1)[-1].lower().replace("_", "-").split("-", 1)[0]
    if not _LANGUAGE_CODE.match(value):
        return None
    return _LANGUAGE_ALIASES.get(value, value)


def parse_year(value: str | int | None) -> int | None:
    """Pull a four-digit year out of a date string.

    Handles ``"1988"``, ``"October 1, 1988"``, ``"2005-05-01"`` and Wikidata's
    ``"-0800-01-01T00:00:00Z"`` (800 BCE gives ``-800``).
    """
    if value is None:
        return None
    if isinstance(value, int):
        return value
    match = _YEAR.search(value)
    if not match:
        return None
    year = int(match.group(2))
    return -year if match.group(1) else year


_ROMAN = re.compile(r"^(x{0,3})(ix|iv|v?i{0,3})$")
_NUMBER = re.compile(r"\d+(?:[.,]\d+)?")
_WORD_NUMBERS = {
    word: float(i)
    for i, words in enumerate(
        [
            (),
            ("one", "first"),
            ("two", "second"),
            ("three", "third"),
            ("four", "fourth"),
            ("five", "fifth"),
            ("six", "sixth"),
            ("seven", "seventh"),
            ("eight", "eighth"),
            ("nine", "ninth"),
            ("ten", "tenth"),
            ("eleven", "eleventh"),
            ("twelve", "twelfth"),
        ]
    )
    for word in words
}


def ordinal_number(position: str | None) -> float | None:
    """Numeric value of a series ordinal: ``"3"``, ``"3.5"``, ``"Book Two"``, ``"IV"``."""
    if not position:
        return None
    if match := _NUMBER.search(position):
        return float(match.group().replace(",", "."))
    for token in fold(position).split():
        if token in _WORD_NUMBERS:
            return _WORD_NUMBERS[token]
        if _ROMAN.match(token):
            return float(_roman_value(token))
    return None


def _roman_value(token: str) -> int:
    values = {"i": 1, "v": 5, "x": 10}
    total = 0
    for current, following in zip(token, [*token[1:], ""], strict=True):
        value = values[current]
        total += -value if following and values[following] > value else value
    return total


def strip_html(text: str) -> str:
    """Turn a lightly formatted HTML description into plain text."""
    with_breaks = _BLOCK_TAGS.sub("\n", text)
    plain = html.unescape(_ANY_TAG.sub("", with_breaks))
    lines = [_SPACE_RUNS.sub(" ", line).strip() for line in plain.splitlines()]
    return _BLANK_RUNS.sub("\n\n", "\n".join(lines)).strip()


def unique(values: list[str]) -> list[str]:
    """Drop duplicates and empty strings, keeping first-seen order."""
    seen: set[str] = set()
    result: list[str] = []
    for value in values:
        if value and value not in seen:
            seen.add(value)
            result.append(value)
    return result


# -------------------------------------------------------------------------- descriptions

_LINK = re.compile(r"\[([^\]]+)\]\([^)]*\)|\[([^\]]+)\]\[\d+\]")
_FOOTNOTE = re.compile(r"^\s*\[\d+\]:.*$", re.MULTILINE)
# A "source" line and all below it, but not "a source of tension" or "resourceful".
_SOURCE = re.compile(
    r"\n-{3,}.*|[(\[]+source\b.*|(?:^|(?<=[.!?\"\u201d]) )\W*source ?:.*|\*{3,}.*",
    re.IGNORECASE | re.DOTALL | re.MULTILINE,
)
_HTML = re.compile(r"</?[a-zA-Z][^>]*>")
SHORTEST_ABOUT = 25  # anything shorter ("a novel") says nothing
# Ends on a stub or on a word no sentence ends with, without a full stop.
_CUT_OFF = re.compile(
    r"(?:\s|^)(?:\w{1,2}|the|and|for|his|her|its|their|from|with|that|which|who|when|was|were|has|had"
    r"|into|but)$",
    re.IGNORECASE,
)
_SENTENCE_END = re.compile(r"[.!?…][\"\u201d\u2019)]*(?=\s|$)")
# "…to an end.Taking us from": the source lost the space or the line break between the two.
_GLUED = re.compile(r"(?<=[a-z\d.][.!?…])(?=[A-Z][a-z])")
_PRINTING = re.compile(r"\s*From the [\w ]{0,20}(?:Hardcover|Paperback) edition\.?$")
_MARK = re.compile(r"\\?\[\d+\\?\]")  # a footnote that is not there
# What a shop says about its own printing, or a list instead of a text.
_ADVERT = re.compile(
    r"\be-?books?\b|[£$€]\s?\d[\d.,]*[.,]\d\d\b|\balso contained in\b|\bcontained in:",
    re.IGNORECASE,
)
# The small words that tell a language by themselves, few of them shared.
_SMALL = {
    "en": "the and of to is that with his her was for who it",
    "af": "nie het sy haar wat die 'n vir hulle word maar",
    "nl": "niet het een zijn van dat wordt voor haar maar naar",
    "de": "und der die das nicht ist ein eine mit von sich",
    "fr": "les des une dans est qui pour sur avec son elle",
    "es": "los las una que por con del para su como más",
    "it": "gli una che per con del della sono nel suo",
    "pt": "os uma que por com não para seu mais dos",
}
_SMALL_WORDS = {language: frozenset(words.split()) for language, words in _SMALL.items()}


def language_of(text: str) -> str | None:
    """The language of a piece of prose, by its small words; None when that isn't clear."""
    words = re.findall(
        r"'n\b|[^\W\d_]+", text.lower().replace("\u2019", "'").replace("\u00b4", "'")
    )
    counts = {lang: sum(w in small for w in words) for lang, small in _SMALL_WORDS.items()}
    first, second = sorted(counts, key=lambda lang: -counts[lang])[:2]
    clear = counts[first] >= max(4, 0.08 * len(words)) and counts[first] > 1.2 * counts[second]
    return first if clear else None


def _without_lists(text: str) -> str:
    """Volumes of the series, "Followed by", a slogan: short lines after the last sentence."""
    lines = text.split("\n")
    while len(lines) > 1 and len(lines[-1]) < 70 and not _SENTENCE_END.search(lines[-1]):
        lines.pop()
    return "\n".join(lines).rstrip() if _SENTENCE_END.search(lines[-1]) else text


def about_in(text: str | None, languages: Collection[str | None]) -> str | None:
    """The prose of a description, if somebody who reads these ``languages`` or English can read it.

    Open Library keeps one description per work, now and then that of a translation."""
    plain = plain_text(text)
    return plain if plain and language_of(plain) in {None, "en", *languages} else None


def in_one_script(text: str) -> bool:
    """Without stray letters of another script, which come of a wrong encoding."""
    letters = [ch for ch in text if unicodedata.category(ch) in {"Lu", "Ll", "Lo"}]
    strange = sum(ch > "\u024f" and "LATIN" not in unicodedata.name(ch, "") for ch in letters)
    return strange in {0, len(letters)}


def is_about_the_book(text: str) -> bool:
    return not _ADVERT.search(text) and in_one_script(text)


def plain_text(text: str | None) -> str | None:
    """Open Library descriptions carry markdown, links and "source" lines; keep the prose."""
    if not text:
        return None
    text = _FOOTNOTE.sub("", text)
    text = _SOURCE.sub("", text)
    text = _MARK.sub("", _LINK.sub(lambda m: m[1] or m[2], text))
    text = _HTML.sub("", text).replace("**", "").replace("__", "").replace("\r", "")
    text = re.sub(r"[ \t]+", " ", text)
    text = re.sub(r"\n{3,}", "\n\n", text).strip(" \n*_-")
    text = _PRINTING.sub("", _GLUED.sub(" ", text))
    if _CUT_OFF.search(text):
        # The source itself stops in the middle of a word: end at the last whole sentence.
        ends = [m.end() for m in _SENTENCE_END.finditer(text)]
        text = text[: ends[-1]].rstrip() if ends else ""
    text = _without_lists(text)
    return text if len(text) >= SHORTEST_ABOUT else None


# A remark between cataloguers, or nothing but where to look somebody up.
_CATALOGUER = re.compile(
    r"\bmishmash\b|\bfor matching purposes\b|\bduplicate (?:record|author|entry)\b"
    r"|\bmultiple authors\b|\bworks by (?:an? )?undated\b",
    re.IGNORECASE,
)
_BARE_LINK = re.compile(r"https?://\S+")
_CREDIT = re.compile(r"[\s(*\u2013\u2014-]*(?:from )?\bwikipedia\b[\s)*.]*$", re.IGNORECASE)
_LOST_MARK = re.compile(r"(?<=[a-z][.!?])\d{1,2}$")  # "historical novels.1"


def bio_in(text: str | None, languages: Collection[str | None]) -> str | None:
    """What is told about an author, for somebody who reads these ``languages`` or English."""
    plain = about_in(_BARE_LINK.sub("", text or ""), languages)
    if not plain or _CATALOGUER.search(plain):
        return None
    told = _LOST_MARK.sub("", _CREDIT.sub("", plain))
    if told.count('"') % 2:  # quoted as a whole, and the other end was at the credit or lost
        told = told.strip('"') if told[0] == '"' or told[-1] == '"' else told + '"'
    elif told[0] == told[-1] == '"' and told.count('"') != 2:
        told = told[1:-1]
    return told if len(told) >= SHORTEST_ABOUT else None
