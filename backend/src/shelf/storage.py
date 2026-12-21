"""Files on disk: photos, spine cut-outs, covers.

A storage key is ``<kind>/<hash>.<ext>``. Names come from the content, so a file never
changes, the same image is stored once, and browsers may cache it forever.
"""

from __future__ import annotations

import hashlib
import re
import uuid
from enum import StrEnum
from pathlib import Path

import cv2
import numpy as np

_KEY = re.compile(r"^[a-z]+/[0-9a-f]{24}\.(?:jpg|webp|png)$")


class FileKind(StrEnum):
    CAPTURE = "captures"
    SPINE = "spines"
    COVER = "covers"
    TEXTURE = "textures"


class Storage:
    def __init__(self, root: str | Path) -> None:
        self.root = Path(root)

    def put(self, kind: FileKind, data: bytes, ext: str = "jpg") -> str:
        key = f"{kind.value}/{hashlib.sha256(data).hexdigest()[:24]}.{ext}"
        path = self.root / key
        if not path.exists():
            path.parent.mkdir(parents=True, exist_ok=True)
            # Its own name: two photos can yield the same picture at the same moment.
            partial = path.with_suffix(f".{uuid.uuid4().hex[:8]}.part")
            partial.write_bytes(data)
            partial.replace(path)
        return key

    def put_image(self, kind: FileKind, image: np.ndarray, quality: int = 84) -> str:
        ok, data = cv2.imencode(".webp", image, [cv2.IMWRITE_WEBP_QUALITY, quality])
        if not ok:
            raise ValueError("could not encode image")
        return self.put(kind, data.tobytes(), "webp")

    def path(self, key: str) -> Path:
        """Path for a key. Rejects anything that isn't one of ours (no path tricks)."""
        if not _KEY.match(key):
            raise KeyError(key)
        return self.root / key

    def read(self, key: str) -> bytes:
        return self.path(key).read_bytes()
