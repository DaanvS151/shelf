"""The review queue: a person settles what the machine could not.

Every open question belongs to one item on a shelf. An answer turns that item into a book of
the library (or a prop), right where it stands. A hint sends the checker agent back to work
with what the person knows.
"""

from __future__ import annotations

import asyncio
import uuid
from datetime import UTC, datetime
from typing import Any

from pydantic_ai import ModelMessagesTypeAdapter
from pydantic_ai.messages import ToolCallPart
from pydantic_ai.tools import DeferredToolRequests
from sqlalchemy import and_, delete, or_, select, true
from sqlalchemy.orm import Session, sessionmaker

from shelf.ai.models import ModelRouter, Role
from shelf.ai.verifier import deny, verify_detection
from shelf.db.models import (
    Compartment,
    Copy,
    CopyStatus,
    Detection,
    DetectionStatus,
    Edition,
    EventKind,
    LocationEvent,
    Placement,
    ReviewItem,
    ReviewStatus,
    ScanSession,
    Work,
)
from shelf.domain.types import BookCandidate, ItemKind
from shelf.pipeline.identify import Decision, Identifier, Outcome, Resolver, Spot, decision_from
from shelf.services.catalog import (
    bump,
    library_index,
    one_at_a_time,
    save_copy,
    save_work,
)
from shelf.services.scans import (
    NAMELESS,
    ScanError,
    before_state,
    close_loans,
    final_reading,
    reopen_loan,
    restore_placement,
)
from shelf.services.snapshot import what_they_are


class ReviewService:
    def __init__(
        self, sessions: sessionmaker[Session], router: ModelRouter, resolver: Resolver
    ) -> None:
        self.sessions = sessions
        self.router = router
        self.resolver = resolver

    def accept(
        self,
        placement_id: uuid.UUID,
        user_id: uuid.UUID | None,
        book: BookCandidate | None = None,
    ) -> uuid.UUID:
        """This item is ``book`` (default: what the checker proposed). Returns the copy id.

        Works for any unidentified item on a shelf, also those without an open question.
        """
        with self.sessions.begin() as db:
            placement = _open_item(db, placement_id)
            detection = _detection(db, placement)
            review = _review(db, placement)
            if book is None:
                proposal = (review.question if review else {}).get("candidate")
                if not proposal:
                    raise ScanError("There is no suggestion to accept; search for the book")
                book = BookCandidate.model_validate(proposal)
            was = _as_it_was(db, placement)
            copy = attach(db, placement, detection, book, user_id)
            answer = {"copy": str(copy.id), "was": was}
            _answered(db, placement, user_id, ReviewStatus.RESOLVED, answer)
            update_report(db, placement, {"type": "new", "copy": str(copy.id), "title": book.title})
            bump(db, placement.library_id)
            return copy.id

    def not_a_book(
        self, placement_id: uuid.UUID, user_id: uuid.UUID | None, label: str | None = None
    ) -> None:
        with self.sessions.begin() as db:
            placement = _open_item(db, placement_id)
            bump(db, placement.library_id)
            if placement.kind == ItemKind.NON_BOOK:
                if label:
                    what = what_they_are(db, [placement]).get(placement.id)
                    name_item(db, placement, user_id, label, what)
                return
            detection = _detection(db, placement)
            # What it was before somebody took it for a book.
            named = ((detection and detection.decision) or {}).get("named") or {}
            label = label or named.get("label")
            what = named.get("is") or label or NAMELESS
            answer = {"is": what, "was": _as_it_was(db, placement)}
            placement.kind = ItemKind.NON_BOOK
            placement.label = (label or placement.label or "")[:200] or None
            if detection is not None:
                detection.status = DetectionStatus.NOT_A_BOOK
            answer["not_a_book"] = placement.label
            _answered(db, placement, user_id, ReviewStatus.RESOLVED, answer)
            title = placement.label or "Ornament"
            update_report(db, placement, {"type": "prop", "title": title})

    def skip(self, placement_id: uuid.UUID, user_id: uuid.UUID | None) -> None:
        """Nobody knows; stop asking. The item stays on the shelf as unknown."""
        with self.sessions.begin() as db:
            placement = _open_item(db, placement_id)
            was = _as_it_was(db, placement)
            _answered(db, placement, user_id, ReviewStatus.SKIPPED, {"was": was})
            update_report(db, placement, {"type": "needs_photo"})
            bump(db, placement.library_id)

    async def hint(
        self, placement_id: uuid.UUID, user_id: uuid.UUID | None, text: str
    ) -> dict[str, Any]:
        """The person knows something ("it's the one with Brighton Rock"): ask the agent again.

        Returns the new question, or what the hint settled: ``{"copy": id}`` or ``{"prop": what}``.
        """
        state = await asyncio.to_thread(self._hint_state, placement_id)
        model = await self.router.model_for(Role.VERIFIER)
        index, spot, so_far, agent_state = state
        identifier = Identifier(index, self.resolver, model)
        deps = identifier.verifier_deps(spot)
        if agent_state.get("messages"):
            deps.records = {
                ref: BookCandidate.model_validate(c)
                for ref, c in agent_state.get("records", {}).items()
            }
            messages = ModelMessagesTypeAdapter.validate_python(agent_state["messages"])
            pending = _pending(messages, {a["id"] for a in agent_state["approvals"]})
            result = await verify_detection(
                deps, model, message_history=messages, answers=deny(pending, text)
            )
        else:
            spot.reading = spot.reading.model_copy(
                update={"notes": f"{spot.reading.notes or ''} The owner says: {text}".strip()}
            )
            deps = identifier.verifier_deps(spot)
            result = await verify_detection(deps, model)
        decision = decision_from(result, so_far, deps)
        if decision.outcome == Outcome.IDENTIFIED and decision.candidate:
            copy_id = await asyncio.to_thread(
                self.accept, placement_id, user_id, decision.candidate
            )
            return {"copy": str(copy_id), "title": decision.candidate.title}
        if decision.outcome == Outcome.NOT_A_BOOK:
            what = decision.rationale.partition(":")[0].strip()
            await asyncio.to_thread(self.not_a_book, placement_id, user_id, what)
            return {"prop": what or "an ornament"}
        return await asyncio.to_thread(self._new_question, placement_id, decision)

    def _hint_state(self, placement_id: uuid.UUID) -> tuple[Any, Spot, Decision, dict[str, Any]]:
        with self.sessions() as db:
            placement = _open_item(db, placement_id)
            detection = _detection(db, placement)
            reading = final_reading(detection) if detection else None
            if detection is None or reading is None:
                raise ScanError("There is no reading to work from; search for the book instead")
            review = _review(db, placement)
            compartment = db.get_one(Compartment, placement.compartment_id)
            spot = Spot(
                id=str(detection.id),
                reading=reading,
                compartment_id=str(compartment.id),
                compartment_label=compartment.label,
            )
            so_far = Decision.model_validate(detection.decision or {"outcome": Outcome.REVIEW})
            so_far.shortlist = [BookCandidate.model_validate(c) for c in detection.candidates]
            return (
                library_index(db, placement.library_id),
                spot,
                so_far,
                review.agent_state if review else {},
            )

    def _new_question(self, placement_id: uuid.UUID, decision: Decision) -> dict[str, Any]:
        with self.sessions.begin() as db:
            placement = _open_item(db, placement_id)
            question = {
                "candidate": decision.candidate.model_dump(mode="json", exclude_defaults=True)
                if decision.candidate
                else None,
                "shortlist": [
                    c.model_dump(mode="json", exclude_defaults=True) for c in decision.shortlist
                ],
                "confidence": decision.confidence,
                "rationale": decision.rationale,
            }
            review = _review(db, placement)
            if review is None:
                review = ReviewItem(
                    library_id=placement.library_id, detection_id=placement.detection_id
                )
                db.add(review)
            review.question, review.agent_state = question, decision.agent_state or {}
            bump(db, placement.library_id)
            return question


def attach(
    db: Session,
    placement: Placement,
    detection: Detection | None,
    book: BookCandidate,
    user_id: uuid.UUID | None,
) -> Copy:
    """Turn an unidentified item on a shelf into a book of the library.

    If the library is missing a copy of exactly this book, or somebody had it with them, that
    copy is back; otherwise it is a new one.
    """
    reading = final_reading(detection) if detection else None
    if reading is not None and reading.title and book.source != "model":
        # The person's answer decides; a wrong reading must not leak into the record.
        reading = reading.model_copy(update={"title": None, "authors": []})
    work = save_work(db, placement.library_id, book, reading)
    volume = select(Edition.id).where(Edition.volume_label == book.volume)
    lost = db.scalar(
        select(Copy)
        .outerjoin(Placement, Placement.copy_id == Copy.id)
        .where(
            Copy.library_id == placement.library_id,
            Copy.work_id == work.id,
            # Of a set somebody names, volume 3 isn't the volume 7 that is missing.
            Copy.edition_id.in_(volume) if book.source == "manual" and book.volume else true(),
            or_(
                Copy.status.in_([CopyStatus.OUT, CopyStatus.LENT]),
                and_(
                    Copy.status.in_([CopyStatus.MISSING, CopyStatus.ON_SHELF]),
                    Placement.id.is_(None),
                ),
            ),
        )
        .limit(1)
    )
    if lost is not None:
        stood = db.scalar(select(Placement).where(Placement.copy_id == lost.id))
        before = before_state(lost, stood)
        db.execute(delete(Placement).where(Placement.copy_id == lost.id))
        close_loans(db, lost)
        copy, kind = lost, EventKind.FOUND
        copy.status, copy.confirmed = CopyStatus.ON_SHELF, True
        copy.spine_image = placement.image or copy.spine_image
    else:
        before, kind = None, EventKind.PLACED
        copy = save_copy(
            db,
            placement.library_id,
            book.model_copy(update={"source": "catalog", "work_id": str(work.id)})
            if book.source == "catalog"
            else book,
            reading,
            confirmed=True,
            spine_image=placement.image,
        )
    placement.copy_id = copy.id
    placement.label = placement.confidence = None
    placement.kind = ItemKind.BOOK if placement.kind == ItemKind.NON_BOOK else placement.kind
    if detection is not None:
        detection.copy_id, detection.status = copy.id, DetectionStatus.CONFIRMED
    db.add(
        LocationEvent(
            library_id=placement.library_id,
            copy_id=copy.id,
            kind=kind,
            compartment_id=placement.compartment_id,
            box=placement.box,
            orientation=placement.orientation,
            reading_order=placement.reading_order,
            scan_session_id=placement.scan_session_id,
            user_id=user_id,
            before=before,
        )
    )
    db.flush()
    return copy


def name_item(
    db: Session, placement: Placement, user_id: uuid.UUID | None, label: str, what: str | None
) -> None:
    """An ornament gets another name. What it is stays with the answer about it."""
    if placement.kind != ItemKind.NON_BOOK:
        raise ScanError("That isn't an ornament any more")
    review = _last_review(db, placement)
    known = (review.resolution if review else None) or {}
    what = what or placement.label
    placement.label = label[:200]
    answer = {**known, "is": what, "not_a_book": placement.label}
    _answered(db, placement, user_id, ReviewStatus.RESOLVED, answer)
    update_report(db, placement, {"type": "prop", "title": placement.label})


def reopen(db: Session, placement: Placement, user_id: uuid.UUID | None) -> None:
    """The answer about this item was a mistake: back to how it was, with its question."""
    review, detection = _last_review(db, placement), _detection(db, placement)
    was = ((review.resolution if review else None) or {}).get("was")
    if placement.copy_id is not None:
        if was is None:
            raise ScanError("It is too late to undo that")
        _detach(db, placement, user_id)
    elif was is None and placement.kind != ItemKind.NON_BOOK:
        return  # the other phone was first
    if placement.kind == ItemKind.NON_BOOK and detection is not None:
        what = what_they_are(db, [placement]).get(placement.id) or placement.label
        if what and what != NAMELESS:  # it may turn out to be an ornament all the same
            named = {"label": placement.label, "is": what}
            detection.decision = {**(detection.decision or {}), "named": named}
    was = was or {"kind": ItemKind.BOOK, "entry": {"type": "needs_photo"}}
    placement.kind, placement.label = ItemKind(was["kind"]), was.get("label")
    placement.confidence = was.get("confidence")
    if detection is not None:
        detection.copy_id = None
        detection.status = DetectionStatus(was.get("detection") or DetectionStatus.NEEDS_PHOTO)
    if review is not None and was.get("status"):
        review.status, review.resolution = ReviewStatus(was["status"]), was["resolution"]
        if review.status == ReviewStatus.OPEN:
            review.resolved_by = review.resolved_at = None
    elif review is not None:
        db.delete(review)
    update_report(db, placement, {"copy": None, **(was.get("entry") or {})})


def _as_it_was(db: Session, placement: Placement) -> dict[str, Any]:
    """All that an answer changes about an item, for ``reopen``."""
    review, detection = _last_review(db, placement), _detection(db, placement)
    scan = db.get(ScanSession, placement.scan_session_id) if placement.scan_session_id else None
    entries = (scan.change_report or {}).get("entries", []) if scan else []
    return {
        "kind": placement.kind.value,
        "label": placement.label,
        "confidence": placement.confidence,
        "status": review.status.value if review else None,
        "resolution": review.resolution if review else None,
        "detection": detection.status.value if detection else None,
        "entry": next((e for e in entries if e.get("placement") == str(placement.id)), None),
    }


def _detach(db: Session, placement: Placement, user_id: uuid.UUID | None) -> None:
    """The book that this item was taken for is where it was before, or not here at all."""
    copy = db.get_one(Copy, placement.copy_id)
    now = before_state(copy, placement)
    before = db.scalar(
        select(LocationEvent.before)
        .where(
            LocationEvent.copy_id == copy.id,
            LocationEvent.kind.in_([EventKind.PLACED, EventKind.FOUND]),
        )
        .order_by(LocationEvent.created_at.desc())
        .limit(1)
    )
    placement.copy_id = None
    db.flush()
    close_loans(db, copy)
    if before is None:
        copy.status = CopyStatus.REMOVED
    else:
        copy.status = CopyStatus(before["status"])
        copy.spine_image = before.get("spine", copy.spine_image)
        if copy.status == CopyStatus.LENT:
            reopen_loan(db, copy)
        stood = before["placement"]
        if stood and db.get(Compartment, uuid.UUID(stood["compartment_id"])):
            back = restore_placement(copy.library_id, stood)
            back.id = uuid.UUID(stood["id"])
            db.add(back)
    db.add(
        LocationEvent(
            library_id=copy.library_id,
            copy_id=copy.id,
            kind=EventKind.UNDONE,
            user_id=user_id,
            before=now,
            note="identified by mistake",
        )
    )
    db.flush()


def _open_item(db: Session, placement_id: uuid.UUID) -> Placement:
    library_id = db.scalar(select(Placement.library_id).where(Placement.id == placement_id))
    if library_id is not None:
        one_at_a_time(db, library_id)  # two people, one question
    placement = db.get(Placement, placement_id)
    if placement is None:
        raise ScanError("That item is no longer there; a newer scan replaced it")
    if placement.copy_id is not None:
        raise ScanError("That book has already been identified")
    return placement


def _detection(db: Session, placement: Placement) -> Detection | None:
    return db.get(Detection, placement.detection_id) if placement.detection_id else None


def _review(db: Session, placement: Placement) -> ReviewItem | None:
    if placement.detection_id is None:
        return None
    return db.scalar(
        select(ReviewItem)
        .where(
            ReviewItem.detection_id == placement.detection_id,
            ReviewItem.status == ReviewStatus.OPEN,
        )
        .limit(1)
    )


def _last_review(db: Session, placement: Placement) -> ReviewItem | None:
    """The last question about an item, answered or not."""
    if placement.detection_id is None:
        return None
    return db.scalar(
        select(ReviewItem)
        .where(ReviewItem.detection_id == placement.detection_id)
        .order_by(ReviewItem.created_at.desc())
        .limit(1)
    )


def _answered(
    db: Session,
    placement: Placement,
    user_id: uuid.UUID | None,
    status: ReviewStatus,
    resolution: dict[str, Any],
) -> None:
    """Keep what a person said about an item, so that no later scan asks it again."""
    if placement.detection_id is None:
        return
    review = _last_review(db, placement)
    if review is None:
        review = ReviewItem(library_id=placement.library_id, detection_id=placement.detection_id)
        db.add(review)
    review.status, review.resolution = status, resolution
    review.resolved_by, review.resolved_at = user_id, datetime.now(UTC)


def update_report(db: Session, placement: Placement, change: dict[str, Any]) -> None:
    """Keep the scan's change report in step with the answers."""
    if placement.scan_session_id is None:
        return
    scan = db.get(ScanSession, placement.scan_session_id)
    if scan is None or not scan.change_report:
        return
    entries = [
        {k: v for k, v in {**e, **change}.items() if v is not None}
        if e.get("placement") == str(placement.id)
        else e
        for e in scan.change_report["entries"]
    ]
    for e in entries:
        if e["type"] == "new" and e.get("copy") and e.get("copy") == e.get("stood"):
            e["type"] = "moved_within"  # it is still the book that stood there
    # Another book turned out to stand where one of ours was asked about: then ours is gone.
    for e in [e for e in entries if e.get("placement") == str(placement.id) and e.get("stood")]:
        gone = {"type": "not_seen", "compartment": e["compartment"], "copy": e["stood"]}
        entries = [o for o in entries if (o["type"], o.get("copy")) != ("not_seen", e["stood"])]
        copy = db.get(Copy, uuid.UUID(e["stood"]))
        gone_for_good = copy is not None and copy.status == CopyStatus.MISSING
        if gone_for_good and e["type"] != "to_review":
            entries.append({**gone, "title": db.get_one(Work, copy.work_id).title})
    counts: dict[str, int] = {}
    for entry in entries:
        counts[entry["type"]] = counts.get(entry["type"], 0) + 1
    was = scan.change_report["counts"]
    counts |= {kind: was[kind] for kind in ("unchanged", "far") if kind in was}
    scan.change_report = {**scan.change_report, "entries": entries, "counts": counts}


def _pending(messages: list[Any], ids: set[str]) -> DeferredToolRequests:
    """Rebuild the paused approval from the stored conversation."""
    calls = [
        part
        for message in messages
        for part in message.parts
        if isinstance(part, ToolCallPart) and part.tool_call_id in ids
    ]
    return DeferredToolRequests(approvals=calls)
