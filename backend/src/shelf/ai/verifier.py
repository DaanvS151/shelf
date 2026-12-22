"""Verifier agent: checks one detection, searches book data, and commits an identification.

One run handles one detection, so a run that waits for a person never blocks the rest of
the shelf, and each run stays small enough for a local model.

Human-in-the-loop uses Pydantic AI deferred tools: ``commit_identification`` and
``mark_not_a_book`` raise ``ApprovalRequired`` when the agent's confidence is below the
auto-accept threshold. The run then ends with ``DeferredToolRequests``; the app stores the
messages, shows the review card, and resumes the run with the person's answer. A denial
carries the person's hint back to the model, which searches again.
"""

from __future__ import annotations

import copy
from collections.abc import Sequence
from dataclasses import dataclass, field
from typing import Any, Protocol

from pydantic import BaseModel, Field
from pydantic_ai import (
    Agent,
    ApprovalRequired,
    BinaryContent,
    DeferredToolRequests,
    DeferredToolResults,
    ModelMessage,
    ModelRetry,
    RunContext,
    ToolDenied,
)
from pydantic_ai.messages import UserPromptPart
from pydantic_ai.models import Model

from shelf.ai.prompts import VERIFIER_INSTRUCTIONS, VERIFIER_VERSION
from shelf.ai.schemas import OutcomeStatus, SpineReading, VerificationOutcome
from shelf.domain.types import BookCandidate

DEFAULT_AUTO_ACCEPT = 0.85


class BookLookup(Protocol):
    """Searches external book data (implemented by the metadata resolver)."""

    async def search(
        self, *, title: str | None, author: str | None, isbn: str | None
    ) -> list[BookCandidate]: ...


class CatalogLookup(Protocol):
    """Searches the user's own catalogue."""

    async def search(self, query: str) -> list[BookCandidate]: ...


class Neighbour(BaseModel):
    detection_id: str
    position: str  # "left", "right", "above", "below"
    reading: SpineReading


class DetectionContext(BaseModel):
    detection_id: str
    compartment_label: str
    reading: SpineReading
    neighbours: list[Neighbour] = Field(default_factory=list)
    previous_identity: BookCandidate | None = None  # what was here on the last scan


class Commit(BaseModel):
    detection_id: str
    status: OutcomeStatus
    candidate: BookCandidate | None
    confidence: float
    rationale: str
    approved_by_person: bool


@dataclass
class VerifierDeps:
    detection: DetectionContext
    books: BookLookup
    catalog: CatalogLookup | None = None
    picture: bytes | None = None  # JPEG of the spine, lying down
    auto_accept: float = DEFAULT_AUTO_ACCEPT
    commits: list[Commit] = field(default_factory=list)
    # Search results by the short reference shown to the model. It points at a record instead
    # of copying it out, so ids, authors and ISBNs can't get lost or garbled on the way.
    records: dict[str, BookCandidate] = field(default_factory=dict)

    def remember(self, candidates: Sequence[BookCandidate]) -> list[dict[str, Any]]:
        shown = []
        for c in candidates:
            known = next(
                (
                    r
                    for r, k in self.records.items()
                    if (k.source, k.source_id) == (c.source, c.source_id)
                ),
                None,
            )
            ref = known or f"r{len(self.records) + 1}"
            self.records[ref] = c
            summary = {
                "ref": ref,
                "title": c.title,
                "subtitle": c.subtitle,
                "authors": c.authors[:3],
                "year": c.publish_year,
                "publisher": c.publisher,
                "editions": c.popularity,
                "series": [f"{s.name} {s.position or ''}".strip() for s in c.series[:2]],
                "in_my_library": True if c.source == "catalog" else None,
            }
            shown.append({k: v for k, v in summary.items() if v})
        return shown


def _describe_detection(ctx: DetectionContext) -> str:
    lines = [
        f"Detection {ctx.detection_id} in compartment {ctx.compartment_label}.",
        f"Reading: {ctx.reading.model_dump_json(exclude_none=True)}",
    ]
    for n in ctx.neighbours:
        lines.append(f"Neighbour {n.position}: {n.reading.model_dump_json(exclude_none=True)}")
    if ctx.previous_identity:
        prev = ctx.previous_identity
        by = f" by {', '.join(prev.authors)}" if prev.authors else ""
        lines.append(
            f"From afar this was taken for: {prev.title}{by}. That was a guess, so check it."
        )
    return "\n".join(lines)


def make_verifier() -> Agent[VerifierDeps, VerificationOutcome | DeferredToolRequests]:
    agent: Agent[VerifierDeps, VerificationOutcome | DeferredToolRequests] = Agent(
        deps_type=VerifierDeps,
        output_type=[VerificationOutcome, DeferredToolRequests],
        instructions=VERIFIER_INSTRUCTIONS,
        retries=2,
        name="verifier",
    )

    @agent.tool
    async def search_book_data(
        ctx: RunContext[VerifierDeps],
        title: str | None = None,
        author: str | None = None,
        isbn: str | None = None,
    ) -> list[dict[str, Any]]:
        """Search the open book databases. Give at least one argument."""
        if not (title or author or isbn):
            return []
        results = await ctx.deps.books.search(title=title, author=author, isbn=isbn)
        return ctx.deps.remember(results[:6])

    @agent.tool
    async def search_my_library(ctx: RunContext[VerifierDeps], query: str) -> list[dict[str, Any]]:
        """Search the user's own catalogue (useful for sets, duplicates and local-only books)."""
        if ctx.deps.catalog is None:
            return []
        return ctx.deps.remember((await ctx.deps.catalog.search(query))[:5])

    @agent.tool
    async def commit_identification(
        ctx: RunContext[VerifierDeps],
        confidence: float,
        rationale: str,
        ref: str | None = None,
        title: str | None = None,
        authors: list[str] | None = None,
        contents: list[str] | None = None,
        set_name: str | None = None,
        volume: str | None = None,
    ) -> str:
        """Save which book this is.

        Args:
            confidence: Your probability that this is right. Below the auto-accept level a
                person is asked first.
            rationale: One or two short sentences for the person who checks it, in plain
                words: what the spine says, and what you aren't sure of. Nothing about
                records, databases or how you work.
            ref: The search result that is this book, e.g. "r3". Leave out only if the book
                is in no database.
            title: Needed without ref. With ref: only to give a clearer display title.
            authors: Needed without ref.
            contents: The works inside, for an omnibus or collected works.
            set_name: Publisher set it belongs to, if any.
            volume: Volume number, if any.
        """
        record = ctx.deps.records.get(ref) if ref else None
        if ref and record is None:
            raise ModelRetry(f"There is no search result {ref!r}. Known: {list(ctx.deps.records)}")
        if record is None and not title:
            raise ModelRetry("Give a ref from a search, or a title and authors.")
        if confidence < ctx.deps.auto_accept and not ctx.tool_call_approved:
            raise ApprovalRequired(
                metadata={
                    "detection_id": ctx.deps.detection.detection_id,
                    "kind": "identification",
                    "confidence": confidence,
                }
            )
        ctx.deps.commits.append(
            Commit(
                detection_id=ctx.deps.detection.detection_id,
                status=OutcomeStatus.CONFIRMED,
                candidate=committed_book(record, title, authors, contents, set_name, volume),
                confidence=confidence,
                rationale=rationale,
                approved_by_person=ctx.tool_call_approved,
            )
        )
        return "Saved."

    @agent.tool
    async def mark_not_a_book(
        ctx: RunContext[VerifierDeps], what: str, confidence: float, rationale: str
    ) -> str:
        """Record that the item is not a book (decor, notebook, game...)."""
        if confidence < ctx.deps.auto_accept and not ctx.tool_call_approved:
            raise ApprovalRequired(
                metadata={
                    "detection_id": ctx.deps.detection.detection_id,
                    "kind": "not_a_book",
                    "what": what,
                    "confidence": confidence,
                }
            )
        ctx.deps.commits.append(
            Commit(
                detection_id=ctx.deps.detection.detection_id,
                status=OutcomeStatus.NOT_A_BOOK,
                candidate=None,
                confidence=confidence,
                rationale=f"{what}: {rationale}",
                approved_by_person=ctx.tool_call_approved,
            )
        )
        return "Saved."

    return agent


def committed_book(
    record: BookCandidate | None,
    title: str | None,
    authors: list[str] | None,
    contents: list[str] | None,
    set_name: str | None,
    volume: str | None,
) -> BookCandidate:
    """The record the model pointed at, with its additions; or a book of its own."""
    if record is None:
        return BookCandidate(
            source="model",
            title=title or "Untitled",
            authors=authors or [],
            contents=contents or [],
            set_name=set_name,
            volume=volume,
        )
    extra = {
        "title": title or record.title,
        "authors": record.authors or authors or [],
        "contents": contents or record.contents,
        "set_name": set_name or record.set_name,
        "volume": volume or record.volume,
    }
    return record.model_copy(update=extra)


class VerifyResult(BaseModel):
    """Either a finished outcome, or a pause waiting for a person."""

    model_config = {"arbitrary_types_allowed": True}

    outcome: VerificationOutcome | None = None
    pending: DeferredToolRequests | None = None
    messages: list[Any] = Field(default_factory=list)  # ModelMessage list, for resuming
    commits: list[Commit] = Field(default_factory=list)
    prompt_version: str = VERIFIER_VERSION

    @property
    def needs_person(self) -> bool:
        return self.pending is not None


async def verify_detection(
    deps: VerifierDeps,
    model: Model,
    *,
    agent: Agent[VerifierDeps, VerificationOutcome | DeferredToolRequests] | None = None,
    message_history: Sequence[ModelMessage] | None = None,
    answers: DeferredToolResults | None = None,
) -> VerifyResult:
    """Run (or resume) verification for one detection."""
    agent = agent or make_verifier()
    prompt: list[Any] | None = None
    if not message_history:
        prompt = [_describe_detection(deps.detection)]
        if deps.picture:
            prompt += [
                "The spine itself, cut out of the photo:",
                BinaryContent(data=deps.picture, media_type="image/jpeg"),
            ]
    result = await agent.run(
        prompt,
        model=model,
        deps=deps,
        message_history=message_history,
        deferred_tool_results=answers,
    )
    output = result.output
    if isinstance(output, DeferredToolRequests):
        return VerifyResult(pending=output, messages=result.all_messages(), commits=deps.commits)
    return VerifyResult(outcome=output, messages=result.all_messages(), commits=deps.commits)


def without_pictures(messages: Sequence[ModelMessage]) -> list[ModelMessage]:
    """To keep with an open question: what was said, not the photo, which we have already."""
    kept = copy.deepcopy(list(messages))
    for message in kept:
        for part in message.parts:
            if isinstance(part, UserPromptPart) and not isinstance(part.content, str):
                part.content = [c for c in part.content if not isinstance(c, BinaryContent)]
    return kept


def approve(pending: DeferredToolRequests) -> DeferredToolResults:
    """Approve every pending call."""
    return DeferredToolResults(approvals={call.tool_call_id: True for call in pending.approvals})


def deny(pending: DeferredToolRequests, hint: str) -> DeferredToolResults:
    """Refuse every pending call, passing the person's hint back to the model."""
    return DeferredToolResults(
        approvals={
            call.tool_call_id: ToolDenied(f"The user says this is wrong. Their hint: {hint}")
            for call in pending.approvals
        }
    )
