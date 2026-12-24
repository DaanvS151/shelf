"""The log of what goes wrong on the phones, for whoever repairs the app.

The app writes it down (app/src/lib/diary.ts) and sends what is new. It never has titles, questions,
answers, names, notes or photos in it. Each line belongs to one signed-in phone, and goes after
sixty days, or when somebody clears the log on that phone.
"""

from __future__ import annotations

from collections import defaultdict
from collections.abc import Iterator, Sequence
from datetime import UTC, datetime, timedelta
from typing import Any, TypedDict

from sqlalchemy import delete, func, select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session

from shelf.db.models import AccessToken, PhoneLog
from shelf.services.access import Visitor

KEEP = timedelta(days=60)
AT_MOST = 2000  # lines of one phone


class Entry(TypedDict):
    line: str
    at: datetime
    last: datetime
    times: int
    kind: str
    screen: str
    app: str
    facts: dict[str, Any]


def keep(db: Session, visitor: Visitor, entries: Sequence[Entry]) -> None:
    """A line that is known already is brought up to date: it happened again."""
    rows = {entry["line"]: {**entry, "token_id": visitor.token_id} for entry in entries}
    if not rows:
        return
    new = insert(PhoneLog).values(list(rows.values()))
    db.execute(
        new.on_conflict_do_update(
            index_elements=[PhoneLog.token_id, PhoneLog.line],
            set_={name: new.excluded[name] for name in ("last", "times", "facts")},
        )
    )
    too_many = (
        select(PhoneLog.line)
        .where(PhoneLog.token_id == visitor.token_id)
        .order_by(PhoneLog.last.desc())
        .offset(AT_MOST)
    )
    db.execute(
        delete(PhoneLog).where(PhoneLog.token_id == visitor.token_id, PhoneLog.line.in_(too_many))
    )


def forget(db: Session, visitor: Visitor) -> None:
    db.execute(delete(PhoneLog).where(PhoneLog.token_id == visitor.token_id))


def tidy(db: Session) -> None:
    db.execute(delete(PhoneLog).where(PhoneLog.created_at < func.now() - KEEP))


def told(db: Session, days: int, kind: str | None = None, at_most: int = 100) -> Iterator[str]:
    """For a terminal."""
    since = datetime.now(UTC) - timedelta(days=days)
    asked = (
        select(PhoneLog, AccessToken.name)
        .join(AccessToken, AccessToken.id == PhoneLog.token_id)
        .where(PhoneLog.last >= since)
        .order_by(PhoneLog.last, PhoneLog.line)
    )
    if kind:
        asked = asked.where(PhoneLog.kind == kind)
    found = list(db.execute(asked))
    period = "the last day" if days == 1 else f"the last {days} days"
    if not found:
        yield f"Nothing in {period}."
        return

    kinds: dict[str, list[PhoneLog]] = defaultdict(list)
    for row, _ in found:
        kinds[row.kind].append(row)
    yield f"In {period}:"
    for name, rows in sorted(kinds.items(), key=lambda one: -sum(r.times for r in one[1])):
        what: dict[str, int] = defaultdict(int)
        for row in rows:
            what[_what(row)] += row.times
        most = sorted(what.items(), key=lambda one: -one[1])[:3]
        examples = ", ".join(f"{text} ({times})" for text, times in most if text)
        yield f"  {name:<9} {sum(r.times for r in rows):>4}  {examples}".rstrip()

    shown = found[-at_most:] if at_most else []
    if len(shown) < len(found):
        yield f"\n{len(found)} lines, of which the latest {len(shown)}:"
    else:
        yield ""
    for row, phone in shown:
        named = sorted(row.facts.items(), key=lambda one: one[0] not in ("what", "why", "how"))
        facts = "  ".join(f"{name}={value}" for name, value in named)
        again = f" x{row.times}" if row.times > 1 else ""
        when = row.last.astimezone()
        head = f"{when:%d %b %H:%M:%S}  {row.kind}{again}  {row.screen or '-'}"
        yield f"{head}  {facts}  [{_plain(phone)}, {row.app or '?'}]"


def _what(row: PhoneLog) -> str:
    """What tells lines of one kind apart."""
    said = (str(row.facts[name]) for name in ("what", "why", "how") if row.facts.get(name))
    return " ".join(said)


def _plain(text: str) -> str:
    return "".join(c for c in text if c.isprintable())
