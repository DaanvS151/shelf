"""The voice server: text in, sound out, the way OpenAI's does it. Nobody outside is asked.

It makes one sentence at a time, because two at once would both be late. The others wait in line,
and leave it when whoever asked has gone.
"""

from __future__ import annotations

import asyncio
import io
import logging
import time
from collections.abc import AsyncIterator, Iterator
from contextlib import asynccontextmanager
from pathlib import Path
from typing import Any, Literal, Protocol

import numpy as np
import soundfile
from fastapi import FastAPI, HTTPException
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field
from starlette.concurrency import iterate_in_threadpool, run_in_threadpool

from shelf.voices.pocket import RATE, State, clip

logger = logging.getLogger("uvicorn.error")  # where the server itself writes

CLIPS = Path(__file__).parent / "clips"
SOUNDS = {".wav", ".flac", ".ogg", ".mp3"}
MODEL = "pocket-tts"
TYPES = {"mp3": "audio/mpeg", "wav": "audio/wav"}
MP3: Any = {"format": "MP3", "bitrate_mode": "CONSTANT", "compression_level": 0.5}  # 80 kbit/s
MP3_FRAME = 240  # bytes at that rate, for 24 ms


class Speech(BaseModel):
    model: str = MODEL
    input: str = Field(min_length=1, max_length=4096)
    voice: str
    speed: float = Field(1.0, ge=0.5, le=2.0)
    response_format: Literal["mp3", "wav"] = "mp3"


class Speaker(Protocol):
    def listen(self, sound: np.ndarray) -> State: ...
    def speak(self, text: str, voice: State) -> Iterator[np.ndarray]: ...


class Voices:
    """Who can speak. A clip in the first folder goes before one with that name in the next."""

    def __init__(self, speaker: Speaker, folders: list[Path]) -> None:
        self._speaker, self._folders = speaker, folders
        self._kept: dict[Path, tuple[tuple[int, int], State | None]] = {}

    def clips(self) -> dict[str, list[Path]]:
        """Looked up every time, so a new clip is heard at once."""
        found: dict[str, list[Path]] = {}
        for folder in self._folders:
            for file in sorted(folder.iterdir()) if folder.is_dir() else []:
                if file.suffix.lower() in SOUNDS:
                    found.setdefault(file.stem.lower(), []).append(file)
        return found

    def of(self, name: str) -> State:
        for file in self.clips()[name]:
            if (voice := self._from(file)) is not None:
                return voice
        raise ValueError(f"no clip of {name} can be used")

    def _from(self, file: Path) -> State | None:
        """Worked out once, and again when the clip is another one. Nothing when it's no good."""
        now = file.stat()
        mark = (now.st_mtime_ns, now.st_size)
        known, voice = self._kept.get(file, (None, None))
        if known != mark:
            try:
                voice = self._speaker.listen(clip(file))
            except (ValueError, soundfile.LibsndfileError) as trouble:
                logger.warning("The clip %s can't be used: %s", file, trouble)
                voice = None
            self._kept[file] = (mark, voice)
        return voice


def create_app(speaker: Speaker, folders: list[Path]) -> FastAPI:
    voices = Voices(speaker, folders)
    turn = asyncio.Lock()  # first come, first served

    async def warm_up() -> None:
        started = time.monotonic()
        for name in voices.clips():
            async with turn:  # who asks for a sentence meanwhile goes in between
                try:
                    await run_in_threadpool(voices.of, name)
                except (ValueError, OSError) as trouble:
                    logger.warning("%s has no voice: %s", name, trouble)
        logger.info("All voices are ready, after %.0f seconds", time.monotonic() - started)

    @asynccontextmanager
    async def lifespan(_: FastAPI) -> AsyncIterator[None]:
        warming = asyncio.create_task(warm_up())
        yield
        warming.cancel()

    app = FastAPI(title="Shelf voices", lifespan=lifespan)

    @app.get("/health")
    def health() -> dict[str, Any]:
        return {"status": "ok", "voices": sorted(voices.clips())}

    @app.get("/v1/models")
    def models() -> dict[str, Any]:
        one = {"id": MODEL, "object": "model", "created": 0, "owned_by": "kyutai"}
        return {"object": "list", "data": [one]}

    @app.post("/v1/audio/speech")
    async def speech(asked: Speech) -> StreamingResponse:
        name = asked.voice.lower()
        if name not in (known := voices.clips()):
            raise HTTPException(400, f"No voice {asked.voice}. There are: {', '.join(known)}")

        def pieces() -> Iterator[np.ndarray]:
            yield from speaker.speak(asked.input, voices.of(name))

        async def sound() -> AsyncIterator[bytes]:
            came = time.monotonic()
            async with turn:
                begun = time.monotonic()
                async for piece in iterate_in_threadpool(written(asked, pieces())):
                    yield piece
            logger.info(
                "%s: %d letters in %.1f s, after waiting %.1f s",
                name,
                len(asked.input),
                time.monotonic() - begun,
                begun - came,
            )

        return StreamingResponse(sound(), media_type=TYPES[asked.response_format])

    return app


def written(asked: Speech, pieces: Iterator[np.ndarray]) -> Iterator[bytes]:
    """The sound as a file. An mp3 goes out while it is made; a wav begins with its length."""
    if asked.speed != 1:
        pieces = iter([paced(np.concatenate([*pieces, np.zeros(0, np.float32)]), asked.speed)])
    file = io.BytesIO()
    if asked.response_format == "wav":
        with soundfile.SoundFile(file, "w", RATE, 1, format="WAV") as out:
            for piece in pieces:
                out.write(piece)
        yield file.getvalue()
        return
    sent = MP3_FRAME  # the first is a page for the length, which isn't known yet
    with soundfile.SoundFile(file, "w", RATE, 1, **MP3) as out:
        for piece in pieces:
            out.write(piece)
            if fresh := file.getvalue()[sent:]:
                yield fresh
                sent += len(fresh)
    yield file.getvalue()[sent:]


def paced(sound: np.ndarray, speed: float) -> np.ndarray:
    """Faster or slower at the same pitch: short overlapping pieces, each taken from where it
    continues the one before best (WSOLA)."""
    size, half, reach = 960, 480, 240  # samples: 40, 20 and 10 ms
    window = np.hanning(size + 1)[:size].astype(np.float32)
    padded = np.pad(sound, (reach + half, reach + 2 * size))
    steps = int(len(sound) / speed / half) + 2
    out = np.zeros((steps + 1) * half, np.float32)
    at = reach
    for step in range(steps):
        out[step * half : step * half + size] += window * padded[at : at + size]
        follows = padded[at + half : at + half + size]
        near = min(round((step + 1) * half * speed), len(sound) + half)
        around = padded[near : near + 2 * reach + size]
        at = near + int(np.correlate(around, follows, "valid").argmax())
    return out[half : half + round(len(sound) / speed)]
