"""Slips of paper in books: who writes them and when (ai/slips.py writes the words).

A model does it at night, a few books at a time, for books that have none, and only where the role
``slips`` is given to one. Slips written elsewhere come in with ``shelf slips --import``.
"""

from __future__ import annotations

import asyncio
import logging
import random
import uuid
from collections.abc import Iterable, Sequence
from typing import Annotated

from pydantic import BaseModel, Field
from pydantic_ai import UnexpectedModelBehavior
from sqlalchemy import exists, select
from sqlalchemy.orm import Session, sessionmaker

from shelf.ai.models import ModelRouter, Role
from shelf.ai.personas import PERSONAS, PLAIN, Persona
from shelf.ai.slips import LONGEST, SHAPES, WAYS, Asked, Left, write_slip
from shelf.db.models import Copy, CopyStatus, Edition, Slip, SlipState, Work
from shelf.metadata.text import about_in
from shelf.services.catalog import bump, work_authors

logger = logging.getLogger(__name__)

A_NIGHT = 10
CHOICE = 4  # of the librarians may write in a book; more would be a lot to read for one line
SECOND = 0.25  # how often somebody writes underneath
OLDEST = 40  # slips of one person to choose examples from: those from before the model wrote any
ALONG = 6  # of each go along
PAIRS = 5  # with something underneath
UNREAD = (SlipState.WAITING, SlipState.OUT)

Words = Annotated[str, Field(min_length=1, max_length=LONGEST)]


class Under(BaseModel):
    who: str
    text: Words


class Written(BaseModel):
    """A slip from elsewhere."""

    copy_id: uuid.UUID = Field(alias="copy")
    who: str
    text: Words
    under: Under | None = None


def put_in(db: Session, library_id: uuid.UUID, slips: Iterable[Written]) -> int:
    """Slips written elsewhere, into the books they are for. A line nobody has read yet makes way
    for the new one; what was read or thrown away stays as it is."""
    done = 0
    for written in slips:
        people = [written.who, *([written.under.who] if written.under else [])]
        if strangers := [who for who in people if who not in PERSONAS]:
            raise ValueError(f"nobody here is called {strangers[0]}")
        copy = db.get(Copy, written.copy_id)
        if copy is None or copy.library_id != library_id or copy.status == CopyStatus.REMOVED:
            continue
        slip = db.scalar(select(Slip).where(Slip.copy_id == copy.id, Slip.talk.is_(None)))
        if slip is None:
            slip = Slip(library_id=library_id, copy_id=copy.id)
            db.add(slip)
        elif slip.state == SlipState.NONE:
            slip.state = SlipState.WAITING
        elif slip.state not in UNREAD:
            continue
        slip.who, slip.text = written.who, written.text
        slip.under = written.under.model_dump() if written.under else None
        done += 1
    if done:
        bump(db, library_id)
    return done


class SlipWriter:
    def __init__(self, sessions: sessionmaker[Session], router: ModelRouter) -> None:
        self.sessions, self.router = sessions, router

    @property
    def on_duty(self) -> bool:
        config = getattr(self.router, "config", None)
        return config is not None and Role.SLIPS in config.roles

    async def write(self, library_id: uuid.UUID, most: int = A_NIGHT) -> int:
        """Slips for books that have none. Returns how many were written."""
        model = await self.router.model_for(Role.SLIPS)
        done = 0
        for copy_id in await asyncio.to_thread(self._without, library_id, most):
            asked = await asyncio.to_thread(self._ask, library_id, copy_id)
            try:
                slip = await write_slip(asked, model)
            except UnexpectedModelBehavior:
                logger.warning("no usable slip for %s, it stays empty", copy_id)
                slip = None
            under = {"who": asked.second.key, "text": slip.under} if slip and asked.second else None
            with self.sessions.begin() as db:
                db.add(
                    Slip(
                        library_id=library_id,
                        copy_id=copy_id,
                        who=slip.who if slip else "",
                        text=slip.text if slip else "",
                        under=under if under and under["text"].strip() else None,
                        state=SlipState.WAITING if slip else SlipState.NONE,
                    )
                )
                bump(db, library_id)
            done += slip is not None
        logger.info("%s slips written", done)
        return done

    def _without(self, library_id: uuid.UUID, most: int) -> list[uuid.UUID]:
        """Books nobody has written in; the ones that came in last go first."""
        written = exists().where(Slip.copy_id == Copy.id, Slip.talk.is_(None))
        with self.sessions() as db:
            return list(
                db.scalars(
                    select(Copy.id)
                    .where(
                        Copy.library_id == library_id,
                        Copy.status != CopyStatus.REMOVED,
                        Copy.work_id.is_not(None),
                        ~written,
                    )
                    .order_by(Copy.created_at.desc(), Copy.id)
                    .limit(most)
                )
            )

    def _ask(self, library_id: uuid.UUID, copy_id: uuid.UUID) -> Asked:
        with self.sessions() as db:
            copy = db.get_one(Copy, copy_id)
            work = db.get_one(Work, copy.work_id)
            authors = work_authors(db, work.id)
            lines = [f"{work.title} by {', '.join(authors) or 'an unknown writer'}"]
            if work.first_publish_year:
                lines.append(f"First published in {work.first_publish_year}")
            edition = copy.edition_id and db.get(Edition, copy.edition_id)
            if about := about_in(work.description, [edition.language if edition else None]):
                lines.append(f"Known about it: {about[:1500]}")
            people = _who_may(work.title, random.Random(copy_id.int))
            turn = random.Random(copy_id.int + 1)
            left = _left(db, library_id, work.id, [p.key for p in people], turn)
        second = turn.choice(people[1:]) if turn.random() < SECOND else None
        return Asked(
            book="\n".join(lines),
            people=[p for p in people if p is not second],
            second=second,
            agrees=turn.random() < 0.5,
            left=left,
            shape=turn.choice(SHAPES),
            way=turn.choice(WAYS),
        )


def _who_may(title: str, chance: random.Random) -> list[Persona]:
    """A few of them, others for each book. Whoever comes from this very book is always there."""
    at_home = [p for p in PERSONAS.values() if p.book and p.book.casefold() == title.casefold()]
    others = [p for p in PERSONAS.values() if p is not PLAIN and p not in at_home]
    return at_home + chance.sample(others, CHOICE - len(at_home))


def _left(
    db: Session, library_id: uuid.UUID, work_id: uuid.UUID, people: list[str], turn: random.Random
) -> list[Left]:
    """What they wrote in other books. The oldest, or a model would copy its own habits."""
    there = (
        select(Slip.who, Slip.text, Slip.under, Work.title)
        .join(Copy, Slip.copy_id == Copy.id)
        .join(Work, Copy.work_id == Work.id)
        .where(
            Slip.library_id == library_id,
            Slip.talk.is_(None),
            Slip.text != "",
            Slip.state != SlipState.AWAY,  # they threw it out
            Work.id != work_id,
        )
        .order_by(Slip.created_at, Slip.id)
    )

    def some(rows: Sequence[Left], most: int) -> list[Left]:
        return turn.sample(rows, min(most, len(rows)))

    left: list[Left] = []
    for who in people:
        rows = db.execute(there.where(Slip.who == who).limit(OLDEST))
        left += some([Left(who, text, title) for _, text, _, title in rows], ALONG)
    rows = db.execute(there.where(Slip.under.is_not(None)).limit(OLDEST))
    pairs = [
        Left("", text, title, f'{PERSONAS[under["who"]].called}: "{under["text"]}"')
        for _, text, under, title in rows
        if under["who"] in PERSONAS
    ]
    return left + some(pairs, PAIRS)
