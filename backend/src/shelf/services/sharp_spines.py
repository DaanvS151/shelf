"""Sharpens the spines of a library in the background, those that are read from close by first."""

from __future__ import annotations

import logging
import uuid

import cv2
from sqlalchemy import select
from sqlalchemy.orm import Session, sessionmaker

from shelf.db.models import Placement
from shelf.imaging.sharpen import sharpened
from shelf.services.catalog import bump
from shelf.storage import Storage

logger = logging.getLogger(__name__)

AT_ONCE = 4  # a server that stops waits for these
# Pixels per millimetre from which the photo is better than what the network makes of it: it redraws
# letters that can be read as they are.
CLEAR = 3.0


def sharpen_spines(
    sessions: sessionmaker[Session], storage: Storage, library_id: uuid.UUID, limit: int = AT_ONCE
) -> int:
    """Does the next few. Returns how many are left; the phones hear of it when that is none, so
    that they don't fetch the library again for every few spines."""
    with sessions() as db:
        placed = db.execute(
            select(Placement.image, Placement.size, Placement.detail)
            .where(Placement.library_id == library_id, Placement.image.is_not(None))
            .order_by(Placement.provisional, Placement.id)
        ).all()
    # Millimetres times pixels per millimetre: how long it was in the photo.
    seen = {key: max(size) * detail if size and detail else None for key, size, detail in placed}
    clear = {key for key, _, detail in placed if detail and detail >= CLEAR}
    waiting = [
        key
        for key in seen
        if key not in clear and storage.best(key) == key and storage.path(key).exists()
    ]
    done = left = 0
    for n, key in enumerate(waiting, 1):
        spine = cv2.imread(str(storage.path(key)), cv2.IMREAD_COLOR)
        if spine is None:
            logger.warning("the picture %s can't be opened", key)
            continue
        storage.put_sharp(key, sharpened(spine, seen[key]))
        done += 1
        if done == limit:
            left = len(waiting) - n
            break
    if waiting and not left:
        with sessions.begin() as db:
            bump(db, library_id)
    return left
