"""Fuzzy matching of book candidates against a query, and cross-source deduplication.

Titles are compared after folding (case, accents, punctuation), dropping leading articles
("The", "Die", "Le", Afrikaans "'n", ...) and catalogue-style trailing articles
("Hobbit, The"), and with or without a subtitle. Plain ``ratio``/``token_sort_ratio`` are
used on purpose: ``token_set_ratio``/``WRatio`` would score "Dune" against "Dune Messiah"
as a near-perfect match.

Author names are parsed into surname plus given names so that "Zola, Emile" equals
"Émile Zola", "R.D. Blackmore" equals "Richard Doddridge Blackmore", and a surname alone
(as printed on many spines) still matches well.

All scores are floats in ``[0, 1]``.
"""

from __future__ import annotations

import re
from collections.abc import Sequence
from dataclasses import dataclass
from functools import lru_cache

from rapidfuzz import fuzz

from shelf.domain.types import BookCandidate, SeriesRef
from shelf.metadata.base import BookQuery
from shelf.metadata.isbn import to_isbn13
from shelf.metadata.text import fold, ordinal_number, strip_diacritics, unique

DEFAULT_SOURCE_PRIORITY: tuple[str, ...] = ("openlibrary", "googlebooks", "wikidata")

TITLE_WEIGHT = 0.7
AUTHOR_WEIGHT = 0.3
MISSING_AUTHOR_FACTOR = 0.9  # query names an author, candidate lists none
SURNAME_ONLY_FACTOR = 0.92  # one side gives only a surname
SUBTITLE_ONLY_FACTOR = 0.9  # query subtitle matched the candidate title
ISBN_MATCH_FLOOR = 0.9
LANGUAGE_ADJUSTMENT = 0.03
PUBLISHER_BONUS = 0.03
DERIVATIVE_PENALTY = 0.06  # adaptations and study guides rank behind the book itself
SAME_WORK_TITLE = 0.92
SAME_WORK_AUTHOR = 0.85

_LEADING_ARTICLES = frozenset(
    {
        "a", "an", "the",  # English
        "de", "het", "een",  # Dutch
        "die", "n",  # Afrikaans ("'n" folds to "n"), German "die"
        "der", "das", "den", "dem", "ein", "eine",  # German
        "le", "la", "les", "l", "un", "une",  # French
        "el", "los", "las",  # Spanish
        "il", "lo", "gli",  # Italian
    }
)  # fmt: skip
_TRAILING_ARTICLE = re.compile(
    r",\s*(?:the|a|an|de|het|die|der|das|le|la|les|el|il)\s*$", re.IGNORECASE
)
_SUBTITLE_SPLIT = re.compile(r"\s*(?::|;|\(|\[|\s[-\u2013\u2014]\s)\s*")
_PARENTHETICAL = re.compile(r"\([^)]*\)|\[[^\]]*\]")
_AUTHOR_SEPARATORS = re.compile(r"\s*(?:;|&|/|\band\b|\bund\b|\ben\b|\bwith\b)\s*", re.I)
DERIVATIVE = re.compile(
    r"\b(?:adapt(?:ed|ation)|abridged|retold|graphic novel|study guide|summary|sparknotes|"
    r"cliffsnotes|york notes|companion to|teacher'?s|colou?ring|screenplay|audiobook)\b",
    re.IGNORECASE,
)
_NUMBERED_PART = re.compile(r"\b(?:part|volume|vol|book|deel|boek)\s(\w+)")
_VOWELS = frozenset("AEIOUY")
_NAME_PARTICLES = frozenset(
    {"van", "von", "der", "den", "de", "du", "da", "di", "del", "della", "la", "le",
     "ten", "ter", "te", "zu", "dos", "das", "do", "bin", "ibn", "al", "st"}
)  # fmt: skip
_NAME_SUFFIXES = frozenset({"jr", "sr", "ii", "iii", "iv"})
_SHORT_FOR = {
    "bill": "william", "will": "william", "bob": "robert", "rob": "robert", "dick": "richard",
    "rick": "richard", "jack": "john", "ted": "edward", "ned": "edward", "tony": "anthony",
    "harry": "henry", "hank": "henry", "jim": "james", "larry": "lawrence", "liz": "elizabeth",
    "beth": "elizabeth", "kate": "katherine", "peggy": "margaret", "meg": "margaret",
}  # fmt: skip


# --------------------------------------------------------------------------- titles


@dataclass(frozen=True, slots=True)
class _TitleForms:
    forms: tuple[str, ...]  # full title and main title (before any subtitle), cleaned
    subtitle: str | None  # cleaned subtitle, if the raw title had one


def _clean_title(text: str) -> str:
    tokens = fold(text).split()
    if len(tokens) > 1 and tokens[0] in _LEADING_ARTICLES:
        tokens = tokens[1:]
    return " ".join(tokens)


@lru_cache(maxsize=20_000)  # a shop shelf is compared with every book in the house
def _title_forms(raw: str) -> _TitleForms:
    text = _TRAILING_ARTICLE.sub("", raw.strip())
    parts = _SUBTITLE_SPLIT.split(text, maxsplit=1)
    main = parts[0]
    subtitle = _clean_title(_PARENTHETICAL.sub(" ", parts[1])) if len(parts) > 1 else ""
    forms = unique([_clean_title(text), _clean_title(main)])
    return _TitleForms(tuple(forms), subtitle or None)


def _similarity(a: str, b: str) -> float:
    if not a or not b:
        return 0.0
    return max(fuzz.ratio(a, b), fuzz.token_sort_ratio(a, b)) / 100.0


def _numbers_conflict(a: str, b: str) -> bool:
    """Both titles carry numbers and they differ: volume 3 is not volume 4. One may say more."""
    numbers_a, numbers_b = _numbers(a), _numbers(b)
    return not (numbers_a <= numbers_b or numbers_b <= numbers_a)


@lru_cache(maxsize=20_000)
def _numbers(text: str) -> frozenset[str]:
    """In digits, or written out where a part is numbered: "Part Two", "Vol. II"."""
    parts = (ordinal_number(said) for said in _NUMBERED_PART.findall(fold(text)))
    return frozenset(re.findall(r"\d+", text)) | {f"{n:g}" for n in parts if n}


def title_similarity(
    query_title: str, candidate_title: str, candidate_subtitle: str | None = None
) -> float:
    """How well a candidate's title (and optional subtitle) matches a queried title."""
    if _numbers_conflict(query_title, f"{candidate_title} {candidate_subtitle or ''}"):
        return 0.5 * _title_similarity(query_title, candidate_title, candidate_subtitle)
    return _title_similarity(query_title, candidate_title, candidate_subtitle)


@lru_cache(maxsize=20_000)
def parts_of_title(raw: str) -> tuple[str, str]:
    """What comes before the colon and what comes after it, both folded for comparison."""
    text = _TRAILING_ARTICLE.sub("", raw.strip())
    return _clean_title(_SUBTITLE_SPLIT.split(text, maxsplit=1)[0]), _title_forms(
        raw
    ).subtitle or ""


def subtitles_differ(a: str, b: str) -> bool:
    """Both titles go on after the colon, and not in the same way: "Star Wars: Heir to the
    Empire" and "Star Wars: Dark Force Rising" share a series, not a book."""
    one, other = _title_forms(a).subtitle, _title_forms(b).subtitle
    return bool(one and other) and _similarity(one, other) < 0.7


def same_title(a: str, b: str) -> bool:
    """Volumes that all begin with the name of their series aren't one book: "Mistborn: The Final
    Empire" and "Mistborn: The Well of Ascension"."""
    return title_similarity(a, b) >= SAME_WORK_TITLE and not subtitles_differ(a, b)


def _title_similarity(
    query_title: str, candidate_title: str, candidate_subtitle: str | None
) -> float:
    query = _title_forms(query_title)
    candidate_forms = list(_title_forms(candidate_title).forms)
    if candidate_subtitle:
        candidate_forms += _title_forms(f"{candidate_title}: {candidate_subtitle}").forms
    best = max(
        (_similarity(q, c) for q in query.forms for c in candidate_forms),
        default=0.0,
    )
    if query.subtitle:
        subtitle_best = max((_similarity(query.subtitle, c) for c in candidate_forms), default=0)
        best = max(best, SUBTITLE_ONLY_FACTOR * subtitle_best)
    return best


# --------------------------------------------------------------------------- authors


@dataclass(frozen=True, slots=True)
class _Name:
    tokens: tuple[str, ...]
    surname: str
    given: tuple[str, ...]


def split_authors(text: str) -> list[str]:
    """Split an author string that may name several people.

    Separators: ``;``, ``&``, ``/``, "and"/"und"/"en"/"with", and commas between full
    names. A single comma in "Last, First" form ("Le Guin, Ursula K.") is kept.
    """
    names: list[str] = []
    for part in _AUTHOR_SEPARATORS.split(text):
        names += [part] if _is_inverted_name(part) else part.split(",")
    return [name.strip() for name in names if name.strip(" ,.")]


def _is_inverted_name(text: str) -> bool:
    parts = [p.strip() for p in text.split(",") if p.strip()]
    parts = [p for p in parts if fold(p) not in _NAME_SUFFIXES]
    if len(parts) != 2:
        return len(parts) < 2
    last, first = (p.split() for p in parts)
    return (
        len(last) == 1
        or len(first) == 1
        or fold(last[0]) in _NAME_PARTICLES
        or len(first[-1].rstrip(".")) == 1
    )


@lru_cache(maxsize=5_000)
def _parse_name(raw: str) -> _Name:
    text = _PARENTHETICAL.sub(" ", raw)
    parts = [p.strip() for p in text.split(",") if p.strip()]
    parts = [p for p in parts if fold(p) not in _NAME_SUFFIXES]
    if len(parts) == 2:
        parts = [parts[1], parts[0]]
    tokens: list[str] = []
    for word in " ".join(parts).replace(".", ". ").split():
        tokens += _expand_initials(word)
    folded = [t for t in fold(" ".join(tokens)).split() if t not in _NAME_SUFFIXES]
    core = [t for t in folded if t not in _NAME_PARTICLES] or folded
    if not core:
        return _Name((), "", ())
    return _Name(tuple(folded), core[-1], tuple(core[:-1]))


def _expand_initials(word: str) -> list[str]:
    """``"JRR"`` -> ``["J", "R", "R"]``: short all-consonant capitals are initials."""
    letters = strip_diacritics(word)
    looks_like_initials = 2 <= len(letters) <= 3 and letters.isalpha() and letters.isupper()
    if looks_like_initials and not _VOWELS.intersection(letters):
        return list(letters)
    return [word]


def _given_pair_similarity(a: str, b: str) -> float:
    if len(a) == 1 or len(b) == 1:
        return 1.0 if a[0] == b[0] else 0.0
    if _SHORT_FOR.get(a, a) == _SHORT_FOR.get(b, b):
        return 1.0
    ratio = fuzz.ratio(a, b) / 100.0
    if ratio >= 0.8:
        return ratio
    return 0.7 if a[0] == b[0] else ratio / 2  # Terry / Terence, but not Brian / Frank


def author_similarity(a: str, b: str) -> float:
    """Similarity of two single author names, tolerant of order, initials and accents.

    Relatives share a surname, so first names that are both written out have to agree.
    """
    name_a, name_b = _parse_name(a), _parse_name(b)
    if not name_a.surname or not name_b.surname:
        return 0.0
    whole = _similarity(" ".join(name_a.tokens), " ".join(name_b.tokens))
    surname = fuzz.ratio(name_a.surname, name_b.surname) / 100.0
    if surname < 0.8:
        return whole
    if not name_a.given and not name_b.given:
        return max(whole, surname)
    if not name_a.given or not name_b.given:
        return max(whole, surname * SURNAME_ONLY_FACTOR)
    pairs = list(zip(name_a.given, name_b.given, strict=False))
    given = sum(_given_pair_similarity(x, y) for x, y in pairs) / len(pairs)
    weighed = surname * (0.6 + 0.4 * given)
    return weighed if given < 0.6 else max(whole, weighed)


def authors_similarity(query_author: str, candidate_authors: Sequence[str]) -> float | None:
    """Average, over the queried names, of the best match among the candidate's authors.

    Returns ``None`` when either side has no names (unknown, not a mismatch).
    """
    queried = split_authors(query_author)
    if not queried or not candidate_authors:
        return None
    best = [max(author_similarity(q, c) for c in candidate_authors) for q in queried]
    return sum(best) / len(best)


# --------------------------------------------------------------------------- scoring


def _token_coverage(needles: Sequence[str], haystack: Sequence[str]) -> float:
    if not needles:
        return 0.0
    hits = 0
    for needle in needles:
        threshold = 85 if len(needle) >= 4 else 100
        if any(fuzz.ratio(needle, hay) >= threshold for hay in haystack):
            hits += 1
    return hits / len(needles)


def free_text_similarity(text: str, candidate: BookCandidate) -> float:
    """How much of the candidate's title (and author surnames) appears in noisy free text.

    Extra words in the text (publisher, series, OCR noise) are not penalised; missing title
    words are, so "Dune Frank Herbert" prefers "Dune" over "Dune Messiah".
    """
    haystack = fold(text).split()
    title_tokens = _title_forms(candidate.title).forms[-1].split()
    title_cover = _token_coverage(title_tokens, haystack)
    surnames = [n.surname for n in map(_parse_name, candidate.authors) if n.surname]
    if not surnames:
        return title_cover
    return 0.75 * title_cover + 0.25 * _token_coverage(surnames, haystack)


def _candidate_isbn13s(candidate: BookCandidate) -> set[str]:
    return {i for raw in candidate.isbn13 + candidate.isbn10 if (i := to_isbn13(raw))}


def _text_score(query: BookQuery, candidate: BookCandidate) -> float | None:
    if query.title:
        title = title_similarity(query.title, candidate.title, candidate.subtitle)
    elif query.free_text:
        title = free_text_similarity(query.free_text, candidate)
    else:
        title = None
    author = authors_similarity(query.author, candidate.authors) if query.author else None
    if title is None:
        return author
    if author is None:
        return title * MISSING_AUTHOR_FACTOR if query.author else title
    return TITLE_WEIGHT * title + AUTHOR_WEIGHT * author


def _hint_adjustment(query: BookQuery, candidate: BookCandidate) -> float:
    adjustment = 0.0
    title = f"{candidate.title} {candidate.subtitle or ''}"
    asked = f"{query.title or ''} {query.free_text or ''}"
    if DERIVATIVE.search(title) and not DERIVATIVE.search(asked):
        adjustment -= DERIVATIVE_PENALTY
    if query.languages and candidate.languages:
        overlap = set(query.languages) & set(candidate.languages)
        adjustment += LANGUAGE_ADJUSTMENT if overlap else -LANGUAGE_ADJUSTMENT
    if (
        query.publisher
        and candidate.publisher
        and _similarity(fold(query.publisher), fold(candidate.publisher)) >= 0.8
    ):
        adjustment += PUBLISHER_BONUS
    return adjustment


def score_candidate(query: BookQuery, candidate: BookCandidate) -> float:
    """Score one candidate against a query, in ``[0, 1]``.

    Title and author similarity carry the score; language and publisher hints nudge it.
    An exact ISBN match lifts it to at least ``ISBN_MATCH_FLOOR``.
    """
    text = _text_score(query, candidate)
    isbn = query.isbn13
    if isbn is not None and isbn in _candidate_isbn13s(candidate):
        return ISBN_MATCH_FLOOR + (1 - ISBN_MATCH_FLOOR) * (1.0 if text is None else text)
    if text is None:
        return 0.0
    return min(1.0, max(0.0, text + _hint_adjustment(query, candidate)))


def rank_candidates(query: BookQuery, candidates: Sequence[BookCandidate]) -> list[BookCandidate]:
    """Return copies of ``candidates`` with ``score`` set, best first.

    Near-ties go to the record with the most editions: catalogues hold many stray duplicates
    of well-known books, and the main record is the one with series, synopsis and cover.
    """
    scored = [c.model_copy(update={"score": score_candidate(query, c)}) for c in candidates]
    return sorted(scored, key=lambda c: (round(c.score or 0.0, 2), c.popularity or 0), reverse=True)


_SMALL_WORDS = {
    *("a", "an", "the", "of", "and", "or", "nor", "but", "in", "on", "at", "to", "for"),
    *("from", "by", "with", "as", "into"),
}
_ARTICLES = ("a ", "an ", "the ", "die ", "het ", "de ", "'n ")


def _capitalised(word: str) -> str:
    return word[:1].upper() + word[1:]


_NUMERAL = re.compile(r"(\W*(?=[IVX])X{0,3}(?:IX|IV|V?I{0,3}))(\W*|['\u2019]S\W*)")
_INITIALS = re.compile(r"\W*(?:[^\W\d_]\.)+")
_OF_A_NAME = re.compile(r"(?<!\w)[odl]['\u2019]\w(?=\w\w)")  # O'Brien, d'Artagnan, but not I'll


def hushed(text: str) -> str:
    """Capitals in lower case, all but numerals and what stands for a name: Henry VIII, J.R.R."""
    out = []
    for word in text.split(" "):
        if numeral := _NUMERAL.fullmatch(word):
            out.append(numeral[1] + numeral[2].lower())
            continue
        initials = found.group() if (found := _INITIALS.match(word)) else ""
        rest = _OF_A_NAME.sub(lambda m: m.group().upper(), word[len(initials) :].lower())
        out.append(initials + (_capitalised(rest) if initials else rest))
    return " ".join(out)


def title_case(title: str) -> str:
    """English title capitals: every word but the small ones."""
    words = (hushed(title) if title.isupper() else title).split()
    out = []
    for i, word in enumerate(words):
        opens = i == 0 or words[i - 1][-1] in ":.-?!/"
        small = word.lower() in _SMALL_WORDS and not opens and i < len(words) - 1
        mixed = any(c.isupper() for c in word[1:])  # McEwan, iPhone, AD
        out.append(word.lower() if small else word if mixed else _capitalised(word))
    return " ".join(out)


def spine_line(text: str) -> str:
    """The words on a spine as one line, without the shouting and the bars that a reader puts
    between what stands apart: "GRAHAM GREENE | Heinemann" is "Graham Greene, Heinemann"."""
    lines = [" ".join(line.split()) for line in text.split("|")]
    return ", ".join(title_case(line) if line.isupper() else line for line in lines if line)


_LEADING = {a.strip() for a in _ARTICLES}
_CONTENTS_NOTE = re.compile(r"\.\s+(?:contains|includes)\b.*$", re.IGNORECASE | re.DOTALL)
_OR = re.compile(r"^[\s;:,.]*or\b", re.IGNORECASE)
_LONG_ADDITION = 6  # words; "The Lord of the Rings: The Return of the King" adds five


def without_addition(read: str | None, catalogued: str) -> str:
    """The catalogue's title as far as the spine has it.

    Catalogues run title and subtitle together ("The Age of Radiance the Epic Rise and Dramatic
    Fall of the Atomic Era"). What is on the spine is what people call the book. A short addition
    may tell one volume from another, so that stays.
    """
    words, wanted = catalogued.split(), fold(read or "").split()
    for n in range(1, len(words)):
        start = fold(" ".join(words[:n])).split()
        if start == wanted or (len(start) > 1 and start[1:] == wanted and start[0] in _LEADING):
            rest = " ".join(words[n:])
            if len(words) - n >= _LONG_ADDITION or _OR.match(rest):
                return " ".join(words[:n]).rstrip(" ;:,.-")
            break
    return catalogued


def display_title(read: str | None, catalogued: str, language: str | None = None) -> str:
    """The nicer spelling of the same title.

    Catalogues use sentence case and add notes in brackets ("The ingenious Edgar Jones",
    "Tales from King Arthur (Wordsworth Collection)"); the spine usually looks better, unless
    it left out an article ("Da Vinci Code") or shouts in capitals.
    """
    title = _CONTENTS_NOTE.sub("", catalogued)
    title = " ".join(_PARENTHETICAL.sub(" ", title).split()) or catalogued
    title = without_addition(read, re.sub(r"\s+([:;,])", r"\1", title))
    if read and not read.isupper() and _clean_title(read) == _clean_title(title):
        dropped_article = title.lower().startswith(_ARTICLES) and not read.lower().startswith(
            _ARTICLES
        )
        title = title if dropped_article else read
    if language == "en":
        return title_case(title)
    return _capitalised(hushed(title)) if title.isupper() else title


_LIFE_DATES = re.compile(r",?\s*\(?\b(?:b\.\s*)?\d{3,4}\??\s*(?:-\s*(?:\d{3,4})?)?\)?\.?$")


# "Dr. Peter J. D'Adamo", but Dr. Seuss is a name.
_DOCTOR = re.compile(r"^(?:dr|prof|professor)\.?\s+(?=\S+\s+\S)", re.IGNORECASE)


def tidy_author(name: str) -> str:
    """A name as people write it: no "Surname, First.", no life dates, no doctor, no shouting."""
    name = _LIFE_DATES.sub("", " ".join(name.split())).strip(" ,;")
    name = _DOCTOR.sub("", name)
    if name.endswith(".") and not re.search(r"\b[A-Z]\.$", name):
        name = name[:-1]
    if "," in name and _is_inverted_name(name):
        last, _, first = name.partition(",")
        if fold(first) not in _NAME_SUFFIXES:
            name = f"{first.strip()} {last.strip()}"
    letters = [c for c in name if c.isalpha()]
    if len(letters) > 4 and all(c.isupper() for c in letters):
        name = " ".join(
            "-".join(_capitalised(part) for part in hushed(word).split("-"))
            for word in name.split()
        )
        first, _, rest = name.partition(" ")
        if rest and _NUMERAL.fullmatch(first) and len(first) > 1:
            name = f"{first.capitalize()} {rest}"  # Vi Keeland: no name begins with a numeral
    # "Cor DIRKS": catalogues that shout only the surname.
    return " ".join(
        w.capitalize()
        if len(w) > 3 and w.isalpha() and w.isupper() and not _NUMERAL.fullmatch(w)
        else w
        for w in name.split()
    )


def main_authors(read: Sequence[str], catalogued: Sequence[str]) -> list[str]:
    """Who wrote it. Catalogues also list translators, narrators and misspellings.

    The spine decides when it names someone the catalogue knows too. Otherwise one or two
    names are taken as authors; a longer list usually starts with the author.
    """
    names: list[str] = []
    for name in map(tidy_author, catalogued):
        if name and not any(author_similarity(name, n) >= 0.9 for n in names):
            names.append(name)
    named = [n for n in names if any(author_similarity(n, r) >= 0.75 for r in read)]
    if named:
        return named
    if not names:
        return [tidy_author(r) for r in read]
    return names if len(names) <= 2 else names[:1]


# --------------------------------------------------------------------------- dedupe


def same_work(a: BookCandidate, b: BookCandidate) -> bool:
    """Heuristic: do two candidates describe the same book?

    True for the same source record; for a shared ISBN across different sources; or for a
    near-identical title with a matching author. Two records from one source need the
    title/author match (a shared ISBN alone is often a catalogue mis-merge there), and
    candidates without authors only merge through an ISBN or id.
    """
    if a.source == b.source and a.source_id and a.source_id == b.source_id:
        return True
    if a.source != b.source and _candidate_isbn13s(a) & _candidate_isbn13s(b):
        return True
    if not a.authors or not b.authors:
        return False
    if title_similarity(a.title, b.title, b.subtitle) < SAME_WORK_TITLE:
        return False
    if subtitles_differ(a.title, b.title):
        return False
    best = max(author_similarity(x, y) for x in a.authors for y in b.authors)
    return best >= SAME_WORK_AUTHOR


def dedupe_candidates(
    candidates: Sequence[BookCandidate],
    *,
    source_priority: Sequence[str] = DEFAULT_SOURCE_PRIORITY,
) -> list[BookCandidate]:
    """Merge candidates that describe the same work, e.g. from Open Library and Wikidata.

    Candidates are visited in source-priority order (then by score) and each joins the
    first group whose primary it matches (:func:`same_work`); comparing with the primary
    only keeps chains of weak matches from snowballing. The primary supplies identity
    fields (``source``, ids, title); gaps are filled from the others; ISBNs, languages and
    series are unioned; the merged ``score`` is the group's best.
    """
    rank = {name: i for i, name in enumerate(source_priority)}
    ordered = sorted(
        enumerate(candidates),
        key=lambda item: (rank.get(item[1].source, len(rank)), -(item[1].score or 0), item[0]),
    )
    groups: list[list[BookCandidate]] = []
    for _, candidate in ordered:
        group = next((g for g in groups if same_work(g[0], candidate)), None)
        if group is None:
            groups.append([candidate])
        else:
            group.append(candidate)
    return [_merge_group(group) for group in groups]


def _first[T](values: Sequence[T | None]) -> T | None:
    return next((v for v in values if v), None)


def _merge_series(group: list[BookCandidate]) -> list[SeriesRef]:
    merged: dict[str, SeriesRef] = {}
    for ref in (ref for member in group for ref in member.series):
        key = fold(ref.name)
        if key not in merged or (merged[key].position is None and ref.position is not None):
            merged[key] = ref
    return list(merged.values())


def _merge_group(group: list[BookCandidate]) -> BookCandidate:
    primary = group[0]
    if len(group) == 1:
        return primary
    # What one record leaves out, another of the same site doesn't know better: that is another
    # edition, or the graphic novel.
    others = [m for m in group[1:] if m.source != primary.source]
    scores = [m.score for m in group if m.score is not None]
    return primary.model_copy(
        update={
            "subtitle": _first([m.subtitle for m in [primary, *others]]),
            "authors": _first([m.authors for m in group]) or [],
            "publisher": _first([m.publisher for m in group]),
            "publish_year": _first([m.publish_year for m in group]),
            "isbn13": unique([i for m in group for i in m.isbn13]),
            "isbn10": unique([i for m in group for i in m.isbn10]),
            "languages": unique([lang for m in group for lang in m.languages]),
            "series": _merge_series(group),
            "cover_url": _first([m.cover_url for m in group]),
            "description": _first([m.description for m in group]),
            "popularity": max((m.popularity or 0 for m in group), default=0) or None,
            "score": max(scores) if scores else None,
        }
    )
