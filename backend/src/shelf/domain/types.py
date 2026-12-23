"""Shared value types used across the scan pipeline, geometry, diffing and AI layers.

These are plain Pydantic models with no database or network dependencies, so every
module (and every test) can use them freely.
"""

from __future__ import annotations

from enum import StrEnum

from pydantic import BaseModel, Field, model_validator


class Orientation(StrEnum):
    """How an item sits in a compartment."""

    UPRIGHT = "upright"  # standing, spine facing out
    FLAT = "flat"  # lying in a horizontal stack, spine facing out
    LEANING = "leaning"  # tilted against a neighbour or the compartment wall
    FACE_OUT = "face_out"  # cover facing out (no spine visible)
    UNKNOWN = "unknown"


class ItemKind(StrEnum):
    """What a detected region on a shelf is."""

    BOOK = "book"
    CONTAINER = "container"  # slipcase or box set holding several books
    NON_BOOK = "non_book"  # decor, notebooks, games, devices...
    UNKNOWN = "unknown"


class TextDirection(StrEnum):
    """Direction of the title text on a spine, as seen by the camera."""

    HORIZONTAL = "horizontal"  # flat stacks
    TOP_TO_BOTTOM = "top_to_bottom"  # usual English convention
    BOTTOM_TO_TOP = "bottom_to_top"  # older European / Afrikaans convention
    UNKNOWN = "unknown"


class Box(BaseModel):
    """Axis-aligned rectangle in some 2D frame (image pixels or unit-face millimetres).

    The frame is not stored on the box; callers keep track of which frame they use.
    """

    x0: float
    y0: float
    x1: float
    y1: float

    @model_validator(mode="after")
    def _ordered(self) -> Box:
        if self.x1 < self.x0 or self.y1 < self.y0:
            raise ValueError(f"box corners out of order: {self}")
        return self

    @property
    def width(self) -> float:
        return self.x1 - self.x0

    @property
    def height(self) -> float:
        return self.y1 - self.y0

    @property
    def area(self) -> float:
        return self.width * self.height

    @property
    def center(self) -> tuple[float, float]:
        return ((self.x0 + self.x1) / 2, (self.y0 + self.y1) / 2)

    def iou(self, other: Box) -> float:
        ix0, iy0 = max(self.x0, other.x0), max(self.y0, other.y0)
        ix1, iy1 = min(self.x1, other.x1), min(self.y1, other.y1)
        if ix1 <= ix0 or iy1 <= iy0:
            return 0.0
        inter = (ix1 - ix0) * (iy1 - iy0)
        union = self.area + other.area - inter
        return inter / union if union > 0 else 0.0

    def scaled(self, sx: float, sy: float | None = None) -> Box:
        sy = sx if sy is None else sy
        return Box(x0=self.x0 * sx, y0=self.y0 * sy, x1=self.x1 * sx, y1=self.y1 * sy)


class SeriesRef(BaseModel):
    """A work's membership in a series, e.g. Discworld #33."""

    name: str
    position: str | None = None  # kept as text: "3", "3.5", "Book Two"
    source: str | None = None
    source_id: str | None = None


class BookCandidate(BaseModel):
    """A possible identity for a physical book, from a metadata source or a model."""

    source: str  # "openlibrary", "wikidata", "googlebooks", "catalog", "model"
    source_id: str | None = None
    title: str
    subtitle: str | None = None
    authors: list[str] = Field(default_factory=list)
    publisher: str | None = None
    publish_year: int | None = None
    isbn13: list[str] = Field(default_factory=list)
    isbn10: list[str] = Field(default_factory=list)
    work_id: str | None = None  # source's work-level id (e.g. Open Library /works/OL...W)
    edition_id: str | None = None  # source's edition-level id
    languages: list[str] = Field(default_factory=list)  # ISO 639 codes where known
    series: list[SeriesRef] = Field(default_factory=list)
    cover_url: str | None = None
    description: str | None = None
    contents: list[str] = Field(
        default_factory=list, description="Works inside an omnibus or collected-works volume"
    )
    set_name: str | None = None  # publisher set, e.g. "Reader's Digest Best Loved Books"
    volume: str | None = None
    popularity: int | None = None  # number of known editions; breaks ties between namesakes
    score: float | None = None  # source- or matcher-specific relevance in [0, 1]
    # The number on the book in the hand. The record may be of another edition.
    isbn: str | None = None
