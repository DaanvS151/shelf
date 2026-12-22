"""Reading one photo: the whole shelf first, then the unclear spines again, close up.

The shelf is drawn and every book has its own colour. The stand-in for the model sees colours
too, so it can only name a book when it is shown the right piece of the photo.
"""

import math
from dataclasses import dataclass

import cv2
import numpy as np
import pytest
from pydantic_ai import BinaryContent, ModelHTTPError, ModelResponse, ToolCallPart
from pydantic_ai.models.function import FunctionModel

from shelf.ai.schemas import SpineReading
from shelf.domain.types import Box, ItemKind, Orientation
from shelf.imaging.spines import strip_sheet
from shelf.pipeline.vision import (
    combine,
    compartment_fit,
    place_on_face,
    read_photo,
    typical_colour,
)

WALL = (70, 75, 80)


@dataclass(frozen=True)
class Book:
    title: str
    colour: tuple[int, int, int]  # blue, green, red
    box: Box
    seen: float | None = None  # how sure the first look is of the title; None: unreadable
    kind: str = "book"
    lean: float = 0.0


def row(count: int, **more) -> list[Book]:
    """Upright books with a gap between them, no two of the same colour."""
    steps = [(b, g, r) for b in (0, 120, 240) for g in (0, 120, 240) for r in (0, 120, 240)]
    return [
        Book(f"Book {n}", steps[n], Box(x0=50 + n * 80, y0=100, x1=90 + n * 80, y1=500), **more)
        for n in range(count)
    ]


def photo_of(books: list[Book], width: int = 1200, height: int = 600) -> np.ndarray:
    photo = np.full((height, width, 3), WALL, np.uint8)
    for b in books:
        cv2.fillConvexPoly(photo, outline(b).round().astype(np.int32), b.colour, cv2.LINE_AA)
    return photo


def outline(book: Book) -> np.ndarray:
    """Corners of the book that leans inside its box; ``box`` is then its size upright."""
    turn = math.radians(book.lean)
    across = np.array([math.cos(turn), math.sin(turn)]) * book.box.width / 2
    up = np.array([math.sin(turn), -math.cos(turn)]) * book.box.height / 2
    middle = np.array(book.box.center)
    return np.array(
        [middle + up - across, middle + up + across, middle - up + across, middle - up - across]
    )


def around(corners: np.ndarray) -> Box:
    (x0, y0), (x1, y1) = corners.min(axis=0), corners.max(axis=0)
    return Box(x0=x0, y0=y0, x1=x1, y1=y1)


class Eyes:
    """Stands in for the vision model."""

    def __init__(self, books: list[Book], *, blind_after: int = 99) -> None:
        self.books = books
        self.blind_after = blind_after  # second-look sheets it can still read
        self.photos: list[np.ndarray] = []
        self.sheets: list[list[str]] = []
        self.model = FunctionModel(self._look)

    def _look(self, messages, info) -> ModelResponse:
        data = next(c.data for c in messages[0].parts[0].content if isinstance(c, BinaryContent))
        image = cv2.imdecode(np.frombuffer(data, np.uint8), cv2.IMREAD_COLOR)
        form = info.output_tools[0]
        if "strips" in form.parameters_json_schema["properties"]:
            answer = {"strips": self._read_sheet(image)}
        else:
            self.photos.append(image)
            answer = {"items": [self._first_look(b) for b in self.books]}
        return ModelResponse(parts=[ToolCallPart(form.name, answer)])

    @staticmethod
    def _first_look(b: Book) -> dict:
        box = around(outline(b)).scaled(1000 / 1200, 1000 / 600)
        return {
            "index": 0,  # models lose count
            "group": 0,
            "item_kind": b.kind,
            "orientation": "leaning" if b.lean else "upright",
            "visible_text": "",
            "title": b.title if b.seen else None,
            "confidence": b.seen or 0.1,
            "box": {side: round(at) for side, at in box.model_dump().items()},
        }

    def _read_sheet(self, sheet: np.ndarray) -> list[dict]:
        strips = strips_on(sheet)
        named = [min(self.books, key=lambda b: distance(b.colour, c)).title for _, c in strips]
        self.sheets.append(named)
        if len(self.sheets) > self.blind_after:
            raise ModelHTTPError(503, "eyes", "overloaded")
        return [
            {
                "number": number,
                "item_kind": "book",
                "visible_text": title,
                "title": title,
                "confidence": 0.9,
            }
            for (number, _), title in zip(strips, named, strict=True)
        ]


def distance(a, b) -> int:
    return int(np.abs(np.subtract(a, b)).sum())


def strips_on(sheet: np.ndarray) -> list[tuple[int, np.ndarray]]:
    """The number beside every strip on a sheet, and the strip's colour."""
    there = np.abs(sheet[:, 600].astype(int) - 24).sum(axis=1) > 30
    edges = np.flatnonzero(np.diff(np.concatenate([[False], there, [False]]).astype(int)))
    found = []
    for y0, y1 in edges.reshape(-1, 2):
        label = sheet[y0:y1, :66].astype(int)

        def unlike(n: int, label=label) -> float:
            sample = strip_sheet([(n, np.zeros((len(label), 9, 3), np.uint8))])
            top = (len(sample) - len(label)) // 2
            return np.abs(sample[top : top + len(label), :66] - label).mean()

        found.append((min(range(30), key=unlike), np.median(sheet[y0:y1, 200:1000], (0, 1))))
    return found


# ------------------------------------------------------------------------ the second look


async def test_titles_read_close_up_land_on_the_right_books():
    books = row(14)
    eyes = Eyes(books)
    reading = await read_photo(photo_of(books), eyes.model)
    assert [i.reading.title for i in reading.items] == [b.title for b in books]
    assert sorted(len(s) for s in eyes.sheets) == [2, 12]
    assert len(reading.provenance) == 3  # what it cost: the photo and two sheets


async def test_only_what_is_unclear_is_looked_at_again():
    sure, unsure, ornament, sliver = row(4, seen=0.95)
    unsure = Book("Book 1", unsure.colour, unsure.box, seen=0.5)
    ornament = Book("Owl", ornament.colour, ornament.box, kind="non_book")
    sliver = Book("Pamphlet", sliver.colour, Box(x0=400, y0=100, x1=403, y1=500))
    books = [sure, unsure, ornament, sliver]
    eyes = Eyes(books)
    reading = await read_photo(photo_of(books), eyes.model)
    assert eyes.sheets == [["Book 1"]]
    assert [i.reading.title for i in reading.items] == ["Book 0", "Book 1", None, None]


async def test_a_clear_photo_is_read_once():
    books = row(3, seen=0.9)
    eyes = Eyes(books)
    await read_photo(photo_of(books), eyes.model)
    assert (len(eyes.photos), eyes.sheets) == (1, [])


async def test_a_second_look_that_fails_costs_only_the_titles_on_that_sheet():
    books = row(14)
    reading = await read_photo(photo_of(books), Eyes(books, blind_after=1).model)
    known = [i.reading.title for i in reading.items if i.reading.title]
    assert len(reading.items) == 14
    assert known in ([b.title for b in books[:12]], [b.title for b in books[12:]])


# ------------------------------------------------------------------------ cut-outs and places


async def test_the_model_gets_a_smaller_photo_but_the_spines_stay_sharp():
    books = [Book("Dune", (30, 90, 220), Box(x0=300, y0=100, x1=360, y1=400), seen=0.9)]
    large = cv2.resize(photo_of(books), None, fx=3, fy=3, interpolation=cv2.INTER_NEAREST)
    eyes = Eyes(books)
    reading = await read_photo(large, eyes.model)
    assert max(eyes.photos[0].shape) == 2048
    height, width = reading.items[0].cut.shape[:2]
    assert (width, height) == (pytest.approx(144, abs=2), 720)  # of 180 x 900 in the photo


async def test_an_item_without_a_usable_box_keeps_its_title():
    backwards = Book("Emma", (0, 0, 240), Box(x0=300, y0=100, x1=300, y1=400), seen=0.4)
    dune = Book("Dune", (240, 0, 0), Box(x0=400, y0=100, x1=440, y1=400), seen=0.9)
    eyes = Eyes([backwards, dune])
    emma, other = (await read_photo(photo_of([dune]), eyes.model)).items
    assert (emma.reading.title, emma.cut, emma.colour) == ("Emma", None, None)
    assert (other.reading.title, other.colour) == ("Dune", "#0000f0")


@pytest.mark.xfail(strict=True, reason="one coordinate over 1000 refuses the whole answer")
async def test_a_box_drawn_just_past_the_edge_does_not_cost_the_whole_photo():
    last = Book("Dune", (240, 0, 0), Box(x0=1160, y0=100, x1=1203, y1=500), seen=0.9)
    books = [*row(3, seen=0.9), last]
    reading = await read_photo(photo_of(books), Eyes(books).model)
    assert [i.reading.title for i in reading.items] == [b.title for b in books]


async def test_a_leaning_book_is_measured_along_its_own_edges():
    straight = Book("Emma", (0, 0, 240), Box(x0=200, y0=100, x1=250, y1=500), seen=0.9)
    leaning = Book("Dune", (240, 120, 0), Box(x0=500, y0=100, x1=550, y1=500), seen=0.9, lean=12.0)
    books = [straight, leaning]
    # Two pixels to the millimetre, and the photo starts 300 mm from the bookcase's left.
    to_face = np.array([[0.5, 0, 300], [0, 0.5, 40], [0, 0, 1]])
    emma, dune = (await read_photo(photo_of(books), Eyes(books).model, to_face=to_face)).items
    assert emma.lean_deg == 0
    assert dune.lean_deg == pytest.approx(12, abs=1)
    assert emma.face_box.model_dump() == pytest.approx(
        {"x0": 400, "y0": 90, "x1": 425, "y1": 290}, abs=1.5
    )
    wall = np.abs(dune.cut.astype(int) - WALL).sum(axis=2) < 60
    assert wall.mean() < 0.05  # the corners of its box are not part of the book
    assert dune.cut.shape[0] / dune.cut.shape[1] == pytest.approx(8, rel=0.1)


async def test_without_an_overview_the_books_stand_on_the_board_from_the_left():
    books = row(5, seen=0.9)
    items = (await read_photo(photo_of(books), Eyes(books).model)).items
    shelf = Box(x0=1000, y0=700, x1=1180, y1=1000)
    place_on_face(items, compartment_fit(items, shelf))
    first, last = items[0].face_box, items[-1].face_box
    assert (first.x0, last.x1) == (pytest.approx(1000, abs=1), pytest.approx(1180, abs=1))
    assert {round(i.face_box.y1) for i in items} == {1000}
    assert first.height / first.width == pytest.approx(10, rel=0.03)  # not stretched
    assert compartment_fit([], shelf) is None


def test_gold_lettering_does_not_change_the_colour_of_a_spine():
    spine = np.full((400, 60, 3), (90, 40, 20), np.uint8)
    for y in range(40, 360, 40):
        cv2.putText(spine, "O", (14, y), cv2.FONT_HERSHEY_SIMPLEX, 1, (80, 190, 230), 3)
    red, green, blue = (int(typical_colour(spine)[n : n + 2], 16) for n in (1, 3, 5))
    assert (red, green, blue) == pytest.approx((20, 40, 90), abs=12)


# ------------------------------------------------------------------------ two looks at one spine


def look(title: str | None, confidence: float, *authors: str, **more) -> SpineReading:
    more = {"item_kind": ItemKind.BOOK, "visible_text": title or "", **more}
    return SpineReading(title=title, confidence=confidence, authors=list(authors), **more)


def test_two_looks_that_agree_are_worth_more_than_either():
    both = combine(look("Emma", 0.6), look("EMMA", 0.6, "Jane Austen"))
    assert both.authors == ["Jane Austen"]
    assert both.confidence > 0.8


def test_two_looks_that_disagree_leave_doubt():
    both = combine(look("Emma", 0.5), look("Lolita", 0.95))
    assert (both.title, both.confidence) == ("Lolita", 0.6)


def test_how_a_book_stands_is_taken_from_the_photo_and_not_from_its_strip():
    on_shelf = look(None, 0.1, orientation=Orientation.LEANING, item_kind=ItemKind.CONTAINER)
    close_up = look("Emma", 0.9, orientation=Orientation.FLAT)
    both = combine(on_shelf, close_up)
    assert (both.title, both.orientation, both.item_kind) == (
        "Emma",
        Orientation.LEANING,
        ItemKind.CONTAINER,
    )


def test_a_second_look_that_sees_nothing_takes_nothing_away():
    assert combine(look("Emma", 0.6, "Jane Austen"), look(None, 0.0)).title == "Emma"


@pytest.mark.xfail(strict=True, reason="a title inside a longer title counts as the same title")
@pytest.mark.parametrize(
    ("first", "second"),
    [
        (look("Dune", 0.66), look("Dune Messiah", 0.6)),
        (look("World Book", 0.6, volume="12"), look("World Book", 0.6, volume="13")),
    ],
    ids=["sequel", "next volume"],
)
def test_two_looks_at_different_titles_do_not_agree(first, second):
    assert combine(first, second).confidence <= 0.66


@pytest.mark.xfail(strict=True, reason="one of the two looks is kept, the other thrown away")
@pytest.mark.parametrize(
    ("first", "second", "field", "expected"),
    [
        (look(None, 0.5, "Dean Koontz"), look("Intensity", 0.8), "authors", ["Dean Koontz"]),
        (look(None, 0.1), look(None, 0.5, "Graham Greene"), "authors", ["Graham Greene"]),
        (
            look("World Book", 0.6, volume="12"),
            look("World Book", 0.6, "Various"),
            "volume",
            "12",
        ),
    ],
    ids=["author first", "author second", "volume"],
)
def test_what_only_one_look_could_read_is_kept(first, second, field, expected):
    assert getattr(combine(first, second), field) == expected
