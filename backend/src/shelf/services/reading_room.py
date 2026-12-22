"""The current state of a library, ready to send or to ask questions of.

Building a snapshot takes a moment, and most requests come when nothing has changed, so the
last one per person is kept until the library's revision moves on.
"""

from __future__ import annotations

import gzip
import json
import threading
import uuid
from dataclasses import dataclass
from functools import cached_property
from typing import Any

from sqlalchemy.orm import Session, sessionmaker

from shelf import __version__
from shelf.services.library_view import LibraryView
from shelf.services.snapshot import FORMAT, build_snapshot, revision_of
from shelf.storage import Storage


@dataclass
class Edition:
    """One person's snapshot at one revision."""

    revision: int
    snapshot: dict[str, Any]
    etag: str

    @cached_property
    def packed(self) -> bytes:
        text = json.dumps(self.snapshot, ensure_ascii=False, separators=(",", ":"))
        return gzip.compress(text.encode(), 6)

    @cached_property
    def view(self) -> LibraryView:
        return LibraryView(self.snapshot)


class ReadingRoom:
    def __init__(self, sessions: sessionmaker[Session], storage: Storage) -> None:
        self._sessions = sessions
        self._storage = storage
        self._editions: dict[tuple[uuid.UUID, uuid.UUID], Edition] = {}
        self._lock = threading.Lock()

    def etag(self, library_id: uuid.UUID, user_id: uuid.UUID, revision: int) -> str:
        return f'"{__version__}-{FORMAT}-{user_id.hex[:8]}-{library_id.hex[:8]}-{revision}"'

    def current(self, library_id: uuid.UUID, user_id: uuid.UUID) -> Edition:
        with self._sessions() as db:
            # A snapshot takes many queries. All of them must see the library at one moment,
            # also while a scan or the catalogue is being saved.
            db.connection(execution_options={"isolation_level": "REPEATABLE READ"})
            revision = revision_of(db, library_id)
            known = self._editions.get((library_id, user_id))
            if known is not None and known.revision == revision:
                return known
            with self._lock:
                known = self._editions.get((library_id, user_id))
                if known is not None and known.revision == revision:
                    return known
                snapshot = build_snapshot(db, library_id, user_id, self._storage.best)
                edition = Edition(
                    revision=snapshot["revision"],
                    snapshot=snapshot,
                    etag=self.etag(library_id, user_id, snapshot["revision"]),
                )
                self._editions[(library_id, user_id)] = edition
                return edition

    def revision(self, library_id: uuid.UUID) -> int:
        with self._sessions() as db:
            return revision_of(db, library_id)
