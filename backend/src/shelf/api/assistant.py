"""The lens ("do I have this?"), the librarian, and an optional voice server."""

from __future__ import annotations

import asyncio
import json
import logging
import time
import uuid
from collections import OrderedDict
from collections.abc import AsyncIterator
from typing import Annotated, Any

from fastapi import APIRouter, File, Form, HTTPException, UploadFile
from fastapi.responses import Response, StreamingResponse
from pydantic import BaseModel, Field
from pydantic_ai import AgentRunResultEvent, BinaryContent, ModelMessage
from pydantic_ai.messages import (
    FunctionToolCallEvent,
    FunctionToolResultEvent,
    PartDeltaEvent,
    PartStartEvent,
    TextPart,
    TextPartDelta,
)
from pydantic_ai.usage import UsageLimits

from shelf.ai.librarian import LibrarianDeps, librarian
from shelf.ai.models import Role
from shelf.ai.personas import persona as persona_named
from shelf.api.deps import RoomDep, ServicesDep, VisitorDep
from shelf.api.scans import photo_bytes
from shelf.db.models import AppUser
from shelf.imaging import encode_jpeg, load_image

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/api", tags=["assistant"])

PHOTO_MAX_SIDE = 1280
MAX_STEPS = 10
_DOING = {
    "search_library": "Looking on your shelves",
    "book_details": "Reading about it",
    "series_status": "Checking the series",
    "lent_out": "Checking what is lent out",
    "library_overview": "Counting books",
    "look_up_book": "Looking in the catalogue",
    "show_books": "Lighting them up",
}


# ------------------------------------------------------------------------------- lens


@router.post("/lens")
async def lens(
    services: ServicesDep,
    room: RoomDep,
    visitor: VisitorDep,
    photo: Annotated[UploadFile | None, File()] = None,
    isbn: Annotated[str | None, Form()] = None,
) -> dict[str, Any]:
    """Which books are in this photo (or behind this barcode), and do we have them?"""
    edition = await asyncio.to_thread(room.current, visitor.library_id, visitor.user_id)
    started = time.monotonic()
    if isbn:
        books = await services.lens.check_isbn(isbn, edition.view)
    elif photo is not None:
        books = await services.lens.look(await photo_bytes(photo), edition.view)
    else:
        raise HTTPException(422, "Send a photo or an ISBN")
    return {"books": books, "seconds": round(time.monotonic() - started, 1)}


# -------------------------------------------------------------------------- librarian


class Conversations:
    """Recent conversations, so "and who wrote it?" makes sense. Forgotten on restart."""

    def __init__(self, keep: int = 200, lifetime: float = 3 * 3600) -> None:
        self._kept: OrderedDict[tuple[uuid.UUID, str], tuple[float, list[ModelMessage]]] = (
            OrderedDict()
        )
        self._keep, self._lifetime = keep, lifetime

    def get(self, user: uuid.UUID, key: str) -> list[ModelMessage]:
        when, messages = self._kept.get((user, key), (0.0, []))
        return messages if time.monotonic() - when < self._lifetime else []

    def put(self, user: uuid.UUID, key: str, messages: list[ModelMessage]) -> None:
        self._kept[(user, key)] = (time.monotonic(), messages)
        self._kept.move_to_end((user, key))
        while len(self._kept) > self._keep:
            self._kept.popitem(last=False)


conversations = Conversations()


@router.post("/ask")
async def ask(
    services: ServicesDep,
    room: RoomDep,
    visitor: VisitorDep,
    text: Annotated[str, Form(max_length=4000)] = "",
    conversation: Annotated[str, Form(max_length=80)] = "",
    voice: Annotated[bool, Form()] = False,
    persona: Annotated[str, Form(max_length=20)] = "",
    photo: Annotated[UploadFile | None, File()] = None,
) -> StreamingResponse:
    """Talk to the librarian. Answers as lines of JSON: text as it comes, then the books."""
    if not text.strip() and photo is None:
        raise HTTPException(422, "Say something or show a book")
    picture = None
    if photo is not None:
        image = await asyncio.to_thread(
            load_image, await photo_bytes(photo), max_side=PHOTO_MAX_SIDE
        )
        picture = BinaryContent(data=encode_jpeg(image, 85), media_type="image/jpeg")
    edition = await asyncio.to_thread(room.current, visitor.library_id, visitor.user_id)
    model = await services.router.model_for(Role.LIBRARIAN)
    with services.sessions() as db:
        name = db.get_one(AppUser, visitor.user_id).display_name
    deps = LibrarianDeps(
        view=edition.view,
        lookup=services.resolver.resolve,
        voice=voice,
        reader_name=name,
        persona=persona_named(persona),
    )
    prompt: list[Any] = [text.strip() or "What book is this? Tell me about it."]
    if picture is not None:
        prompt.append(picture)
    history = conversations.get(visitor.user_id, conversation) if conversation else []

    async def lines() -> AsyncIterator[str]:
        shown: list[str] = []

        def line(**event: Any) -> str:
            return json.dumps(event, ensure_ascii=False) + "\n"

        try:
            async with librarian.run_stream_events(
                prompt,
                model=model,
                deps=deps,
                message_history=history,
                usage_limits=UsageLimits(request_limit=MAX_STEPS),
            ) as events:
                async for event in events:
                    if isinstance(event, PartStartEvent) and isinstance(event.part, TextPart):
                        if event.part.content:
                            yield line(text=event.part.content)
                    elif isinstance(event, PartDeltaEvent) and isinstance(
                        event.delta, TextPartDelta
                    ):
                        yield line(text=event.delta.content_delta)
                    elif isinstance(event, FunctionToolCallEvent):
                        yield line(doing=_DOING.get(event.part.tool_name, "Thinking"))
                    elif isinstance(event, FunctionToolResultEvent) and deps.shown != shown:
                        shown = deps.shown
                        yield line(show=shown)
                    elif isinstance(event, AgentRunResultEvent) and conversation:
                        messages = _without_pictures(event.result.all_messages())
                        conversations.put(visitor.user_id, conversation, messages)
            yield line(books=deps.mentioned, done=True)
        except Exception:
            logger.exception("the librarian failed")
            yield line(error="The librarian can't answer right now. Try again in a moment.")

    return StreamingResponse(
        lines(),
        media_type="application/x-ndjson",
        headers={"Cache-Control": "no-store", "X-Accel-Buffering": "no"},
    )


def _without_pictures(messages: list[ModelMessage]) -> list[ModelMessage]:
    """Old photos aren't sent again; the model already said what was in them."""
    for message in messages:
        for part in message.parts:
            content = getattr(part, "content", None)
            if isinstance(content, list):
                part.content = [
                    "(a photo they showed earlier)" if isinstance(c, BinaryContent) else c
                    for c in content
                ]
    return messages


# ------------------------------------------------------------------------------ voice


class Speak(BaseModel):
    text: str = Field(min_length=1, max_length=2000)


@router.post("/voice/hear")
async def hear(
    services: ServicesDep, visitor: VisitorDep, audio: Annotated[UploadFile, File()]
) -> dict[str, str]:
    """Speech to text on our own voice server, for browsers without speech recognition."""
    settings = services.settings
    if not settings.voice_url:
        raise HTTPException(404, "No voice server is set up")
    response = await services.http.post(
        f"{settings.voice_url.rstrip('/')}/audio/transcriptions",
        data={"model": settings.hearing_model},
        files={"file": (audio.filename or "speech.webm", await audio.read(), audio.content_type)},
        timeout=60,
    )
    if response.is_error:
        raise HTTPException(502, "The voice server didn't answer")
    return {"text": response.json().get("text", "").strip()}


@router.post("/voice/speak")
async def speak(body: Speak, services: ServicesDep, visitor: VisitorDep) -> Response:
    """Text to speech on our own voice server."""
    settings = services.settings
    if not settings.voice_url:
        raise HTTPException(404, "No voice server is set up")
    response = await services.http.post(
        f"{settings.voice_url.rstrip('/')}/audio/speech",
        json={
            "model": settings.speaking_model,
            "voice": settings.speaking_voice,
            "input": body.text,
            "response_format": "mp3",
        },
        timeout=60,
    )
    if response.is_error:
        raise HTTPException(502, "The voice server didn't answer")
    return Response(response.content, media_type="audio/mpeg")
