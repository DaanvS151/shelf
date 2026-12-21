import pytest

from shelf.metadata.isbn import (
    clean_isbn,
    extract_isbns,
    hyphenation_variants,
    is_valid_isbn,
    is_valid_isbn10,
    is_valid_isbn13,
    isbn10_check_digit,
    isbn13_check_digit,
    normalize_isbn,
    split_isbns,
    to_isbn10,
    to_isbn13,
)


@pytest.mark.parametrize(
    ("raw", "expected"),
    [
        ("ISBN-13: 978-0-14-032872-1", "9780140328721"),
        ("ISBN 0 14 00.3094 8", "0140030948"),
        ("0-8044-2957-x", "080442957X"),
        ("isbn10: 0-486-29765-9", "0486297659"),
    ],
)
def test_clean_isbn(raw: str, expected: str) -> None:
    assert clean_isbn(raw) == expected


def test_check_digits() -> None:
    assert isbn10_check_digit("014003094") == "8"
    assert isbn10_check_digit("080442957") == "X"
    assert isbn13_check_digit("978014032872") == "1"
    with pytest.raises(ValueError):
        isbn10_check_digit("12345")


@pytest.mark.parametrize(
    "isbn",
    ["0140030948", "0 14 02.5027 1", "0-486-29765-9", "0-486-27802-6", "080442957X"],
)
def test_valid_isbn10(isbn: str) -> None:
    assert is_valid_isbn10(isbn)
    assert is_valid_isbn(isbn)


@pytest.mark.parametrize("isbn", ["0140030947", "014003094", "X140030948", "01400309488"])
def test_invalid_isbn10(isbn: str) -> None:
    assert not is_valid_isbn10(isbn)


def test_isbn13_validation() -> None:
    assert is_valid_isbn13("978-0-14-032872-1")
    assert not is_valid_isbn13("9780140328722")  # bad checksum
    assert not is_valid_isbn13("1230140328721")  # not a Bookland (978/979) prefix


def test_normalize_isbn() -> None:
    assert normalize_isbn(" 0-14-003094-8 ") == "0140030948"
    assert normalize_isbn("978-0-14-032872-1") == "9780140328721"
    assert normalize_isbn("0140030947") is None
    assert normalize_isbn(None) is None
    assert normalize_isbn("") is None


def test_conversion_round_trip() -> None:
    assert to_isbn13("0-14-003094-8") == "9780140030945"
    assert to_isbn10("9780140030945") == "0140030948"
    assert to_isbn13("080442957X") == "9780804429573"
    assert to_isbn10("9780804429573") == "080442957X"


def test_979_isbn_has_no_isbn10() -> None:
    isbn = "979" + "100000001"
    isbn += isbn13_check_digit(isbn)
    assert to_isbn13(isbn) == isbn
    assert to_isbn10(isbn) is None


def test_invalid_conversions_return_none() -> None:
    assert to_isbn13("0140030947") is None
    assert to_isbn10("not an isbn") is None


def test_split_isbns_dedupes_and_drops_invalid() -> None:
    isbn13, isbn10 = split_isbns(
        ["0552124753", "9780552124751", "0-552-12475-3", "garbage", "9780552124752"]
    )
    assert isbn13 == ["9780552124751"]
    assert isbn10 == ["0552124753"]


@pytest.mark.parametrize(
    ("text", "expected"),
    [
        # Real spine texts from the user's shelves.
        ("ISBN 0 14 00.3094 8", ["9780140030945"]),
        ("PENGUIN\nISBN 0 14 02.5027 1", ["9780140250275"]),
        ("0-486-29765-9", ["9780486297651"]),
        ("Dover 0-486-27802-6", ["9780486278025"]),
        # Labels, barcodes and noise.
        ("ISBN-13: 978-0-14-032872-1", ["9780140328721"]),
        ("ISBN 10: 0140328726", ["9780140328721"]),
        ("9780140328721 50799", ["9780140328721"]),
        ("978014032872150799", ["9780140328721"]),
        ("1987\n0 14 00.3094 8  R 12.99", ["9780140030945"]),
        ("ISBN 0-8044-2957-X Xmas", ["9780804429573"]),
        ("ISBN 0\u201014\u2010003094\u20108", ["9780140030945"]),  # Unicode hyphens
    ],
)
def test_extract_isbns_from_spine_text(text: str, expected: list[str]) -> None:
    assert extract_isbns(text) == expected


def test_extract_isbns_rejects_bad_checksums_and_random_numbers() -> None:
    assert extract_isbns("ISBN 0 14 00.3094 7") == []
    assert extract_isbns("Tel 021 555 1234, est. 1925, R 149.99") == []
    assert extract_isbns("1234567890123") == []


def test_extract_isbns_dedupes_10_and_13_forms_in_order() -> None:
    text = "0-486-27802-6 / 978-0-486-27802-5 and ISBN 0 14 00.3094 8"
    assert extract_isbns(text) == ["9780486278025", "9780140030945"]


def test_hyphenation_variants_include_the_real_hyphenation() -> None:
    variants13 = hyphenation_variants("9780140328721", form=13)
    variants10 = hyphenation_variants("9780140328721", form=10)
    assert "978-0-14-032872-1" in variants13
    assert "0-14-032872-6" in variants10
    assert len(variants13) == len(variants10) == 24
    assert len(set(variants13)) == 24
    assert all(clean_isbn(v) == "9780140328721" for v in variants13)
    assert set(hyphenation_variants("0140328726")) == set(variants13) | set(variants10)
    assert hyphenation_variants("not an isbn") == []
