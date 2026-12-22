"""Structured outputs the models must produce. Kept flat and simple so small local models cope."""

from __future__ import annotations

from enum import StrEnum
from typing import Annotated, Any

from pydantic import BaseModel, BeforeValidator, Field

from shelf.domain.types import ItemKind, Orientation, TextDirection


def _within(value: Any) -> Any:
    """A box drawn just past the edge of the photo ends there; it is no reason to refuse
    everything else that was read."""
    return round(min(1000, max(0, value))) if isinstance(value, int | float) else value


Edge = Annotated[int, Field(ge=0, le=1000), BeforeValidator(_within)]


class NormBox(BaseModel):
    """Box in coordinates normalised to 0..1000 on both axes (common for vision grounding)."""

    x0: Edge
    y0: Edge
    x1: Edge
    y1: Edge


class SpineReading(BaseModel):
    """What can be read on one spine (or one face-out cover)."""

    item_kind: ItemKind = Field(description="book, container (box set/slipcase), non_book, unknown")
    orientation: Orientation = Orientation.UNKNOWN
    text_direction: TextDirection = TextDirection.UNKNOWN
    visible_text: str = Field(
        description="All legible text exactly as printed, separate text blocks with ' | '"
    )
    title: str | None = None
    subtitle: str | None = None
    authors: list[str] = Field(default_factory=list)
    publisher: str | None = None
    set_name: str | None = Field(
        default=None,
        description="Publisher set or collection, e.g. Reader's Digest, Collins Classics, Dover",
    )
    volume: str | None = Field(default=None, description="Volume number printed on the spine")
    isbn: str | None = Field(default=None, description="ISBN printed on the spine, if any")
    language: str | None = Field(default=None, description="ISO 639-1 code, e.g. en, af, nl")
    contents: list[str] = Field(
        default_factory=list, description="Works listed on the spine of an omnibus volume"
    )
    inferred: bool = Field(
        default=False,
        description="True if title/authors come from your knowledge rather than legible text",
    )
    confidence: float = Field(ge=0, le=1, description="Confidence in title+authors")
    notes: str | None = Field(default=None, description="e.g. 'gilt lettering worn', 'cut off'")


class ShelfItem(SpineReading):
    """One item in a compartment photo, in reading order."""

    index: int = Field(description="Reading order: groups left to right, stacks top to bottom")
    group: int = Field(description="Index of the upright row or flat stack, left to right")
    box: NormBox | None = None


class CompartmentReading(BaseModel):
    """Everything visible in one compartment photo."""

    items: list[ShelfItem]
    obstructions: list[str] = Field(
        default_factory=list, description="Objects hiding spines, e.g. 'plant pot on stack'"
    )
    photo_issues: list[str] = Field(
        default_factory=list, description="Blur, glare, cut-off edges, too dark"
    )


class StripReading(SpineReading):
    """One numbered strip on a second-look sheet."""

    number: int = Field(description="The yellow number left of the strip")


class StripSheetReading(BaseModel):
    strips: list[StripReading]


class OutcomeStatus(StrEnum):
    CONFIRMED = "confirmed"  # identified, saved
    NOT_A_BOOK = "not_a_book"
    UNREADABLE = "unreadable"  # agent could not identify; goes to the review queue for a search


class VerificationOutcome(BaseModel):
    """Final answer of the verifier for one detection."""

    status: OutcomeStatus
    confidence: float = Field(ge=0, le=1)
    rationale: str = Field(description="One sentence a person can check quickly")
