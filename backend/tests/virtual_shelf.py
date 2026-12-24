"""A bookcase that exists only in memory: it can be photographed, and it knows the truth.

Books are drawn with random texture so that feature matching works like on a real photo. The
fake reader answers with what is really in the picture, so tests exercise everything around
the models: alignment, positions, merging, matching, diffing, applying and undoing.
"""

from __future__ import annotations

import uuid
import zlib
from dataclasses import dataclass, replace
from typing import Any

import cv2
import numpy as np
from pydantic_ai import BinaryContent, ModelMessage, ModelResponse, ToolCallPart
from pydantic_ai.models.function import AgentInfo, FunctionModel
from sqlalchemy.orm import Session

from shelf.ai.models import Role
from shelf.db.models import (
    AppUser,
    Compartment,
    Library,
    MemberRole,
    Membership,
    Room,
    Unit,
    UnitKind,
)
from shelf.domain.types import BookCandidate, Box

WIDTH, HEIGHT = 1600, 700  # mm; two compartments side by side
SHELVES = {"A-1-1": Box(x0=20, y0=20, x1=790, y1=680), "A-1-2": Box(x0=810, y0=20, x1=1580, y1=680)}
PX = 1.0  # overview pixels per mm


@dataclass(frozen=True)
class VBook:
    title: str | None
    author: str | None
    shelf: str
    x: float  # mm from the shelf's left
    w: float = 34
    h: float = 230
    flat: bool = False
    y: float = 0  # mm above the board (flat stacks)
    confidence: float = 0.95
    look: str | None = None  # seed for the texture; same look = same physical book
    kind: str = "book"

    @property
    def box(self) -> Box:
        s = SHELVES[self.shelf]
        w, h = (self.h, self.w) if self.flat else (self.w, self.h)
        x0, y1 = s.x0 + self.x, s.y1 - self.y
        return Box(x0=x0, y0=y1 - h, x1=x0 + w, y1=y1)


def row(shelf: str, *titles: str, start: float = 20, gap: float = 6) -> list[VBook]:
    """A row of upright books: "Title / Author"."""
    out, x = [], start
    for text in titles:
        title, _, author = (p.strip() for p in text.partition("/"))
        out.append(VBook(title, author or None, shelf, x))
        x += out[-1].w + gap
    return out


class VirtualShelf:
    def __init__(self, books: list[VBook]) -> None:
        self.books = books
        self._picture: np.ndarray | None = None

    def picture(self) -> np.ndarray:
        if self._picture is None:
            self._picture = self._draw()
        return self._picture

    def _draw(self) -> np.ndarray:
        img = np.full((int(HEIGHT * 2), int(WIDTH * 2), 3), 60, np.uint8)  # 2 px per mm
        rng = np.random.default_rng(7)
        img = np.clip(img + rng.normal(0, 6, img.shape), 0, 255).astype(np.uint8)
        for b in self.books:
            seed = zlib.crc32((b.look or f"{b.title}{b.author}").encode())
            tex = np.random.default_rng(seed)
            x0, y0, x1, y1 = (int(v * 2) for v in (b.box.x0, b.box.y0, b.box.x1, b.box.y1))
            colour = tex.integers(40, 215, 3)
            patch = np.full((y1 - y0, x1 - x0, 3), colour, np.uint8)
            blobs = tex.integers(0, 255, (max(2, (y1 - y0) // 9), max(2, (x1 - x0) // 9), 3))
            blobs = cv2.resize(blobs.astype(np.uint8), (x1 - x0, y1 - y0), interpolation=0)
            img[y0:y1, x0:x1] = cv2.addWeighted(patch, 0.65, blobs, 0.35, 0)
        return img

    def overview(self) -> bytes:
        small = cv2.resize(self.picture(), None, fx=PX / 2, fy=PX / 2, interpolation=cv2.INTER_AREA)
        return cv2.imencode(".jpg", small, [cv2.IMWRITE_JPEG_QUALITY, 95])[1].tobytes()

    def photo(self, region: Box) -> bytes:
        x0, y0, x1, y1 = (int(v * 2) for v in (region.x0, region.y0, region.x1, region.y1))
        return cv2.imencode(".jpg", self.picture()[y0:y1, x0:x1])[1].tobytes()

    def reading(self, region: Box) -> dict:
        items = []
        for b in sorted(self.books, key=lambda b: (b.box.x0, b.box.y0)):
            x0, x1 = max(b.box.x0, region.x0), min(b.box.x1, region.x1)
            y0, y1 = max(b.box.y0, region.y0), min(b.box.y1, region.y1)
            if x1 - x0 < 0.4 * b.box.width or y1 - y0 < 0.4 * b.box.height:
                continue
            items.append(
                {
                    "index": len(items),
                    "group": 0,
                    "item_kind": b.kind,
                    "orientation": "flat" if b.flat else "upright",
                    "visible_text": f"{b.author or ''} | {b.title or ''}",
                    "title": b.title,
                    "authors": [b.author] if b.author else [],
                    "confidence": b.confidence if b.title else 0.05,
                    "box": {
                        "x0": round((x0 - region.x0) / region.width * 1000),
                        "y0": round((y0 - region.y0) / region.height * 1000),
                        "x1": round((x1 - region.x0) / region.width * 1000),
                        "y1": round((y1 - region.y0) / region.height * 1000),
                    },
                }
            )
        return {"items": items}

    def without(self, title: str) -> VirtualShelf:
        return VirtualShelf([b for b in self.books if b.title != title])

    def moved(self, title: str, shelf: str, x: float) -> VirtualShelf:
        return VirtualShelf(
            [replace(b, shelf=shelf, x=x) if b.title == title else b for b in self.books]
        )

    def plus(self, *books: VBook) -> VirtualShelf:
        return VirtualShelf([*self.books, *books])


class FakeRouter:
    """Stands in for the model router. Set ``shelf`` and the ``regions`` a photo may show."""

    def __init__(self) -> None:
        self.shelf: VirtualShelf | None = None
        self.regions: list[Box] = []
        self.verifier: FunctionModel | None = None
        self.calls = 0

    async def model_for(self, role: Role, pace: Any = None) -> FunctionModel:
        if role == Role.VERIFIER:
            if self.verifier is None:
                raise RuntimeError("no verifier in this test")
            return self.verifier

        def respond(messages: list[ModelMessage], info: AgentInfo) -> ModelResponse:
            self.calls += 1
            tool = info.output_tools[0]
            if "strips" in str(tool.parameters_json_schema.get("properties", {})):
                return ModelResponse(parts=[ToolCallPart(tool.name, {"strips": []})])
            assert self.shelf
            region = self._region_in(messages)
            return ModelResponse(parts=[ToolCallPart(tool.name, self.shelf.reading(region))])

        return FunctionModel(respond, model_name="perfect-eyes")

    async def searcher_for(self, role: Role, pace: Any = None) -> None:
        return None  # nobody here can search the web

    def _region_in(self, messages: list[ModelMessage]) -> Box:
        """Which of the possible regions is in the picture we were given?"""
        if len(self.regions) == 1:
            return self.regions[0]
        data = next(
            c.data for p in messages[0].parts for c in p.content if isinstance(c, BinaryContent)
        )
        image = cv2.imdecode(np.frombuffer(data, np.uint8), cv2.IMREAD_COLOR)
        picture = self.shelf.picture()

        def difference(r: Box) -> float:
            x0, y0, x1, y1 = (max(0, int(v * 2)) for v in (r.x0, r.y0, r.x1, r.y1))
            a, b = (cv2.resize(i, (96, 48)).astype(float) for i in (picture[y0:y1, x0:x1], image))
            return float(np.abs(a - b).mean())

        return min(self.regions, key=difference)


class FakeResolver:
    """An open book database that knows every title not listed as unknown."""

    def __init__(self, unknown: set[str] | None = None) -> None:
        self.unknown = unknown or set()
        self.asked: list[str | None] = []

    async def resolve(self, query, *, limit=None) -> list[BookCandidate]:
        self.asked.append(query.title)
        if not query.title or query.title in self.unknown:
            return []
        work = f"/works/OL{zlib.crc32(query.title.encode()) % 10**6}W"
        return [
            BookCandidate(
                source="openlibrary",
                source_id=work,
                work_id=work,
                title=query.title,
                authors=[query.author] if query.author else ["Someone Known"],
                popularity=50,
                score=0.99 if query.author else 0.95,
            )
        ]


@dataclass
class House:
    library: uuid.UUID
    user: uuid.UUID
    unit: uuid.UUID
    shelves: dict[str, uuid.UUID]


def build_house(db: Session) -> House:
    library = Library(name="Test house")
    user = AppUser(email=f"{uuid.uuid4().hex}@example.org", display_name="Tester")
    db.add_all([library, user])
    db.flush()
    db.add(Membership(library_id=library.id, user_id=user.id, role=MemberRole.OWNER))
    room = Room(library_id=library.id, name="Study")
    db.add(room)
    db.flush()
    unit = Unit(
        library_id=library.id,
        room_id=room.id,
        label="A",
        name="Test bookcase",
        kind=UnitKind.BOOKCASE,
        width_mm=WIDTH,
        height_mm=HEIGHT,
        compartments=[
            Compartment(
                label=label,
                polygon=[[b.x0, b.y0], [b.x1, b.y0], [b.x1, b.y1], [b.x0, b.y1]],
            )
            for label, b in SHELVES.items()
        ],
    )
    db.add(unit)
    db.flush()
    return House(library.id, user.id, unit.id, {c.label: c.id for c in unit.compartments})


ON_PHOTO = (
    "new",
    "moved_in",
    "found",
    "to_review",
    "unchanged",
    "moved_within",
    "needs_photo",
    "far",
)


def adds_up(report: dict[str, Any]) -> dict[str, Any]:
    """Every book on the photos has one place in the report, so together they are all of them."""
    assert sum(report["counts"].get(kind, 0) for kind in ON_PHOTO) == report["books"]
    return report
