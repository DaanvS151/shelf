"""Speech from the voice server at home: what is asked of it, and what happens when it is off."""

import asyncio
import json
from types import SimpleNamespace

import httpx
import pytest
from fastapi import HTTPException

from shelf.api.assistant import Speak, speak
from shelf.config import Settings


class Phone:
    """Whoever asks; gone after so many looks at it."""

    def __init__(self, patience: int = 1000) -> None:
        self.patience = patience

    async def is_disconnected(self) -> bool:
        self.patience -= 1
        return self.patience < 0


def services(handler, **settings) -> SimpleNamespace:
    http = httpx.AsyncClient(transport=httpx.MockTransport(handler))
    return SimpleNamespace(http=http, settings=Settings(voice_url="http://voice/v1/", **settings))


@pytest.mark.parametrize(("who", "voice"), [("gandalf", "gandalf"), ("nobody", "nell")])
async def test_everybody_speaks_in_their_own_voice(who, voice):
    asked = []

    def server(request: httpx.Request) -> httpx.Response:
        asked.append((str(request.url), request.headers, json.loads(request.content)))
        return httpx.Response(200, content=b"sound")

    for home in (services(server), services(server, voice_key="secret", speaking_model="other")):
        answer = await speak(Speak(text="Good evening.", persona=who), Phone(), home, None)
        assert (answer.body, answer.media_type) == (b"sound", "audio/mpeg")
    (url, headers, body), (_, with_key, other) = asked
    assert url == "http://voice/v1/audio/speech"
    assert (body["input"], body["voice"]) == ("Good evening.", voice)
    assert (body["model"], other["model"]) == ("pocket-tts", "other")
    assert "authorization" not in headers
    assert with_key["authorization"] == "Bearer secret"


async def test_the_voice_server_hears_that_the_phone_has_hung_up():
    ended = []

    async def slow(request: httpx.Request) -> httpx.Response:
        try:
            await asyncio.sleep(60)
        finally:
            ended.append(True)

    answer = await speak(Speak(text="Good evening."), Phone(patience=1), services(slow), None)
    await asyncio.sleep(0)
    assert answer.body == b"" and ended == [True]


def broken(request: httpx.Request) -> httpx.Response:
    return httpx.Response(500)


def off(request: httpx.Request) -> httpx.Response:
    raise httpx.ConnectError("nobody home", request=request)


@pytest.mark.parametrize("server", [broken, off])
async def test_a_voice_server_that_is_off_is_no_mystery(server):
    with pytest.raises(HTTPException) as refused:
        await speak(Speak(text="Good evening."), Phone(), services(server), None)
    assert refused.value.status_code == 502
