"""Questions about spines that were only seen from a distance.

The detective writes down what a spine in a wide photo may be, looked up in the catalogues, but asks
nobody: the same photo tells a person no more. Whoever owns the books may know them all the same,
from their chair. This turns those ideas into questions, for the round in the app that names books
one after another. It never names a book by itself, and asks about each spine once.
"""

from __future__ import annotations

import re
import uuid
from typing import Any

from sqlalchemy import exists, select
from sqlalchemy.orm import Session

from shelf.db.models import Copy, CopyStatus, Detection, Placement, ReviewItem, Work
from shelf.domain.types import BookCandidate, ItemKind, SeriesRef
from shelf.metadata.matching import authors_similarity, display_title, same_title
from shelf.metadata.text import fold
from shelf.services.catalog import bump, one_at_a_time, work_authors

LIKELY = 0.4  # a guess by the detective (docs/ARCHITECTURE.md); below that it is no more than a word
CATALOGUES = ("openlibrary", "wikidata", "googlebooks")
NO_YEARS = range(1801), (1900,)  # what catalogues put when they don't know when it was written
VOLUME = re.compile(r"\s*\(([^()]+?),? (?:book|volume|vol\.?|#)\s*(\d+)\)\s*$", re.IGNORECASE)
SMALL = {"the", "and", "for", "van", "von", "die", "der", "het", "with"}


def ask_about_likely(db: Session, library_id: uuid.UUID) -> list[str]:
    """Returns the titles it asks about."""
    one_at_a_time(db, library_id)
    asked = []
    rows = db.execute(
        select(Placement, Detection)
        .join(Detection, Detection.id == Placement.detection_id)
        .where(
            Placement.library_id == library_id,
            Placement.copy_id.is_(None),
            Placement.kind == ItemKind.BOOK,
            Placement.confidence >= LIKELY,
            ~exists().where(ReviewItem.detection_id == Placement.detection_id),
        )
        .order_by(Placement.confidence.desc(), Placement.id)
    ).all()
    for placement, detection in rows:
        reading = (detection.readings or [{}])[0]
        book = _candidate(detection, reading)
        if book is None or _stands_here(db, placement, book):
            continue
        db.add(
            ReviewItem(
                library_id=library_id,
                detection_id=detection.id,
                question={
                    "candidate": book.model_dump(mode="json", exclude_defaults=True),
                    "confidence": placement.confidence,
                    "rationale": why(reading, book),
                },
            )
        )
        db.flush()
        asked.append(book.title)
    if asked:
        bump(db, library_id)
    return asked


def _candidate(detection: Detection, reading: dict[str, Any]) -> BookCandidate | None:
    """The book a catalogue knows by that title and that writer. When the spine gave no writer, the
    catalogue's is anybody's: there are a dozen books called Whisky."""
    idea = (detection.decision or {}).get("candidate")
    if not idea or idea.get("source") not in CATALOGUES or not reading.get("authors"):
        return None
    book = BookCandidate.model_validate(idea)
    alike = authors_similarity("; ".join(reading["authors"]), book.authors)
    if not book.authors or not alike or alike < 0.75:
        return None
    if any(fold(book.title) == fold(a) for a in book.authors):
        return None
    volume = VOLUME.search(book.title)
    if volume and not book.series:
        book.series = [SeriesRef(name=volume[1], position=volume[2])]
    title = re.sub(r"\s*\[[^\]]*\]\s*$", "", VOLUME.sub("", book.title))
    book.title = display_title(None, title, reading.get("language"))
    book.authors = reading["authors"]  # "Etienne van Heerden", and not everybody who edited it
    if any(book.publish_year in years for years in NO_YEARS):
        book.publish_year = None
    return book


def _stands_here(db: Session, placement: Placement, book: BookCandidate) -> bool:
    """It has been named on this very shelf. On another shelf there may well be a second copy."""
    named = db.scalars(
        select(Work)
        .join(Copy, Copy.work_id == Work.id)
        .join(Placement, Placement.copy_id == Copy.id)
        .where(
            Placement.compartment_id == placement.compartment_id,
            Copy.status != CopyStatus.REMOVED,
        )
    )
    return any(
        same_title(work.title, book.title)
        and (authors_similarity("; ".join(book.authors), work_authors(db, work.id)) or 1) >= 0.75
        for work in named
    )


def why(reading: dict[str, Any], book: BookCandidate) -> str:
    """What the photo really showed of it, in a few words. A word with a letter to guess is not read."""
    seen = set(fold(re.sub(r"\S*\?+\S*", " ", reading.get("visible_text") or "")).split())
    lines = [*book.authors, book.title]
    read = list(dict.fromkeys(bit for line in lines for bit in _read_of(line, seen)))
    if not read:
        return "The letters are too blurred to read, but the length of the words fits this title."
    if read[-1] == f"“{book.title}”":
        return f"The photo is blurred. I think it says {read[-1]}."
    said = " and ".join([", ".join(read[:-1]), read[-1]] if read[1:] else read)
    return f"The photo is blurred. All I can make out is {said}."


def _read_of(line: str, seen: set[str]) -> list[str]:
    """The words of a title or a name that were read, those next to each other together."""
    runs: list[list[str]] = [[]]
    for word in line.split():
        plain = fold(word).strip()
        if not plain or plain in SMALL or len(plain) < 3:
            runs[-1] += [word] if runs[-1] or word == line.split()[0] else []
        elif all(part in seen for part in plain.split()):
            runs[-1].append(word)
        else:
            runs.append([])
    whole = [_trimmed(run) for run in runs] if len(runs) > 1 else [line]
    return [f"“{run}”" for run in whole if any(len(w) > 2 for w in fold(run).split())]


def _trimmed(run: list[str]) -> str:
    while run and (len(fold(run[-1]).strip()) < 3 or fold(run[-1]).strip() in SMALL):
        run = run[:-1]
    while run and (len(fold(run[0]).strip()) < 3 or fold(run[0]).strip() in SMALL):
        run = run[1:]
    return " ".join(run).strip(" ,;:")
