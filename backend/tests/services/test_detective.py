"""The second look at spines nobody could name: what it may change, and what it may not."""

import json
from dataclasses import dataclass, replace
from types import SimpleNamespace

import cv2
import numpy as np
import pytest
from pydantic_ai import ModelResponse, ToolCallPart
from pydantic_ai.models.function import FunctionModel
from sqlalchemy import select

from shelf.ai.detective import ENOUGH
from shelf.ai.models import Role
from shelf.db.models import Copy, CopyStatus, Detection, Placement, ReviewItem, Unit, Work
from shelf.domain.types import Box
from shelf.services.detective import DetectiveService, _is_clearer
from shelf.services.scans import UnknownPlaceError
from shelf.storage import Storage
from tests.services.test_scans import Rig
from tests.virtual_shelf import SHELVES, FakeRouter, VirtualShelf, row

pytestmark = pytest.mark.db

KNOWN = row("A-1-1", "Dune / Frank Herbert", "Emma / Jane Austen")
BLURRED = VirtualShelf(
    KNOWN
    + [
        replace(b, title=None, author=None, look=b.title)
        for b in row(
            "A-1-1", "Triomf / Marlene van Niekerk", "The Hobbit / J. R. R. Tolkien", start=110
        )
    ]
)


@dataclass
class Finds:
    """A detective that says what the test wants, and a witness who agrees or doesn't."""

    items: list
    missed: list = ()
    same_book: list = ()
    agrees: bool = True
    first: list = ()  # what it says before it is asked for the rest

    def model(self) -> FunctionModel:
        return FunctionModel(self.respond)

    def respond(self, messages, info):
        tool = info.output_tools[0]
        if "choices" in tool.parameters_json_schema.get("properties", {}):
            said = json.dumps([str(p) for m in messages for p in m.parts])
            choices = [
                {"n": i["n"], "letters": "", "confidence": 0.9, "choice": self._letter(said, i)}
                for i in self.items
                if i.get("title")
            ]
            return ModelResponse(parts=[ToolCallPart(tool.name, {"choices": choices})])
        found = {
            "items": self.first if self.first and len(messages) == 1 else self.items,
            "missed": list(self.missed),
            "same_book": list(self.same_book),
        }
        return ModelResponse(parts=[ToolCallPart(tool.name, found)])

    def _letter(self, said, item):
        if not self.agrees:
            return "none"
        after = said.split(f"Spine {item['n']}.")[1]
        return after.split(f". {item['title']}")[0][-1]


class Router(FakeRouter):
    def __init__(self):
        super().__init__()
        self.finds = Finds([])
        self.config = SimpleNamespace(roles={Role.DETECTIVE: None})

    async def model_for(self, role, pace=None):
        return self.finds.model() if role == Role.DETECTIVE else await super().model_for(role, pace)


@pytest.fixture
async def rig(database_url, tmp_path):
    rig = Rig(database_url, tmp_path)
    router = Router()
    rig.router = rig.scans.router = router
    rig.detective = DetectiveService(rig.sessions, Storage(tmp_path), router, rig.resolver)
    yield rig
    rig.engine.dispose()


UNREAD = {"seen": "?", "title": None, "authors": [], "confidence": 0}


def book(n, title, author, confidence=0.9, **more):
    return {
        "n": n, "seen": title, "title": title, "authors": [author], "confidence": confidence,
        "why": "The letters fit.", **more,
    }  # fmt: skip


async def look(rig, *items, again=False, **more):
    rig.router.finds = Finds(list(items), **more)
    return await rig.detective.look_into(rig.house.library, rig.house.shelves["A-1-1"], again=again)


def placements(rig, label="A-1-1"):
    with rig.sessions() as db:
        return db.scalars(
            select(Placement)
            .where(Placement.compartment_id == rig.house.shelves[label])
            .order_by(Placement.reading_order)
        ).all()


async def test_a_spine_that_is_worked_out_becomes_a_book_that_is_probably_right(rig):
    await rig.overview(BLURRED, read=True)
    assert rig.shelf_titles("A-1-1") == ["Dune", "Emma", None, None]
    done = await look(rig, book(3, "Triomf", "Marlene van Niekerk"))
    assert done["named"] == 1
    assert rig.shelf_titles("A-1-1") == ["Dune", "Emma", "Triomf", None]
    with rig.sessions() as db:
        copy = db.scalars(select(Copy).join(Work).where(Work.title == "Triomf")).one()
        assert not copy.confirmed
        assert copy.confidence == pytest.approx(0.9)
        assert copy.spine_image


async def test_what_the_line_up_does_not_recognise_stays_a_guess(rig):
    await rig.overview(BLURRED, read=True)
    done = await look(rig, book(3, "Triomf", "Marlene van Niekerk", 0.8), agrees=False)
    assert done["named"] == 0
    third = placements(rig)[2]
    assert (third.copy_id, third.label) == (None, "Triomf")
    assert third.confidence == pytest.approx(0.56)


@pytest.mark.parametrize("left_out", ["confidence", "sure", "number"])
async def test_what_a_model_leaves_out_is_asked_for_again(rig, left_out):
    await rig.overview(BLURRED, read=True)
    whole = book(3, "Triomf", "Marlene van Niekerk")
    first = {
        "confidence": [{k: v for k, v in whole.items() if k != "confidence"}],
        "sure": [whole | {"confidence": 0}],
        "number": [UNREAD | {"n": 4}],
    }[left_out]
    done = await look(rig, whole, UNREAD | {"n": 4}, first=first)
    assert done["named"] == 1


async def test_a_model_that_keeps_looking_is_told_to_answer(rig):
    await rig.overview(BLURRED, read=True)
    answer = Finds([book(3, "Triomf", "Marlene van Niekerk"), UNREAD | {"n": 4}])
    looked = []

    def respond(messages, info):
        if info.output_tools[0].parameters_json_schema["properties"].get("choices"):
            return answer.respond(messages, info)
        if ENOUGH in str(messages[-1]):
            return answer.respond(messages, info)
        looked.append(1)
        return ModelResponse(parts=[ToolCallPart("look_at_spine", {"n": 3}) for _ in range(3)])

    rig.router.finds = SimpleNamespace(model=lambda: FunctionModel(respond))
    shelf = rig.house.shelves["A-1-1"]
    assert (await rig.detective.look_into(rig.house.library, shelf))["named"] == 1
    assert len(looked) <= 12  # three at a time, out of 30


async def test_one_that_never_answers_changes_nothing(rig):
    await rig.overview(BLURRED, read=True)
    before = placements(rig)
    look = ModelResponse(parts=[ToolCallPart("look_at_spine", {"n": 3})])
    rig.router.finds = SimpleNamespace(model=lambda: FunctionModel(lambda m, i: look))
    shelf = rig.house.shelves["A-1-1"]
    assert (await rig.detective.look_into(rig.house.library, shelf))["named"] == 0
    assert [p.label for p in placements(rig)] == [p.label for p in before]


async def test_it_looks_only_once_unless_it_is_asked_to(rig):
    await rig.overview(BLURRED, read=True)
    await look(rig, book(3, "Triomf", "Marlene van Niekerk", 0.5), UNREAD | {"n": 4})
    assert await look(rig, book(3, "Triomf", "Marlene van Niekerk", 0.95)) == {}
    done = await look(rig, book(3, "Triomf", "Marlene van Niekerk", 0.95), again=True)
    assert done["named"] == 1


async def test_it_never_changes_what_a_person_said(rig):
    await rig.overview(BLURRED, read=True)
    rig.reviews.accept(
        placements(rig)[2].id,
        rig.house.user,
        (await rig.resolver.resolve(SimpleNamespace(title="Persuasion", author="Jane Austen")))[0],
    )
    await look(rig, book(3, "Triomf", "Marlene van Niekerk", 0.97), again=True)
    assert rig.shelf_titles("A-1-1")[2] == "Persuasion"


async def test_a_likely_reading_is_not_enough_for_a_book(rig):
    await rig.overview(BLURRED, read=True)
    await look(rig, book(3, "Triomf", "Marlene van Niekerk", 0.75))
    third = placements(rig)[2]
    assert (third.copy_id, third.label) == (None, "Triomf")


async def test_volumes_of_a_set_are_not_second_copies(rig):
    await rig.overview(BLURRED, read=True)
    done = await look(
        rig,
        book(3, "Versamelde Werke", "C. J. Langenhoven", 0.9, volume="9"),
        book(4, "Versamelde Werke", "C. J. Langenhoven", 0.9, volume="10"),
    )
    assert done["named"] == 2


async def test_an_overlooked_slanting_book_gets_its_own_place_along_its_slant(rig):
    leaning = BLURRED.picture().copy()
    # Drawn at 2 pixels per mm: 230 x 34 mm, leaning 30 degrees, in the empty half of the shelf.
    middle, size = np.array([1000.0, 1050.0]), (68, 460)
    quad = cv2.boxPoints((tuple(middle), size, 30))
    cv2.fillPoly(leaning, [np.round(quad).astype(np.int32)], (40, 60, 200), cv2.LINE_AA)
    shelf = VirtualShelf(BLURRED.books)
    shelf._picture = leaning
    await rig.overview(shelf, read=True)
    a = np.radians(30)
    x, y = middle / 2 - np.array([20 - 8, 20 - 8])  # mm inside the shelf's own picture
    dx, dy = np.sin(a) * 115, -np.cos(a) * 115
    done = await look(
        rig,
        missed=[
            {
                "after_n": 4, "seen": "KRINGE",
                "title": "Kringe in 'n Bos", "authors": ["Dalene Matthee"],
                "confidence": 0.9, "line": [x + dx, y + dy, x - dx, y - dy, 36],
            }
        ],
    )  # fmt: skip
    assert done["added"] == 1
    assert done["named"] == 1
    last = placements(rig)[-1]
    assert rig.shelf_titles("A-1-1")[-1] == "Kringe in 'n Bos"
    assert last.orientation == "leaning"
    assert last.lean_deg == pytest.approx(30, abs=1.5)
    assert last.size == pytest.approx([34, 230], abs=4)
    with rig.sessions() as db:
        cut = cv2.imread(str(rig.detective.storage.path(last.image)))
        assert db.get(Detection, last.detection_id).box_image["quad"]
    assert np.abs(cut[10:-10, 6:-6].astype(int) - (40, 60, 200)).mean() < 25  # the book, no shelf


async def test_two_outlines_of_one_book_become_one(rig):
    await rig.overview(BLURRED, read=True)
    await look(rig, book(3, "Triomf", "Marlene van Niekerk"), same_book=[[3, 4]])
    assert rig.shelf_titles("A-1-1") == ["Dune", "Emma", "Triomf"]


async def test_undoing_the_scan_takes_its_second_look_along(rig):
    scan, _ = await rig.overview(BLURRED, read=True)
    await look(rig, book(3, "Triomf", "Marlene van Niekerk"))
    rig.scans.undo(scan, rig.house.user)
    assert rig.status_of("Triomf") == [CopyStatus.REMOVED]
    assert placements(rig) == []


async def test_from_close_by_a_person_decides_when_it_is_not_sure(rig):
    await rig.overview(BLURRED)
    await rig.scan(BLURRED)
    done = await look(rig, book(3, "Triomf", "Marlene van Niekerk", 0.75))
    assert done["named"] == 0
    with rig.sessions() as db:
        ours = ReviewItem.library_id == rig.house.library
        asked = db.scalars(select(ReviewItem).where(ours)).one()
        assert asked.question["candidate"]["title"] == "Triomf"


async def test_a_closer_photo_that_agrees_keeps_the_same_book(rig):
    await rig.overview(BLURRED, read=True)
    await look(rig, book(3, "Triomf", "Marlene van Niekerk"))
    third = replace(BLURRED.books[2], title="Triomf", author="Marlene van Niekerk")
    clear = VirtualShelf([*KNOWN, third, BLURRED.books[3]])
    await rig.scan(clear)
    assert rig.status_of("Triomf") == [CopyStatus.ON_SHELF]
    assert not placements(rig)[2].provisional


async def whole_again(rig, shelf):
    """A new photo of the whole bookcase, twice as sharp as the first, that finds its own place."""
    ours = rig.house
    scan, capture = rig.scans.whole_again(ours.library, ours.unit, shelf.picture(), ours.user)
    rig.router.shelf = shelf
    rig.router.regions = [
        Box(x0=b.x0 - 8, y0=b.y0 - 8, x1=b.x1 + 8, y1=b.y1 + 10) for b in SHELVES.values()
    ]
    await rig.scans.process_photo(capture)
    rig.scans.request_finish(scan)
    return scan, rig.scans.settle(scan)


async def test_a_wide_photo_takes_nothing_from_what_was_seen_from_close_by(rig):
    await rig.overview(BLURRED)
    third = replace(BLURRED.books[2], title="Triomf", author="Marlene van Niekerk")
    await rig.scan(VirtualShelf([*KNOWN, third, BLURRED.books[3]]))
    before = placements(rig)
    # From afar it overlooks Emma, takes Triomf for another book and can't read the fourth.
    misread = replace(third, title="Trilby", author="George du Maurier", confidence=0.8)
    far = VirtualShelf([KNOWN[0], misread, BLURRED.books[3]])
    far._picture = BLURRED.picture()
    _, report = await whole_again(rig, far)
    assert rig.shelf_titles("A-1-1") == ["Dune", "Emma", "Triomf", None]
    assert [p.image for p in placements(rig)] == [p.image for p in before]
    assert not any(p.provisional for p in placements(rig))
    assert not {"not_seen", "new"} & set(report["counts"])


async def test_a_photo_of_something_else_asks_for_the_corners(rig):
    await rig.overview(BLURRED)
    noise = np.random.default_rng(1).integers(0, 255, (900, 1600, 3)).astype(np.uint8)
    ours = rig.house
    with pytest.raises(UnknownPlaceError):
        rig.scans.whole_again(ours.library, ours.unit, noise)
    corners = [(0, 0), (1600, 0), (1600, 900), (0, 900)]
    sent = rig.scans.whole_again(ours.library, ours.unit, noise, corners=corners)
    # The connection fell away before the answer came, so the phone sends it again.
    assert rig.scans.whole_again(ours.library, ours.unit, noise, corners=corners) == sent


async def test_undoing_a_photo_of_the_whole_bookcase_brings_the_one_before_it_back(rig):
    await rig.overview(BLURRED)
    ours = rig.house

    def the_map():
        with rig.sessions() as db:
            return db.get_one(Unit, ours.unit).overview_capture_id

    first = the_map()
    scan, _ = await whole_again(rig, BLURRED)
    assert the_map() != first
    rig.scans.undo(scan)
    assert the_map() == first


async def test_a_sharper_photo_of_the_whole_bookcase_takes_over(rig):
    """Better scans will come. They replace what was only guessed at from the first one."""
    await rig.overview(BLURRED, read=True)
    await look(rig, book(3, "Triomf", "Marlene van Niekerk"), book(4, "Dracula", "Bram Stoker"))
    first = placements(rig)
    third = replace(BLURRED.books[2], title="Trilby", author="George du Maurier")
    clear = VirtualShelf([*KNOWN, third, BLURRED.books[3]])
    await whole_again(rig, clear)
    now = placements(rig)
    # The sharp photo read another title there; where it could read nothing the idea stays.
    assert rig.shelf_titles("A-1-1") == ["Dune", "Emma", "Trilby", "Dracula"]
    assert rig.status_of("Triomf") == [CopyStatus.REMOVED]
    assert [p.detail for p in now] == pytest.approx([2 * p.detail for p in first], rel=0.05)


@pytest.mark.parametrize(
    ("spine", "database", "better"),
    [
        ("The Infinite Plan", "El plan infinito", True),
        ("Jules Verne: Seven Novels", "Jules Verne", True),
        ("Triomf", "TRIOMF", True),
        ("Die uur van die engel", "die uur van die engel", True),
        ("Da Vinci Code", "The Da Vinci Code", False),
        ("The Angel\u2019s Game", "The Angel's Game", False),
    ],
)
def test_the_spine_says_what_the_book_is_called(spine, database, better):
    assert _is_clearer(spine, database) is better
