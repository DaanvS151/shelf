"""ISBN utilities: cleaning, checksum validation, ISBN-10 <-> ISBN-13 conversion, and
pulling ISBNs out of noisy spine or cover text.

Pure functions, no I/O. "Valid" always means the checksum is right (and, for ISBN-13, that
the prefix is 978 or 979); it does not mean the number was ever assigned to a book.

Spine text is messy. Real examples from the shelves this app was built for:

- old Penguins print ``ISBN 0 14 00.3094 8`` (spaces and a dot inside the number);
- Dover prints ``0-486-29765-9`` or ``Dover 0-486-27802-6``.

:func:`extract_isbns` handles these by splitting the text into runs of digit groups and
looking for group-aligned windows of 10 or 13 digits that pass the checksum.
"""

from __future__ import annotations

import re
from collections.abc import Iterator
from typing import Literal

_LABEL = re.compile(r"ISBN(?:[\s-]?1[03](?!\d))?\s*[:#]?", re.IGNORECASE)
_NOT_ISBN_CHAR = re.compile(r"[^0-9X]")
# Separators seen inside printed ISBNs: spaces, hyphens, dots, middle dot, Unicode dashes.
_SEP = r"[\s\-.\u00b7\u2010-\u2015\u2212]"
_RUN = re.compile(rf"\d+(?:{_SEP}{{1,2}}\d+)*(?:{_SEP}{{0,2}}[Xx](?![A-Za-z]))?")
_GROUP = re.compile(r"\d+|[Xx]")
_BOOKLAND = re.compile(r"97[89]")

# Allowed part lengths of a hyphenated ISBN (registration group, registrant, publication).
_GROUP_LENGTHS = range(1, 6)
_REGISTRANT_LENGTHS = range(1, 8)
_PUBLICATION_LENGTHS = range(1, 7)


def clean_isbn(raw: str) -> str:
    """Strip labels, separators and anything else that is not a digit or ``X``.

    ``"ISBN-13: 978-0-14-032872-1"`` -> ``"9780140328721"``. No validation is done.
    """
    without_label = _LABEL.sub("", raw)
    return _NOT_ISBN_CHAR.sub("", without_label.upper())


def isbn10_check_digit(first9: str) -> str:
    """Return the ISBN-10 check character (``0``-``9`` or ``X``) for nine digits."""
    if len(first9) != 9 or not first9.isdigit():
        raise ValueError(f"need exactly 9 digits, got {first9!r}")
    total = sum((10 - i) * int(d) for i, d in enumerate(first9))
    check = (11 - total % 11) % 11
    return "X" if check == 10 else str(check)


def isbn13_check_digit(first12: str) -> str:
    """Return the ISBN-13 (EAN-13) check digit for twelve digits."""
    if len(first12) != 12 or not first12.isdigit():
        raise ValueError(f"need exactly 12 digits, got {first12!r}")
    total = sum(int(d) * (3 if i % 2 else 1) for i, d in enumerate(first12))
    return str((10 - total % 10) % 10)


def is_valid_isbn10(raw: str) -> bool:
    """True if ``raw`` cleans to ten characters with a correct ISBN-10 checksum."""
    isbn = clean_isbn(raw)
    if len(isbn) != 10 or not isbn[:9].isdigit():
        return False
    return isbn10_check_digit(isbn[:9]) == isbn[9]


def is_valid_isbn13(raw: str) -> bool:
    """True if ``raw`` cleans to a 978/979-prefixed 13-digit number with a correct checksum."""
    isbn = clean_isbn(raw)
    if len(isbn) != 13 or not isbn.isdigit() or not isbn.startswith(("978", "979")):
        return False
    return isbn13_check_digit(isbn[:12]) == isbn[12]


def is_valid_isbn(raw: str) -> bool:
    """True if ``raw`` is a valid ISBN-10 or ISBN-13."""
    return is_valid_isbn10(raw) or is_valid_isbn13(raw)


def normalize_isbn(raw: str | None) -> str | None:
    """Return the cleaned ISBN (10 or 13 characters, as given) if valid, else ``None``."""
    if not raw:
        return None
    isbn = clean_isbn(raw)
    return isbn if is_valid_isbn(isbn) else None


def to_isbn13(raw: str | None) -> str | None:
    """Return the ISBN-13 form of a valid ISBN-10 or ISBN-13, else ``None``.

    This is the canonical form used for comparisons across the app.
    """
    isbn = normalize_isbn(raw)
    if isbn is None:
        return None
    if len(isbn) == 13:
        return isbn
    body = "978" + isbn[:9]
    return body + isbn13_check_digit(body)


def to_isbn10(raw: str | None) -> str | None:
    """Return the ISBN-10 form, or ``None`` if invalid or 979-prefixed (no ISBN-10 exists)."""
    isbn = normalize_isbn(raw)
    if isbn is None:
        return None
    if len(isbn) == 10:
        return isbn
    if not isbn.startswith("978"):
        return None
    return isbn[3:12] + isbn10_check_digit(isbn[3:12])


def split_isbns(values: list[str]) -> tuple[list[str], list[str]]:
    """Split a mixed list into ``(isbn13s, isbn10s)``: valid values only, deduplicated."""
    isbn13: list[str] = []
    isbn10: list[str] = []
    for value in values:
        isbn = normalize_isbn(value)
        if isbn is None:
            continue
        target = isbn13 if len(isbn) == 13 else isbn10
        if isbn not in target:
            target.append(isbn)
    return isbn13, isbn10


def extract_isbns(text: str) -> list[str]:
    """Find checksum-valid ISBNs in free text (spine/cover OCR) as canonical ISBN-13s.

    Results are deduplicated and keep the order they appear in. An ISBN-10 is only accepted
    when its digit groups add up to exactly ten digits, so long numbers (prices, dates,
    barcodes) are not mined for lucky checksums.
    """
    found: list[str] = []
    for run in _RUN.finditer(_LABEL.sub("\n", text)):
        for isbn in _isbns_in_run(_GROUP.findall(run.group())):
            isbn13 = to_isbn13(isbn)
            if isbn13 and isbn13 not in found:
                found.append(isbn13)
    return found


def _isbns_in_run(groups: list[str]) -> Iterator[str]:
    """Yield valid ISBNs made of consecutive digit groups, leftmost-longest first."""
    start = 0
    while start < len(groups):
        match = _window_at(groups, start)
        if match is not None:
            isbn, end = match
            yield isbn
            start = end
            continue
        yield from _embedded_isbn13s(groups[start])
        start += 1


def _window_at(groups: list[str], start: int) -> tuple[str, int] | None:
    """Return ``(isbn, next_index)`` for the longest valid ISBN starting at ``groups[start]``."""
    if groups[start] in ("X", "x"):
        return None
    digits = ""
    best: tuple[str, int] | None = None
    for index in range(start, len(groups)):
        group = groups[index].upper()
        if group == "X":
            if len(digits) == 9 and is_valid_isbn10(digits + "X"):
                best = (digits + "X", index + 1)
            break
        digits += group
        if len(digits) == 10 and is_valid_isbn10(digits):
            best = (digits, index + 1)
        elif len(digits) == 13 and is_valid_isbn13(digits):
            return digits, index + 1
        if len(digits) >= 13:
            break
    return best


def _embedded_isbn13s(group: str) -> Iterator[str]:
    """Yield ISBN-13s hidden in one long unbroken digit string (e.g. a barcode plus add-on)."""
    if len(group) <= 13:
        return
    for match in _BOOKLAND.finditer(group):
        candidate = group[match.start() : match.start() + 13]
        if is_valid_isbn13(candidate):
            yield candidate


def hyphenation_variants(raw: str, *, form: Literal[10, 13] | None = None) -> list[str]:
    """Every syntactically possible hyphenated spelling of an ISBN.

    Some catalogues (notably Wikidata) store ISBNs hyphenated, and the correct hyphenation
    depends on registration-agency range tables. Instead of shipping those tables we list
    every split the format allows (24 per form); exactly one of them is the real one.
    ``form`` restricts the output to ISBN-10 or ISBN-13 spellings (default: both).
    Returns ``[]`` for an invalid ISBN.
    """
    variants: list[str] = []
    isbn13 = to_isbn13(raw)
    if isbn13 is not None and form in (None, 13):
        variants += [f"{isbn13[:3]}-{body}-{isbn13[12]}" for body in _body_splits(isbn13[3:12])]
    isbn10 = to_isbn10(raw)
    if isbn10 is not None and form in (None, 10):
        variants += [f"{body}-{isbn10[9]}" for body in _body_splits(isbn10[:9])]
    return variants


def _body_splits(body: str) -> list[str]:
    """Split nine digits into group-registrant-publication in every allowed way."""
    splits: list[str] = []
    for group_len in _GROUP_LENGTHS:
        for registrant_len in _REGISTRANT_LENGTHS:
            publication_len = len(body) - group_len - registrant_len
            if publication_len not in _PUBLICATION_LENGTHS:
                continue
            group = body[:group_len]
            registrant = body[group_len : group_len + registrant_len]
            publication = body[group_len + registrant_len :]
            splits.append(f"{group}-{registrant}-{publication}")
    return splits


# Who gave out the numbers that begin like this, as catalogues tell. 978-0-620 is left out: those
# are given to anybody who publishes a book of their own.
_PUBLISHERS = {
    "9780624": "Tafelberg",
    "97807981": "Human & Rousseau",
    "978086486": "David Philip",
    "97814152": "Penguin Random House South Africa",
    "97814314": "Jacana",
    "97814853": "Protea Boekhuis",
    "97814859": "Penguin Random House South Africa",
    "978186842": "Jonathan Ball",
    "978186919": "Protea Boekhuis",
}


def publisher_of(raw: str | None) -> str | None:
    """The South African publisher that a number belongs to, when that is one of the known ones."""
    isbn13 = to_isbn13(raw) or ""
    return next((name for start, name in _PUBLISHERS.items() if isbn13.startswith(start)), None)
