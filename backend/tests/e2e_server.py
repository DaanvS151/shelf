"""The real server for the browser tests in app/e2e, with a stand-in for everything outside it.

    .venv/bin/python -m tests.e2e_server <folder with the built app>

It has its own database and storage folder, the open book sources come from ``fake_web`` and the
model only knows the drawn shelves below. Once it listens it prints its address and the folder
with photos to use as one line of JSON. It stops when its input closes or on a signal, and then
leaves nothing behind.

``POST /e2e/house`` furnishes a household for one test, so tests can run side by side.
"""

from __future__ import annotations

import asyncio
import json
import logging
import os
import re
import signal
import socket
import subprocess
import sys
import uuid
from collections.abc import AsyncIterator, Iterator
from contextlib import contextmanager
from pathlib import Path
from tempfile import TemporaryDirectory
from typing import Any

import cv2
import numpy as np
import uvicorn
from fastapi import FastAPI
from pydantic import BaseModel
from pydantic_ai import BinaryContent, ModelMessage, ModelResponse, TextPart, ToolCallPart
from pydantic_ai.models.function import AgentInfo, FunctionModel
from sqlalchemy import create_engine, text
from sqlalchemy.engine import make_url

from shelf.ai.models import Role
from shelf.api.app import create_app
from shelf.config import Settings
from shelf.db.models import CaptureKind
from shelf.domain.types import Box
from shelf.seeding import read_scan
from shelf.services.access import sign_in_link
from shelf.services.house import NewUnit, add_unit, create_library
from shelf.wiring import Services
from tests import fake_web
from tests.conftest import ADMIN_URL, BACKEND, drop_database
from tests.virtual_shelf import HEIGHT, SHELVES, WIDTH, VBook, VirtualShelf, row

LONG = "The Guernsey Literary and Potato Peel Pie Society"
fake_web.AUTHORS[LONG] = "Mary Ann Shaffer"

HOME = VirtualShelf(
    row(
        "A-1-1",
        "Dune / Frank Herbert",
        "The Hobbit / J. R. R. Tolkien",
        "Emma / Jane Austen",
        f"{LONG} / Mary Ann Shaffer",
    )
    + row("A-1-2", "Dune Messiah / Frank Herbert", "Saturday / Ian McEwan")
    + [
        VBook("Shantaram", "G. D. Roberts", "A-1-2", 120, confidence=0.5),  # gives a question
        VBook(None, None, "A-1-2", 180),  # a spine nobody can read
    ]
)
WHOLE = HOME.overview()  # takes half a second to draw
LATER = HOME.without("Emma").plus(VBook("Piranesi", "Susanna Clarke", "A-1-1", 300))
SECOND = VirtualShelf(
    row("A-1-1", "Fiela se Kind / Dalene Matthee", "Lolita / Vladimir Nabokov")
    + row("A-1-2", "Children of Dune / Frank Herbert")
)
LEFT, RIGHT = Box(x0=0, y0=300, x1=900, y1=700), Box(x0=700, y0=300, x1=1600, y1=700)
SHOP = VirtualShelf(
    row(
        "A-1-1",
        "Dune / Frank Herbert",
        "Children of Dune / Frank Herbert",
        "Piranesi / Susanna Clarke",
    )
)
IN_THE_SHOP = Box(x0=20, y0=420, x1=180, y1=690)
IN_THE_HAND = HOME.books[1].box  # The Hobbit
# Nobody ever gets to the end of this one.
SLOW = VirtualShelf(row("A-1-1", "Ulysses / James Joyce", "Stoner / John Williams", start=200))

PEOPLE = ["Owner", "Partner"]
ALIKE = 14.0  # mean difference of two small pictures; the same shelf stays well under it

BEFORE = (
    "That depends on what you liked about it. If it was the desert and the long game between the"
    " great houses, stay with the same family: the story goes straight on where this one stops,"
    " and it is the shorter book of the two."
)
AFTER = " It is called Dune Messiah [b{}] and you have it at home."


class Drawings:
    """Stands in for the model router: reads the drawn shelves, and talks about Dune.

    A picture it doesn't recognise has no books in it, so a photo that was cut out wrongly on
    its way here shows up in the test.
    """

    def __init__(self) -> None:
        self.known = [
            *((shelf, box) for shelf in (HOME, LATER, SECOND) for box in SHELVES.values()),
            *((shelf, box) for shelf in (HOME, LATER) for box in (LEFT, RIGHT)),
            (SHOP, IN_THE_SHOP),
            (HOME, IN_THE_HAND),
            (SLOW, LEFT),
        ]
        self.small = [_small(cv2.imdecode(_bytes(s.photo(b)), 1)) for s, b in self.known]
        self.go_on: dict[str, asyncio.Event] = {}

    async def model_for(self, role: Role, pace: Any = None) -> FunctionModel:
        if role == Role.VERIFIER:
            raise RuntimeError("nobody checks the readings here")
        return FunctionModel(self._read, stream_function=self._talk, model_name="drawings")

    async def searcher_for(self, role: Role, pace: Any = None) -> None:
        return None  # nobody here can search the web

    async def _read(self, messages: list[ModelMessage], info: AgentInfo) -> ModelResponse:
        asked = str(messages[0].parts[0].content)
        if "# What they marked" in asked:  # after a round through the books, see ai/taste.py
            loved = re.search(r"^Loved: (.*)\.$", asked, re.MULTILINE)
            say = f"You loved {loved.group(1) if loved else 'nothing yet'}."
            facts = ["They like deserts.", "Prefers short books"]
            return ModelResponse(parts=[TextPart(json.dumps({"say": say, "remember": facts}))])
        (tool,) = info.output_tools
        wanted = tool.parameters_json_schema["properties"]
        if "strips" in wanted:
            answer: dict[str, Any] = {"strips": []}
        elif "items" in wanted:
            shelf, box = self._photo(messages)
            if shelf is SLOW:
                await asyncio.sleep(3600)
            answer = {"items": shelf.reading(box)["items"] if shelf else []}
        elif "books" in wanted:
            fields = ("title", "authors", "confidence", "box")
            shelf, box = self._photo(messages)
            books = [i for i in shelf.reading(box)["items"] if i["title"]] if shelf else []
            answer = {"books": [{f: b[f] for f in fields} for b in books]}
        else:
            answer = {"known": False, "note": ""}
        return ModelResponse(parts=[ToolCallPart(tool.name, answer)])

    def _photo(self, messages: list[ModelMessage]) -> tuple[VirtualShelf, Box] | tuple[None, None]:
        content = (c for p in messages[0].parts for c in p.content if isinstance(c, BinaryContent))
        seen = _small(cv2.imdecode(_bytes(next(content).data), 1))
        far = [float(np.abs(seen - small).mean()) for small in self.small]
        best = int(np.argmin(far))
        if far[best] > ALIKE:
            return None, None
        return self.known[best]

    async def _talk(self, messages: list[ModelMessage], info: AgentInfo) -> AsyncIterator[str]:
        """Half an answer, and the rest once the test has seen that half (``/e2e/go-on``)."""
        question = messages[-1].parts[-1].content
        number = re.search(r"^b(\d+) Dune Messiah ·", info.instructions or "", re.MULTILINE)
        yield BEFORE
        go_on = self.go_on.setdefault(str(question[-1]), asyncio.Event())
        await asyncio.wait_for(go_on.wait(), 30)
        yield AFTER.format(number.group(1) if number else "?")


def _bytes(data: bytes) -> np.ndarray:
    return np.frombuffer(data, np.uint8)


def _small(image: np.ndarray) -> np.ndarray:
    return cv2.resize(image, (96, 48), interpolation=cv2.INTER_AREA).astype(float)


def on_a_wall(shelf: VirtualShelf) -> bytes:
    """A photo of the whole bookcase as people take them: some wall around it, a bit crooked.

    Its corners are at (12%, 16%), (90%, 10%), (88%, 86%) and (14%, 90%).
    """
    picture = cv2.imdecode(_bytes(shelf.overview()), 1)
    (h, w), (H, W) = picture.shape[:2], (1200, 1900)
    corners = np.float32([[0.12, 0.16], [0.90, 0.10], [0.88, 0.86], [0.14, 0.90]]) * [W, H]
    turn = cv2.getPerspectiveTransform(
        np.float32([[0, 0], [w, 0], [w, h], [0, h]]), np.float32(corners)
    )
    wall = np.full((H, W, 3), 205, np.uint8)
    cv2.warpPerspective(picture, turn, (W, H), dst=wall, borderMode=cv2.BORDER_TRANSPARENT)
    return cv2.imencode(".jpg", wall)[1].tobytes()


def take_photos(folder: Path) -> None:
    """The photos a test can choose on its phone."""
    folder.mkdir()
    for name, data in {
        "left-shelf": HOME.photo(LEFT),
        "left-shelf-later": LATER.photo(LEFT),
        "right-shelf": HOME.photo(RIGHT),
        "slow-shelf": SLOW.photo(LEFT),
        "second-bookcase": on_a_wall(SECOND),
        "in-the-hand": HOME.photo(IN_THE_HAND),
        "in-the-shop": SHOP.photo(IN_THE_SHOP),
    }.items():
        (folder / f"{name}.jpg").write_bytes(data)


async def furnish(services: Services) -> dict[str, Any]:
    """A household of two with one bookcase, photographed whole and then shelf by shelf."""
    corners = [(0, 0), (WIDTH, 0), (WIDTH, HEIGHT), (0, HEIGHT)]
    case = NewUnit(name="Tall bookcase", room="Study", rows=[2], width_mm=WIDTH, height_mm=HEIGHT)

    def move_in() -> tuple[uuid.UUID, uuid.UUID, list[str], list[list[float]]]:
        with services.sessions.begin() as db:
            library, people = create_library(db, "Home", PEOPLE)
            unit, to_face = add_unit(
                db, library.id, case, corners=corners, photo_size=(WIDTH, HEIGHT)
            )
            links = [f"/join#{sign_in_link(db, library.id, person.id)}" for person in people]
            return library.id, unit.id, links, to_face.tolist()

    async def scan(*photos: bytes, **known: Any) -> None:
        scan_id = await asyncio.to_thread(services.scans.start, library_id, None)
        captures = [
            await asyncio.to_thread(services.scans.add_photo, scan_id, photo, **known)
            for photo in photos
        ]
        await read_scan(services, scan_id, captures)

    library_id, unit_id, links, to_face = await asyncio.to_thread(move_in)
    await scan(WHOLE, unit_id=unit_id, kind=CaptureKind.OVERVIEW, to_face=to_face)
    await scan(HOME.photo(LEFT), HOME.photo(RIGHT))
    await services.enricher.run(library_id)
    return {"links": dict(zip(PEOPLE, links, strict=True))}


class Question(BaseModel):
    question: str


def build(database_url: str, storage: Path, app_dir: str) -> FastAPI:
    model = Drawings()
    settings = Settings(
        database_url=database_url, storage_dir=str(storage), app_dir=app_dir, sharpen=False
    )
    app = create_app(settings, router=model, transport=fake_web.FakeWeb().transport())

    @app.post("/e2e/house")
    async def house() -> dict[str, Any]:
        return await furnish(app.state.services)

    @app.post("/e2e/go-on")
    async def go_on(asked: Question) -> dict[str, bool]:
        model.go_on.setdefault(asked.question, asyncio.Event()).set()
        return {"ok": True}

    return app


@contextmanager
def temporary_database() -> Iterator[str]:
    """The same as for the other tests, see conftest.py."""
    admin = create_engine(ADMIN_URL, isolation_level="AUTOCOMMIT")
    name = f"shelf_e2e_{uuid.uuid4().hex[:8]}"
    with admin.connect() as conn:
        conn.execute(text(f'CREATE DATABASE "{name}"'))
    try:
        url = make_url(ADMIN_URL).set(database=name).render_as_string(hide_password=False)
        subprocess.run(
            [sys.executable, "-m", "alembic", "upgrade", "head"],
            cwd=BACKEND,
            env={**os.environ, "SHELF_DATABASE_URL": url},
            check=True,
            capture_output=True,
        )
        yield url
    finally:
        drop_database(admin, name)


async def serve(app: FastAPI, about: dict[str, str]) -> None:
    """Until the input closes: whoever started this has gone."""
    listening = socket.create_server(("127.0.0.1", 0))
    server = uvicorn.Server(uvicorn.Config(app, log_level="warning"))
    running = asyncio.create_task(server.serve(sockets=[listening]))
    while not server.started and not running.done():
        await asyncio.sleep(0.05)
    asyncio.get_running_loop().add_reader(sys.stdin, setattr, server, "should_exit", True)
    # All households share the books, authors and series. The first one brings them; two that came
    # at the same time would each bring their own.
    await furnish(app.state.services)
    port = listening.getsockname()[1]
    print(json.dumps({"url": f"http://127.0.0.1:{port}", **about}), flush=True)
    await running


def main() -> None:
    signal.signal(signal.SIGTERM, lambda *_: sys.exit())  # so that everything below is undone
    logging.disable(logging.INFO)
    os.environ["PYDANTIC_AI_NO_BANNER"] = "1"
    with TemporaryDirectory(prefix="shelf-e2e-") as folder, temporary_database() as url:
        photos = Path(folder) / "photos"
        take_photos(photos)
        app = build(url, Path(folder) / "storage", sys.argv[1])
        asyncio.run(serve(app, {"photos": str(photos)}))


if __name__ == "__main__":
    main()
