"""Metadata answers kept in Postgres, so a restart or a second look never asks twice."""

from __future__ import annotations

import asyncio
from datetime import UTC, datetime, timedelta
from typing import Any

from sqlalchemy import select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session, sessionmaker

from shelf.db.models import MetadataCache
from shelf.metadata.base import DEFAULT_CACHE_TTL


class PostgresCache:
    """An :class:`~shelf.metadata.base.AsyncCache` on the ``metadata_cache`` table."""

    def __init__(self, sessions: sessionmaker[Session]) -> None:
        self._sessions = sessions

    async def get(self, key: str) -> Any | None:
        return await asyncio.to_thread(self._get, key)

    async def set(self, key: str, value: Any, ttl: float | None = None) -> None:
        await asyncio.to_thread(self._set, key, value, DEFAULT_CACHE_TTL if ttl is None else ttl)

    def _get(self, key: str) -> Any | None:
        with self._sessions() as db:
            row = db.scalar(select(MetadataCache).where(MetadataCache.key == key))
            if row is None or (row.expires_at and row.expires_at < datetime.now(UTC)):
                return None
            return row.value

    def _set(self, key: str, value: Any, ttl: float) -> None:
        expires = datetime.now(UTC) + timedelta(seconds=ttl)
        row = insert(MetadataCache).values(key=key, value=value, expires_at=expires)
        with self._sessions.begin() as db:
            db.execute(
                row.on_conflict_do_update(
                    index_elements=[MetadataCache.key],
                    set_={"value": row.excluded.value, "expires_at": row.excluded.expires_at},
                )
            )
