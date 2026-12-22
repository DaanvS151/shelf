"""Pictures on disk: kept once, never read from outside their folder, and small for a phone."""

from __future__ import annotations

from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import cv2
import numpy as np
import pytest

from shelf.storage import FileKind, Storage
from tests.services.test_ops import Home, server, signed_in


def picture(width: int, height: int, ext: str = ".jpg") -> bytes:
    """A photo with some detail in it, so that a smaller one also takes less room."""
    grain = np.random.default_rng(1).integers(0, 255, (height // 8 + 1, width // 8 + 1, 3))
    image = cv2.resize(grain.astype(np.uint8), (width, height), interpolation=cv2.INTER_NEAREST)
    return cv2.imencode(ext, image)[1].tobytes()


def size(path: Path) -> tuple[int, int]:
    height, width = cv2.imread(str(path)).shape[:2]
    return width, height


def files(storage: Storage) -> int:
    return sum(p.is_file() for p in storage.root.rglob("*"))


@pytest.fixture
def storage(tmp_path):
    return Storage(tmp_path / "pictures")


def test_the_same_picture_is_kept_once(storage):
    cover = picture(300, 450)
    first, again = (storage.put(FileKind.COVER, cover) for _ in range(2))
    other = storage.put(FileKind.COVER, picture(310, 450))
    assert first == again != other
    assert storage.read(first) == cover
    assert files(storage) == 2


@pytest.mark.parametrize(
    "key",
    [
        "../secret.jpg",
        "covers/../../secret.jpg",
        "{folder}/secret.jpg",
        "covers/{name}/../../../secret.jpg",
        "covers/{name}.part",  # half written
        "covers",
        "",
    ],
)
def test_only_our_own_pictures_can_be_asked_for(storage, tmp_path, key):
    (tmp_path / "secret.jpg").write_bytes(picture(300, 200))
    name = storage.put(FileKind.COVER, picture(300, 450)).removeprefix("covers/")
    (storage.root / "covers" / f"{name}.part").write_bytes(b"half")
    key = key.format(folder=tmp_path, name=name)
    for ask in (storage.path, storage.read, lambda k: storage.scaled(k, 96)):
        with pytest.raises(KeyError):
            ask(key)


def test_a_smaller_picture_is_made_once_and_keeps_its_shape(storage):
    key = storage.put(FileKind.CAPTURE, picture(1600, 904))
    small = storage.scaled(key, 400)
    assert size(small) == (400, 226)
    assert small.stat().st_size < storage.path(key).stat().st_size / 4
    made = small.stat().st_mtime_ns
    assert storage.scaled(key, 400) == small and small.stat().st_mtime_ns == made
    assert size(storage.scaled(key, 800)) == (800, 452)
    assert size(storage.path(key)) == (1600, 904)


def test_everybody_opens_the_same_picture_at_once(storage):
    """The first look at a full shelf, on two phones."""
    keys = [storage.put(FileKind.SPINE, picture(500, 900 + n)) for n in range(3)]
    with ThreadPoolExecutor(8) as phones:
        paths = list(phones.map(lambda n: storage.scaled(keys[n % 3], 96), range(24)))
    assert {size(p)[0] for p in paths} == {96}
    assert files(storage) == 6


@pytest.mark.parametrize("data", [picture(96, 700), b"<svg/>"], ids=["narrow", "not a picture"])
def test_what_cannot_get_smaller_is_sent_as_it_is(storage, data):
    key = storage.put(FileKind.SPINE, data)
    assert storage.scaled(key, 96) == storage.path(key)


@pytest.mark.db
def test_a_phone_asks_for_the_width_it_needs(database_url, sessions, tmp_path):
    """A few fixed widths, so that nobody can fill the disk with every size there is."""
    key = Storage(tmp_path).put(FileKind.CAPTURE, picture(2000, 1000))
    with server(database_url, tmp_path) as client:
        phone = signed_in(client, Home(sessions, []))

        def width(query: str) -> int:
            response = phone.get(f"/media/{key}{query}")
            assert response.status_code == 200 and "immutable" in response.headers["cache-control"]
            data = np.frombuffer(response.content, np.uint8)
            return cv2.imdecode(data, cv2.IMREAD_COLOR).shape[1]

        asked = ("?w=50", "?w=97", "?w=400", "?w=801", "?w=99999", "")
        assert [width(q) for q in asked] == [96, 200, 400, 1600, 1600, 2000]
    assert files(Storage(tmp_path)) == 5
