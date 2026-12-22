"""Undoing a scan: everything as it was, except what people said about a book since."""

import uuid
from concurrent.futures import ThreadPoolExecutor

import pytest

from shelf.services.scans import ScanError, ScanService, _Settlement
from shelf.storage import Storage
from tests.services.test_ops import BOOKS, Home
from tests.virtual_shelf import SHELVES, FakeResolver, FakeRouter, VirtualShelf, row

pytestmark = pytest.mark.db

LEFT = BOOKS[:3]
PLUS_ONE = row(
    "A-1-1",
    "Middlemarch / George Eliot",
    "Beloved / Toni Morrison",
    "The Trial / Franz Kafka",
    "Kindred / Octavia E. Butler",
)


@pytest.fixture
def home(sessions):
    return Home(sessions, LEFT)


@pytest.fixture
def undo(home, tmp_path):
    scans = ScanService(home.sessions, Storage(tmp_path), FakeRouter(), FakeResolver())
    return lambda scan: scans.undo(scan, home.user)


async def test_a_loan_that_a_scan_closed_is_open_again(home, undo, tmp_path):
    home.op("lend", copy=home.id("Beloved"), to="The neighbours", due="2027-03-01")
    before = home.copy("Beloved")
    scan = await home.scan_left(tmp_path, LEFT)
    assert home.copy("Beloved")["status"] == "on_shelf"
    undo(scan)
    after = home.copy("Beloved")
    assert (after["status"], after["loan"]) == ("lent", before["loan"])


async def test_what_somebody_did_with_a_book_since_is_left_alone(home, undo, tmp_path):
    lost = [b for b in LEFT if b.title != "Beloved"]
    await home.scan_left(tmp_path, lost)
    assert home.copy("Beloved")["status"] == "missing"
    found = await home.scan_left(tmp_path, LEFT)
    home.op("lend", copy=home.id("Beloved"), to="The neighbours")
    lent, place = home.copy("Beloved"), home.item("Beloved")["shelf"]
    undo(found)
    assert home.copy("Beloved") == lent
    assert home.item("Beloved")["shelf"] == place


async def test_a_book_the_scan_added_leaves_wherever_it_went(home, undo, tmp_path):
    scan = await home.scan_left(tmp_path, PLUS_ONE)
    home.op("move", copy=home.id("Kindred"), shelf=home.right)
    undo(scan)
    assert home.copy("Kindred") is None
    assert [i for i in home.see()["items"] if i["shelf"] == home.right] == []
    assert home.titles(home.left) == [b.title for b in LEFT]


async def test_the_last_scan_of_a_shelf_goes_first_also_when_it_found_nothing(home, undo, tmp_path):
    first = await home.scan_left(tmp_path, LEFT)
    second = await home.scan_left(tmp_path, [])
    assert home.titles(home.left) == []
    with pytest.raises(ScanError, match="newer scan"):
        undo(first)
    undo(second)
    undo(first)
    assert home.titles(home.left) == [b.title for b in LEFT]


async def test_a_book_that_was_removed_since_does_not_leave_its_spine_behind(home, undo, tmp_path):
    """Nothing had changed for it in that scan, so the scan has no story about it."""
    scan = await home.scan_left(tmp_path, LEFT)
    home.op("remove", copy=home.id("Beloved"))
    undo(scan)
    seen = home.see()
    assert {i["copy"] for i in seen["items"]} == {c["id"] for c in seen["copies"]}
    assert home.titles(home.left) == ["Middlemarch", "The Trial"]


async def test_a_book_the_scan_added_stays_where_a_later_scan_saw_it(home, tmp_path):
    router, view = FakeRouter(), SHELVES["A-1-2"]
    scans = ScanService(home.sessions, Storage(tmp_path), router, FakeResolver())

    async def scan_right(*titles: str) -> None:
        router.shelf, router.regions = VirtualShelf(row("A-1-2", *titles)), [view]
        scan = scans.start(home.library, home.user)
        photo = router.shelf.photo(view)
        await scans.process_photo(
            scans.add_photo(scan, photo, compartment_id=uuid.UUID(home.right))
        )
        scans.request_finish(scan)
        scans.settle(scan)

    await scan_right("Stoner / John Williams")
    first = await home.scan_left(tmp_path, PLUS_ONE)
    await scan_right("Stoner / John Williams", "Kindred / Octavia E. Butler")
    kindred, place = home.copy("Kindred"), home.item("Kindred")
    scans.undo(first, home.user)
    assert (home.copy("Kindred"), home.item("Kindred")) == (kindred, place)
    assert home.titles(home.left) == [b.title for b in LEFT]


async def test_a_loan_that_waited_for_the_scan_came_after_it(home, undo, tmp_path, monkeypatch):
    await home.scan_left(tmp_path, [b for b in LEFT if b.title != "Beloved"])
    beloved, report = home.id("Beloved"), _Settlement._report
    with ThreadPoolExecutor(1) as other_phone:

        def lent_meanwhile(settlement, changes):
            lending = other_phone.submit(home.op, "lend", copy=beloved, to="Anna")
            home.until_waiting(lending)
            return report(settlement, changes)

        monkeypatch.setattr(_Settlement, "_report", lent_meanwhile)
        found = await home.scan_left(tmp_path, LEFT)
    undo(found)
    lent = home.copy("Beloved")
    assert (lent["status"], lent["loan"]["to"]) == ("lent", "Anna")
