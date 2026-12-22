"""The headers every answer gets, and a phone that hangs up before there is one."""

import asyncio

from fastapi import FastAPI
from fastapi.responses import HTMLResponse
from fastapi.testclient import TestClient

from shelf.api.headers import SafeHeaders


def test_every_answer_gets_them_and_a_page_gets_the_rules_for_its_scripts():
    app = FastAPI()
    app.add_middleware(SafeHeaders)
    app.get("/page", response_class=HTMLResponse)(lambda: "<p>Hello</p>")
    app.get("/data")(lambda: {})
    client = TestClient(app)
    page, data = client.get("/page"), client.get("/data")
    assert page.headers["x-content-type-options"] == data.headers["x-content-type-options"]
    assert "frame-ancestors 'none'" in page.headers["content-security-policy"]
    assert "content-security-policy" not in data.headers


def test_a_phone_that_hung_up_is_no_error():
    async def gave_up(scope, receive, send):
        assert (await receive())["type"] == "http.disconnect"

    async def hang_up():
        return {"type": "http.disconnect"}

    sent = []
    asyncio.run(SafeHeaders(gave_up)({"type": "http"}, hang_up, sent.append))
    assert sent == []
