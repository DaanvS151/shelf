"""What a scan may do to the shelves: photos from too far away, things that look like something
else, and an undo after somebody answered."""

from __future__ import annotations

import uuid
from dataclasses import replace

import pytest
from sqlalchemy import select

from shelf.db.models import (
    Capture,
    CaptureStatus,
    Compartment,
    Detection,
    Placement,
    ScanSession,
    Unit,
    UnitKind,
)
from shelf.domain.types import BookCandidate, Box, ItemKind
from shelf.services.reviews import ReviewService
from shelf.services.scans import ScanService
from shelf.storage import Storage
from tests.services.test_ops import BOOKS, KINDRED, Home
from tests.services.test_scans import ALL, LEFT, RIGHT, START, rig  # noqa: F401
from tests.virtual_shelf import (
    HEIGHT,
    SHELVES,
    WIDTH,
    FakeResolver,
    FakeRouter,
    VBook,
    VirtualShelf,
    row,
)

pytestmark = pytest.mark.db

MORT, EMMA = row("A-1-1", "Mort / Terry Pratchett", "Emma / Jane Austen", start=300)


@pytest.fixture
def home(sessions):
    return Home(sessions, BOOKS[:3])


@pytest.fixture
def desk(home, tmp_path):
    return ReviewService(home.sessions, FakeRouter(), FakeResolver())


def report(home: Home, scan: uuid.UUID) -> dict:
    with home.sessions() as db:
        return db.get_one(ScanSession, scan).change_report


# ------------------------------------------------------------------- the whole bookcase


@pytest.fixture
def four_shelves(rig):  # noqa: F811
    """The bookcase with a shelf above both others."""
    with rig.sessions.begin() as db:
        unit = db.get_one(Unit, rig.house.unit)
        for c in list(unit.compartments):
            x0, x1 = SHELVES[c.label].x0, SHELVES[c.label].x1
            c.polygon = [[x0, 360], [x1, 360], [x1, 680], [x0, 680]]
            above = [[x0, 20], [x1, 20], [x1, 340], [x0, 340]]
            db.add(Compartment(unit_id=unit.id, label=c.label.replace("A-1", "A-0"), polygon=above))
    return rig


async def test_a_photo_of_the_whole_bookcase_moves_and_misses_nothing(four_shelves):
    rig = four_shelves  # noqa: F811
    await rig.overview(START)
    await rig.scan(START)
    before = rig.shelf_titles("A-1-1"), rig.shelf_titles("A-1-2")
    misread = START.without("Emma").moved("Dune", "A-1-2", 500).plus(MORT)
    scan, said = await rig.scan(misread, ALL)
    assert said["entries"] == [] and said["compartments"] == []
    assert said["counts"] == {"unchanged": 5, "far": 2}  # one of the two Fiela's, and not Dune
    assert said["note"] == (
        "This shows more than one shelf. Come closer, one shelf at a time, for the rest."
    )
    assert (rig.shelf_titles("A-1-1"), rig.shelf_titles("A-1-2")) == before
    rig.scans.undo(scan)
    assert (rig.shelf_titles("A-1-1"), rig.shelf_titles("A-1-2")) == before


async def test_a_photo_from_close_by_has_the_word(four_shelves):
    rig = four_shelves  # noqa: F811
    await rig.overview(START)
    await rig.scan(START)
    _, said = await rig.scan(START.without("Emma"), ALL, LEFT)
    assert [(e["type"], e["title"]) for e in said["entries"]] == [("not_seen", "Emma")]
    assert said["books"] == 7
    assert said["note"].startswith("One photo shows more than one shelf.")


# ------------------------------------------------------------------------ what is a book


async def test_a_photo_given_to_the_wrong_shelf_waits_for_an_answer(rig):  # noqa: F811
    await rig.overview(START)
    await rig.scan(START)
    before = rig.shelf_titles("A-1-1"), rig.shelf_titles("A-1-2")
    scan = rig.scans.start(rig.house.library, rig.house.user)
    left, wrong = (rig.house.shelves[name] for name in ("A-1-1", "A-1-2"))
    one = LEFT.model_copy(update={"x1": SHELVES["A-1-1"].x1})
    photo = rig.scans.add_photo(scan, START.photo(one), compartment_id=wrong)
    rig.router.shelf, rig.router.regions = START, [one]
    await rig.scans.process_photo(photo)
    with rig.sessions.begin() as db:  # as if nothing in it says where on the bookcase it is
        capture = db.get_one(Capture, photo)
        capture.compartment_id, capture.alignment = wrong, {"method": "compartment_fit"}
    assert rig.scans.request_finish(scan)
    rig.scans.settle(scan)
    assert (rig.shelf_titles("A-1-1"), rig.shelf_titles("A-1-2")) == before
    with rig.sessions() as db:
        assert db.get_one(ScanSession, scan).change_report["entries"] == []
        assert db.get_one(Capture, photo).quality["aside"] == str(left)


async def test_every_book_counts_once(home, tmp_path):
    case = VBook("Two Novels", None, "A-1-1", 298, w=78, h=236)
    ribbon = [
        replace(MORT, x=500, h=110, y=118, look="top"),
        replace(MORT, title=None, x=500, h=112, look="low"),
    ]
    scan = await home.scan_left(tmp_path, [*BOOKS[:3], MORT, EMMA, case])
    assert home.titles(home.left)[3:] == ["Mort", "Emma"]
    assert report(home, scan)["books"] == 5
    await home.scan_left(tmp_path, [*BOOKS[:3], *ribbon])
    assert home.titles(home.left)[3:] == ["Mort"]
    mort, beloved = (home.item(title)["box"] for title in ("Mort", "Beloved"))
    assert mort[3] - mort[1] == pytest.approx(beloved[3] - beloved[1], abs=6)


async def test_a_book_just_outside_a_shelf_stands_on_it(rig):  # noqa: F811
    """The outline of the shelf was drawn a little too small. A book far from any shelf is told."""
    await rig.overview(START)
    with rig.sessions.begin() as db:
        shelf = db.get_one(Compartment, rig.house.shelves["A-1-1"])
        shelf.polygon = [[20, 20], [210, 20], [210, 680], [20, 680]]  # the last one is at 220
    _, said = await rig.scan(START.plus(replace(MORT, x=500), replace(EMMA, x=230)), LEFT)
    assert rig.shelf_titles("A-1-1")[-1] == "Emma"
    assert "Mort" not in rig.titles(said, "new")
    assert said["note"] == "I also saw a book that stands on none of these shelves."


@pytest.mark.parametrize("width", [260, 190])
async def test_a_large_book_on_a_shelf_does_not_hide_the_others(rig, width):  # noqa: F811
    """An atlas that faces the room, or a boxed set."""
    shelf = START.plus(VBook("Atlas of the World", "Collins", "A-1-1", 330, w=width, h=width + 60))
    await rig.overview(shelf)
    _, said = await rig.scan(shelf, SHELVES["A-1-1"])
    assert said["counts"]["new"] == 6
    assert rig.shelf_titles("A-1-1")[-1] == "Atlas of the World"


async def test_a_book_in_the_hand_with_a_bookcase_behind_it(rig):  # noqa: F811
    behind = [
        VBook(f"Backdrop {n}", f"Writer {n}", "A-1-1", 10 + n * 22, w=16, h=60) for n in range(9)
    ]
    held = VBook("Kindred", "Octavia E. Butler", "A-1-1", 330, w=300, h=450)
    rig.router.shelf, rig.router.regions = VirtualShelf([*behind, held]), [LEFT]
    scan = rig.scans.start(rig.house.library, rig.house.user)
    photo = rig.scans.add_photo(scan, rig.router.shelf.photo(LEFT))
    await rig.scans.process_photo(photo)
    with rig.sessions.begin() as db:
        capture = db.get_one(Capture, photo)
        capture.quality = {**capture.quality, "shows": "hand"}
    rig.scans.request_finish(scan)
    said = rig.scans.settle(scan)
    assert (said["note"], said["books"]) == (None, 0)


# ----------------------------------------------------------------------- next to a shelf

NEAR = [
    VBook("Lolita", "Vladimir Nabokov", "A-1-2", 24),
    VBook("Saturday", "Ian McEwan", "A-1-2", 64),
    VBook("Shantaram", "G. D. Roberts", "A-1-2", 400),
]
WITH_NEAR = VirtualShelf([*(b for b in START.books if b.shelf == "A-1-1"), *NEAR])
PAST_THE_END = Box(x0=0, y0=0, x1=900, y1=700)


@pytest.fixture
def two_bookcases(rig):  # noqa: F811
    """The right shelf is a bookcase of its own, right next to the other."""
    with rig.sessions.begin() as db:
        one = db.get_one(Unit, rig.house.unit)
        two = Unit(
            library_id=one.library_id,
            room_id=one.room_id,
            label="B",
            name="Second bookcase",
            kind=UnitKind.BOOKCASE,
            width_mm=WIDTH,
            height_mm=HEIGHT,
        )
        db.add(two)
        db.flush()
        db.get_one(Compartment, rig.house.shelves["A-1-2"]).unit_id = two.id
    return rig


async def scan_of(rig, shelf, *shots) -> dict:  # noqa: F811
    """A scan of photos, each with what it shows and the shelf that somebody chose for it."""
    scan = rig.scans.start(rig.house.library, rig.house.user)
    for region, name in shots:
        chosen = rig.house.shelves[name] if name else None
        photo = rig.scans.add_photo(scan, shelf.photo(region), compartment_id=chosen)
        rig.router.shelf, rig.router.regions = shelf, [region]
        await rig.scans.process_photo(photo)
    assert rig.scans.request_finish(scan)
    return rig.scans.settle(scan)


async def test_books_in_the_next_bookcase_stay_there(two_bookcases):
    rig = two_bookcases  # noqa: F811
    await rig.overview(WITH_NEAR)
    first = await scan_of(rig, WITH_NEAR, (PAST_THE_END, None))  # nobody knows the other one yet
    assert first["counts"]["new"] == 5
    assert first["note"] == "I also saw 2 books that stand on none of these shelves."
    await scan_of(rig, WITH_NEAR, (Box(x0=805, y0=0, x1=1600, y1=700), "A-1-2"))
    before = rig.shelf_titles("A-1-1"), rig.shelf_titles("A-1-2")
    assert before[1] == ["Lolita", "Saturday", "Shantaram"]
    again = await scan_of(rig, WITH_NEAR, (PAST_THE_END, None))
    assert again["entries"] == []
    assert (rig.shelf_titles("A-1-1"), rig.shelf_titles("A-1-2")) == before


async def test_a_book_that_stood_at_the_end_is_not_lost_when_it_is_measured_past_it(rig):  # noqa: F811
    shelf = START.plus(VBook("Piranesi", "Susanna Clarke", "A-1-2", 735))
    await rig.overview(shelf)
    await rig.scan(shelf)
    with rig.sessions.begin() as db:  # as if the next photo is measured 5 mm beyond the side
        c = db.get_one(Compartment, rig.house.shelves["A-1-2"])
        c.polygon = [[810, 20], [1540, 20], [1540, 680], [810, 680]]
    said = await scan_of(rig, shelf, (RIGHT, None))
    assert said["entries"] == [] and said["note"] is None


async def test_a_book_on_top_of_a_bookcase_is_not_on_its_top_shelf(rig):  # noqa: F811
    with rig.sessions.begin() as db:
        for c in db.get_one(Unit, rig.house.unit).compartments:
            x0, x1 = SHELVES[c.label].x0, SHELVES[c.label].x1
            c.polygon = [[x0, 330], [x1, 330], [x1, 680], [x0, 680]]
    on_top = VBook("Piranesi", "Susanna Clarke", "A-1-1", 300, w=40, h=230, flat=True, y=380)
    shelf = START.plus(on_top)
    await rig.overview(shelf)
    said = await scan_of(rig, shelf, (SHELVES["A-1-1"], None))
    assert "Piranesi" not in rig.titles(said, "new")
    assert said["note"] == "I also saw a book that stands on none of these shelves."


async def test_a_thin_board_keeps_two_shelves_apart(rig):  # noqa: F811
    """The photo is of the right shelf, and shows the last books of the left one too."""
    left = [replace(b, x=b.x + 554) for b in START.books if b.shelf == "A-1-1"]  # up to the board
    shelf = VirtualShelf([*left, *(b for b in START.books if b.shelf == "A-1-2")])
    with rig.sessions.begin() as db:
        c = db.get_one(Compartment, rig.house.shelves["A-1-2"])
        c.polygon = [[801, 20], [1580, 20], [1580, 680], [801, 680]]  # 11 mm
    await rig.overview(shelf)
    await rig.scan(shelf)
    before = [sorted(rig.shelf_titles(name)) for name in SHELVES]
    said = await scan_of(rig, shelf, (Box(x0=640, y0=300, x1=1600, y1=700), "A-1-2"))
    assert said["entries"] == [] and said["counts"]["unchanged"] > 3
    assert [sorted(rig.shelf_titles(name)) for name in SHELVES] == before


async def test_a_row_that_runs_past_the_end_stays_as_it_is(rig):  # noqa: F811
    """The last book was measured beyond the side, and another one can't be read this time."""
    await rig.overview(START)
    with rig.sessions.begin() as db:
        shelf = db.get_one(Compartment, rig.house.shelves["A-1-1"])
        shelf.polygon = [[20, 20], [222, 20], [222, 680], [20, 680]]  # the last ends at 234
    await rig.scan(START)
    before = rig.shelf_titles("A-1-1")
    worn = [
        replace(b, title=None, author=None, look="EmmaJane Austen") if b.title == "Emma" else b
        for b in START.books
    ]
    _, said = await rig.scan(VirtualShelf(worn), LEFT)
    assert said["entries"] == []
    assert rig.shelf_titles("A-1-1") == before


async def test_the_same_photo_is_of_the_shelf_that_was_named_last(rig):  # noqa: F811
    scan = rig.scans.start(rig.house.library, rig.house.user)
    left, right = (rig.house.shelves[name] for name in ("A-1-1", "A-1-2"))
    photo = START.photo(SHELVES["A-1-2"])
    rig.router.shelf, rig.router.regions = START, [SHELVES["A-1-2"]]
    wrong = rig.scans.add_photo(scan, photo, compartment_id=left)
    await rig.scans.process_photo(wrong)
    assert rig.scans.add_photo(scan, photo, compartment_id=right) == wrong
    await rig.scans.process_photo(wrong)
    assert rig.scans.add_photo(scan, photo) == wrong
    assert rig.scans.request_finish(scan)
    rig.scans.settle(scan)
    assert rig.shelf_titles("A-1-1") == []
    assert rig.shelf_titles("A-1-2") == ["Lolita", "Saturday", "Shantaram"]


@pytest.mark.parametrize("fails", [False, True])
async def test_another_shelf_is_named_while_the_photo_is_read(rig, fails):  # noqa: F811
    """What is read for the first shelf comes too late, and the reading for the second counts."""
    scan = rig.scans.start(rig.house.library, rig.house.user)
    left, right = (rig.house.shelves[name] for name in ("A-1-1", "A-1-2"))
    photo = START.photo(SHELVES["A-1-2"])
    rig.router.shelf, rig.router.regions = START, [SHELVES["A-1-2"]]
    first = rig.scans.add_photo(scan, photo, compartment_id=left)
    model_for = rig.router.model_for

    async def slow(role, pace=None):
        rig.router.model_for = model_for
        rig.scans.add_photo(scan, photo, compartment_id=right)
        rig.scans._begin(first)  # the second reading begins before the first one is done
        if fails:
            raise RuntimeError("no answer")
        return await model_for(role, pace)

    rig.router.model_for = slow
    if fails:
        with pytest.raises(RuntimeError):
            await rig.scans.process_photo(first)
    else:
        await rig.scans.process_photo(first)
    with rig.sessions() as db:
        assert db.get_one(Capture, first).status == CaptureStatus.READING
    await rig.scans.process_photo(first)
    assert rig.scans.request_finish(scan)
    rig.scans.settle(scan)
    assert rig.shelf_titles("A-1-1") == []
    assert rig.shelf_titles("A-1-2") == ["Lolita", "Saturday", "Shantaram"]


async def test_what_somebody_called_a_book_stays_one(home, desk, tmp_path):
    box = VBook("Wooden box", None, "A-1-1", 300, w=60, h=160, kind="non_book")
    await home.scan_left(tmp_path, [*BOOKS[:3], box])
    thing = next(i for i in home.see()["items"] if i["kind"] == "prop")
    home.op("reopen", item=thing["id"])
    desk.accept(uuid.UUID(thing["id"]), home.user, BookCandidate(**KINDRED))
    for _ in range(2):
        scan = await home.scan_left(tmp_path, [*BOOKS[:3], box])
        assert report(home, scan)["entries"] == []
        assert home.titles(home.left)[-1] == "Kindred"
        assert not [i for i in home.see()["items"] if i["kind"] == "prop"]


async def test_an_ornament_that_was_moved_is_there_once_under_its_own_name(home, tmp_path):
    owl = VBook("Brass owl", None, "A-1-1", 300, w=90, h=160, kind="non_book")
    await home.scan_left(tmp_path, [*BOOKS[:3], owl])
    (old,) = (i for i in home.see()["items"] if i["kind"] == "prop")
    home.op("name_item", item=old["id"], label="Hedwig")
    await home.scan_left(tmp_path, [*BOOKS[:3], replace(owl, x=560)])
    (new,) = (i for i in home.see()["items"] if i["kind"] == "prop")
    assert (new["id"], new["label"]) == (old["id"], "Hedwig")
    assert new["box"] != old["box"]


@pytest.mark.parametrize("moved", [0, 40])
async def test_a_new_ornament_does_not_take_the_name_of_its_neighbour(home, tmp_path, moved):
    owl = VBook("Brass owl", None, "A-1-1", 300, w=90, h=160, kind="non_book")
    candle = VBook("Red candle", None, "A-1-1", 240, w=50, h=120, kind="non_book")
    await home.scan_left(tmp_path, [*BOOKS[:3], owl])
    (old,) = (i for i in home.see()["items"] if i["kind"] == "prop")
    home.op("name_item", item=old["id"], label="Hedwig")
    await home.scan_left(tmp_path, [*BOOKS[:3], candle, replace(owl, x=300 + moved)])
    now = {i["label"]: i["id"] for i in home.see()["items"] if i["kind"] == "prop"}
    assert now.keys() == {"Hedwig", "Red candle"}
    assert now["Hedwig"] == old["id"]


async def test_two_ornaments_that_changed_places_keep_their_names(home, tmp_path):
    """They are called something longer this time."""
    owl = VBook("owl", None, "A-1-1", 300, w=90, h=120, kind="non_book")
    vase = VBook("vase", None, "A-1-1", 560, w=80, h=200, kind="non_book")
    things = select(Placement).where(
        Placement.library_id == home.library, Placement.kind == ItemKind.NON_BOOK
    )
    await home.scan_left(tmp_path, [*BOOKS[:3], owl, vase])
    with home.sessions.begin() as session:
        for thing in session.scalars(things):
            thing.label = {"owl": "Olga", "vase": "Oma's vase"}[thing.label.lower()]
    there = replace(owl, title="wooden owl", x=560), replace(vase, title="blue vase", x=300)
    await home.scan_left(tmp_path, [*BOOKS[:3], *there])
    with home.sessions() as session:
        names = {t.label: t.box["x0"] > 430 for t in session.scalars(things)}
    assert names == {"Olga": True, "Oma's vase": False}


@pytest.mark.parametrize("had", [("vase", "blue vase"), ("tall vase", "glass vase")])
async def test_two_things_of_a_kind_that_changed_places_keep_their_names(home, tmp_path, had):
    def seen(*names: str) -> list[VBook]:
        there = [
            VBook(name, None, "A-1-1", 300 + 110 * n, w=80, h=120, kind="non_book")
            for n, name in enumerate(names)
        ]
        return [*BOOKS[:3], *there]

    def things() -> list[tuple[str, str]]:
        props = [i for i in home.see()["items"] if i["kind"] == "prop"]
        return [(i["id"], i["label"]) for i in sorted(props, key=lambda i: i["box"][0])]

    await home.scan_left(tmp_path, seen(*had))
    for n, (item, _) in enumerate(things()):
        home.op("name_item", item=item, label=f"Number {n}")
    before = things()
    await home.scan_left(tmp_path, seen(*reversed(had)))
    assert things() == before[::-1]
    await home.scan_left(tmp_path, seen(had[0], had[0]))  # read a little differently
    assert {i for i, _ in things()} == {i for i, _ in before}


async def test_a_new_ornament_near_where_another_one_was_is_a_new_one(home, tmp_path):
    owl = VBook("Brass owl", None, "A-1-1", 300, w=90, h=160, kind="non_book")
    last = replace(EMMA, x=700)
    await home.scan_left(tmp_path, [*BOOKS[:3], owl, last])
    candle = VBook("Red candle", None, "A-1-1", 240, w=50, h=120, kind="non_book")
    await home.scan_left(tmp_path, [*BOOKS[:3], candle, last])
    assert [i["label"] for i in home.see()["items"] if i["kind"] == "prop"] == ["Red candle"]


async def test_a_spine_is_kept_without_the_bars_between_its_lines(home, tmp_path):
    router = FakeRouter()
    worn = VBook(None, "GRAHAM GREENE |  Heinemann", "A-1-1", 300, confidence=0.3)
    await home.scan_left(tmp_path, [*BOOKS[:3], worn], router)
    with home.sessions() as db:
        ours = Placement.library_id == home.library
        assert db.scalar(select(Placement.label).where(ours, Placement.copy_id.is_(None))) == (
            "Graham Greene, Heinemann"
        )
        assert db.scalar(select(Detection.id).limit(1))


# -------------------------------------------------------------------- undo after answers


def scans_of(home: Home, folder) -> ScanService:
    return ScanService(home.sessions, Storage(folder), FakeRouter(), FakeResolver())


def known(home: Home) -> list[tuple[str, str]]:
    seen = home.see()
    return [(c["work"], c["status"]) for c in seen["copies"]]


@pytest.mark.parametrize("missing", [False, True])
async def test_undo_takes_the_answers_along(home, desk, tmp_path, missing):
    if missing:  # it was in the house, and nobody knew where
        home.op("add_book", book=KINDRED, shelf=home.left)
        await home.scan_left(tmp_path, BOOKS[:3])
        assert home.copy("Kindred")["status"] == "missing"
    before = known(home)
    spine = VBook(None, None, "A-1-1", 300, look="leather")
    scan = await home.scan_left(tmp_path, [*BOOKS[:3], spine])
    (item,) = (i for i in home.see()["items"] if "copy" not in i)
    desk.accept(uuid.UUID(item["id"]), home.user, BookCandidate(**KINDRED))
    assert home.titles(home.left)[-1] == "Kindred"
    scans_of(home, tmp_path).undo(scan, home.user)
    assert home.titles(home.left) == [b.title for b in BOOKS[:3]]
    assert known(home) == before


async def test_undo_brings_the_picture_of_the_spine_back(home, desk, tmp_path):
    """Another spine was taken for The Trial, which wasn't seen."""
    await home.scan_left(tmp_path, BOOKS[:3])
    before = {title: home.copy(title)["spine"] for title in ("Beloved", "The Trial")}
    trial = BOOKS[2]
    other = replace(trial, title=None, author=None, x=trial.x + 60, look="other")
    worn = replace(BOOKS[1], look="with a crease")  # nothing else changed for Beloved
    scan = await home.scan_left(tmp_path, [BOOKS[0], worn, other])
    (item,) = (i for i in home.see()["items"] if "copy" not in i)
    book = BookCandidate(source="manual", title="The Trial", authors=["Franz Kafka"])
    desk.accept(uuid.UUID(item["id"]), home.user, book)
    assert all(home.copy(title)["spine"] != picture for title, picture in before.items())
    scans_of(home, tmp_path).undo(scan, home.user)
    assert {title: home.copy(title)["spine"] for title in before} == before


async def test_undo_puts_a_book_back_when_the_one_in_its_place_has_moved_on(home, desk, tmp_path):
    await home.scan_left(tmp_path, BOOKS[:3])
    trial = BOOKS[2]
    look = f"{trial.title}{trial.author}"
    other = replace(trial, title="Mort", author="Terry Pratchett", look=look)
    scan = await home.scan_left(tmp_path, [*BOOKS[:2], other])
    (item,) = (i for i in home.see()["items"] if "copy" not in i)
    book = BookCandidate(source="manual", title="Mort", authors=["Terry Pratchett"])
    desk.accept(uuid.UUID(item["id"]), home.user, book)
    home.op("move", copy=home.id("Mort"), shelf=home.right)
    scans_of(home, tmp_path).undo(scan, home.user)
    assert home.titles(home.left) == [b.title for b in BOOKS[:3]]
    assert home.copy("The Trial")["status"] == "on_shelf"
