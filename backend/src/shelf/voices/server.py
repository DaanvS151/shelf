"""The voice server: text in, sound out, the way OpenAI's does it. Nobody outside is asked.

It makes one answer at a time, because two at once would both be late. The others wait in line,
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
from typing import Annotated, Any, Literal, Protocol

import numpy as np
import soundfile
from fastapi import FastAPI, HTTPException, Response
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, BeforeValidator, Field
from starlette.concurrency import iterate_in_threadpool, run_in_threadpool

from shelf.voices.pocket import RATE, Voice, clip, rests

logger = logging.getLogger("uvicorn.error")  # where the server itself writes

CLIPS = Path(__file__).parent / "clips"
SOUNDS = {".wav", ".flac", ".ogg", ".mp3"}
MODEL = "pocket-tts"
TYPES = {"mp3": "audio/mpeg", "wav": "audio/wav"}
MP3: Any = {"format": "MP3", "bitrate_mode": "CONSTANT", "compression_level": 0.5}  # 80 kbit/s
MP3_FRAME = 240  # bytes at that rate, for 24 ms
# What an emoji sounds like, or a row of dots. An answer without a byte means a broken server.
NOTHING = np.zeros(RATE // 10, np.float32)


def _whole(text: Any) -> Any:
    """Without half an emoji, which can't even be repeated in the answer that refuses it."""
    return text.encode(errors="ignore").decode() if isinstance(text, str) else text


class Speech(BaseModel):
    model: str = MODEL
    input: Annotated[str, BeforeValidator(_whole)] = Field(min_length=1, max_length=4096)
    voice: str
    speed: float = Field(1.0, ge=0.5, le=2.0)
    response_format: Literal["mp3", "wav"] = "mp3"


class Speaker(Protocol):
    def listen(self, sound: np.ndarray, rests: float) -> Voice: ...
    def speak(self, text: str, voice: Voice) -> Iterator[np.ndarray]: ...


class Voices:
    """Who can speak. A clip in the first folder goes before one with that name in the next."""

    def __init__(self, speaker: Speaker, folders: list[Path]) -> None:
        self._speaker, self._folders = speaker, folders
        self._kept: dict[Path, tuple[tuple[int, int] | None, Voice | None]] = {}
        self._complaints: dict[Path, str] = {}

    def clips(self) -> dict[str, list[Path]]:
        """Looked up every time, so a new clip is heard at once."""
        found: dict[str, list[Path]] = {}
        for folder in self._folders:
            try:
                files = sorted(folder.iterdir()) if folder.is_dir() else []
            except OSError as trouble:
                self._complain(folder, trouble)
                continue
            for file in files:
                if file.suffix.lower() in SOUNDS:
                    found.setdefault(file.stem.lower(), []).append(file)
        return found

    def names(self) -> list[str]:
        """Who can speak, as far as that is known: a clip that turned out to be no good is none."""
        return sorted(
            name
            for name, files in self.clips().items()
            if any(self._kept.get(file, (None, True))[1] is not None for file in files)
        )

    def known(self, name: str) -> Voice | None:
        """Their voice, when that takes no work any more."""
        for file in self.clips().get(name, []):
            mark, voice = self._kept.get(file, (None, None))
            if mark is None or mark != self._mark(file):
                return None
            if voice is not None:
                return voice
        return None

    def of(self, name: str) -> Voice:
        for file in self.clips().get(name, []):
            if (voice := self._from(file)) is not None:
                return voice
        raise ValueError(f"No clip of {name} can be used")

    def _from(self, file: Path) -> Voice | None:
        """Worked out once, and again when the clip is another one. Nothing when it's no good."""
        if (mark := self._mark(file)) is None:
            return None
        known, voice = self._kept.get(file, (None, None))
        if known != mark:
            try:
                voice = self._speaker.listen(clip(file), rests(file))
            except (ValueError, OSError, soundfile.LibsndfileError) as trouble:
                self._complain(file, trouble)
                voice = None
            self._kept[file] = (mark, voice)
        return voice

    def _mark(self, file: Path) -> tuple[int, int] | None:
        """What changes when the clip does."""
        try:
            now = file.stat()
        except OSError as trouble:
            self._complain(file, trouble)
            self._kept[file] = (None, None)
            return None
        return now.st_mtime_ns, now.st_size

    def _complain(self, what: Path, trouble: Exception) -> None:
        """Once, or it would be in the log again for every answer."""
        if self._complaints.get(what) != str(trouble):
            self._complaints[what] = str(trouble)
            logger.warning("%s can't be used: %s", what, trouble)


def create_app(speaker: Speaker, folders: list[Path]) -> FastAPI:
    voices = Voices(speaker, folders)
    turn = asyncio.Lock()  # first come, first served

    async def warm_up() -> None:
        started = time.monotonic()
        for name in voices.clips():
            async with turn:  # who asks for something meanwhile goes in between
                try:
                    await run_in_threadpool(voices.of, name)
                except ValueError as trouble:
                    logger.warning("%s", trouble)
        took = time.monotonic() - started
        if names := voices.names():
            logger.info("%d voices are ready, after %.0f seconds", len(names), took)
        else:
            logger.error("There is no voice at all: no clip in %s", " or ".join(map(str, folders)))

    @asynccontextmanager
    async def lifespan(_: FastAPI) -> AsyncIterator[None]:
        warming = asyncio.create_task(warm_up())
        yield
        warming.cancel()

    app = FastAPI(title="Shelf voices", lifespan=lifespan)

    @app.get("/health")
    def health(answer: Response) -> dict[str, Any]:
        """Without a voice it can do nothing for anybody, so then it isn't well."""
        names = voices.names()
        answer.status_code = 200 if names else 503
        return {"status": "ok" if names else "no voices", "voices": names}

    @app.get("/v1/models")
    def models() -> dict[str, Any]:
        one = {"id": MODEL, "object": "model", "created": 0, "owned_by": "kyutai"}
        return {"object": "list", "data": [one]}

    @app.post("/v1/audio/speech")
    async def speech(asked: Speech) -> StreamingResponse:
        name = asked.voice.lower()
        if name not in voices.clips():
            raise HTTPException(400, f"No voice {name}. There are: {', '.join(voices.names())}")
        # Before the answer begins, because after that nothing can be refused any more.
        if (voice := voices.known(name)) is None:
            async with turn:
                try:
                    voice = await run_in_threadpool(voices.of, name)
                except ValueError as trouble:
                    raise HTTPException(400, str(trouble)) from trouble

        async def sound() -> AsyncIterator[bytes]:
            came = time.monotonic()
            async with turn:
                begun = time.monotonic()
                pieces = speaker.speak(asked.input, voice)
                async for part in iterate_in_threadpool(written(asked, pieces)):
                    if part:
                        yield part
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
    """The sound as a file. An mp3 goes out while it is made; a wav begins with its length, and
    another speed needs all of it. Then there is nothing to send yet, and it gives that: so whoever
    asked can still hang up in between."""
    if asked.speed != 1 or asked.response_format == "wav":
        whole = []
        for piece in pieces:
            whole.append(piece)
            yield b""
        sound = np.concatenate(whole or [NOTHING])
        pieces = iter([sound if asked.speed == 1 else paced(sound, asked.speed)])
    file = io.BytesIO()
    if asked.response_format == "wav":
        soundfile.write(file, next(pieces), RATE, format="WAV")
        yield file.getvalue()
        return
    sent = MP3_FRAME  # the first is a page for the length, which isn't known yet
    with soundfile.SoundFile(file, "w", RATE, 1, **MP3) as out:
        for piece in pieces:
            out.write(piece)
            if fresh := file.getvalue()[sent:]:
                yield fresh
                sent += len(fresh)
        if not out.frames:
            out.write(NOTHING)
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
