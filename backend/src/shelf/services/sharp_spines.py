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

AT_ONCE = 24


def sharpen_spines(
    sessions: sessionmaker[Session], storage: Storage, library_id: uuid.UUID, limit: int = AT_ONCE
) -> int:
    """Does the next few. Returns how many are left; the phones hear of it when that is none, so
    that they don't fetch the library again for every few spines."""
    with sessions() as db:
        pictures = db.scalars(
            select(Placement.image)
            .where(Placement.library_id == library_id, Placement.image.is_not(None))
            .order_by(Placement.provisional, Placement.id)
        ).all()
    waiting = [
        key
        for key in dict.fromkeys(pictures)
        if key and storage.best(key) == key and storage.path(key).exists()
    ]
    done = 0
    for key in waiting[:limit]:
        spine = cv2.imread(str(storage.path(key)), cv2.IMREAD_COLOR)
        if spine is None:
            logger.warning("the picture %s can't be opened", key)
            continue
        storage.put_sharp(key, sharpened(spine))
        done += 1
    left = max(0, len(waiting) - limit) if done else 0
    if waiting and not left:
        with sessions.begin() as db:
            bump(db, library_id)
    return left
