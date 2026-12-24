"""The whole scanning loop on a virtual bookcase and a real database."""

from dataclasses import replace

import pytest
from pydantic_ai import ModelHTTPError, ModelResponse, ToolCallPart
from pydantic_ai.models.function import FunctionModel
from sqlalchemy import create_engine, select
from sqlalchemy.orm import sessionmaker

from shelf.ai.models import LocalModelUnavailable
from shelf.db.models import (
    CaptureKind,
    Copy,
    CopyStatus,
    EventKind,
    Library,
    LocationEvent,
    Placement,
    ReviewItem,
    ReviewStatus,
    Work,
)
from shelf.domain.types import BookCandidate, Box
from shelf.services.reviews import ReviewService
from shelf.services.scans import ScanError, ScanService
from shelf.storage import Storage
from tests.virtual_shelf import (
    HEIGHT,
    SHELVES,
    WIDTH,
    FakeResolver,
    FakeRouter,
    VBook,
    VirtualShelf,
    adds_up,
    build_house,
    row,
)

pytestmark = pytest.mark.db

ALL = Box(x0=0, y0=0, x1=WIDTH, y1=HEIGHT)
LEFT = Box(x0=0, y0=300, x1=900, y1=700)
RIGHT = Box(x0=700, y0=300, x1=1600, y1=700)

START = VirtualShelf(
    row(
        "A-1-1",
        "Dune / Frank Herbert",
        "The Hobbit / J. R. R. Tolkien",
        "Emma / Jane Austen",
        "Fiela se Kind / Dalene Matthee",
        "Fiela se Kind / Dalene Matthee",
    )
    + row(
        "A-1-2", "Lolita / Vladimir Nabokov", "Saturday / Ian McEwan", "Shantaram / G. D. Roberts"
    )
)


class Rig:
    def __init__(self, url, tmp_path, unknown=None):
        self.engine = create_engine(url)
        self.sessions = sessionmaker(self.engine, expire_on_commit=False)
        self.router, self.resolver = FakeRouter(), FakeResolver(unknown)
        self.scans = ScanService(self.sessions, Storage(tmp_path), self.router, self.resolver)
        self.reviews = ReviewService(self.sessions, self.router, self.resolver)
        with self.sessions.begin() as db:
            self.house = build_house(db)

    async def overview(self, shelf, read=False):
        scan = self.scans.start(self.house.library, self.house.user)
        identity = [[1.0, 0, 0], [0, 1.0, 0], [0, 0, 1.0]]
        capture = self.scans.add_photo(
            scan,
            shelf.overview(),
            unit_id=self.house.unit,
            kind=CaptureKind.OVERVIEW,
            to_face=identity,
        )
        if read:
            self.router.shelf = shelf
            self.router.regions = [
                Box(x0=b.x0 - 8, y0=b.y0 - 8, x1=b.x1 + 8, y1=b.y1 + 10) for b in SHELVES.values()
            ]
            await self.scans.process_photo(capture)
            self.scans.request_finish(scan)
            return scan, adds_up(self.scans.settle(scan))
        return scan, None

    async def scan(self, shelf, *regions):
        scan = self.scans.start(self.house.library, self.house.user)
        self.router.shelf = shelf
        for region in regions or (LEFT, RIGHT):
            capture = self.scans.add_photo(scan, shelf.photo(region))
            self.router.regions = [region]
            await self.scans.process_photo(capture)
        assert self.scans.request_finish(scan)
        return scan, adds_up(self.scans.settle(scan))

    def shelf_titles(self, label):
        with self.sessions() as db:
            return [
                title or placement.label
                for placement, title in db.execute(
                    select(Placement, Work.title)
                    .outerjoin(Copy, Copy.id == Placement.copy_id)
                    .outerjoin(Work, Work.id == Copy.work_id)
                    .where(Placement.compartment_id == self.house.shelves[label])
                    .order_by(Placement.reading_order)
                )
            ]

    def titles(self, report, kind):
        return sorted(e["title"] or "?" for e in report["entries"] if e["type"] == kind)

    def status_of(self, title):
        with self.sessions() as db:
            return db.scalars(
                select(Copy.status)
                .join(Work, Work.id == Copy.work_id)
                .where(Work.title == title, Copy.library_id == self.house.library)
            ).all()


@pytest.fixture
def rig(database_url, tmp_path):
    rig = Rig(database_url, tmp_path)
    yield rig
    rig.engine.dispose()


async def test_first_scan_places_every_book_once_and_in_order(rig):
    await rig.overview(START)
    _, report = await rig.scan(START)
    assert report["counts"]["new"] == 8  # overlapping photos, yet nothing is counted twice
    assert rig.shelf_titles("A-1-1") == [
        "Dune", "The Hobbit", "Emma", "Fiela se Kind", "Fiela se Kind",
    ]  # fmt: skip
    assert rig.shelf_titles("A-1-2") == ["Lolita", "Saturday", "Shantaram"]
    with rig.sessions() as db:
        hobbit = db.scalar(
            select(Placement)
            .join(Copy, Copy.id == Placement.copy_id)
            .join(Work, Work.id == Copy.work_id)
            .where(Work.title == "The Hobbit", Copy.library_id == rig.house.library)
        )
        truth = START.books[1].box
        assert abs(hobbit.box["x0"] - truth.x0) < 6 and abs(hobbit.box["y1"] - truth.y1) < 6
        assert hobbit.image and hobbit.colour
        assert db.get(Library, rig.house.library).revision > 1


async def test_rescan_reports_what_changed_and_undo_puts_it_back(rig):
    await rig.overview(START)
    await rig.scan(START)
    before = rig.shelf_titles("A-1-1"), rig.shelf_titles("A-1-2")
    changed = (
        START.without("Emma")
        .moved("Dune", "A-1-2", 200)
        .plus(VBook("Piranesi", "Susanna Clarke", "A-1-1", 400))
    )
    scan, report = await rig.scan(changed)
    assert rig.titles(report, "new") == ["Piranesi"]
    assert rig.titles(report, "moved_in") == ["Dune"]
    assert rig.titles(report, "not_seen") == ["Emma"]
    assert report["counts"]["unchanged"] == 6
    assert rig.status_of("Emma") == [CopyStatus.MISSING]
    assert rig.shelf_titles("A-1-2") == ["Lolita", "Saturday", "Shantaram", "Dune"]

    rig.scans.undo(scan)
    assert (rig.shelf_titles("A-1-1"), rig.shelf_titles("A-1-2")) == before
    assert rig.status_of("Emma") == [CopyStatus.ON_SHELF]
    assert rig.status_of("Piranesi") == [CopyStatus.REMOVED]
    with pytest.raises(ScanError):
        rig.scans.undo(scan)

    # Found again later: the same copy, not a second one.
    await rig.scan(changed)
    _, report = await rig.scan(START)
    assert rig.titles(report, "found") == ["Emma"]
    assert rig.status_of("Emma") == [CopyStatus.ON_SHELF]


async def test_nothing_changed_means_nothing_reported_and_no_lookups(rig):
    await rig.overview(START)
    await rig.scan(START)
    rig.resolver.asked.clear()
    _, report = await rig.scan(START)
    assert report["entries"] == [] and report["counts"] == {"unchanged": 8}
    assert rig.resolver.asked == []  # known books never leave the house


async def test_a_photo_of_half_a_shelf_says_nothing_about_the_other_half(rig):
    await rig.overview(START)
    await rig.scan(START)
    only_left_books = Box(x0=0, y0=400, x1=130, y1=700)
    _, report = await rig.scan(START, only_left_books)
    assert rig.titles(report, "not_seen") == []


async def test_one_book_on_a_shelf_that_somebody_chose_says_nothing_about_the_others(rig):
    worn = VirtualShelf([*START.books[:3], *(replace(b, title=None) for b in START.books[3:])])
    await rig.overview(worn)
    await rig.scan(worn)
    before = rig.shelf_titles("A-1-1")
    strange = VirtualShelf(row("A-1-1", "Piranesi / Susanna Clarke"))
    scan = rig.scans.start(rig.house.library, rig.house.user)
    hand = Box(x0=0, y0=380, x1=60, y1=700)
    photo = strange.photo(hand)
    capture = rig.scans.add_photo(scan, photo, compartment_id=rig.house.shelves["A-1-1"])
    rig.router.shelf, rig.router.regions = strange, [hand]
    await rig.scans.process_photo(capture)
    assert rig.scans.request_finish(scan)
    report = rig.scans.settle(scan)
    assert rig.titles(report, "new") == ["Piranesi"]
    assert rig.titles(report, "not_seen") == []
    assert sorted(map(str, rig.shelf_titles("A-1-1"))) == sorted(map(str, [*before, "Piranesi"]))


async def test_worn_spines_are_recognised_by_place_and_look(rig):
    worn = VBook(None, None, "A-1-2", 400, w=60, look="leather")
    shelf = START.plus(worn)
    await rig.overview(shelf)
    await rig.scan(shelf)
    with rig.sessions() as db:
        item = db.scalar(
            select(Placement).where(
                Placement.library_id == rig.house.library, Placement.copy_id.is_(None)
            )
        )
    book = BookCandidate(source="manual", title="Household Tales", authors=["Brothers Grimm"])
    rig.reviews.accept(item.id, rig.house.user, book)
    assert "Household Tales" in rig.shelf_titles("A-1-2")
    _, report = await rig.scan(shelf)  # the reader still can't read it
    assert report["counts"] == {"unchanged": 9}


async def test_an_open_question_is_answered_in_place(database_url, tmp_path):
    rig = Rig(database_url, tmp_path, unknown={"Die Ruiter in die Maan"})
    asked = VBook("Die Ruiter in die Maan", None, "A-1-1", 300, confidence=0.7)
    shelf = START.plus(asked)

    def checker(messages, info):
        return ModelResponse(
            parts=[
                ToolCallPart(
                    "commit_identification",
                    {
                        "title": "Die Ruiter in die Nag",
                        "authors": ["Mikro"],
                        "confidence": 0.68,
                        "rationale": "Last word looks misread",
                    },
                )
            ]
        )

    rig.router.verifier = FunctionModel(checker)
    await rig.overview(shelf)
    scan, report = await rig.scan(shelf)
    (question,) = [e for e in report["entries"] if e["type"] == "to_review"]
    with rig.sessions() as db:
        review = db.scalar(select(ReviewItem).where(ReviewItem.library_id == rig.house.library))
        assert review.question["candidate"]["title"] == "Die Ruiter in die Nag"
        assert review.agent_state["messages"], "the paused run is kept so a hint can resume it"
        item = db.scalar(select(Placement).where(Placement.detection_id == review.detection_id))
    assert str(item.id) == question["placement"]

    rig.reviews.accept(item.id, rig.house.user)
    assert "Die Ruiter in die Nag" in rig.shelf_titles("A-1-1")
    with rig.sessions() as db:
        review = db.get(ReviewItem, review.id)
        assert review.status == ReviewStatus.RESOLVED
        from shelf.db.models import ScanSession

        entries = db.get(ScanSession, scan).change_report["entries"]
        assert [e["type"] for e in entries if e.get("placement") == str(item.id)] == ["new"]
        placed = db.scalars(
            select(LocationEvent.kind)
            .join(Copy, Copy.id == LocationEvent.copy_id)
            .join(Work, Work.id == Copy.work_id)
            .where(Work.title == "Die Ruiter in die Nag")
        ).all()
        assert placed == [EventKind.PLACED]
    rig.engine.dispose()


async def test_hint_resumes_the_checker_with_what_the_person_knows(database_url, tmp_path):
    rig = Rig(database_url, tmp_path, unknown={"Graham Greene"})
    shelf = START.plus(VBook("Graham Greene", None, "A-1-1", 300, confidence=0.7))
    seen_hints = []

    def checker(messages, info):
        text = str(messages)
        hinted = "Brighton Rock" in text
        seen_hints.append(hinted)
        if "Saved." in text:
            return ModelResponse(
                parts=[
                    ToolCallPart(
                        info.output_tools[0].name,
                        {"status": "confirmed", "confidence": 0.9, "rationale": "ok"},
                    )
                ]
            )
        args = {
            "title": "Brighton Rock and others" if hinted else "Graham Greene Omnibus",
            "authors": ["Graham Greene"],
            "contents": ["Brighton Rock"] if hinted else [],
            "confidence": 0.95 if hinted else 0.6,
            "rationale": "x",
        }
        return ModelResponse(parts=[ToolCallPart("commit_identification", args)])

    rig.router.verifier = FunctionModel(checker)
    await rig.overview(shelf)
    await rig.scan(shelf)
    with rig.sessions() as db:
        item = db.scalar(
            select(Placement).where(
                Placement.library_id == rig.house.library, Placement.copy_id.is_(None)
            )
        )
    answer = await rig.reviews.hint(item.id, rig.house.user, "The one with Brighton Rock in it")
    assert "copy" in answer and True in seen_hints
    assert "Brighton Rock and others" in rig.shelf_titles("A-1-1")
    rig.engine.dispose()


async def test_wide_photo_fills_shelves_provisionally_and_a_closeup_corrects_it(rig):
    misread = VirtualShelf(
        [
            b if b.title != "Emma" else VBook("Enigma", "Robert Harris", b.shelf, b.x)
            for b in START.books
        ]
    )
    _, report = await rig.overview(misread, read=True)
    assert report["counts"]["new"] >= 5
    assert "Enigma" in rig.shelf_titles("A-1-1")
    _, report = await rig.scan(START, LEFT)
    assert rig.titles(report, "corrected") == ["Enigma"]
    assert rig.titles(report, "not_seen") == []
    assert rig.shelf_titles("A-1-1")[:3] == ["Dune", "The Hobbit", "Emma"]


async def test_a_shelf_the_overview_could_not_read_keeps_its_books(rig):
    await rig.overview(START, read=True)
    assert rig.shelf_titles("A-1-2") == ["Lolita", "Saturday", "Shantaram"]

    class Glare(VirtualShelf):
        def reading(self, region):
            if region.x0 > 700:  # the lamp shines right on it
                raise ModelHTTPError(400, "home-model", "nothing to be seen")
            return super().reading(region)

    _, report = await rig.overview(Glare(START.books), read=True)
    assert rig.titles(report, "not_seen") == []
    assert rig.shelf_titles("A-1-2") == ["Lolita", "Saturday", "Shantaram"]
    assert report["compartments"] == [str(rig.house.shelves["A-1-1"])]  # what was looked at


async def test_an_overview_waits_when_the_model_goes_away_halfway(rig):
    class Unplugged(VirtualShelf):
        def reading(self, region):
            if region.x0 > 700:
                raise LocalModelUnavailable("the local model is not answering")
            return super().reading(region)

    with pytest.raises(LocalModelUnavailable):
        await rig.overview(Unplugged(START.books), read=True)
