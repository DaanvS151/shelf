"""Books as they were printed: a sharp spine and front, instead of what a photo shows of them.

They are made elsewhere, from the published cover of the same printing, and put into the library
with ``shelf artwork FOLDER``. The folder has one folder for each copy, named after its id:

``meta.json``  ``{"checked": true, "match": "exact", "share": [0, 1], "flipped": false,
               "finish": "matt"}``; only what somebody has checked is used
``spine.png``  upright, with the head at the top
``front.jpg``  the front cover

The photo stays the evidence: rescans compare with the photographed spine, and the book page
still shows where in the photo a book was seen.
"""

from __future__ import annotations

import json
import logging
import uuid
from pathlib import Path
from typing import Any, Literal

import cv2
import numpy as np
from pydantic import BaseModel, ValidationError, model_validator
from sqlalchemy.orm import Session

from shelf.db.models import Copy, CopyStatus
from shelf.pipeline.vision import typical_colour
from shelf.services.catalog import bump
from shelf.storage import FileKind, Storage

logger = logging.getLogger(__name__)

SPINE_HEIGHT, FRONT_HEIGHT = 1500, 1200  # pixels: sharp when a book is held in the hand


class Made(BaseModel):
    """What is known about the pictures of one copy."""

    checked: bool = False
    match: Literal["exact", "same art", "other printing"] | None = None
    share: tuple[float, float] = (0.0, 1.0)  # the part of the photographed width that is the spine
    flipped: bool = False  # it stands on its head
    finish: Literal["matt", "gloss", "cloth", "leather"] = "matt"

    @model_validator(mode="after")
    def _a_real_share(self) -> Made:
        if not 0 <= self.share[0] < self.share[1] <= 1:
            raise ValueError("share runs from left to right, between 0 and 1")
        return self


def load_artwork(
    db: Session, storage: Storage, folder: Path, library_id: uuid.UUID | None = None
) -> dict[str, int]:
    """Gives every copy in the folder its pictures. Does the same when it is run again."""
    counts = {"spines": 0, "fronts": 0, "skipped": 0}
    changed: set[uuid.UUID] = set()
    for place in sorted(p for p in folder.iterdir() if p.is_dir()):
        copy = _copy(db, place.name)
        made = _made(place / "meta.json")
        if (
            copy is None
            or made is None
            or not made.checked
            or copy.status == CopyStatus.REMOVED
            or (library_id and copy.library_id != library_id)
        ):
            counts["skipped"] += 1
            continue
        spine = _keep(storage, place / "spine.png", SPINE_HEIGHT)
        front = _keep(storage, place / "front.jpg", FRONT_HEIGHT)
        art: dict[str, Any] = {k: v for k, v in (("spine", spine), ("front", front)) if v}
        counts["spines"] += bool(spine)
        counts["fronts"] += bool(front)
        if spine:
            art |= {"share": list(made.share), "flipped": made.flipped, "finish": made.finish}
            printed = cv2.imread(str(storage.path(spine)), cv2.IMREAD_COLOR)
            if printed is not None:
                art["colour"] = typical_colour(printed)
        if art and made.match:
            art["match"] = made.match
        if copy.art != (art or None):
            copy.art = art or None
            changed.add(copy.library_id)
    for library in changed:
        bump(db, library)
    return counts


def _copy(db: Session, name: str) -> Copy | None:
    try:
        return db.get(Copy, uuid.UUID(name))
    except ValueError:
        return None


def _made(path: Path) -> Made | None:
    try:
        return Made.model_validate(json.loads(path.read_text()))
    except FileNotFoundError:
        return None
    except (ValueError, ValidationError) as error:
        logger.warning("%s can't be used: %s", path, error)
        return None


def _keep(storage: Storage, path: Path, height: int) -> str | None:
    image = cv2.imread(str(path), cv2.IMREAD_COLOR) if path.is_file() else None
    if image is None:
        return None
    if image.shape[0] > height:
        width = max(1, round(image.shape[1] * height / image.shape[0]))
        image = np.asarray(cv2.resize(image, (width, height), interpolation=cv2.INTER_AREA))
    return storage.put_image(FileKind.ART, image, quality=88)
