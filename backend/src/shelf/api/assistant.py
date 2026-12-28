"""The lens ("do I have this?"), the librarian, and an optional voice server."""

from __future__ import annotations

import asyncio
import json
import logging
import re
import time
import uuid
from collections import OrderedDict
from collections.abc import AsyncIterable, AsyncIterator, Iterator
from dataclasses import dataclass, field
from typing import Annotated, Any

import httpx
from fastapi import APIRouter, File, Form, HTTPException, UploadFile
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field, TypeAdapter, ValidationError
from pydantic_ai import AgentRunResultEvent, BinaryContent, ModelMessage
from pydantic_ai.exceptions import UsageLimitExceeded
from pydantic_ai.messages import (
    FunctionToolCallEvent,
    FunctionToolResultEvent,
    ModelRequest,
    ModelResponse,
    PartDeltaEvent,
    PartStartEvent,
    TextPart,
    TextPartDelta,
    ToolReturnPart,
    UserPromptPart,
)
from pydantic_ai.usage import UsageLimits

from shelf.ai import club, taste
from shelf.ai.librarian import REMINDER, Citations, LibrarianDeps, librarian, pointers
from shelf.ai.models import MODEL_TROUBLE, Pace, Role
from shelf.ai.personas import PERSONAS, Persona, company
from shelf.api.deps import DbDep, RoomDep, ServicesDep, VisitorDep
from shelf.api.scans import photo_bytes
from shelf.db.models import AppUser
from shelf.imaging import encode_jpeg, load_image
from shelf.services import looks
from shelf.services.library_view import LibraryView

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/api", tags=["assistant"])

PHOTO_MAX_SIDE = 1280
CANT_OPEN = "This picture can't be opened. Try another photo"
NO_READER = "The reader isn't answering. Try again in a moment"
UNKNOWN_NUMBER = (
    "Which book has ISBN {} is not known, and the reader isn't answering. Type the title, or try "
    "again in a moment"
)
MAX_STEPS = 8
HOLD = 200  # characters; about what a model says before it looks something up
_DOING = {
    "search_library": "Looking on your shelves",
    "book_details": "Reading about it",
    "series_status": "Checking the series",
    "look_up_book": "Looking in the catalogue",
    "search_web": "Looking on the web",
    "read_web_page": "Reading about it on the web",
}


# ------------------------------------------------------------------------------- lens


@router.post("/lens")
async def lens(
    services: ServicesDep,
    room: RoomDep,
    visitor: VisitorDep,
    photo: Annotated[UploadFile | None, File()] = None,
    isbn: Annotated[str | None, Form()] = None,
    number: Annotated[str | None, Form()] = None,
    wanted: Annotated[str | None, Form()] = None,
) -> dict[str, Any]:
    """Which books are in this photo (or behind this barcode), and do we have them?

    With both, the photo is only read when no catalogue knows the barcode, and then tells which
    book the barcode is on. ``number`` is a barcode nobody knew, of the book whose front is in this
    photo: whoever scans it next time gets this answer. ``wanted`` is the book of ours that somebody
    is looking for on this shelf.
    """
    if not isbn and photo is None:
        raise HTTPException(422, "Send a photo or an ISBN")
    edition = await asyncio.to_thread(room.current, visitor.library_id, visitor.user_id)
    started = time.monotonic()
    data = await photo_bytes(photo) if photo is not None else None
    try:
        if isbn:
            before = await asyncio.to_thread(
                looks.by_number, services.sessions, visitor.library_id, isbn
            )
            books = await services.lens.check_isbn(isbn, edition.view, data, before)
        else:
            books = await services.lens.look(data or b"", edition.view, wanted)
    except ValueError as exc:
        raise HTTPException(422, CANT_OPEN) from exc
    except MODEL_TROUBLE as exc:
        logger.warning("the lens could not read a photo: %r", exc)
        raise HTTPException(409, UNKNOWN_NUMBER.format(isbn) if isbn else NO_READER) from exc
    if books and not wanted:  # looking for a book of ours on a shelf is no question about a book
        code = isbn or (number if len(books) == 1 else None)
        try:
            await asyncio.to_thread(
                looks.keep, services.sessions, services.storage, visitor, books, code, data
            )
        except Exception:  # the answer counts, also when it can't be written down
            logger.exception("what the lens saw could not be kept")
    return {"books": books, "seconds": round(time.monotonic() - started, 1)}


@router.get("/looks")
def looked_up(db: DbDep, visitor: VisitorDep) -> list[dict[str, Any]]:
    """What this person looked up, the latest first."""
    return looks.told(db, visitor)


class _Book(BaseModel, extra="allow"):
    """As the app shows it, and as it gets it back."""

    title: str = Field(min_length=1, max_length=500)
    authors: list[str] = Field([], max_length=50)


class TypedLook(BaseModel):
    book: _Book
    isbn: str | None = Field(None, max_length=20)


@router.post("/looks")
def keep_typed(asked: TypedLook, services: ServicesDep, visitor: VisitorDep) -> dict[str, Any]:
    """A book they typed. What the lens saw is kept by itself."""
    book = asked.book.model_dump(mode="json")
    looks.keep(services.sessions, services.storage, visitor, [book], asked.isbn, None)
    return {}


@router.delete("/looks")
def forget_all(db: DbDep, services: ServicesDep, visitor: VisitorDep) -> dict[str, Any]:
    looks.forget(db, services.storage, visitor)
    return {}


@router.delete("/looks/{look_id}")
def forget_one(
    look_id: uuid.UUID, db: DbDep, services: ServicesDep, visitor: VisitorDep
) -> dict[str, Any]:
    looks.forget(db, services.storage, visitor, look_id)
    return {}


# -------------------------------------------------------------------------- librarian


@dataclass
class Conversation:
    """What was said, and the numbers the books had while it was said."""

    messages: list[ModelMessage] = field(default_factory=list)
    numbers: dict[str, int] = field(default_factory=dict)
    memories: dict[str, int] = field(default_factory=dict)
    screen: str = ""  # what was in front of them at the last question; told once
    who: Persona | None = None  # who said it; nobody when it was more than one
    last: float = field(default_factory=time.monotonic)


class Conversations:
    """Recent conversations, so "and who wrote it?" makes sense. Forgotten on restart."""

    def __init__(self, keep: int = 200, lifetime: float = 3 * 3600) -> None:
        self._kept: OrderedDict[tuple[uuid.UUID, str], Conversation] = OrderedDict()
        self._keep, self._lifetime = keep, lifetime

    def get(self, user: uuid.UUID, key: str) -> Conversation:
        """The conversation with this key; a new one when there is none or it went cold."""
        found = self._kept.get((user, key)) if key else None
        if found is None or time.monotonic() - found.last > self._lifetime:
            found = Conversation()
            if key:
                self._kept[(user, key)] = found
        found.last = time.monotonic()
        if key:
            self._kept.move_to_end((user, key))
        while len(self._kept) > self._keep:
            self._kept.popitem(last=False)
        return found


conversations = Conversations()


@router.post("/ask")
async def ask(
    services: ServicesDep,
    room: RoomDep,
    visitor: VisitorDep,
    text: Annotated[str, Form(max_length=4000)] = "",
    conversation: Annotated[str, Form(max_length=80)] = "",
    voice: Annotated[bool, Form()] = False,
    persona: Annotated[str, Form(max_length=120)] = "",
    clock: Annotated[str, Form(pattern=r"^(\d{1,2}:\d{2})?$")] = "",
    screen: Annotated[str, Form(max_length=20_000)] = "",
    others: Annotated[str, Form(max_length=120)] = "",
    thought: Annotated[str, Form(max_length=600)] = "",
    since: Annotated[str, Form(max_length=4000)] = "",
    before: Annotated[str, Form(max_length=60_000)] = "",
    photo: Annotated[list[UploadFile] | None, File()] = None,
) -> StreamingResponse:
    """Talk to the librarian. ``screen`` tells what they have in front of them (see the app's
    ``lib/subject.ts``), so "this" is about that. In the book club ``others`` sit with the one who
    answers, ``thought`` is what that one made of the book, and ``since`` what happened between
    them before (see ``shelf.ai.club``). ``before`` is what was said earlier, as
    the phone kept it, for a server that has forgotten it. Answers as lines of JSON:

    ``{"text"}`` as it is written, ``{"book"}`` right after a book is named (``{"wish"}`` when it
    isn't in the house, with ``put`` or ``off`` when the librarian changes the wish list;
    ``{"thing"}`` for an ornament or a spine nobody has confirmed; ``{"loan"}`` for a book of theirs
    that they lent ``to`` somebody, or without that one that is back; ``{"mark"}`` for what they say
    they did with one), ``{"remember"}`` and ``{"forget"}`` for what they told about themselves
    (the app saves that once the answer is complete), ``{"doing"}`` while something is looked up,
    ``{"found"}`` with what the web said and on which pages,
    and ``{"books", "done"}`` or ``{"error"}`` at the end.
    """
    if not text.strip() and not photo:
        raise HTTPException(422, "Say something or show a book")
    pictures = []
    for one in photo or []:  # more than one when a question came before the last had its answer
        try:
            image = await asyncio.to_thread(
                load_image, await photo_bytes(one), max_side=PHOTO_MAX_SIDE
            )
        except ValueError as exc:
            raise HTTPException(422, CANT_OPEN) from exc
        pictures.append(BinaryContent(data=encode_jpeg(image, 85), media_type="image/jpeg"))
    edition = await asyncio.to_thread(room.current, visitor.library_id, visitor.user_id)
    with services.sessions() as db:
        name = db.get_one(AppUser, visitor.user_id).display_name
    talk = conversations.get(visitor.user_id, conversation)
    who = company(persona)[0]
    if before and not talk.messages:
        _remember(talk, before, who)
    deps = LibrarianDeps(
        view=edition.view,
        lookup=services.resolver.resolve,
        web=services.web,
        voice=voice,
        reader_name=name,
        clock=clock,
        who=who,
        club=tuple(p for p in company(others) if p is not who) if others else (),
        thought=thought,
        since=since,
        turn=len(talk.messages) + sum(text.encode()),
        asked=text,
        numbers=talk.numbers,
        memories=talk.memories,
    )
    seen = _with_numbers(screen.strip(), edition.view, talk.numbers)
    joined = bool(talk.messages) and talk.who != who
    prompt: list[Any] = [
        *([_what_was_said(talk, who)] if joined else []),
        *([f"({seen.partition(chr(10))[0] if seen == talk.screen else seen})"] if seen else []),
        *pointers(edition.view, talk.numbers, text),
        REMINDER,
        *([club.SHORT] if deps.club else []),
        text.strip() or "What book is this? Tell me about it.",
        *pictures,
    ]
    talk.screen = seen

    earlier = [] if joined else talk.messages
    said = TextPart("")
    # Somebody may stop the answer halfway. What was said by then counts for the next question.
    so_far = _to_keep(
        [*earlier, ModelRequest(parts=[UserPromptPart(prompt)]), ModelResponse(parts=[said])]
    )

    async def lines() -> AsyncIterator[str]:
        books: list[str] = []
        for pace in (Pace.INSTANT if voice else Pace.BRISK, Pace.BRISK):
            try:
                async with librarian.run_stream_events(
                    prompt,
                    model=await services.router.model_for(Role.LIBRARIAN, pace),
                    deps=deps,
                    message_history=earlier,
                    usage_limits=UsageLimits(request_limit=MAX_STEPS),
                ) as events:
                    async for event in _telling(events, talk, books, deps.found):
                        if "text" in event:
                            said.content += event["text"]
                            talk.messages, talk.who = so_far, who
                        yield _line(event)
                talk.who = who
                yield _line({"books": books, "done": True})
                return
            except UsageLimitExceeded:
                trouble = "That took too much looking up. Try asking it another way."
                break
            except Exception as exc:
                trouble = "The librarian can't answer right now. Try again in a moment."
                logger.warning("the librarian failed: %r", exc)
                if said.content:  # half an answer is out; saying it twice is worse
                    break
        yield _line({"error": trouble})

    return StreamingResponse(
        lines(),
        media_type="application/x-ndjson",
        headers={"Cache-Control": "no-store", "X-Accel-Buffering": "no"},
    )


@router.post("/club")
async def in_the_club(
    asked: club.Asked, services: ServicesDep, room: RoomDep, visitor: VisitorDep
) -> dict[str, Any]:
    """One of the book club makes up their mind about a book, answers another, or votes; or what
    a talk has changed between them. The app leads the talk (``lib/club.ts``)."""
    house: list[str] = []
    them = ""
    if asked.house or asked.what in ("reply", "vote", "plan", "stop"):
        edition = await asyncio.to_thread(room.current, visitor.library_id, visitor.user_id)
        house = edition.view.some_titles(club.SAMPLE, len(asked.talk)) if asked.house else []
        them = edition.view.about_them()
    try:
        model = await services.router.model_for(Role.LIBRARIAN, Pace.BRISK)
        return await club.ask_one(club.words(asked, house, them), model)
    except MODEL_TROUBLE as exc:
        logger.warning("nobody in the club answered: %r", exc)
        raise HTTPException(409, "They can't answer right now. Try again in a moment") from exc


@router.post("/taste")
async def their_taste(
    asked: taste.Asked, services: ServicesDep, room: RoomDep, visitor: VisitorDep
) -> dict[str, Any]:
    """After a round through the books: what one librarian makes of the marks, and what they would
    like to remember. Nothing is remembered before the app says so."""
    edition = await asyncio.to_thread(room.current, visitor.library_id, visitor.user_id)
    try:
        model = await services.router.model_for(Role.LIBRARIAN, Pace.BRISK)
        return await club.ask_one(taste.words(asked.who, edition.view), model)
    except MODEL_TROUBLE as exc:
        logger.warning("nobody said what they make of the marks: %r", exc)
        raise HTTPException(409, "They can't answer right now. Try again in a moment") from exc


@router.get("/popups")
async def popups(services: ServicesDep, visitor: VisitorDep) -> list[uuid.UUID]:
    """The books that have a pop-up book already."""
    return await asyncio.to_thread(services.popups.made, visitor.library_id)


@router.get("/works/{work_id}/popup")
async def popup(
    work_id: uuid.UUID, services: ServicesDep, room: RoomDep, visitor: VisitorDep
) -> dict[str, Any]:
    """The scenes of a book as a pop-up book, thought up now when nobody has opened it before.
    Without any, nobody knows this book or there is no model for it."""
    edition = await asyncio.to_thread(room.current, visitor.library_id, visitor.user_id)
    if str(work_id) not in edition.view.works:
        raise HTTPException(404, "This book isn't here any more")
    try:
        return await services.popups.of(work_id, Pace.BRISK)
    except MODEL_TROUBLE as exc:
        logger.warning("nobody made a pop-up book: %r", exc)
        raise HTTPException(409, "This one can't be made right now. Try again in a moment") from exc


class _Turn(BaseModel):
    who: str
    to: str | None = None
    text: str


class _Earlier(BaseModel):
    front: str = ""
    heard: str
    said: list[_Turn]


def _remember(talk: Conversation, before: str, who: Persona) -> None:
    """A talk as the phone kept it: this server has started again since, it began with a slip of
    paper in a book, or it was the book club that talked."""
    try:
        exchanges = TypeAdapter(list[_Earlier]).validate_json(before)
    except ValidationError:
        return  # then it is a new one
    if {turn.who for part in exchanges for turn in part.said} == {who.key}:
        talk.who = who
    for part in exchanges:
        lines = []
        for turn in part.said:
            name = company(turn.who)[0].called
            to = f" to {company(turn.to)[0].called}" if turn.to else ""
            lines.append(turn.text if talk.who else f"{name}{to}: {turn.text}")
        front = f"({part.front})\n\n" if part.front else ""
        talk.messages += [
            ModelRequest(parts=[UserPromptPart(front + part.heard)]),
            ModelResponse(parts=[TextPart("\n\n".join(lines))]),
        ]


def _what_was_said(talk: Conversation, who: Persona) -> str:
    """For somebody who joins halfway. They never said it, so it is told to them instead of being
    put in their mouth: they keep their own voice, and know who "her" is."""
    lines: list[str] = []
    for message in talk.messages:
        for part in message.parts:
            if isinstance(part, UserPromptPart):
                content = [part.content] if isinstance(part.content, str) else part.content
                lines.append("They: " + "\n\n".join(c for c in content if isinstance(c, str)))
            elif isinstance(part, TextPart) and part.content:
                lines.append(f"{talk.who.called}: {part.content}" if talk.who else part.content)
    said = "\n\n".join(lines)
    return (
        "(Before this, others were talking with them. What was said, for you to know and not to "
        f"repeat:\n\n{said}\n\nFrom here on only {who.called} answers.)"
    )


def _with_numbers(screen: str, view: LibraryView, numbers: dict[str, int]) -> str:
    """ "Dune [book:<id>]" as the librarian knows it: "Dune [b12]". An ornament is "[item:<id>]",
    and a spine nobody has confirmed "[spine:<id>]"."""

    def number(mark: re.Match[str]) -> str:
        kind, known = mark.groups()
        if kind != "book":
            if not any(i["id"] == known for i in view.snapshot["items"]):
                return ""
            letter = "o" if kind == "item" else "s"
            return f" [{letter}{numbers.setdefault(f'item:{known}', len(numbers) + 1)}]"
        owned = view.copies.get(known) or view.inside.get(known)
        return f" [b{numbers.setdefault(known, len(numbers) + 1)}]" if owned else ""

    return re.sub(r" \[(book|item|spine):([^\]]+)\]", number, screen)


def _line(event: dict[str, Any]) -> str:
    return json.dumps(event, ensure_ascii=False) + "\n"


async def _telling(
    events: AsyncIterable[Any],
    talk: Conversation,
    books: list[str],
    found: list[dict[str, Any]] | None = None,
) -> AsyncIterator[dict[str, Any]]:
    """The events of a run as what a listener should get: the answer, without the working.

    Models tend to say what they are about to look up. Text is held back until it is long
    enough to be the answer, and dropped when a tool call follows instead.
    """
    citations = Citations(talk.numbers, talk.memories)
    held: str | None = ""

    def told(parts: Iterator[tuple[str, Any]]) -> Iterator[dict[str, Any]]:
        for kind, value in parts:
            book = value["book"] if kind in ("loan", "mark") else value if kind == "book" else None
            if book and book not in books:
                books.append(book)
            yield {kind: value}

    async for event in events:
        fresh = ""
        if isinstance(event, PartStartEvent) and isinstance(event.part, TextPart):
            fresh = event.part.content
        elif isinstance(event, PartDeltaEvent) and isinstance(event.delta, TextPartDelta):
            fresh = event.delta.content_delta
        elif isinstance(event, FunctionToolCallEvent):
            if held is None:  # it had said something worth keeping
                yield {"text": "\n\n"}
            held = ""
            yield {"doing": _DOING.get(event.part.tool_name, "Thinking")}
        elif isinstance(event, FunctionToolResultEvent):
            while found:
                yield {"found": found.pop(0)}
        elif isinstance(event, AgentRunResultEvent):
            for out in told(citations.feed(held or "")):
                yield out
            for out in told(citations.finish()):
                yield out
            talk.messages = _to_keep(event.result.all_messages())
        if not fresh:
            continue
        if held is not None:
            held += fresh
            if len(held) < HOLD:
                continue
            fresh, held = held, None
        for out in told(citations.feed(fresh)):
            yield out


def _to_keep(messages: list[ModelMessage]) -> list[ModelMessage]:
    """What counts for the next question. Old photos and whole pages of the web aren't sent again,
    the model already said what was in them; and what is between us only belongs with the last
    question."""
    for message in messages:
        for part in message.parts:
            if isinstance(part, ToolReturnPart) and part.tool_name == "read_web_page":
                part.content = "(a page that was read earlier)"
            content = getattr(part, "content", None)
            if isinstance(content, list):
                part.content = [
                    "(a photo they showed earlier)" if isinstance(c, BinaryContent) else c
                    for c in content
                    if not (isinstance(c, str) and c in (REMINDER, club.SHORT))
                ]
    return messages


# ------------------------------------------------------------------------------ voice


class Speak(BaseModel):
    text: str = Field(min_length=1, max_length=2000)
    persona: str = Field("", max_length=20)


async def _voice_server(
    services: ServicesDep, path: str, stream: bool = False, **asked: Any
) -> httpx.Response:
    """Ask our own voice server, which may be off."""
    settings = services.settings
    if not settings.voice_url:
        raise HTTPException(404, "No voice server is set up")
    url = f"{settings.voice_url.rstrip('/')}/audio/{path}"
    key = settings.voice_key.get_secret_value() if settings.voice_key else None
    headers = {"Authorization": f"Bearer {key}"} if key else {}
    try:
        request = services.http.build_request("POST", url, timeout=60, headers=headers, **asked)
        response = await services.http.send(request, stream=stream)
        if response.is_error:
            await response.aclose()
        response.raise_for_status()
    except httpx.HTTPError as trouble:
        logger.warning("The voice server didn't answer: %r", trouble)
        raise HTTPException(502, "The voice server didn't answer") from None
    return response


@router.post("/voice/hear")
async def hear(
    services: ServicesDep, visitor: VisitorDep, audio: Annotated[UploadFile, File()]
) -> dict[str, str]:
    """Speech to text on our own voice server, for browsers without speech recognition."""
    if not services.settings.hearing_model:
        raise HTTPException(404, "The voice server can't hear")
    response = await _voice_server(
        services,
        "transcriptions",
        data={"model": services.settings.hearing_model},
        files={"file": (audio.filename or "speech.webm", await audio.read(), audio.content_type)},
    )
    return {"text": response.json().get("text", "").strip()}


@router.post("/voice/speak")
async def speak(body: Speak, services: ServicesDep, visitor: VisitorDep) -> StreamingResponse:
    """Text to speech on our own voice server, in the voice of one of the librarians. The sound is
    passed on while it is made. When the phone hangs up the voice server hears that too, and starts
    on what is still wanted."""
    response = await _voice_server(
        services,
        "speech",
        stream=True,
        json={
            "model": services.settings.speaking_model,
            "voice": body.persona if body.persona in PERSONAS else services.settings.speaking_voice,
            "input": body.text,
            "response_format": "mp3",
        },
    )

    async def sound() -> AsyncIterator[bytes]:
        try:
            async for piece in response.aiter_bytes():
                yield piece
        except httpx.HTTPError as trouble:
            logger.warning("The voice server broke off: %r", trouble)
            raise
        finally:
            await response.aclose()

    return StreamingResponse(sound(), media_type="audio/mpeg")
