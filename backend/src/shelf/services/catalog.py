"""Turning an identified book into catalogue records: works, editions, authors, sets, copies."""

from __future__ import annotations

import unicodedata
import uuid
from collections.abc import Sequence
from typing import Any

from sqlalchemy import delete, func, or_, select, update
from sqlalchemy.orm import Session

from shelf.ai.schemas import SpineReading
from shelf.db.models import (
    Author,
    BookSet,
    Compartment,
    Copy,
    CopyStatus,
    Edition,
    EditionContent,
    Library,
    Origin,
    Placement,
    Series,
    SeriesEntry,
    Unit,
    Work,
    WorkAuthor,
)
from shelf.domain.types import BookCandidate, Box
from shelf.metadata.blurb import synopsis
from shelf.metadata.isbn import extract_isbns, to_isbn10, to_isbn13
from shelf.metadata.matching import (
    SAME_WORK_TITLE,
    author_similarity,
    display_title,
    main_authors,
    parts_of_title,
    same_work,
    title_similarity,
)
from shelf.metadata.text import fold
from shelf.metadata.wikidata import ordinal_number
from shelf.pipeline.identify import LibraryBook, LibraryIndex, names_a_sequel

_ORIGINS = {
    "openlibrary": Origin.OPENLIBRARY,
    "wikidata": Origin.WIKIDATA,
    "googlebooks": Origin.GOOGLEBOOKS,
    "manual": Origin.MANUAL,
}
_CATALOGUES = {"openlibrary", "googlebooks"}  # their descriptions can be the publisher's


def bump(session: Session, library_id: uuid.UUID) -> None:
    """Tell every phone there is something new. Call inside the transaction that changes it."""
    session.execute(
        update(Library).where(Library.id == library_id).values(revision=Library.revision + 1)
    )


def one_at_a_time(session: Session, library_id: uuid.UUID) -> None:
    """Wait for others who are changing this library, so that nobody adds the same book next to
    them. It is the lock that ``bump`` takes too, and it doesn't hold up those who only refer to the
    library. Take it before touching anything else, or two changes may end up waiting for each
    other."""
    session.execute(
        select(Library.id).where(Library.id == library_id).with_for_update(key_share=True)
    )


def _latin(text: str) -> bool:
    letters = [ch for ch in text if ch.isalpha()]
    return (
        not letters or sum("LATIN" in unicodedata.name(ch, "") for ch in letters) > len(letters) / 2
    )


# ------------------------------------------------------------------------- reference data


def find_author(session: Session, library_id: uuid.UUID, name: str) -> Author:
    """The author by name, created when new. Accents, case and initials' dots don't matter."""
    key = fold(name)
    surname = key.split()[-1] if key else ""
    for author in session.scalars(
        select(Author).where(
            func.lower(func.unaccent(Author.name)).contains(surname),
            or_(Author.owner_library_id.is_(None), Author.owner_library_id == library_id),
        )
    ):
        if fold(author.name) == key or author_similarity(author.name, name) >= 0.97:
            return author
    author = Author(name=" ".join(name.split()))
    session.add(author)
    session.flush()
    return author


def work_authors(session: Session, work_id: uuid.UUID) -> list[str]:
    return list(
        session.scalars(
            select(Author.name)
            .join(WorkAuthor, WorkAuthor.author_id == Author.id)
            .where(WorkAuthor.work_id == work_id)
            .order_by(WorkAuthor.position)
        )
    )


def _find_work(
    session: Session, library_id: uuid.UUID, book: BookCandidate, own: uuid.UUID | None = None
) -> Work | None:
    """``own`` is the work of the only copy that is being put right: it may get or lose a subtitle,
    and stays the same book, with what people said about it."""
    ours = or_(Work.owner_library_id.is_(None), Work.owner_library_id == library_id)
    if book.source == "catalog" and book.work_id:
        return session.scalar(select(Work).where(Work.id == uuid.UUID(book.work_id), ours))
    if book.work_id:
        known = session.scalar(
            select(Work).where(Work.source_ids[book.source].astext == book.work_id, ours).limit(1)
        )
        if known is not None:
            return known
    # Same title and author typed or read earlier, or listed under another record.
    words = fold(book.title).split()
    if not words:
        return None
    longest = max(words, key=len)
    has_word = func.lower(func.unaccent(Work.title)).contains(longest)
    alike = [  # many titles share a word
        (book.source == "manual" and _says_more(work, book), -likeness, work.id != own, work)
        for work in session.scalars(select(Work).where(or_(has_word, Work.id == own), ours))
        if (likeness := title_similarity(work.title, book.title, book.subtitle)) >= SAME_WORK_TITLE
        and not names_a_sequel(book.title, work.title)
        and not names_a_sequel(work.title, book.title)
    ]
    for is_more, _, is_another, work in sorted(alike, key=lambda a: a[:3]):
        if is_more and is_another:
            continue
        names = work_authors(session, work.id)
        as_candidate = BookCandidate(source="ours", title=work.title, authors=names)
        if names or book.authors:
            if same_work(as_candidate, book):
                return work
        elif title_similarity(work.title, book.title) >= 0.98:
            return work
    return None


def _copies_of(session: Session, work_id: uuid.UUID | None, *but: Any) -> bool:
    """Whether there is a book of it, apart from ones that were taken out."""
    there = select(Copy.id).where(Copy.work_id == work_id, Copy.status != CopyStatus.REMOVED, *but)
    return session.scalar(there.limit(1)) is not None


def _says_more(work: Work, book: BookCandidate) -> bool:
    """One of the two titles goes on after the colon and the other doesn't, or not in the same way.
    "The Lord of the Rings" isn't "The Lord of the Rings: The Return of the King"."""
    typed = parts_of_title(book.title)[1] or book.subtitle
    ours = parts_of_title(work.title)[1] or (work.subtitle if typed else None)
    return bool(typed) != bool(ours) or bool(typed and title_similarity(typed, ours) < 0.7)


def save_work(
    session: Session,
    library_id: uuid.UUID,
    book: BookCandidate,
    reading: SpineReading | None = None,
    own: uuid.UUID | None = None,
) -> Work:
    """Find or create the work for a book. Books in no database stay private to the library."""
    work = _find_work(session, library_id, book, own)
    if work is None:
        one_at_a_time(session, library_id)
        work = _find_work(session, library_id, book, own)
    if work is not None:
        if book.work_id and book.source not in work.source_ids and book.source in _ORIGINS:
            work.source_ids = {**work.source_ids, book.source: book.work_id}
            work.cover_url = work.cover_url or book.cover_url
        return work
    origin = _ORIGINS.get(book.source, Origin.MODEL)
    read_title = reading.title if reading else None
    language = reading.language if reading else next(iter(book.languages), None)
    about, about_from = book.description, book.source if book.description else None
    if book.source in _CATALOGUES:
        about, about_from = synopsis(
            book.description, book.source, book.title, book.authors, [language, *book.languages]
        )
    work = Work(
        title=display_title(read_title, book.title, language)[:500],
        subtitle=book.subtitle,
        first_publish_year=book.publish_year,
        original_language=book.languages[0] if len(book.languages) == 1 else None,
        description=about,
        description_source=about_from,
        cover_url=book.cover_url,
        origin=origin,
        source_ids={book.source: book.work_id} if book.work_id and book.source in _ORIGINS else {},
        owner_library_id=None if book.work_id else library_id,
    )
    session.add(work)
    session.flush()
    names = list(book.authors)
    if reading and reading.authors and names and not any(_latin(n) for n in names):
        names = reading.authors  # "Homer", not "Ὅμηρος"
    names = main_authors(reading.authors if reading else [], names)
    seen: set[uuid.UUID] = set()
    for position, name in enumerate(names[:6]):
        author = find_author(session, library_id, name)
        if author.id not in seen:
            seen.add(author.id)
            session.add(WorkAuthor(work_id=work.id, author_id=author.id, position=position))
    for ref in book.series:
        link_series(session, library_id, work, ref.name, ref.position, ref.source, ref.source_id)
    session.flush()
    return work


def link_series(
    session: Session,
    library_id: uuid.UUID,
    work: Work,
    name: str,
    position: str | None,
    source: str | None = None,
    source_id: str | None = None,
) -> Series:
    query = select(Series)
    if source and source_id:
        query = query.where(Series.source_ids[source].astext == source_id)
    else:
        query = query.where(func.lower(Series.name) == name.lower())
    series = session.scalar(query.limit(1))
    if series is None:
        series = Series(
            name=name[:300],
            origin=_ORIGINS.get(source or "", Origin.MODEL),
            source_ids={source: source_id} if source and source_id else {},
        )
        session.add(series)
        session.flush()
    entry = session.get(SeriesEntry, (series.id, work.id))
    if entry is None:
        session.add(
            SeriesEntry(
                series_id=series.id,
                work_id=work.id,
                position_text=position[:40] if position else None,
                position_sort=ordinal_number(position),
            )
        )
        session.flush()
    return series


def _find_set(session: Session, library_id: uuid.UUID, name: str, publisher: str | None) -> BookSet:
    for known in session.scalars(select(BookSet).where(BookSet.owner_library_id == library_id)):
        if title_similarity(name, known.name) >= 0.9:
            return known
    book_set = BookSet(name=name[:300], publisher=publisher, owner_library_id=library_id)
    session.add(book_set)
    session.flush()
    return book_set


def save_edition(
    session: Session,
    library_id: uuid.UUID,
    work: Work,
    book: BookCandidate,
    reading: SpineReading | None = None,
) -> Edition | None:
    """The published form on the shelf, when the spine says something about it.

    A search result describes the work, not our copy, so its publisher and ISBNs are ignored
    unless the ISBN was printed on the spine, or scanned and in that very record.
    """
    printed = scanned = to_isbn13(book.isbn)
    if scanned:
        pass
    elif reading:
        printed = to_isbn13(reading.isbn) or next(
            iter(extract_isbns(reading.visible_text or "")), None
        )
    elif book.source == "manual" and book.isbn13:
        printed = to_isbn13(book.isbn13[0])
    set_name = book.set_name or (reading.set_name if reading else None)
    volume = book.volume or (reading.volume if reading else None)
    same = printed and (not scanned or scanned in book.isbn13)  # the record is of this edition
    publisher = (reading.publisher if reading else None) or (book.publisher if same else None)
    contents = book.contents or (reading.contents if reading else [])
    if not (printed or set_name or volume or publisher or contents):
        return None
    if printed:
        known = session.scalar(
            select(Edition)
            .where(Edition.isbn13 == printed, Edition.owner_library_id == library_id)
            .limit(1)
        )
        if known is not None:
            return known
    book_set = _find_set(session, library_id, set_name, publisher) if set_name else None
    edition = Edition(
        work_id=work.id,
        title=work.title,
        publisher=publisher[:300] if publisher else None,
        publish_year=book.publish_year if same else None,
        isbn13=printed,
        isbn10=to_isbn10(printed) if printed else None,
        language=reading.language if reading else None,
        cover_url=book.cover_url if same else None,
        set_id=book_set.id if book_set else None,
        volume_label=volume[:40] if volume else None,
        origin=_ORIGINS.get(book.source, Origin.MODEL),
        source_ids={book.source: book.edition_id} if same and book.edition_id else {},
        owner_library_id=library_id,
    )
    session.add(edition)
    session.flush()
    inside = _save_contents(session, library_id, work, contents)
    for position, part in enumerate(inside):
        session.add(EditionContent(edition_id=edition.id, work_id=part, position=position))
    session.flush()
    return edition


def _save_contents(
    session: Session, library_id: uuid.UUID, work: Work, titles: Sequence[str]
) -> list[uuid.UUID]:
    """The works in a collection. When one person wrote it, that is who wrote what is in it too;
    otherwise it can only be a work we know by that title, or one without an author."""
    authors = work_authors(session, work.id)
    inside: dict[uuid.UUID, None] = {}
    for title in titles:
        book = BookCandidate(source="model", title=title, authors=authors)
        part = _find_work(session, library_id, book)
        if part is None and len(authors) != 1:
            part = _only_work_titled(session, library_id, title)
            book.authors = []
        part = part or save_work(session, library_id, book)
        inside[part.id] = None
    return [] if list(inside) == [work.id] else list(inside)


def _only_work_titled(session: Session, library_id: uuid.UUID, title: str) -> Work | None:
    found = session.scalars(
        select(Work)
        .where(
            func.lower(func.unaccent(Work.title)) == func.lower(func.unaccent(title)),
            or_(Work.owner_library_id.is_(None), Work.owner_library_id == library_id),
        )
        .limit(2)
    ).all()
    return found[0] if len(found) == 1 else None


def save_copy(
    session: Session,
    library_id: uuid.UUID,
    book: BookCandidate,
    reading: SpineReading | None = None,
    *,
    confidence: float = 1.0,
    confirmed: bool = False,
    spine_image: str | None = None,
) -> Copy:
    """A new physical book in the library."""
    work = save_work(session, library_id, book, reading)
    edition = save_edition(session, library_id, work, book, reading)
    copy = Copy(
        library_id=library_id,
        work_id=work.id,
        edition_id=edition.id if edition else None,
        status=CopyStatus.ON_SHELF,
        spine_image=spine_image,
        spine_text=reading.visible_text if reading else None,
        confidence=confidence,
        confirmed=confirmed,
    )
    session.add(copy)
    session.flush()
    return copy


def identify_copy(
    session: Session,
    copy: Copy,
    book: BookCandidate,
    reading: SpineReading | None = None,
    *,
    confirmed: bool = True,
) -> None:
    """Correct which book an existing copy is."""
    work = session.get(Work, copy.work_id) if copy.work_id else None
    alike = work and title_similarity(work.title, book.title, book.subtitle) >= SAME_WORK_TITLE
    if work and alike and book.source == "manual" and not book.authors:
        # Only the title was typed again, so it is still by the same people.
        book = book.model_copy(update={"authors": work_authors(session, work.id)})
    others = (Copy.library_id == copy.library_id, Copy.id != copy.id)
    own = None if _copies_of(session, copy.work_id, *others) else copy.work_id
    found = _find_work(session, copy.library_id, book, own)
    is_other = found and found.id != copy.work_id and _copies_of(session, found.id, *others)
    work = save_work(session, copy.library_id, book, reading, own)
    edition = save_edition(session, copy.library_id, work, book, reading)
    if copy.work_id != work.id:
        copy.art = None  # that was how the other book looks
    copy.work_id, copy.edition_id = work.id, edition.id if edition else None
    copy.confirmed, copy.confidence = confirmed, 1.0 if confirmed else copy.confidence
    if book.source == "manual" and not is_other:  # that one has its own name
        _respell(session, copy.library_id, work, book)
    session.flush()


def _respell(session: Session, library_id: uuid.UUID, work: Work, book: BookCandidate) -> None:
    """Somebody typed what the book is called, so those are the words, also when we knew it by a
    title that is a little different. What another household has as well is not ours to rename."""
    if _copies_of(session, work.id, Copy.library_id != library_id):
        return
    work.title = " ".join(book.title.split())[:500]
    known = [fold(name) for name in work_authors(session, work.id)]
    # A surname alone says less than the full name we have.
    if all(any(name.endswith(f" {fold(typed)}") for name in known) for typed in book.authors):
        return
    session.execute(delete(WorkAuthor).where(WorkAuthor.work_id == work.id))
    writers = dict.fromkeys(find_author(session, library_id, name).id for name in book.authors)
    for position, author in enumerate(writers):
        session.add(WorkAuthor(work_id=work.id, author_id=author, position=position))


# ----------------------------------------------------------------------- matcher's view


def library_index(session: Session, library_id: uuid.UUID) -> LibraryIndex:
    """Every owned copy with its place, ready for fuzzy matching."""
    names: dict[uuid.UUID, list[str]] = {}
    for work_id, name in session.execute(
        select(WorkAuthor.work_id, Author.name)
        .join(Author, Author.id == WorkAuthor.author_id)
        .order_by(WorkAuthor.position)
    ):
        names.setdefault(work_id, []).append(name)
    rows = session.execute(
        select(Copy, Work, Edition, Placement)
        .join(Work, Work.id == Copy.work_id)
        .outerjoin(Edition, Edition.id == Copy.edition_id)
        .outerjoin(Placement, Placement.copy_id == Copy.id)
        .where(Copy.library_id == library_id, Copy.status != CopyStatus.REMOVED)
    )
    return LibraryIndex(
        [
            LibraryBook(
                copy_id=str(copy.id),
                work_id=str(work.id),
                edition_id=str(edition.id) if edition else None,
                title=work.title,
                subtitle=work.subtitle,
                authors=names.get(work.id, []),
                volume=edition.volume_label if edition else None,
                spine_text=copy.spine_text,
                isbn13=edition.isbn13 if edition else None,
                compartment_id=str(placement.compartment_id) if placement else None,
                box=Box.model_validate(placement.box) if placement and placement.box else None,
                colour=placement.colour if placement else None,
            )
            for copy, work, edition, placement in rows
        ]
    )


def compartments_of(session: Session, library_id: uuid.UUID) -> Sequence[tuple[Compartment, Unit]]:
    return [
        (c, u)
        for c, u in session.execute(
            select(Compartment, Unit)
            .join(Unit, Unit.id == Compartment.unit_id)
            .where(Unit.library_id == library_id)
            .order_by(Unit.label, Compartment.label)
        )
    ]
