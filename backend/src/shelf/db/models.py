"""Database schema (SQLAlchemy 2, PostgreSQL).

Reference data (works, editions, authors, series, sets) is shared across libraries; records
created by hand or by a model for books that exist in no database carry an
``owner_library_id`` and stay private to that library. Everything physical (copies,
locations, scans, history) belongs to one library.

Geometry is stored as JSON in a unit's face frame (millimetres, origin top-left, y down):
boxes as {"x0","y0","x1","y1"}, compartment outlines as [[x, y], ...].
"""

from __future__ import annotations

import uuid
from datetime import datetime
from enum import StrEnum
from typing import Any, ClassVar

from sqlalchemy import (
    CheckConstraint,
    DateTime,
    Enum,
    Float,
    ForeignKey,
    Index,
    Integer,
    MetaData,
    String,
    Text,
    UniqueConstraint,
    func,
)
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column, relationship

from shelf.domain.types import ItemKind, Orientation

NAMING = {
    "ix": "ix_%(column_0_label)s",
    "uq": "uq_%(table_name)s_%(column_0_name)s",
    "ck": "ck_%(table_name)s_%(constraint_name)s",
    "fk": "fk_%(table_name)s_%(column_0_name)s_%(referred_table_name)s",
    "pk": "pk_%(table_name)s",
}


class Base(DeclarativeBase):
    metadata = MetaData(naming_convention=NAMING)
    type_annotation_map: ClassVar[dict[Any, Any]] = {dict[str, Any]: JSONB, list[Any]: JSONB}


def _enum(e: type[StrEnum]) -> Enum:
    return Enum(e, native_enum=False, length=24, values_callable=lambda x: [m.value for m in x])


def _pk() -> Mapped[uuid.UUID]:
    return mapped_column(primary_key=True, default=uuid.uuid4)


def _created() -> Mapped[datetime]:
    return mapped_column(DateTime(timezone=True), server_default=func.now())


# --------------------------------------------------------------------------- enums


class MemberRole(StrEnum):
    OWNER = "owner"
    MEMBER = "member"


class Origin(StrEnum):
    OPENLIBRARY = "openlibrary"
    WIKIDATA = "wikidata"
    GOOGLEBOOKS = "googlebooks"
    MANUAL = "manual"  # typed by a person
    MODEL = "model"  # created from spine/cover readings


class UnitKind(StrEnum):
    BOOKCASE = "bookcase"  # freestanding
    BUILTIN = "builtin"
    SIMPLE = "simple"  # nightstand, box: membership only, no positions


class CopyStatus(StrEnum):
    ON_SHELF = "on_shelf"
    OUT = "out"  # taken off the shelf, in the house
    LENT = "lent"
    MISSING = "missing"
    REMOVED = "removed"  # given away, sold, discarded


class EventKind(StrEnum):
    PLACED = "placed"
    MOVED = "moved"
    NOT_SEEN = "not_seen"
    FOUND = "found"
    MARKED_OUT = "marked_out"
    LENT = "lent"
    RETURNED = "returned"
    REMOVED = "removed"


class ScanKind(StrEnum):
    INITIAL = "initial"
    RESCAN = "rescan"


class ScanStatus(StrEnum):
    OPEN = "open"  # capturing
    PROCESSING = "processing"
    REVIEW = "review"  # waiting for a person
    DONE = "done"


class DetectionStatus(StrEnum):
    NEW = "new"
    READ = "read"
    NEEDS_REVIEW = "needs_review"
    CONFIRMED = "confirmed"
    NOT_A_BOOK = "not_a_book"
    REJECTED = "rejected"  # false detection


class ReviewStatus(StrEnum):
    OPEN = "open"
    RESOLVED = "resolved"
    SKIPPED = "skipped"


class ReadStatus(StrEnum):
    UNREAD = "unread"
    READING = "reading"
    READ = "read"
    ABANDONED = "abandoned"


# ------------------------------------------------------------------ tenancy and users


class Library(Base):
    __tablename__ = "library"
    id: Mapped[uuid.UUID] = _pk()
    name: Mapped[str] = mapped_column(String(200))
    created_at: Mapped[datetime] = _created()


class AppUser(Base):
    __tablename__ = "app_user"
    id: Mapped[uuid.UUID] = _pk()
    email: Mapped[str] = mapped_column(String(320), unique=True)
    display_name: Mapped[str] = mapped_column(String(200))
    created_at: Mapped[datetime] = _created()


class Membership(Base):
    __tablename__ = "membership"
    library_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("library.id"), primary_key=True)
    user_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("app_user.id"), primary_key=True)
    role: Mapped[MemberRole] = mapped_column(_enum(MemberRole), default=MemberRole.MEMBER)


# -------------------------------------------------------------------- reference data


class Author(Base):
    __tablename__ = "author"
    id: Mapped[uuid.UUID] = _pk()
    name: Mapped[str] = mapped_column(String(300))
    sort_name: Mapped[str | None] = mapped_column(String(300))
    bio: Mapped[str | None] = mapped_column(Text)
    source_ids: Mapped[dict[str, Any]] = mapped_column(default=dict)
    owner_library_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("library.id"))
    created_at: Mapped[datetime] = _created()


class Work(Base):
    """The abstract book, independent of any printing."""

    __tablename__ = "work"
    id: Mapped[uuid.UUID] = _pk()
    title: Mapped[str] = mapped_column(String(500))
    subtitle: Mapped[str | None] = mapped_column(String(500))
    original_language: Mapped[str | None] = mapped_column(String(8))
    first_publish_year: Mapped[int | None] = mapped_column(Integer)
    description: Mapped[str | None] = mapped_column(Text)
    origin: Mapped[Origin] = mapped_column(_enum(Origin))
    source_ids: Mapped[dict[str, Any]] = mapped_column(default=dict)
    owner_library_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("library.id"))
    created_at: Mapped[datetime] = _created()

    authors: Mapped[list[WorkAuthor]] = relationship(
        back_populates="work", order_by="WorkAuthor.position", cascade="all, delete-orphan"
    )


class WorkAuthor(Base):
    __tablename__ = "work_author"
    work_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("work.id"), primary_key=True)
    author_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("author.id"), primary_key=True)
    position: Mapped[int] = mapped_column(Integer, default=0)
    role: Mapped[str] = mapped_column(String(40), default="author")  # editor, translator...

    work: Mapped[Work] = relationship(back_populates="authors")
    author: Mapped[Author] = relationship()


class BookSet(Base):
    """A publisher set: Reader's Digest classics, C J Langenhoven vols 1-16, Dover Thrift."""

    __tablename__ = "book_set"
    id: Mapped[uuid.UUID] = _pk()
    name: Mapped[str] = mapped_column(String(300))
    publisher: Mapped[str | None] = mapped_column(String(300))
    volume_count: Mapped[int | None] = mapped_column(Integer)
    spine_description: Mapped[str | None] = mapped_column(Text)  # helps the verifier
    owner_library_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("library.id"))
    created_at: Mapped[datetime] = _created()


class Edition(Base):
    """A published form of one work, or of several works (omnibus, see EditionContent)."""

    __tablename__ = "edition"
    id: Mapped[uuid.UUID] = _pk()
    work_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("work.id"))
    title: Mapped[str] = mapped_column(String(500))
    publisher: Mapped[str | None] = mapped_column(String(300))
    publish_year: Mapped[int | None] = mapped_column(Integer)
    isbn13: Mapped[str | None] = mapped_column(String(13), index=True)
    isbn10: Mapped[str | None] = mapped_column(String(10), index=True)
    language: Mapped[str | None] = mapped_column(String(8))
    format: Mapped[str | None] = mapped_column(String(40))  # hardback, paperback, leather...
    pages: Mapped[int | None] = mapped_column(Integer)
    height_mm: Mapped[float | None] = mapped_column(Float)
    thickness_mm: Mapped[float | None] = mapped_column(Float)
    cover_url: Mapped[str | None] = mapped_column(String(1000))
    set_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("book_set.id"))
    volume_label: Mapped[str | None] = mapped_column(String(40))
    origin: Mapped[Origin] = mapped_column(_enum(Origin))
    source_ids: Mapped[dict[str, Any]] = mapped_column(default=dict)
    owner_library_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("library.id"))
    created_at: Mapped[datetime] = _created()


class EditionContent(Base):
    """Works contained in an omnibus edition, in order."""

    __tablename__ = "edition_content"
    edition_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("edition.id"), primary_key=True)
    work_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("work.id"), primary_key=True)
    position: Mapped[int] = mapped_column(Integer, default=0)


class Series(Base):
    __tablename__ = "series"
    id: Mapped[uuid.UUID] = _pk()
    name: Mapped[str] = mapped_column(String(300))
    source_ids: Mapped[dict[str, Any]] = mapped_column(default=dict)
    origin: Mapped[Origin] = mapped_column(_enum(Origin))
    owner_library_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("library.id"))
    created_at: Mapped[datetime] = _created()


class SeriesEntry(Base):
    __tablename__ = "series_entry"
    series_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("series.id"), primary_key=True)
    work_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("work.id"), primary_key=True)
    position_text: Mapped[str | None] = mapped_column(String(40))  # "3", "3.5", "Book Two"
    position_sort: Mapped[float | None] = mapped_column(Float)


# ------------------------------------------------------------------------- copies


class Copy(Base):
    """One physical item the library owns."""

    __tablename__ = "copy"
    __table_args__ = (
        CheckConstraint("edition_id IS NOT NULL OR work_id IS NOT NULL", name="copy_has_identity"),
    )
    id: Mapped[uuid.UUID] = _pk()
    library_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("library.id"), index=True)
    edition_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("edition.id"))
    work_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("work.id"))
    container_copy_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("copy.id"))
    status: Mapped[CopyStatus] = mapped_column(_enum(CopyStatus), default=CopyStatus.ON_SHELF)
    condition: Mapped[str | None] = mapped_column(String(100))
    notes: Mapped[str | None] = mapped_column(Text)
    reference_image: Mapped[str | None] = mapped_column(String(500))  # confirmed spine crop
    created_at: Mapped[datetime] = _created()
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now()
    )


# ---------------------------------------------------------------------- locations


class Room(Base):
    __tablename__ = "room"
    __table_args__ = (UniqueConstraint("library_id", "name"),)
    id: Mapped[uuid.UUID] = _pk()
    library_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("library.id"), index=True)
    name: Mapped[str] = mapped_column(String(200))
    floor_plan: Mapped[dict[str, Any]] = mapped_column(default=dict)  # outline + unit positions


class Unit(Base):
    """A bookcase, built-in or simple container. Its front is the 'face frame' (mm)."""

    __tablename__ = "unit"
    __table_args__ = (UniqueConstraint("library_id", "label"),)
    id: Mapped[uuid.UUID] = _pk()
    library_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("library.id"), index=True)
    room_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("room.id"))
    label: Mapped[str] = mapped_column(String(20))  # "A", "B"
    name: Mapped[str] = mapped_column(String(200))
    kind: Mapped[UnitKind] = mapped_column(_enum(UnitKind))
    width_mm: Mapped[float | None] = mapped_column(Float)
    height_mm: Mapped[float | None] = mapped_column(Float)
    depth_mm: Mapped[float | None] = mapped_column(Float)
    outline: Mapped[list[Any]] = mapped_column(default=list)  # face polygon, e.g. sloped top
    overview_capture_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("capture.id", use_alter=True)
    )
    appearance: Mapped[dict[str, Any]] = mapped_column(default=dict)  # material, colours, textures

    compartments: Mapped[list[Compartment]] = relationship(
        back_populates="unit", cascade="all, delete-orphan"
    )


class Compartment(Base):
    __tablename__ = "compartment"
    __table_args__ = (UniqueConstraint("unit_id", "label"),)
    id: Mapped[uuid.UUID] = _pk()
    unit_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("unit.id"), index=True)
    label: Mapped[str] = mapped_column(String(20))  # "A-2-3", "A-1-1b"
    polygon: Mapped[list[Any]] = mapped_column()  # [[x, y], ...] in the unit face frame
    depth_mm: Mapped[float | None] = mapped_column(Float)

    unit: Mapped[Unit] = relationship(back_populates="compartments")


class Placement(Base):
    """Where a copy is now. A projection of LocationEvent; one row per placed copy."""

    __tablename__ = "placement"
    copy_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("copy.id"), primary_key=True)
    compartment_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("compartment.id"), index=True)
    box: Mapped[dict[str, Any] | None] = mapped_column(JSONB)
    orientation: Mapped[Orientation] = mapped_column(_enum(Orientation))
    reading_order: Mapped[int] = mapped_column(Integer)
    scan_session_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("scan_session.id"))
    placed_at: Mapped[datetime] = _created()


class LocationEvent(Base):
    """Append-only history of where copies were and what happened to them."""

    __tablename__ = "location_event"
    __table_args__ = (Index("ix_location_event_copy_time", "copy_id", "created_at"),)
    id: Mapped[uuid.UUID] = _pk()
    library_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("library.id"))
    copy_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("copy.id"))
    kind: Mapped[EventKind] = mapped_column(_enum(EventKind))
    compartment_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("compartment.id"))
    box: Mapped[dict[str, Any] | None] = mapped_column(JSONB)
    orientation: Mapped[Orientation | None] = mapped_column(_enum(Orientation))
    reading_order: Mapped[int | None] = mapped_column(Integer)
    scan_session_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("scan_session.id"))
    user_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("app_user.id"))
    note: Mapped[str | None] = mapped_column(Text)
    created_at: Mapped[datetime] = _created()


class Prop(Base):
    """Non-book objects on shelves, kept for the 3D twin."""

    __tablename__ = "prop"
    id: Mapped[uuid.UUID] = _pk()
    compartment_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("compartment.id"))
    label: Mapped[str] = mapped_column(String(200))
    box: Mapped[dict[str, Any] | None] = mapped_column(JSONB)
    image: Mapped[str | None] = mapped_column(String(500))
    scan_session_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("scan_session.id"))


# ------------------------------------------------------------------------ scanning


class ScanSession(Base):
    __tablename__ = "scan_session"
    id: Mapped[uuid.UUID] = _pk()
    library_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("library.id"), index=True)
    user_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("app_user.id"))
    kind: Mapped[ScanKind] = mapped_column(_enum(ScanKind))
    status: Mapped[ScanStatus] = mapped_column(_enum(ScanStatus), default=ScanStatus.OPEN)
    scope: Mapped[list[Any]] = mapped_column(default=list)  # compartment ids covered
    change_report: Mapped[dict[str, Any] | None] = mapped_column(JSONB)
    created_at: Mapped[datetime] = _created()
    completed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))


class Capture(Base):
    """One photo taken during a scan session."""

    __tablename__ = "capture"
    id: Mapped[uuid.UUID] = _pk()
    scan_session_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("scan_session.id"))
    unit_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("unit.id"))
    compartment_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("compartment.id"))
    image_path: Mapped[str] = mapped_column(String(500))
    width: Mapped[int] = mapped_column(Integer)
    height: Mapped[int] = mapped_column(Integer)
    quality: Mapped[dict[str, Any]] = mapped_column(default=dict)
    homography: Mapped[list[Any] | None] = mapped_column(JSONB)  # image -> unit face frame
    taken_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    created_at: Mapped[datetime] = _created()


class Detection(Base):
    """One item found in a capture, with everything the pipeline learned about it."""

    __tablename__ = "detection"
    id: Mapped[uuid.UUID] = _pk()
    capture_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("capture.id"), index=True)
    compartment_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("compartment.id"))
    box_image: Mapped[dict[str, Any] | None] = mapped_column(JSONB)  # pixels
    box_face: Mapped[dict[str, Any] | None] = mapped_column(JSONB)  # mm
    orientation: Mapped[Orientation] = mapped_column(_enum(Orientation))
    item_kind: Mapped[ItemKind] = mapped_column(_enum(ItemKind))
    reading_order: Mapped[int | None] = mapped_column(Integer)
    readings: Mapped[list[Any]] = mapped_column(default=list)  # SpineReading dicts + provenance
    candidates: Mapped[list[Any]] = mapped_column(default=list)  # BookCandidate dicts
    decision: Mapped[dict[str, Any] | None] = mapped_column(JSONB)  # VerificationOutcome
    status: Mapped[DetectionStatus] = mapped_column(
        _enum(DetectionStatus), default=DetectionStatus.NEW
    )
    copy_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("copy.id"))
    crop_path: Mapped[str | None] = mapped_column(String(500))
    created_at: Mapped[datetime] = _created()


class ReviewItem(Base):
    """A question for a person. Holds the paused agent run so it can be resumed."""

    __tablename__ = "review_item"
    id: Mapped[uuid.UUID] = _pk()
    detection_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("detection.id"), index=True)
    status: Mapped[ReviewStatus] = mapped_column(_enum(ReviewStatus), default=ReviewStatus.OPEN)
    question: Mapped[dict[str, Any]] = mapped_column(default=dict)  # shortlist, rationale
    agent_state: Mapped[dict[str, Any]] = mapped_column(default=dict)  # messages + pending calls
    resolution: Mapped[dict[str, Any] | None] = mapped_column(JSONB)
    resolved_by: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("app_user.id"))
    created_at: Mapped[datetime] = _created()
    resolved_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))


# ---------------------------------------------------------------------- per user


class UserBookState(Base):
    __tablename__ = "user_book_state"
    user_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("app_user.id"), primary_key=True)
    work_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("work.id"), primary_key=True)
    read_status: Mapped[ReadStatus] = mapped_column(_enum(ReadStatus), default=ReadStatus.UNREAD)
    rating: Mapped[int | None] = mapped_column(Integer)
    notes: Mapped[str | None] = mapped_column(Text)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now()
    )


class WishlistItem(Base):
    __tablename__ = "wishlist_item"
    id: Mapped[uuid.UUID] = _pk()
    library_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("library.id"))
    user_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("app_user.id"))
    work_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("work.id"))
    title: Mapped[str] = mapped_column(String(500))
    authors: Mapped[list[Any]] = mapped_column(default=list)
    series_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("series.id"))
    note: Mapped[str | None] = mapped_column(Text)
    created_at: Mapped[datetime] = _created()
