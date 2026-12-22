"""Speech from the voice server at home: what is asked of it, and what happens when it is off."""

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


@pytest.mark.parametrize(
    ("model", "who", "voice", "speed"),
    [
        ("kokoro", "gandalf", "bm_george(0.7)+am_onyx(0.3)", 0.86),
        ("speaches-ai/Kokoro-82M-v1.0-ONNX", "gandalf", "bm_george", 0.86),
        ("speaches-ai/Kokoro-82M-v1.0-ONNX", "nell", "bf_emma", 1.04),
        ("some-other-model", "gandalf", "standard", 0.86),
        ("kokoro", "nobody", "standard", 1.0),
    ],
)
async def test_everybody_speaks_in_their_own_voice(model, who, voice, speed):
    asked = []

    def server(request: httpx.Request) -> httpx.Response:
        asked.append((str(request.url), json.loads(request.content)))
        return httpx.Response(200, content=b"sound")

    home = services(server, speaking_model=model, speaking_voice="standard")
    answer = await speak(Speak(text="Good evening.", persona=who), home, None)
    assert (answer.body, answer.media_type) == (b"sound", "audio/mpeg")
    [(url, body)] = asked
    assert url == "http://voice/v1/audio/speech"
    assert (body["input"], body["voice"], body["speed"]) == ("Good evening.", voice, speed)


def broken(request: httpx.Request) -> httpx.Response:
    return httpx.Response(500)


def off(request: httpx.Request) -> httpx.Response:
    raise httpx.ConnectError("nobody home", request=request)


@pytest.mark.parametrize("server", [broken, off])
async def test_a_voice_server_that_is_off_is_no_mystery(server):
    with pytest.raises(HTTPException) as refused:
        await speak(Speak(text="Good evening."), services(server), None)
    assert refused.value.status_code == 502
