"""Pop-up books: who thinks up the scenes and when (ai/popups.py asks for them).

They are stored with the work. A model makes them for a book that somebody opens, and at night for
a few that have none, and only where the role ``popups`` is given to one. Those written elsewhere
come in with ``shelf popups --import``.
"""

from __future__ import annotations

import asyncio
import logging
import uuid
from collections.abc import Mapping
from dataclasses import replace
from typing import Any

from pydantic_ai import UnexpectedModelBehavior
from sqlalchemy import func, select
from sqlalchemy.orm import Session, sessionmaker

from shelf.ai.models import MODEL_TROUBLE, ModelRouter, Pace, Role
from shelf.ai.popups import Asked, Recipe, look_up, write_popup
from shelf.ai.web import Web, WebSilent
from shelf.db.models import Copy, CopyStatus, Edition, Work
from shelf.metadata.text import about_in
from shelf.services.catalog import work_authors
from shelf.services.snapshot import tidy_subjects

logger = logging.getLogger(__name__)

A_NIGHT = 5
ABOUT = 1500  # characters
LOOKING = 90  # seconds
# The kinds of app/src/lib/kinds.ts whose key doesn't say what they are.
KINDS = {"space": "science fiction", "past": "historical novel", "lives": "true story"}


def put_in(db: Session, recipes: Mapping[uuid.UUID, Recipe]) -> tuple[int, int]:
    """Recipes written elsewhere take the place of what was there. Returns how many books are
    different now, and how many in the file aren't here."""
    works = db.scalars(select(Work).where(Work.id.in_(recipes))).all()
    changed = 0
    for work in works:
        new = recipes[work.id].kept()
        changed += work.popup != new
        work.popup = new
    return changed, len(recipes) - len(works)


class PopupWriter:
    def __init__(
        self, sessions: sessionmaker[Session], router: ModelRouter, web: Web | None = None
    ) -> None:
        self.sessions, self.router, self.web = sessions, router, web
        self._busy: dict[uuid.UUID, asyncio.Task[dict[str, Any]]] = {}

    @property
    def on_duty(self) -> bool:
        config = getattr(self.router, "config", None)
        return config is not None and Role.POPUPS in config.roles

    async def of(self, work_id: uuid.UUID, pace: Pace | None = None) -> dict[str, Any]:
        """What is stored, or else thought up now and stored.

        Two phones that open the same book wait for the same answer, so it is paid for once. When
        both have gone away by then, it is stored all the same.
        """
        stored = await asyncio.to_thread(self._stored, work_id)
        if stored is not None or not self.on_duty:
            return stored or Recipe(openings=[]).kept()
        if work_id not in self._busy:
            self._busy[work_id] = asyncio.create_task(self._make(work_id, pace))
            self._busy[work_id].add_done_callback(lambda _: self._busy.pop(work_id))
        return await asyncio.shield(self._busy[work_id])

    async def write(self, library_id: uuid.UUID, most: int = A_NIGHT) -> int:
        """Pop-up books of books that have none. Returns how many were made."""
        done = 0
        for work_id in await asyncio.to_thread(self._without, library_id, most):
            try:
                done += bool((await self.of(work_id))["openings"])
            except UnexpectedModelBehavior:
                # Or it would be the first one again every night, and the others never get a turn.
                logger.warning("no usable pop-up book for %s, it stays without", work_id)
                await asyncio.to_thread(self._keep, work_id, Recipe(openings=[]))
        logger.info("%s pop-up books made", done)
        return done

    async def _make(self, work_id: uuid.UUID, pace: Pace | None) -> dict[str, Any]:
        stored = await asyncio.to_thread(self._stored, work_id)
        if stored is not None:  # it was finished just before we began
            return stored
        asked = await asyncio.to_thread(self._ask, work_id)
        found = await self._look_up(asked, pace)
        asked = replace(asked, found=found or "")
        recipe = await write_popup(asked, await self.router.model_for(Role.POPUPS, pace))
        if found is None and not recipe.openings:
            return recipe.kept()  # not stored: another day the web may know it
        return await asyncio.to_thread(self._keep, work_id, recipe)

    async def _look_up(self, asked: Asked, pace: Pace | None) -> str | None:
        """What happens in the book, or nothing: without it the model tells what it remembers.
        None when it couldn't be looked up now."""
        model = await self.router.searcher_for(Role.POPUPS, pace)
        if model is None:
            return ""
        try:
            async with asyncio.timeout(LOOKING):
                return await look_up(asked, model, self.web)
        except (*MODEL_TROUBLE, WebSilent, TimeoutError) as error:
            logger.warning("couldn't look up %s for its pop-up book: %r", asked.title, error)
            return None

    def made(self, library_id: uuid.UUID) -> list[uuid.UUID]:
        """The books in the house that have one."""
        with self.sessions() as db:
            return list(
                db.scalars(
                    select(Work.id)
                    .where(
                        func.jsonb_array_length(Work.popup["openings"]) > 0,
                        Work.id.in_(
                            select(Copy.work_id).where(
                                Copy.library_id == library_id,
                                Copy.status != CopyStatus.REMOVED,
                            )
                        ),
                    )
                    .order_by(Work.id)
                )
            )

    def _stored(self, work_id: uuid.UUID) -> dict[str, Any] | None:
        with self.sessions() as db:
            return db.scalar(select(Work.popup).where(Work.id == work_id))

    def _keep(self, work_id: uuid.UUID, recipe: Recipe) -> dict[str, Any]:
        """What came in from elsewhere in the meantime goes first."""
        with self.sessions.begin() as db:
            work = db.get_one(Work, work_id, with_for_update=True)
            if work.popup is None:
                work.popup = recipe.kept()
            return work.popup

    def _without(self, library_id: uuid.UUID, most: int) -> list[uuid.UUID]:
        """Books in the house that nobody was asked about; those that came in last go first."""
        with self.sessions() as db:
            return list(
                db.scalars(
                    select(Work.id)
                    .join(Copy, Copy.work_id == Work.id)
                    .where(
                        Copy.library_id == library_id,
                        Copy.status != CopyStatus.REMOVED,
                        Work.popup.is_(None),
                    )
                    .group_by(Work.id)
                    .order_by(func.max(Copy.created_at).desc(), Work.id)
                    .limit(most)
                )
            )

    def _ask(self, work_id: uuid.UUID) -> Asked:
        with self.sessions() as db:
            work = db.get_one(Work, work_id)
            languages = set(db.scalars(select(Edition.language).where(Edition.work_id == work_id)))
            kinds = [KINDS.get(kind, kind) for kind in work.kinds or tidy_subjects(work.subjects)]
            return Asked(
                title=work.title,
                author=", ".join(work_authors(db, work_id)),
                kinds=", ".join(kinds),
                about=(about_in(work.description, languages) or "")[:ABOUT],
            )
