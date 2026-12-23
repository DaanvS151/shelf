"""What strangers, guests, other programs and other families can't do."""

import io
import json
import struct
import uuid
import zlib

import pytest
from fastapi.testclient import TestClient
from PIL import Image
from sqlalchemy import select

from shelf.db.models import Capture, ScanSession, Unit
from shelf.domain.types import BookCandidate
from shelf.services import access
from shelf.services.catalog import save_copy, save_work
from tests.services.test_ops import BOOKS, Home, server, signed_in
from tests.services.test_scans import START

pytestmark = pytest.mark.db

OPEN_TO_ALL = {("GET", "/health"), ("POST", "/api/join")}


@pytest.fixture
def client(database_url, tmp_path):
    with server(database_url, tmp_path) as client:
        yield client


@pytest.fixture
def home(sessions):
    return Home(sessions, BOOKS[:3])


def routes(client: TestClient) -> list[tuple[str, str]]:
    """Every way in, with an id that means nothing filled in."""
    paths = client.app.openapi()["paths"]
    found = [(method.upper(), path) for path, methods in paths.items() for method in methods]
    assert len(found) > 25
    return [f for f in found if f not in OPEN_TO_ALL]


def filled_in(path: str) -> str:
    path = path.replace("{kind}/{name}", f"spines/{'0' * 24}.webp")
    return "/".join(str(uuid.uuid4()) if part[:1] == "{" else part for part in path.split("/"))


def test_a_stranger_gets_nowhere(client):
    stranger = TestClient(client.app, base_url="https://shelf.test")
    for method, path in routes(client):
        answer = stranger.request(method, filled_in(path))
        assert answer.status_code == 401, (method, path, answer.status_code)
    assert stranger.get("/openapi.json").status_code == 404


def test_a_key_for_another_program_changes_nothing_anywhere(client, home):
    key = signed_in(client, home).post("/api/tokens", json={"name": "Open WebUI"}).json()["token"]
    program = TestClient(client.app, headers={"Authorization": f"Bearer {key}"})
    for method, path in routes(client):
        if method != "GET":
            answer = program.request(method, filled_in(path))
            assert answer.status_code == 403, (method, path, answer.status_code)


async def test_another_family_sees_and_changes_nothing(client, home, sessions, tmp_path):
    scan_id = await home.scan_left(tmp_path, BOOKS[:3])
    with sessions() as db:
        photo = db.scalars(select(Capture.id).where(Capture.scan_session_id == scan_id)).one()
    item, copy, before = home.item("Beloved")["id"], home.id("Beloved"), home.see()
    others = signed_in(client, Home(sessions))
    shelf = {"json": {"shelf": home.left}}
    picture = {"files": {"photo": ("p.jpg", START.photo(BOOKS[0].box), "image/jpeg")}}
    for method, path, body in [
        ("GET", f"/api/scans/{scan_id}", {}),
        ("POST", f"/api/scans/{scan_id}/photos", picture),
        ("POST", f"/api/scans/{scan_id}/photos/{photo}/shelf", shelf),
        ("DELETE", f"/api/scans/{scan_id}/photos/{photo}", {}),
        ("POST", f"/api/scans/{scan_id}/finish", {}),
        ("POST", f"/api/scans/{scan_id}/undo", {}),
        ("POST", f"/api/items/{item}/accept", {"json": {}}),
        ("POST", f"/api/items/{item}/not-a-book", {"json": {}}),
        ("POST", f"/api/items/{item}/skip", {}),
        ("POST", f"/api/items/{item}/hint", {"json": {"text": "By Kafka"}}),
        ("GET", f"/api/units/{home.unit}/spines", {}),
        ("PUT", f"/api/units/{home.unit}/view/day", {**picture, "data": {"of": "x"}}),
        ("DELETE", f"/api/units/{home.unit}", {}),
    ]:
        answer = others.request(method, path, **body)
        assert answer.status_code in (404, 409), (method, path, answer.text)
    assert others.get(f"/api/history/{copy}").json() == []
    assert others.get("/api/scans").json() == []
    assert home.see() == before
    with sessions() as db:
        assert db.get_one(ScanSession, scan_id).status == "done"

    # Their own scan, but a photo and a shelf of ours.
    theirs = others.post("/api/scans").json()["id"]
    answer = others.post(f"/api/scans/{theirs}/photos", data={"shelf": home.left}, **picture)
    assert answer.status_code == 409
    assert others.delete(f"/api/scans/{theirs}/photos/{photo}").status_code == 404


def test_what_only_one_family_knows_about_a_book_stays_there(home, sessions):
    """Titles from Open Library are shared. What somebody typed in, or read off a spine, isn't."""
    others = Home(sessions, [])
    isbn, title = "9780306406157", f"Family recipes {uuid.uuid4().hex[:6]}"
    typed = BookCandidate(
        source="manual", title=title, authors=["Granny"], isbn13=[isbn], set_name="Ours alone"
    )
    with sessions.begin() as db:
        secret = save_copy(db, home.library, typed).work_id
        theirs = save_copy(db, others.library, typed.model_copy(update={"set_name": None}))
        by_id = BookCandidate(source="catalog", title="Anything", work_id=str(secret))
        assert save_work(db, others.library, by_id).id != secret
        assert theirs.work_id != secret
    assert "set" not in others.copy(title)


# ----------------------------------------------------------------------------- uploads


def even_png(width: int, height: int) -> bytes:
    """A picture of one colour: enormous when it is opened, and hardly anything as a file."""

    def chunk(kind: bytes, data: bytes) -> bytes:
        body = kind + data
        return struct.pack(">I", len(data)) + body + struct.pack(">I", zlib.crc32(body))

    packer = zlib.compressobj(9)
    rows = b"".join(packer.compress(b"\0" * (width + 1)) for _ in range(height))
    size = struct.pack(">IIBBBBB", width, height, 8, 0, 0, 0, 0)
    data = chunk(b"IHDR", size) + chunk(b"IDAT", rows + packer.flush()) + chunk(b"IEND", b"")
    return b"\x89PNG\r\n\x1a\n" + data


def test_a_small_file_with_an_enormous_picture_is_refused(client, home):
    phone, bomb = signed_in(client, home), even_png(16000, 16000)
    assert len(bomb) < 500_000
    photo = {"photo": ("p.png", bomb, "image/png")}
    scan = phone.post("/api/scans").json()["id"]
    place = {"place": json.dumps({"name": "Oak", "room": "Hall", "rows": [1]})}
    place["corners"] = "[[0,0],[1,0],[1,1],[0,1]]"
    answers = [
        phone.post(f"/api/scans/{scan}/photos", files=photo),
        phone.post("/api/units", data=place, files=photo),
        phone.post("/api/lens", files=photo),
        phone.post("/api/ask", files=photo),
    ]
    assert [a.status_code for a in answers] == [409, 409, 422, 422]
    with home.sessions() as db:
        assert len(db.scalars(select(Unit).where(Unit.library_id == home.library)).all()) == 1


def test_only_photos_are_opened_as_photos(client, home):
    """Pillow also opens PostScript, with the help of Ghostscript, and forty other kinds."""
    phone, file = signed_in(client, home), io.BytesIO()
    Image.new("RGB", (40, 40)).save(file, "EPS")
    answer = phone.post("/api/lens", files={"photo": ("p.jpg", file.getvalue(), "image/jpeg")})
    assert answer.status_code == 422


@pytest.mark.parametrize("announced", [True, False])
def test_an_endless_upload_is_cut_short_also_from_a_stranger(client, announced):
    size, piece = 60 * 1024 * 1024, b"x" * (1024 * 1024)
    sent = 0

    def pieces():
        nonlocal sent
        yield b'--b\r\nContent-Disposition: form-data; name="photo"; filename="p"\r\n\r\n'
        while sent < size:
            sent += len(piece)
            yield piece

    headers = {"Content-Type": "multipart/form-data; boundary=b"}
    if announced:
        headers["Content-Length"] = str(size)
    answer = TestClient(client.app).post("/api/lens", content=pieces(), headers=headers)
    assert answer.status_code == 413


# --------------------------------------------------------------------------- the rest


@pytest.mark.parametrize("path", ["/mcp", "/mcp/"])
def test_another_program_may_leave_out_the_slash(client, home, path):
    phone = signed_in(client, home)
    key = phone.post("/api/tokens", json={"name": "Open WebUI"}).json()["token"]
    call = {
        "jsonrpc": "2.0",
        "id": 1,
        "method": "tools/call",
        "params": {"name": "search_library", "arguments": {"query": "beloved"}},
    }
    accept = {"Accept": "application/json, text/event-stream"}
    program = TestClient(client.app, headers=accept)
    assert program.post(path, json=call).status_code == 401
    program.headers["Authorization"] = f"Bearer {key}"
    assert "Beloved" in program.post(path, json=call).text
    program.headers["Authorization"] = f"Bearer {phone.cookies['shelf_device']}"
    assert program.post(path, json=call).status_code == 401


def test_a_qr_code_is_a_picture_of_its_own(client, home):
    """The app shows it in an <img>, and there an SVG without its namespace is a broken picture."""
    qr = signed_in(client, home).post("/api/links", json={}).json()["qr"]
    assert qr.startswith('<svg xmlns="http://www.w3.org/2000/svg"')


@pytest.mark.parametrize(
    "path", ["/../secret.txt", "/%2e%2e/secret.txt", "/assets/..%2f..%2fsecret.txt", "/link.txt"]
)
def test_only_the_app_itself_is_served(client, tmp_path, path):
    (tmp_path / "secret.txt").write_text("the password")
    (tmp_path / "app").mkdir(exist_ok=True)
    (tmp_path / "app" / "index.html").write_text("<title>Shelf</title>")
    (tmp_path / "app" / "link.txt").symlink_to(tmp_path / "secret.txt")
    answer = client.get(path)
    assert "password" not in answer.text


def test_the_key_of_a_phone_is_out_of_reach_of_scripts_and_other_sites(client, home):
    with home.sessions.begin() as db:
        link = access.sign_in_link(db, home.library, home.user)
    behind_tailscale = TestClient(client.app, base_url="http://127.0.0.1:8000")
    answer = behind_tailscale.post(
        "/api/join", json={"link": link}, headers={"X-Forwarded-Proto": "https"}
    )
    cookie = answer.headers["set-cookie"].lower()
    assert "httponly" in cookie and "secure" in cookie and "samesite=lax" in cookie
