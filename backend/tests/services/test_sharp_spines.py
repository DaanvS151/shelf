"""Spines are shown sharper than the photo they were cut from; the photo stays what it was."""

from __future__ import annotations

import cv2
import numpy as np
import pytest
from sqlalchemy import select

from shelf.db.models import Placement
from shelf.imaging.sharpen import TALLEST, sharpened
from shelf.services.sharp_spines import sharpen_spines
from shelf.services.snapshot import build_snapshot
from shelf.storage import FileKind, Storage
from tests.services.test_ops import Home


def spine(height: int, width: int, text: str = "DUNE") -> np.ndarray:
    lying = np.full((width, height, 3), (60, 90, 40), np.uint8)
    size = width / 45
    cv2.putText(lying, text, (height // 5, round(width * 0.7)), 0, size, (235, 240, 240), 2)
    return np.asarray(cv2.rotate(lying, cv2.ROTATE_90_CLOCKWISE))


def steepness(image: np.ndarray) -> float:
    grey = cv2.cvtColor(image, cv2.COLOR_BGR2GRAY)
    return float(np.percentile(np.abs(np.diff(grey.astype(int), axis=0)), 99.5))


@pytest.mark.parametrize("height", [720, 420])
def test_soft_edges_become_firm_and_nothing_moves(height):
    truth = spine(height, 60)
    soft = cv2.GaussianBlur(truth, (0, 0), 1.6)
    better = sharpened(soft)
    assert better.shape[0] == TALLEST
    again = cv2.resize(better, (60, height), interpolation=cv2.INTER_AREA)
    assert steepness(again) > 1.15 * steepness(soft)
    assert np.abs(again.astype(int) - truth).mean() < np.abs(soft.astype(int) - truth).mean() + 1
    assert np.abs(again.mean((0, 1)) - truth.mean((0, 1))).max() < 6  # the same colours


def test_a_spine_from_across_the_room_loses_nothing_of_the_little_there_is():
    photo = cv2.resize(spine(600, 100), (20, 120), interpolation=cv2.INTER_AREA)
    better = sharpened(photo, seen=120)
    assert better.shape[:2] == (480, 80)
    enlarged = cv2.resize(photo, (100, 600), interpolation=cv2.INTER_CUBIC)
    same = sharpened(enlarged, seen=120)
    assert same.shape[:2] == (480, 80)
    assert np.abs(same.astype(int) - better).mean() < 6
    assert sharpened(np.zeros((200, 3, 3), np.uint8), seen=40).shape[0] == 160  # a thin one


@pytest.mark.db
def test_the_library_shows_them_once_all_are_done(sessions, tmp_path):
    home, storage = Home(sessions), Storage(tmp_path)
    with sessions.begin() as db:
        ours = select(Placement).where(Placement.library_id == home.library)
        placements = db.scalars(ours.order_by(Placement.id)).all()[:3]
        for n, place in enumerate(placements[:2]):
            place.image = storage.put_image(FileKind.SPINE, spine(300 + n, 40))
        placements[2].image = "spines/" + "0" * 24 + ".webp"  # gone from the disk
        photographed = {str(p.id): p.image for p in placements}
    before = home.see()["revision"]

    assert sharpen_spines(sessions, storage, home.library, limit=1) == 1
    assert home.see()["revision"] == before
    assert sharpen_spines(sessions, storage, home.library, limit=1) == 0
    assert home.see()["revision"] == before + 1
    assert sharpen_spines(sessions, storage, home.library) == 0
    assert home.see()["revision"] == before + 1  # nothing left to do, nothing to fetch

    with sessions() as db:
        seen = build_snapshot(db, home.library, home.user, storage.best)
    shown = {i["id"]: i.get("image") for i in seen["items"] if i["id"] in photographed}
    kinds = sorted(key.partition("/")[0] for key in shown.values())
    assert kinds == ["sharp", "sharp", "spines"]
    for key in photographed.values():
        assert key.startswith("spines/")


@pytest.mark.db
def test_a_picture_that_cannot_be_opened_does_not_hold_up_the_others(sessions, tmp_path):
    home, storage = Home(sessions), Storage(tmp_path)
    with sessions.begin() as db:
        ours = select(Placement).where(Placement.library_id == home.library)
        broken, *others = db.scalars(ours.order_by(Placement.provisional, Placement.id)).all()[:3]
        for n, place in enumerate(others):
            place.image = storage.put_image(FileKind.SPINE, spine(300 + n, 40))
        broken.image = "spines/" + "0" * 24 + ".webp"
        storage.path(broken.image).write_bytes(b"half a picture")
        whole = [place.image for place in others]
    while sharpen_spines(sessions, storage, home.library, limit=1):
        pass
    assert all(storage.best(key) != key for key in whole)
