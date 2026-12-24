"""Speech from the voice server at home: what is asked of it, and what happens when it is off."""

import asyncio
import json
from types import SimpleNamespace

import httpx
import pytest
from fastapi import HTTPException

from shelf.api.assistant import Speak, speak
from shelf.config import Settings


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
        answer = await speak(Speak(text="Good evening.", persona=who), home, None)
        assert answer.media_type == "audio/mpeg"
        assert [piece async for piece in answer.body_iterator] == [b"sound"]
    (url, headers, body), (_, with_key, other) = asked
    assert url == "http://voice/v1/audio/speech"
    assert (body["input"], body["voice"]) == ("Good evening.", voice)
    assert (body["model"], other["model"]) == ("pocket-tts", "other")
    assert "authorization" not in headers
    assert with_key["authorization"] == "Bearer secret"


class Slowly(httpx.AsyncByteStream):
    """A sound of which the first part is made, and the rest takes a minute."""

    def __init__(self) -> None:
        self.ended = False

    async def __aiter__(self):
        yield b"first"
        await asyncio.sleep(60)
        yield b"rest"

    async def aclose(self) -> None:
        self.ended = True


async def test_the_sound_is_passed_on_while_it_is_made_until_the_phone_hangs_up():
    sound = Slowly()
    home = services(lambda _: httpx.Response(200, stream=sound))
    answer = await speak(Speak(text="Good evening."), home, None)
    pieces: asyncio.Queue[bytes] = asyncio.Queue()

    async def send(message):
        await pieces.put(message.get("body", b""))

    async def receive():
        return await hung_up

    hung_up = asyncio.get_running_loop().create_future()
    scope = {"type": "http", "asgi": {"spec_version": "2.3"}}  # as uvicorn calls it
    call = asyncio.create_task(answer(scope, receive, send))
    assert [await pieces.get(), await pieces.get()] == [b"", b"first"]  # headers first
    assert not sound.ended
    hung_up.set_result({"type": "http.disconnect"})
    await asyncio.wait_for(call, 1)
    assert sound.ended


def broken(request: httpx.Request) -> httpx.Response:
    return httpx.Response(500)


def off(request: httpx.Request) -> httpx.Response:
    raise httpx.ConnectError("nobody home", request=request)


@pytest.mark.parametrize("server", [broken, off])
async def test_a_voice_server_that_is_off_is_no_mystery(server):
    with pytest.raises(HTTPException) as refused:
        await speak(Speak(text="Good evening."), services(server), None)
    assert refused.value.status_code == 502
