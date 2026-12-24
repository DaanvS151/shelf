"""The voice server, with somebody quick in place of the speech model."""

import asyncio
import io
import json
from pathlib import Path

import httpx
import numpy as np
import pytest

soundfile = pytest.importorskip("soundfile")
from shelf.voices.server import RATE, create_app  # noqa: E402


class Speaker:
    """Hums for half a second at a time, and remembers what it was asked."""

    def __init__(self, pieces: int = 4) -> None:
        self.heard: list[int] = []  # how many whole seconds each clip was
        self.said: list[str] = []
        self.made = 0
        self.pieces = pieces

    def listen(self, sound, rests):
        self.heard.append(len(sound) // RATE)
        return {"clip": np.array(self.heard[-1])}

    def speak(self, text, voice):
        self.said.append(f"{voice['clip']}: {text}")
        for _ in range(self.pieces):
            self.made += 1
            yield 0.3 * np.sin(np.arange(RATE // 2) / 20).astype(np.float32)


def record(folder, name: str, seconds: float) -> None:
    folder.mkdir(exist_ok=True)
    noise = np.random.default_rng(0).normal(0, 0.1, int(seconds * RATE))
    soundfile.write(folder / name, noise, RATE)


@pytest.fixture
def folders(tmp_path):
    record(tmp_path / "ours", "vimes.wav", 4)
    record(tmp_path / "ours", "nell.wav", 5)
    return [tmp_path / "own", tmp_path / "ours"]


def phone(speaker: Speaker, folders) -> httpx.AsyncClient:
    app = create_app(speaker, folders)
    return httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://voice")


async def test_it_answers_as_openai_does(folders):
    async with phone(Speaker(), folders) as http:
        assert (await http.get("/health")).json() == {"status": "ok", "voices": ["nell", "vimes"]}
        assert [m["id"] for m in (await http.get("/v1/models")).json()["data"]] == ["pocket-tts"]
        for kind, speed, seconds in [
            ("mp3", 1, 2),
            ("wav", 1, 2),
            ("mp3", 0.8, 2.5),
            ("wav", 2, 1),
        ]:
            asked = {"model": "tts-1", "input": "Yes.", "voice": "vimes", "speed": speed}
            answer = await http.post("/v1/audio/speech", json={**asked, "response_format": kind})
            assert answer.headers["content-type"] == {"mp3": "audio/mpeg", "wav": "audio/wav"}[kind]
            sound, rate = soundfile.read(io.BytesIO(answer.content))
            assert (rate, sound.ndim) == (RATE, 1)
            assert len(sound) / RATE == pytest.approx(seconds, abs=0.08)
        nobody = await http.post("/v1/audio/speech", json={"input": "Yes.", "voice": "../vimes"})
        assert nobody.status_code == 400 and "nell, vimes" in nobody.json()["detail"]


async def test_a_clip_of_your_own_goes_first_without_another_step(folders):
    speaker = Speaker()
    own = folders[0]

    async def say(text: str) -> None:
        answer = await http.post("/v1/audio/speech", json={"input": text, "voice": "vimes"})
        assert answer.status_code == 200 and answer.content

    async with phone(speaker, folders) as http:
        await say("Ours.")
        await say("Still ours.")
        assert speaker.heard == [4]  # worked out once
        record(own, "Vimes.wav", 6)
        await say("Yours.")
        record(own, "Vimes.wav", 7)
        await say("A better one.")
        (own / "Vimes.wav").write_bytes(b"half a file")
        await say("A broken one.")
        (own / "Vimes.wav").unlink()
        await say("Gone.")
    assert speaker.said == [
        "4: Ours.",
        "4: Still ours.",
        "6: Yours.",
        "7: A better one.",
        "4: A broken one.",
        "4: Gone.",
    ]
    assert speaker.heard == [4, 6, 7]


async def test_a_clip_that_is_no_good_is_refused_before_the_answer_begins(folders):
    own = folders[0]
    own.mkdir()
    (own / "broken.wav").write_bytes(bytes(200))
    async with phone(Speaker(), folders) as http:

        async def say(voice: str) -> httpx.Response:
            return await http.post("/v1/audio/speech", json={"input": "Yes.", "voice": voice})

        for _ in range(2):
            answer = await say("broken")
            assert (answer.status_code, answer.json()["detail"]) == (
                400,
                "No clip of broken can be used",
            )
        assert (await http.get("/health")).json()["voices"] == ["nell", "vimes"]
        (own / "nell.wav").symlink_to(own / "away.wav")
        assert (await say("nell")).content  # ours
        (own / "gone.wav").symlink_to(own / "away.wav")
        assert (await say("gone")).status_code == 400
        assert "gone" not in (await http.get("/health")).json()["voices"]


async def test_a_folder_that_cannot_be_read_takes_nobody_elses_voice(folders, monkeypatch):
    own = folders[0]
    own.mkdir()
    look = Path.iterdir

    def refuse(folder):
        if folder == own:
            raise PermissionError(13, "Permission denied")
        return look(folder)

    monkeypatch.setattr(Path, "iterdir", refuse)
    async with phone(Speaker(), folders) as http:
        assert (await http.get("/health")).json()["voices"] == ["nell", "vimes"]


async def test_without_any_voice_it_is_not_well(tmp_path):
    async with phone(Speaker(), [tmp_path / "own", tmp_path / "ours"]) as http:
        assert (await http.get("/health")).status_code == 503


@pytest.mark.parametrize("asked", [{}, {"speed": 0.8}, {"response_format": "wav"}])
async def test_nothing_to_say_is_a_moment_of_silence(folders, asked):
    """Without a single byte the app would think that the server is broken."""
    async with phone(Speaker(pieces=0), folders) as http:
        emoji = {"input": "\U0001f44d", "voice": "nell", **asked}
        answer = await http.post("/v1/audio/speech", json=emoji)
        sound, _ = soundfile.read(io.BytesIO(answer.content))
        assert 0.05 < len(sound) / RATE < 0.4
        assert not sound.any()


async def test_half_an_emoji_is_left_out(folders):
    speaker = Speaker()
    async with phone(speaker, folders) as http:
        body = b'{"voice": "nell", "input": "\\ud83d Hi."}'
        answer = await http.post(
            "/v1/audio/speech", content=body, headers={"content-type": "application/json"}
        )
        assert answer.status_code == 200
    assert speaker.said == ["5:  Hi."]


async def ask(app, text: str, gone: asyncio.Event, **more) -> int:
    """Asks as a web server passes it on, and hangs up when told to. The number of bytes."""
    body = json.dumps({"input": text, "voice": "nell", **more}).encode()
    messages = iter([{"type": "http.request", "body": body, "more_body": False}])
    got = 0

    async def receive():
        if message := next(messages, None):
            return message
        await gone.wait()
        return {"type": "http.disconnect"}

    async def send(message):
        nonlocal got
        got += len(message.get("body", b""))

    scope = {"type": "http", "method": "POST", "path": "/v1/audio/speech", "query_string": b""}
    headers = [(b"content-type", b"application/json")]
    await app({**scope, "headers": headers, "asgi": {"version": "3.0"}}, receive, send)
    return got


@pytest.mark.parametrize("kind", [{}, {"response_format": "wav"}, {"speed": 0.9}])
async def test_who_has_gone_is_forgotten_and_the_rest_keeps_its_turn(folders, kind):
    speaker = Speaker(pieces=300)
    app = create_app(speaker, folders)
    gone = [asyncio.Event() for _ in range(3)]
    first, second, third = (
        asyncio.create_task(ask(app, text, hung_up, **kind))
        for text, hung_up in zip(["One.", "Two.", "Three."], gone, strict=True)
    )
    while speaker.made < 3:
        await asyncio.sleep(0.01)
    gone[1].set()  # while waiting
    await second
    assert speaker.said == ["5: One."]  # one at a time
    gone[0].set()  # halfway
    await first
    made = speaker.made
    assert made < 300
    assert await third > 1000
    assert speaker.said == ["5: One.", "5: Three."]
    assert speaker.made <= made + 301  # nobody went on with the first
