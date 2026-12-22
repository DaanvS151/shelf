"""What people do while their photo is still being read. That can take minutes."""

import threading
import uuid

import pytest
from sqlalchemy import select, text

from shelf.db.models import Capture, CaptureKind, CaptureStatus, CopyStatus, Placement
from shelf.domain.types import Box
from shelf.services.house import NewUnit, add_unit, remove_unit
from shelf.services.ops import apply_op
from tests.services.test_scans import LEFT, START, Rig
from tests.virtual_shelf import HEIGHT, SHELVES, WIDTH, FakeRouter, VBook, VirtualShelf, row

pytestmark = pytest.mark.db

STRAIGHT = [[1.0, 0, 0], [0, 1.0, 0], [0, 0, 1.0]]


class Meanwhile(FakeRouter):
    """Something happens as soon as a photo has been given to the reader."""

    def __init__(self, what):
        super().__init__()
        self.what = what

    async def model_for(self, role, pace=None):
        what, self.what = self.what, lambda: None
        what()
        return await super().model_for(role, pace)


@pytest.fixture
def rig(database_url, tmp_path):
    rig = Rig(database_url, tmp_path)
    yield rig
    rig.engine.dispose()


async def wide_photo(rig, shelf, unit, meanwhile):
    """A photo of a whole bookcase is read, and more often when the queue would do that."""
    rig.router = rig.scans.router = Meanwhile(meanwhile)
    rig.router.shelf = shelf
    rig.router.regions = [
        Box(x0=b.x0 - 8, y0=b.y0 - 8, x1=b.x1 + 8, y1=b.y1 + 10) for b in SHELVES.values()
    ]
    scan = rig.scans.start(rig.house.library, rig.house.user)
    capture = rig.scans.add_photo(
        scan, shelf.overview(), unit_id=unit, kind=CaptureKind.OVERVIEW, to_face=STRAIGHT
    )
    for _ in range(3):
        await rig.scans.process_photo(capture, last_try=False)
    assert rig.scans.request_finish(scan)
    return rig.scans.settle(scan), capture


async def test_a_bookcase_removed_while_its_photo_is_read_takes_nothing_with_it(rig):
    await rig.overview(START)
    await rig.scan(START)
    before = rig.shelf_titles("A-1-1"), rig.shelf_titles("A-1-2")
    with rig.sessions.begin() as db:
        new = NewUnit(name="Wrong", room="Study", rows=[2], width_mm=WIDTH, height_mm=HEIGHT)
        unit = add_unit(db, rig.house.library, new)[0].id

    def remove():
        with rig.sessions.begin() as db:
            remove_unit(db, rig.house.library, unit)

    other = VirtualShelf(row("A-1-1", "Piranesi / Susanna Clarke"))
    report, capture = await wide_photo(rig, other, unit, remove)
    assert report["entries"] == []
    assert (rig.shelf_titles("A-1-1"), rig.shelf_titles("A-1-2")) == before
    assert rig.status_of("Dune") == [CopyStatus.ON_SHELF]
    with rig.sessions() as db:
        assert db.get_one(Capture, capture).status == CaptureStatus.DONE


async def test_a_photo_that_waited_while_its_bookcase_went_is_not_of_another_one(rig):
    """A photo that is already waiting for another try, from before this was looked at."""
    await rig.overview(START)
    await rig.scan(START)
    report, _ = await wide_photo(rig, VirtualShelf([]), None, lambda: None)
    assert report["entries"] == []
    assert rig.shelf_titles("A-1-1")[:2] == ["Dune", "The Hobbit"]


@pytest.mark.parametrize("width", [2100, 900])
async def test_a_bookcase_measured_while_its_photo_is_read(rig, width):
    def measure():
        change = {"id": str(uuid.uuid4()), "kind": "measure_unit", "unit": str(rig.house.unit)}
        with rig.sessions.begin() as db:
            apply_op(db, rig.house.library, rig.house.user, {**change, "width_mm": width})

    names = ["Alpha", "Bravo", "Castle", "Delta", "Echoes", "Forest"]
    books = [VBook(name, f"Writer {name}", "A-1-1", 20 + n * 120) for n, name in enumerate(names)]
    shelf = VirtualShelf(books + row("A-1-2", "Lolita / Vladimir Nabokov"))
    _, capture = await wide_photo(rig, shelf, rig.house.unit, measure)
    assert rig.shelf_titles("A-1-1") == names
    assert rig.shelf_titles("A-1-2") == ["Lolita"]
    with rig.sessions() as db:
        first = db.scalar(
            select(Placement.box).where(
                Placement.compartment_id == rig.house.shelves["A-1-1"], Placement.reading_order == 0
            )
        )
        to_face = db.get_one(Capture, capture).homography
    assert first["x0"] == pytest.approx(books[0].box.x0 * width / WIDTH, abs=3)
    assert to_face[0][0] == pytest.approx(width / WIDTH)


async def test_a_book_removed_before_the_scan_is_finished(rig):
    """Its worn spine was recognised. The scan goes on without it."""
    await rig.overview(START)
    await rig.scan(START)
    worn = VirtualShelf(
        [
            VBook(None, None, b.shelf, b.x, look="DuneFrank Herbert") if b.title == "Dune" else b
            for b in START.books
        ]
    )
    scan = rig.scans.start(rig.house.library, rig.house.user)
    rig.router.shelf, rig.router.regions = worn, [LEFT]
    await rig.scans.process_photo(rig.scans.add_photo(scan, worn.photo(LEFT)))
    with rig.sessions.begin() as db:
        dune = db.scalar(
            select(Placement.copy_id).where(
                Placement.compartment_id == rig.house.shelves["A-1-1"], Placement.reading_order == 0
            )
        )
        change = {"id": str(uuid.uuid4()), "kind": "remove", "copy": str(dune)}
        apply_op(db, rig.house.library, rig.house.user, change)
    assert rig.scans.request_finish(scan)
    counts = rig.scans.settle(scan)["counts"]
    assert counts["needs_photo"] == 1 and "new" not in counts
    assert rig.status_of("Dune") == [CopyStatus.REMOVED]


@pytest.mark.parametrize("sent_again", [True, False])
def test_a_shelf_named_while_the_photo_is_being_stored(rig, sent_again):
    """Both write to the same photo of the same scan. One waits for the other, not each for each."""
    scan = rig.scans.start(rig.house.library, rig.house.user)
    photo, shelf = START.photo(LEFT), rig.house.shelves["A-1-1"]
    capture = rig.scans.add_photo(scan, photo)
    trouble = []

    def name():
        try:
            if sent_again:
                rig.scans.add_photo(scan, photo, compartment_id=shelf)
            else:
                rig.scans.read_again(scan, capture, shelf)
        except Exception as exc:
            trouble.append(exc)

    waits = text("SELECT count(*) FROM pg_stat_activity WHERE wait_event_type = 'Lock'")
    with rig.sessions.begin() as db:
        reading = db.get_one(Capture, capture, with_for_update=True)
        reading.status = CaptureStatus.READING
        db.flush()
        person = threading.Thread(target=name)
        person.start()
        with rig.sessions() as other:
            while person.is_alive() and not other.scalar(waits):
                other.rollback()
        reading.homography = STRAIGHT
        db.flush()
    person.join()
    assert trouble == []
    with rig.sessions() as db:
        after = db.get_one(Capture, capture)
        assert (after.status, after.compartment_id) == (CaptureStatus.QUEUED, shelf)
