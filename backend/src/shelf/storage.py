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
    ATLAS = "atlases"
    SHARP = "sharp"  # spines, sharpened for looking at (imaging/sharpen.py); made again when lost
    ART = "art"  # how a book really looks, from its published cover
    LOOK = "looks"  # what somebody held in front of the lens
    VIEW = "views"  # a bookcase in its room, as the 3D view on a phone drew it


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

    def scaled(self, key: str, width: int) -> Path:
        """A smaller version for the screen, made once and kept next to the originals."""
        original = self.path(key)
        small = self.root / "scaled" / str(width) / f"{key.replace('/', '-')}.webp"
        if small.exists():
            return small
        image = cv2.imread(str(original), cv2.IMREAD_COLOR)
        if image is None or image.shape[1] <= width:
            return original
        height = max(1, round(image.shape[0] * width / image.shape[1]))
        image = cv2.resize(image, (width, height), interpolation=cv2.INTER_AREA)
        return small if self._write(small, image, 80) else original

    def put_sharp(self, key: str, image: np.ndarray) -> None:
        """The sharpened version of this spine, which `best` finds from now on."""
        self._write(self.root / self.sharp(key), image, 82)

    @staticmethod
    def _write(path: Path, image: np.ndarray, quality: int) -> bool:
        ok, data = cv2.imencode(".webp", image, [cv2.IMWRITE_WEBP_QUALITY, quality])
        if ok:
            path.parent.mkdir(parents=True, exist_ok=True)
            partial = path.with_suffix(f".{uuid.uuid4().hex[:8]}.part")
            partial.write_bytes(data.tobytes())
            partial.replace(path)
        return bool(ok)

    def best(self, key: str) -> str:
        """The sharpened version of a spine, when it is there; else the key itself."""
        sharp = self.sharp(key)
        return sharp if (self.root / sharp).exists() else key

    @staticmethod
    def sharp(key: str) -> str:
        return f"{FileKind.SHARP.value}/{key.rpartition('/')[2].rpartition('.')[0]}.webp"

    def path(self, key: str) -> Path:
        """Path for a key. Rejects anything that isn't one of ours (no path tricks)."""
        if not _KEY.match(key):
            raise KeyError(key)
        return self.root / key

    def remove(self, key: str) -> None:
        """Gone for good, with its smaller versions. Whoever asks makes sure nothing uses it."""
        self.path(key).unlink(missing_ok=True)
        for small in self.root.glob(f"scaled/*/{key.replace('/', '-')}.webp"):
            small.unlink(missing_ok=True)

    def read(self, key: str) -> bytes:
        return self.path(key).read_bytes()
