"""The whole library as one document, for the app to keep on the phone.

A home library fits in a few hundred kilobytes, so the app downloads all of it once and then
searches, browses and draws the 3D shelves without waiting for the network (or having one).
It asks again with the revision it has; when nothing changed the answer is empty.

Everything the app shows about "where" is worked out here, so the phone, the voice assistant
and the MCP tools always say the same thing.
"""

from __future__ import annotations

import re
import uuid
from collections import defaultdict
from collections.abc import Callable, Iterable, Sequence
from datetime import UTC, datetime
from typing import Any

import numpy as np
from sqlalchemy import exists, func, select
from sqlalchemy.dialects.postgresql import distinct_on
from sqlalchemy.orm import Session, aliased

from shelf.db.models import (
    AppUser,
    Author,
    BookSet,
    Capture,
    Compartment,
    Copy,
    CopyStatus,
    Detection,
    Edition,
    EditionContent,
    EventKind,
    Library,
    Loan,
    LocationEvent,
    Membership,
    Placement,
    ReviewItem,
    ReviewStatus,
    Room,
    Series,
    SeriesEntry,
    Slip,
    SlipState,
    Unit,
    UserBookState,
    WishlistItem,
    Work,
    WorkAuthor,
)
from shelf.db.queries import memories_of
from shelf.domain.geometry import Compartment as Shape
from shelf.domain.shelf_names import shelf_names
from shelf.domain.types import Box, ItemKind, Orientation
from shelf.metadata.matching import (
    authors_similarity,
    fold,
    same_title,
    spine_line,
    title_similarity,
)
from shelf.metadata.text import about_in, bio_in
from shelf.pipeline.compartment import Seen, describe
from shelf.services.catalog import work_authors
from shelf.services.scans import _short_name, day

FORMAT = 1
MIN_SERIES_VOLUMES = 2


def revision_of(db: Session, library_id: uuid.UUID) -> int:
    return db.scalar(select(Library.revision).where(Library.id == library_id)) or 0


def build_snapshot(
    db: Session,
    library_id: uuid.UUID,
    user_id: uuid.UUID,
    best: Callable[[str], str] = lambda key: key,
) -> dict[str, Any]:
    """``best`` names the picture to show for a spine that was cut out of a photo."""
    library = db.get_one(Library, library_id)
    units = _units(db, library_id)
    copies = _copies(db, library_id)
    works = _works(db, library_id, copies)
    rooms = db.scalars(select(Room).where(Room.library_id == library_id).order_by(Room.name))
    owned = {c["work"] for c in copies} | {w for c in copies for w in c.get("contents", [])}
    authors = _authors(db, works, {c.get("language", "en") for c in copies})
    return {
        "format": FORMAT,
        "revision": library.revision,
        "generated": datetime.now(UTC).isoformat(timespec="seconds"),
        "library": {"id": str(library.id), "name": library.name},
        "me": str(user_id),
        "people": _people(db, library_id),
        "rooms": [{"id": str(r.id), "name": r.name} for r in rooms],
        "units": units,
        "authors": authors,
        "works": works,
        "series": _series(db, works, owned),
        "copies": copies,
        "items": _items(db, library_id, best),
        "states": _states(db, library_id, works),
        "wishlist": _wishlist(db, library_id, [w for w in works if w["id"] in owned], authors),
        "memories": _memories(db, library_id, user_id),
        "slips": _slips(db, library_id, {c["id"] for c in copies}),
        "removed": _removed(db, library_id),
    }


def clean(record: dict[str, Any]) -> dict[str, Any]:
    """Leave out what is empty; the app treats missing and null alike."""
    return {k: v for k, v in record.items() if v not in (None, [], {}, "")}


# ------------------------------------------------------------------------------ people


def _people(db: Session, library_id: uuid.UUID) -> list[dict[str, Any]]:
    return [
        {"id": str(u.id), "name": u.display_name, "role": m.role.value}
        for u, m in db.execute(
            select(AppUser, Membership)
            .join(Membership, Membership.user_id == AppUser.id)
            .where(Membership.library_id == library_id)
            .order_by(AppUser.created_at)
        )
    ]


def _states(
    db: Session, library_id: uuid.UUID, works: Sequence[dict[str, Any]]
) -> list[dict[str, Any]]:
    return [
        clean(
            {
                "user": str(s.user_id),
                "work": str(s.work_id),
                "status": s.read_status.value,
                "rating": s.rating,
                "notes": s.notes,
                "begun": s.begun,
                "finished": s.finished,
            }
        )
        for s in db.scalars(
            select(UserBookState)
            .join(Membership, Membership.user_id == UserBookState.user_id)
            .where(
                Membership.library_id == library_id,
                # Somebody can belong to more than one library; their notes there stay there.
                UserBookState.work_id.in_([uuid.UUID(w["id"]) for w in works]),
            )
        )
    ]


def _wishlist(
    db: Session,
    library_id: uuid.UUID,
    owned: list[dict[str, Any]],
    authors: list[dict[str, Any]],
) -> list[dict[str, Any]]:
    """What is still wished for. A wish is granted once the book is in the house, however it got
    there; it stays in the database, so undoing a scan brings it back."""
    names = {a["id"]: a["name"] for a in authors}

    def granted(wish: WishlistItem) -> bool:
        for work in owned:
            if work["id"] == str(wish.work_id):
                return True
            if title_similarity(wish.title, work["title"], work.get("subtitle")) < 0.9:
                continue
            by = [names[a] for a in work.get("authors", []) if a in names]
            if not (wish.authors and by):
                return True
            if (authors_similarity("; ".join(wish.authors), by) or 0) >= 0.8:
                return True
        return False

    return [
        clean(
            {
                "id": str(w.id),
                "title": w.title,
                "authors": w.authors,
                "work": str(w.work_id) if w.work_id else None,
                "series": str(w.series_id) if w.series_id else None,
                "note": w.note,
                "by": str(w.user_id) if w.user_id else None,
                "added": w.created_at.date().isoformat(),
            }
        )
        for w in db.scalars(
            select(WishlistItem)
            .where(WishlistItem.library_id == library_id)
            .order_by(WishlistItem.created_at.desc())
        )
        if not granted(w)
    ]


def _memories(db: Session, library_id: uuid.UUID, user_id: uuid.UUID) -> list[dict[str, Any]]:
    """What the librarians know about the person who asks, and never about anybody else."""
    return [
        clean({"id": str(m.id), "text": m.text, "by": m.by, "at": m.created_at.isoformat()})
        for m in memories_of(db, library_id, user_id)
    ]


def _removed(db: Session, library_id: uuid.UUID) -> list[dict[str, Any]]:
    """What somebody took out of the library, the last one first; each can still be put back. Not
    what a closer photo showed to be misread, nor a book that came into the house again since."""
    last = (
        select(LocationEvent)
        .where(LocationEvent.library_id == library_id)
        .order_by(LocationEvent.copy_id, LocationEvent.created_at.desc())
        .ext(distinct_on(LocationEvent.copy_id))
        .subquery()
    )
    other = aliased(Copy)
    is_back = exists().where(
        other.library_id == library_id,
        other.work_id == Copy.work_id,
        other.status != CopyStatus.REMOVED,
        other.created_at > last.c.created_at,
    )
    rows = db.execute(
        select(Copy, Work, last.c.created_at)
        .join(Work, Work.id == Copy.work_id)
        .join(last, last.c.copy_id == Copy.id)
        .where(
            Copy.library_id == library_id,
            Copy.status == CopyStatus.REMOVED,
            last.c.kind == EventKind.REMOVED,
            last.c.scan_session_id.is_(None),
            ~is_back,
        )
        .order_by(last.c.created_at.desc())
    )
    return [
        clean(
            {
                "id": str(copy.id),
                "title": work.title,
                "by": ", ".join(work_authors(db, work.id)),
                "cover": (copy.art or {}).get("front") or work.cover_image,
                "at": at.isoformat(),
            }
        )
        for copy, work, at in rows
    ]


def _slips(db: Session, library_id: uuid.UUID, copies: set[str]) -> list[dict[str, Any]]:
    """Also what was thrown away: the app has to know on which day a slip last came out, and Undo
    brings one back."""
    return [
        clean(
            {
                "id": str(s.id),
                "copy": str(s.copy_id),
                "who": s.who,
                "text": s.text,
                "under": s.under,
                "talk": s.talk,
                "state": s.state.value,
                "out": s.came_out.isoformat() if s.came_out else None,
                "made": day(s.created_at).isoformat(),
            }
        )
        for s in db.scalars(
            select(Slip)
            .where(Slip.library_id == library_id, Slip.state != SlipState.NONE)
            .order_by(Slip.created_at, Slip.id)
        )
        if str(s.copy_id) in copies
    ]


# ------------------------------------------------------------------------------ places


def _units(db: Session, library_id: uuid.UUID) -> list[dict[str, Any]]:
    out = []
    for unit in db.scalars(select(Unit).where(Unit.library_id == library_id).order_by(Unit.label)):
        overview = db.get(Capture, unit.overview_capture_id) if unit.overview_capture_id else None
        shapes = [_shape(c) for c in unit.compartments]
        names = shelf_names(shapes)
        out.append(
            clean(
                {
                    "id": str(unit.id),
                    "room": str(unit.room_id),
                    "label": unit.label,
                    "name": unit.name,
                    "kind": unit.kind.value,
                    "width": unit.width_mm,
                    "height": unit.height_mm,
                    "depth": unit.depth_mm,
                    "outline": unit.outline,
                    "appearance": unit.appearance,
                    "photo": {
                        "image": overview.image,
                        "width": overview.width,
                        "height": overview.height,
                        # face millimetres -> photo pixels, to point at a book in the photo
                        "fromFace": _inverse(overview.homography),
                    }
                    if overview and overview.homography
                    else None,
                    "view": unit.view,
                    "compartments": [
                        clean(
                            {
                                "id": str(c.id),
                                "label": c.label,
                                "name": names[str(c.id)],
                                "polygon": c.polygon,
                                "depth": c.depth_mm,
                            }
                        )
                        for c in sorted(unit.compartments, key=lambda c: c.label)
                    ],
                }
            )
        )
    return out


def _shape(c: Compartment) -> Shape:
    return Shape(id=str(c.id), label=c.label, polygon=[tuple(p) for p in c.polygon])


def _inverse(matrix: Sequence[Sequence[float]]) -> list[list[float]]:
    inverse = np.linalg.inv(np.array(matrix, dtype=float))
    inverse = inverse / inverse[2, 2]
    return [[float(f"{v:.8g}") for v in row] for row in inverse]


# ------------------------------------------------------------------------------- items


def _items(db: Session, library_id: uuid.UUID, best: Callable[[str], str]) -> list[dict[str, Any]]:
    """Everything standing on a shelf, in reading order, with its place in words."""
    rows = db.execute(
        select(Placement, Compartment, Unit, Room.name)
        .join(Compartment, Compartment.id == Placement.compartment_id)
        .join(Unit, Unit.id == Compartment.unit_id)
        .join(Room, Room.id == Unit.room_id)
        .where(Placement.library_id == library_id)
        .order_by(Unit.label, Compartment.label, Placement.reading_order, Placement.id)
    ).all()
    questions = _questions(db, library_id)
    photos = _photo_boxes(db, [p.detection_id for p, *_ in rows if p.detection_id])
    things = what_they_are(db, [p for p, *_ in rows if p.kind == ItemKind.NON_BOOK])
    unnamed = [p for p, *_ in rows if not p.copy_id and p.kind == ItemKind.BOOK]
    lettering, writers = _lettering(db, unnamed), _writers(db, unnamed)
    by_shelf: dict[uuid.UUID, list[Any]] = defaultdict(list)
    for row in rows:
        by_shelf[row[1].id].append(row)
    unit_shapes: dict[uuid.UUID, dict[str, str]] = {}
    out = []
    for members in by_shelf.values():
        compartment, unit, room = members[0][1:]
        if unit.id not in unit_shapes:
            unit_shapes[unit.id] = shelf_names([_shape(c) for c in unit.compartments])
        shape = _shape(compartment).model_copy(update={"label": "§"})
        seen = [_seen(p) for p, *_ in members]
        spots = describe(seen, shape)
        shelf = unit_shapes[unit.id][str(compartment.id)]
        for placement, *_ in members:
            question = questions.get(placement.detection_id)
            image = placement.image
            if image and not question:  # to judge a question somebody needs the photo as it is
                image = best(image)
            spot = spots.get(str(placement.id), "").replace(" in §", "").strip()
            out.append(
                clean(
                    {
                        "id": str(placement.id),
                        "copy": str(placement.copy_id) if placement.copy_id else None,
                        "kind": "prop" if placement.kind == ItemKind.NON_BOOK else "book",
                        "label": _spelled(placement),
                        "text": lettering.get(placement.id),
                        "by": writers.get(placement.id),
                        "is": things.get(placement.id),
                        "shelf": str(compartment.id),
                        "box": _round_box(placement.box),
                        "size": placement.size,
                        "lean": round(placement.lean_deg, 1) or None,
                        "flat": placement.orientation == Orientation.FLAT or None,
                        "front": placement.orientation == Orientation.FACE_OUT or None,
                        "order": placement.reading_order,
                        "image": image,
                        # Sharpening guesses at letters. Whoever has to read them sees the photo.
                        "cut": placement.image
                        if not placement.copy_id
                        and placement.kind == ItemKind.BOOK
                        and image != placement.image
                        else None,
                        "colour": placement.colour,
                        "far": placement.provisional or None,
                        "question": question,
                        "photo": photos.get(placement.detection_id),
                        "where": {
                            "room": room,
                            "unit": unit.name,
                            "shelf": shelf,
                            "spot": spot,
                            "label": compartment.label,
                        },
                    }
                )
            )
    return out


def _spelled(placement: Placement) -> str | None:
    """A book nobody named yet is called what its spine says, which older scans kept as read."""
    label = placement.label
    return spine_line(label) if label and placement.kind != ItemKind.NON_BOOK else label


def _spine_art(art: dict[str, Any] | None) -> dict[str, Any] | None:
    """The spine as it was printed, upright, and how it sits in what the photo showed."""
    if not art or not art.get("spine"):
        return None
    whole = art.get("share") in (None, [0, 1])
    return clean(
        {
            "spine": art["spine"],
            "share": None if whole else art["share"],
            "flipped": art.get("flipped") or None,
            "finish": art.get("finish"),
            "colour": art.get("colour"),
        }
    )


def _seen(p: Placement) -> Seen:
    return Seen(
        id=str(p.id),
        capture_id="",
        kind=p.kind,
        orientation=p.orientation,
        lean_deg=p.lean_deg,
        box=Box.model_validate(p.box) if p.box else None,
        index=p.reading_order,
        compartment_id=str(p.compartment_id),
    )


def _round_box(box: dict[str, Any] | None) -> list[float] | None:
    return [round(box[k], 1) for k in ("x0", "y0", "x1", "y1")] if box else None


def _questions(db: Session, library_id: uuid.UUID) -> dict[uuid.UUID | None, dict[str, Any]]:
    """Open review questions by detection."""
    return {
        r.detection_id: question_for_the_app(r.question)
        for r in db.scalars(
            select(ReviewItem).where(
                ReviewItem.library_id == library_id, ReviewItem.status == ReviewStatus.OPEN
            )
        )
    }


def _lettering(db: Session, unnamed: Sequence[Placement]) -> dict[uuid.UUID, str]:
    """What else a photo showed on the spine of a book that nobody confirmed yet: "Emma" is found
    when the spine says "Jane Austen: Four Novels" and names all four."""
    found = [p.detection_id for p in unnamed if p.detection_id and p.label]
    seen = {
        d.id: d.readings[0].get("visible_text") or ""
        for d in db.scalars(select(Detection).where(Detection.id.in_(found)))
        if d.readings
    }
    out = {}
    for p in unnamed:
        if not p.label:
            continue  # a few letters
        known = set(fold(p.label).split())
        lines = [spine_line(line) for line in re.split(r"[|\n]", seen.get(p.detection_id, ""))]
        new = [line for line in lines if not set(fold(line).split()) <= known]
        if new:
            out[p.id] = ", ".join(new)
    return out


def _writers(db: Session, unnamed: Sequence[Placement]) -> dict[uuid.UUID, list[str]]:
    """Who wrote the book, as far as its spine or the set it belongs to tells. Often that is all."""
    found = {p.detection_id: p.id for p in unnamed if p.detection_id and p.label}
    return {
        found[d.id]: authors
        for d in db.scalars(select(Detection).where(Detection.id.in_(found)))
        if d.readings and (authors := d.readings[0].get("authors"))
    }


def what_they_are(db: Session, ornaments: Sequence[Placement]) -> dict[uuid.UUID, str]:
    """What each ornament is, when it is called something else."""
    found = [p.detection_id for p in ornaments if p.detection_id]
    said = {
        r.detection_id: (r.resolution or {}).get("is")
        for r in db.scalars(
            select(ReviewItem)
            .where(ReviewItem.detection_id.in_(found))
            .order_by(ReviewItem.created_at)
        )
    }
    seen = {
        d.id: _described(d.readings[0])
        for d in db.scalars(select(Detection).where(Detection.id.in_(found)))
        if d.readings and d.item_kind == ItemKind.NON_BOOK
    }
    what = {p.id: said.get(p.detection_id) or p.what or seen.get(p.detection_id) for p in ornaments}
    return {p.id: name for p in ornaments if (name := what[p.id]) and name != p.label}


def _described(reading: dict[str, Any]) -> str | None:
    """What a photo showed, as a scan names it (see ``_label`` in services/scans.py)."""
    text = reading.get("notes") or reading.get("title") or reading.get("visible_text")
    return _short_name(text) if text else None


def question_for_the_app(question: dict[str, Any]) -> dict[str, Any]:
    return clean(
        {
            "candidate": _brief(question.get("candidate")),
            "options": [_brief(c) for c in (question.get("shortlist") or [])[:4]],
            "confidence": question.get("confidence"),
            "why": question.get("rationale"),
        }
    )


def _brief(candidate: dict[str, Any] | None) -> dict[str, Any] | None:
    """A suggestion as the app shows it. ``raw`` goes back unchanged when it is accepted."""
    if not candidate:
        return None
    return clean(
        {
            "title": candidate.get("title"),
            "authors": candidate.get("authors"),
            "year": candidate.get("publish_year"),
            "contents": candidate.get("contents"),
            "raw": candidate,
        }
    )


def _photo_boxes(
    db: Session, detection_ids: Sequence[uuid.UUID]
) -> dict[uuid.UUID | None, dict[str, Any]]:
    """Which photo an item was cut from, and where in it."""
    return {
        d.id: clean(
            {
                "image": image,
                "width": width,
                "height": height,
                "quad": [[round(x), round(y)] for x, y in (d.box_image or {}).get("quad", [])],
            }
        )
        for d, image, width, height in db.execute(
            select(Detection, Capture.image, Capture.width, Capture.height)
            .join(Capture, Capture.id == Detection.capture_id)
            .where(Detection.id.in_(detection_ids))
        )
    }


# ------------------------------------------------------------------------------- books


def _copies(db: Session, library_id: uuid.UUID) -> list[dict[str, Any]]:
    rows = db.execute(
        select(Copy, Edition, BookSet, Work.original_language)
        .outerjoin(Edition, Edition.id == Copy.edition_id)
        .outerjoin(Work, Work.id == Copy.work_id)
        .outerjoin(BookSet, BookSet.id == Edition.set_id)
        .where(Copy.library_id == library_id, Copy.status != CopyStatus.REMOVED)
        .order_by(Copy.created_at, Copy.id)
    ).all()
    contents: dict[uuid.UUID, list[str]] = defaultdict(list)
    for edition_id, work_id in db.execute(
        select(EditionContent.edition_id, EditionContent.work_id).order_by(EditionContent.position)
    ):
        contents[edition_id].append(str(work_id))
    loans = {
        loan.copy_id: loan
        for loan in db.scalars(
            select(Loan)
            .join(Copy, Copy.id == Loan.copy_id)
            .where(Copy.library_id == library_id, Loan.returned_on.is_(None))
        )
    }
    out = []
    for copy, edition, book_set, language in rows:
        loan = loans.get(copy.id)
        out.append(
            clean(
                {
                    "id": str(copy.id),
                    "work": str(copy.work_id),
                    "status": copy.status.value,
                    "publisher": edition.publisher if edition else None,
                    "isbn": edition.isbn13 if edition else None,
                    "language": edition.language if edition else language,
                    "set": book_set.name if book_set else None,
                    "volume": edition.volume_label if edition else None,
                    "contents": contents.get(edition.id, []) if edition else [],
                    "spine": copy.spine_image,
                    "art": _spine_art(copy.art),
                    "front": (copy.art or {}).get("front"),
                    "match": (copy.art or {}).get("match"),
                    "text": copy.spine_text,
                    "sure": round(copy.confidence, 2) if not copy.confirmed else None,
                    "notes": copy.notes,
                    "loan": clean(
                        {
                            "to": loan.borrower,
                            "since": loan.lent_on.isoformat(),
                            "due": loan.due_on.isoformat() if loan.due_on else None,
                        }
                    )
                    if loan
                    else None,
                    "added": copy.created_at.isoformat(),
                }
            )
        )
    return out


def _works(
    db: Session, library_id: uuid.UUID, copies: Sequence[dict[str, Any]]
) -> list[dict[str, Any]]:
    ids = {uuid.UUID(c["work"]) for c in copies}
    ids |= {uuid.UUID(w) for c in copies for w in c.get("contents", [])}
    ids |= set(
        db.scalars(
            select(WishlistItem.work_id).where(
                WishlistItem.library_id == library_id, WishlistItem.work_id.is_not(None)
            )
        )
    )
    # The printing in the house, rather than any other.
    fronts = {c["work"]: c["front"] for c in reversed(copies) if c.get("front")}
    languages: dict[str, set[str]] = defaultdict(set)
    for c in copies:
        for work in (c["work"], *c.get("contents", [])):
            languages[work].add(c.get("language", "en"))
    authors: dict[uuid.UUID, list[str]] = defaultdict(list)
    for work_id, author_id in db.execute(
        select(WorkAuthor.work_id, WorkAuthor.author_id)
        .where(WorkAuthor.work_id.in_(ids))
        .order_by(WorkAuthor.position)
    ):
        authors[work_id].append(str(author_id))
    return [
        clean(
            {
                "id": str(w.id),
                "title": w.title,
                "subtitle": w.subtitle,
                "authors": authors.get(w.id, []),
                "year": w.first_publish_year,
                "about": about_in(w.description, languages[str(w.id)]),
                "aboutBy": w.description_source,
                "subjects": tidy_subjects(w.subjects),
                "known": min(max(len(w.subjects), w.known or 0), WELL_KNOWN) or None,
                "kinds": w.kinds,
                "pages": w.pages,
                "says": w.says,
                "cover": fronts.get(str(w.id)) or w.cover_image,
            }
        )
        for w in db.scalars(select(Work).where(Work.id.in_(ids)).order_by(Work.title))
    ]


def _authors(
    db: Session, works: Sequence[dict[str, Any]], languages: set[str]
) -> list[dict[str, Any]]:
    ids = {uuid.UUID(a) for w in works for a in w.get("authors", [])}
    return [
        clean(
            {
                "id": str(a.id),
                "name": a.name,
                "bio": bio_in(a.bio, languages),
                "bioBy": (a.source_ids or {}).get("bio"),
                "born": a.source_ids.get("born"),
                "died": a.source_ids.get("died"),
            }
        )
        for a in db.scalars(select(Author).where(Author.id.in_(ids)).order_by(Author.name))
    ]


def _series(db: Session, works: Sequence[dict[str, Any]], owned: set[str]) -> list[dict[str, Any]]:
    """Series with every known volume, and which of them are in the house."""
    titles = {w["id"]: w["title"] for w in works if w["id"] in owned}
    entries: dict[uuid.UUID, list[SeriesEntry]] = defaultdict(list)
    for entry in db.scalars(
        select(SeriesEntry).where(SeriesEntry.work_id.in_([uuid.UUID(w) for w in titles]))
    ):
        entries[entry.series_id].append(entry)
    out = []
    for series in db.scalars(select(Series).where(Series.id.in_(entries)).order_by(Series.name)):
        volumes = series_volumes(series.members, entries[series.id], titles, series.name)
        if len(volumes) < MIN_SERIES_VOLUMES or not any(
            (v.get("work") or v.get("inside")) in owned for v in volumes
        ):
            continue
        # Of a series nobody has a list of we only know our own volumes: never say "all" of them.
        partial = {} if series.members else {"partial": True}
        out.append({"id": str(series.id), "name": series.name, **partial, "volumes": volumes})
    return out


def series_volumes(
    members: Sequence[dict[str, Any]],
    entries: Sequence[SeriesEntry],
    titles: dict[str, str],
    name: str = "",
) -> list[dict[str, Any]]:
    """The list of volumes, with our own works filled in where they match."""
    left = {str(e.work_id): e for e in entries}
    whole = _whole_series(members, titles, left, name)
    if whole:
        left.pop(whole)
    volumes = []
    for m in members:
        number = m.get("number")
        mine = next(
            (
                w
                for w, e in left.items()
                if (number is not None and e.position_sort == number)
                or same_title(titles[w], m["title"])
            ),
            None,
        )
        if mine:
            left.pop(mine)
        volumes.append(
            clean(
                {
                    "title": titles[mine] if mine else m["title"],
                    "inside": whole if whole and not mine else None,
                    "position": m.get("position"),
                    "number": number,
                    "year": m.get("year"),
                    # Only when somebody else wrote it than the rest of the series.
                    "authors": m.get("authors"),
                    "work": mine,
                    # Companions, maps and short stories: listed, but not counted as missing.
                    "extra": (number is None or number != int(number)) or None,
                }
            )
        )
    for work_id, entry in left.items():
        volumes.append(
            clean(
                {
                    "title": titles[work_id],
                    "position": entry.position_text,
                    "number": entry.position_sort,
                    "work": work_id,
                    "extra": entry.position_sort is None or None,
                }
            )
        )
    volumes.sort(key=lambda v: (v.get("number") is None, v.get("number") or 0, v.get("year") or 0))
    return volumes


def _whole_series(
    members: Sequence[dict[str, Any]], titles: dict[str, str], ours: Iterable[str], name: str
) -> str | None:
    """Our one-volume edition of a complete series, such as The Lord of the Rings.

    Its title is the name of the series, and no single volume is called that (as with Dune).
    """
    if not 2 <= sum(1 for m in members if m.get("number") is not None) <= 7:
        return None
    return next(
        (
            w
            for w in ours
            if title_similarity(titles[w], name) >= 0.92
            and not any(title_similarity(titles[w], m["title"]) >= 0.92 for m in members)
        ),
        None,
    )


# -------------------------------------------------------------------------------- text

_SUBJECT_NOISE = re.compile(
    r"^(nyt:|series:|award:|collection[id:]|in library|accessible book|protected daisy|"
    r"open library|large type|reading level|fiction in|new york times|internet archive|"
    r"general|[a-z]+, general|translations into)|=|\d{4}-\d{2}",
    re.IGNORECASE,
)


# How many subjects the catalogue has for a book says how many people know it: a famous one has far
# more than are kept, a forgotten one none. The round through the books begins with what most people
# have an opinion on.
WELL_KNOWN = 40


# The catalogue has the same topics in Spanish, French and more, and some of them aren't in English.
_FOREIGN = re.compile(
    r"[áéíóúñçàèêëöüäß]|\b(?:conflicto|cuentos|enemistad|novela|roman|lectures et|signes)\b"
    r"|\w (?:entre|de|del|du|des|et|y|und|der) \w",
    re.IGNORECASE,
)


def tidy_subjects(subjects: Iterable[Any]) -> list[str]:
    """A handful of readable topics out of Open Library's long, noisy list."""
    out: list[str] = []
    seen: set[str] = set()
    for raw in subjects:
        subject = str(raw).split(" -- ")[0].strip(" .")
        key = subject.lower()
        if not 3 < len(subject) < 32 or _SUBJECT_NOISE.search(subject) or key in seen:
            continue
        if _FOREIGN.search(subject) or any(key in s or s in key for s in seen):
            continue
        seen.add(key)
        out.append(subject[0].upper() + subject[1:])
        if len(out) == 6:
            break
    return out


def count_open_questions(db: Session, library_id: uuid.UUID) -> int:
    return (
        db.scalar(
            select(func.count(ReviewItem.id)).where(
                ReviewItem.library_id == library_id, ReviewItem.status == ReviewStatus.OPEN
            )
        )
        or 0
    )
