"""The API as the app uses it, on a real database with the job queue running."""

import errno
import io
import json
import re
import time
import uuid
from dataclasses import replace

import pytest
from fastapi.testclient import TestClient
from PIL import Image
from pydantic_ai import ModelHTTPError, ModelResponse, ToolCallPart
from pydantic_ai.models.function import AgentInfo, DeltaToolCall, FunctionModel
from sqlalchemy import text
from sqlalchemy.exc import TimeoutError as PoolTimeout

from shelf.ai.models import Pace, Role
from shelf.api import app as app_module
from shelf.api.app import create_app
from shelf.config import Settings
from shelf.domain.types import Box
from shelf.services import access
from shelf.services.house import create_library
from tests.fake_web import FakeWeb
from tests.test_storage import picture
from tests.virtual_shelf import HEIGHT, SHELVES, WIDTH, FakeRouter, VBook, VirtualShelf, row

pytestmark = pytest.mark.db

START = VirtualShelf(
    row("A-1-1", "Dune / Frank Herbert", "The Hobbit / J. R. R. Tolkien", "Emma / Jane Austen")
    + row("A-1-2", "Lolita / Vladimir Nabokov", "Saturday / Ian McEwan")
)
ALL = Box(x0=0, y0=0, x1=WIDTH, y1=HEIGHT)
CORNERS = json.dumps([[0, 0], [1, 0], [1, 1], [0, 1]])


class TalkingRouter(FakeRouter):
    """Also answers for the librarian and the lens."""

    def __init__(self) -> None:
        super().__init__()
        self.lens_books: list[dict] = []
        self.heard: list = []
        self.told: list[str] = []
        self.dropped_calls = 0  # how often the line goes dead before a word is said

    def number(self) -> str:
        """Dune's number in the catalogue the librarian was given."""
        return re.search(r"^b(\d+) Dune ·", self.told[-1], re.MULTILINE).group(1)

    async def model_for(self, role: Role, pace: Pace | None = None) -> FunctionModel:
        if role != Role.LIBRARIAN:
            return await super().model_for(role)

        def respond(messages, info: AgentInfo) -> ModelResponse:
            if info.output_tools and "books" in str(info.output_tools[0].parameters_json_schema):
                args = {"books": self.lens_books}
            else:
                args = {"known": False, "note": ""}
            return ModelResponse(parts=[ToolCallPart(info.output_tools[0].name, args)])

        async def stream(messages, info: AgentInfo):
            self.heard.append(messages)
            self.told.append(info.instructions or "")
            if self.dropped_calls:
                self.dropped_calls -= 1
                raise ModelHTTPError(502, "talker", "stream ended early")
            last = messages[-1].parts[-1]
            if getattr(last, "tool_name", None) == "book_details":
                yield "It's in the study, "
                yield "with Dune [b"
                yield f"{self.number()}]. A long one."
            else:
                yield "I'll look that up for you."
                args = json.dumps({"book": f"b{self.number()}"})
                yield {0: DeltaToolCall(name="book_details", json_args=args)}

        return FunctionModel(respond, stream_function=stream, model_name="talker")


class Phone:
    def __init__(self, client: TestClient, router: TalkingRouter, web: FakeWeb) -> None:
        self.client, self.router, self.web = client, router, web

    def snapshot(self) -> dict:
        response = self.client.get("/api/snapshot")
        assert response.status_code == 200
        return response.json()

    def op(self, kind: str, **fields) -> dict:
        op = {"id": str(uuid.uuid4()), "kind": kind, **fields}
        (result,) = self.client.post("/api/ops", json={"ops": [op]}).json()["results"]
        return result

    def wait_for_scan(self, scan_id: str) -> dict:
        for _ in range(200):
            scan = self.client.get(f"/api/scans/{scan_id}").json()
            if scan["status"] not in ("open", "processing"):
                return scan
            time.sleep(0.1)
        raise AssertionError(f"scan never finished: {scan}")

    def add_bookcase(self, shelf: VirtualShelf) -> dict:
        self.router.shelf = shelf
        self.router.regions = list(SHELVES.values())
        response = self.client.post(
            "/api/units",
            data={
                "place": json.dumps(
                    {
                        "name": "Tall bookcase",
                        "room": "Study",
                        "rows": [2],
                        "width_mm": WIDTH,
                        "height_mm": HEIGHT,
                    }
                ),
                "corners": CORNERS,
            },
            files={"photo": ("case.jpg", shelf.overview(), "image/jpeg")},
        )
        assert response.status_code == 200, response.text
        return self.wait_for_scan(response.json()["scan"])

    def scan(self, shelf: VirtualShelf, *regions: Box) -> dict:
        scan = self.client.post("/api/scans").json()
        self.router.shelf, self.router.regions = shelf, list(regions)
        for region in regions:
            response = self.client.post(
                f"/api/scans/{scan['id']}/photos",
                files={"photo": ("p.jpg", shelf.photo(region), "image/jpeg")},
            )
            assert response.status_code == 200, response.text
        self.client.post(f"/api/scans/{scan['id']}/finish")
        return self.wait_for_scan(scan["id"])


@pytest.fixture(scope="module")
def storage_dir(tmp_path_factory):
    """Shared like the database: works and their covers are common to all libraries."""
    return tmp_path_factory.mktemp("storage")


@pytest.fixture
def phone(database_url, storage_dir):
    router, web = TalkingRouter(), FakeWeb()
    settings = Settings(
        database_url=database_url, storage_dir=str(storage_dir), app_dir=str(storage_dir / "app")
    )
    app = create_app(settings, router=router, transport=web.transport())
    with TestClient(app, base_url="https://shelf.test") as client:
        with app.state.services.sessions.begin() as db:
            library, (owner, _) = create_library(db, "Home", ["Ann", "Partner"])
            link = access.sign_in_link(db, library.id, owner.id)
        assert client.get("/api/snapshot").status_code == 401
        joined = client.post("/api/join", json={"link": link, "device": "Pixel"})
        assert joined.json() == {"name": "Ann", "library": "Home"}
        assert client.post("/api/join", json={"link": link}).status_code == 403  # works once
        yield Phone(client, router, web)


def by_title(snapshot: dict) -> dict[str, dict]:
    works = {w["id"]: w for w in snapshot["works"]}
    return {works[c["work"]]["title"]: c for c in snapshot["copies"]}


def test_a_photo_of_books_in_somebodys_hand_says_whether_we_have_them(phone):
    phone.add_bookcase(START)
    scan = phone.client.post("/api/scans").json()["id"]
    books = row("A-1-1", "Emma / Jane Austen", "Piranesi / Susanna Clarke")
    held = VirtualShelf([replace(b, look=f"the cover of {b.title}") for b in books])
    hand = Box(x0=0, y0=380, x1=100, y1=700)
    phone.router.shelf, phone.router.regions = held, [hand]
    sent = {"photo": ("p.jpg", held.photo(hand), "image/jpeg")}
    phone.client.post(f"/api/scans/{scan}/photos", files=sent)
    for _ in range(200):
        (photo,) = phone.client.get(f"/api/scans/{scan}").json()["captures"]
        if photo["status"] == "done":
            break
        time.sleep(0.1)
    emma, piranesi = photo["loose"]
    ours = by_title(phone.snapshot())["Emma"]["id"]
    assert (emma["verdict"], emma["copies"]) == ("have", [ours])
    assert (piranesi["verdict"], piranesi["title"]) == ("new", "Piranesi")

    # It gets its place at once, and the photo isn't needed any more.
    added = phone.op("add_book", book=piranesi["book"], shelf=None)
    assert added["ok"], added
    (photo,) = phone.client.get(f"/api/scans/{scan}").json()["captures"]
    assert [b["verdict"] for b in photo["loose"]] == ["have", "have"]
    assert phone.client.delete(f"/api/scans/{scan}/photos/{photo['id']}").status_code == 200


def test_the_list_of_scans_counts_second_copies_apart(phone):
    phone.add_bookcase(START)
    more = START.plus(VBook("Dune", "Frank Herbert", "A-1-2", 700, look="another one"))
    scan = phone.scan(more, Box(x0=700, y0=300, x1=1600, y1=700))
    assert [e["title"] for e in scan["entries"] if e.get("again")] == ["Dune"]
    (listed,) = [s for s in phone.client.get("/api/scans").json() if s["id"] == scan["id"]]
    assert listed["counts"]["again"] == scan["counts"]["again"] == 1 <= listed["counts"]["new"]


def test_from_an_empty_house_to_a_library_and_back(phone):
    assert phone.snapshot()["copies"] == []
    first = phone.add_bookcase(START)
    assert first["overview"] and first["counts"]["new"] == 5

    snapshot = phone.snapshot()
    books = by_title(snapshot)
    assert set(books) == {"Dune", "The Hobbit", "Emma", "Lolita", "Saturday"}
    items = {i["copy"]: i for i in snapshot["items"]}
    where = items[books["The Hobbit"]["id"]]["where"]
    assert (where["room"], where["unit"]) == ("Study", "Tall bookcase")
    assert (where["shelf"], where["spot"]) == ("left section", "2nd from the left")

    changed = START.without("Emma").plus(VBook("Piranesi", "Susanna Clarke", "A-1-1", 300))
    left, right = Box(x0=0, y0=300, x1=900, y1=700), Box(x0=700, y0=300, x1=1600, y1=700)
    scan = phone.scan(changed, left, right)
    kinds = {e["title"]: e["type"] for e in scan["entries"]}
    assert kinds["Piranesi"] == "new"
    assert kinds["Emma"] in ("not_seen", "corrected")
    assert "Piranesi" in by_title(phone.snapshot())

    assert phone.client.post(f"/api/scans/{scan['id']}/undo").status_code == 200
    assert set(by_title(phone.snapshot())) == set(books)
    again = phone.client.post(f"/api/scans/{scan['id']}/undo")
    assert again.status_code == 409 and "undone" in again.json()["detail"]


def test_a_scan_says_whether_it_can_still_be_undone(phone):
    def told() -> dict[str, bool]:
        """By the list and by each scan itself, and it is as they say."""
        said = {s["id"]: s["undoable"] for s in phone.client.get("/api/scans").json()}
        assert said == {i: phone.client.get(f"/api/scans/{i}").json()["undoable"] for i in said}
        for scan in (i for i, may in said.items() if not may):
            assert phone.client.post(f"/api/scans/{scan}/undo").status_code == 409
        return said

    whole = phone.add_bookcase(START)["id"]
    assert told() == {whole: True}
    left = phone.scan(START, SHELVES["A-1-1"])["id"]
    assert told() == {whole: False, left: True}
    right = phone.scan(START, SHELVES["A-1-2"])["id"]
    begun = phone.client.post("/api/scans").json()
    assert begun["undoable"] is False
    assert told() == {whole: False, left: True, right: True}
    for scan in (left, right):
        assert phone.client.post(f"/api/scans/{scan}/undo").status_code == 200
    assert told() == {whole: True, left: False, right: False}
    unit = phone.snapshot()["units"][0]["id"]
    assert phone.client.delete(f"/api/units/{unit}").status_code == 200
    assert told()[whole] is False


def test_a_photo_that_is_sent_twice_is_there_once(phone):
    """The answer got lost on the way, so the phone tries again; perhaps after the scan is over."""
    phone.router.shelf, phone.router.regions = START, [SHELVES["A-1-1"]]
    url = f"/api/scans/{phone.client.post('/api/scans').json()['id']}"
    data = START.photo(SHELVES["A-1-1"])

    def send() -> dict:
        answer = phone.client.post(f"{url}/photos", files={"photo": ("p.jpg", data, "image/jpeg")})
        assert answer.status_code == 200, answer.text
        return answer.json()

    first, second = send(), send()
    assert first["id"] == second["id"]
    phone.client.post(f"{url}/finish")
    assert send()["id"] == first["id"]
    assert len(phone.client.get(url).json()["captures"]) == 1


def test_the_same_photo_with_its_shelf_is_read_for_that_shelf(phone):
    """Somebody chose a photo, it couldn't be placed, and they choose it again with its shelf."""
    place = {"name": "Bedside table", "room": "Bedroom", "rows": [1, 1]}
    added = phone.client.post("/api/units", data={"place": json.dumps(place)}).json()
    unit = next(u for u in phone.snapshot()["units"] if u["id"] == added["unit"])
    top, bottom = (c["id"] for c in unit["compartments"])
    phone.router.shelf, phone.router.regions = START, [SHELVES["A-1-1"]]
    url = f"/api/scans/{phone.client.post('/api/scans').json()['id']}"
    photo = {"photo": ("p.jpg", START.photo(SHELVES["A-1-1"]), "image/jpeg")}

    def send(shelf: str | None = None) -> dict:
        data = {"shelf": shelf} if shelf else {}
        return phone.client.post(f"{url}/photos", files=photo, data=data).json()

    def read() -> list[dict]:
        for _ in range(200):
            captures = phone.client.get(url).json()["captures"]
            if all(c["status"] == "done" for c in captures):
                return captures
            time.sleep(0.05)
        raise AssertionError(captures)

    first = send()
    assert not read()[0]["placed"]
    again = send(top)
    assert again["id"] == first["id"] and again["shelf"] == top
    assert read()[0]["placed"]
    # It never heard back, and sends it once more. It is of the shelf that was named last.
    assert send(top)["id"] == send()["id"] == first["id"]
    assert send(bottom)["id"] == first["id"]
    assert [c["shelf"] for c in read()] == [bottom]


def test_a_photo_that_comes_too_late_with_its_shelf_is_refused(phone):
    """So the phone keeps it for a new scan, instead of thinking that the shelf was noted."""
    phone.add_bookcase(START)
    shelf = phone.snapshot()["units"][0]["compartments"][0]["id"]
    phone.router.shelf, phone.router.regions = START, [SHELVES["A-1-1"]]
    url = f"/api/scans/{phone.client.post('/api/scans').json()['id']}"
    photo = {"photo": ("p.jpg", START.photo(SHELVES["A-1-1"]), "image/jpeg")}
    assert phone.client.post(f"{url}/photos", files=photo).status_code == 200
    phone.client.post(f"{url}/finish")
    late = phone.client.post(f"{url}/photos", files=photo, data={"shelf": shelf})
    assert late.status_code == 409 and "finished" in late.json()["detail"]


@pytest.mark.parametrize(
    ("trouble", "status", "told"),
    [
        (OSError(errno.ENOSPC, "No space left on device"), 507, "The disk of the server is full"),
        (PoolTimeout("too many at once"), 503, "The library can't be reached right now"),
    ],
)
def test_trouble_at_home_is_not_blamed_on_the_photo(phone, monkeypatch, trouble, status, told):
    def put(*_):
        raise trouble

    url = f"/api/scans/{phone.client.post('/api/scans').json()['id']}/photos"
    photo = {"photo": ("p.jpg", START.photo(SHELVES["A-1-1"]), "image/jpeg")}
    monkeypatch.setattr(phone.client.app.state.services.storage, "put", put)
    answer = phone.client.post(url, files=photo)
    assert (answer.status_code, answer.json()["detail"]) == (status, told)
    monkeypatch.undo()
    assert phone.client.post(url, files=photo).status_code == 200


def test_a_photo_nobody_can_place_waits_for_the_person(phone):
    """A shelf without a photo of the whole: the app asks which shelf a close-up shows."""
    place = {"name": "Bedside table", "room": "Bedroom", "rows": [1]}
    added = phone.client.post("/api/units", data={"place": json.dumps(place)}).json()
    unit = next(u for u in phone.snapshot()["units"] if u["id"] == added["unit"])
    shelf = unit["compartments"][0]["id"]

    region = SHELVES["A-1-1"]
    phone.router.shelf, phone.router.regions = START, [region]
    scan = phone.client.post("/api/scans").json()
    url = f"/api/scans/{scan['id']}"
    photo = {"photo": ("p.jpg", START.photo(region), "image/jpeg")}
    capture = phone.client.post(f"{url}/photos", files=photo).json()

    def read() -> dict:
        for _ in range(200):
            (card,) = phone.client.get(url).json()["captures"]
            if card["status"] == "done":
                return card
            time.sleep(0.05)
        raise AssertionError(card)

    waiting = read()
    assert not waiting["placed"] and waiting["found"] > 0
    answer = phone.client.post(f"{url}/photos/{capture['id']}/shelf", json={"shelf": shelf})
    assert answer.status_code == 200, answer.text
    shown = read()
    assert shown["placed"]
    assert ("Dune", "sure") in [(o["title"], o["state"]) for o in shown["spines"]]
    for outline in shown["spines"]:
        assert len(outline["quad"]) == 4
        assert all(-0.05 <= v <= 1.05 for corner in outline["quad"] for v in corner)
    # Reading it once more changes nothing about where it was taken.
    assert phone.client.post(f"{url}/photos/{capture['id']}/shelf", json={}).status_code == 200
    assert read()["shelf"] == shelf
    phone.client.post(f"{url}/finish")
    assert phone.wait_for_scan(scan["id"])["counts"]["new"] == 3
    snapshot = phone.snapshot()
    assert {i["shelf"] for i in snapshot["items"]} == {shelf}
    assert any(i["where"]["spot"].endswith("left") for i in snapshot["items"])


def test_a_photo_that_nothing_came_of_can_still_be_told_what_it_shows(phone):
    """The scan is over, and stays as it is. The photo goes to the next one."""
    place = {"name": "Bedside table", "room": "Bedroom", "rows": [1]}
    phone.client.post("/api/units", data={"place": json.dumps(place)})
    shelf = phone.snapshot()["units"][0]["compartments"][0]["id"]
    many = VirtualShelf(row("A-1-1", "Emma / A", "Lolita / B", "Dune / C", "Mort / D"))
    scan = phone.scan(many, SHELVES["A-1-1"])
    (photo,) = scan["captures"]
    assert scan["status"] == "done" and scan["lost"] == 1 and photo["left"]
    url = f"/api/scans/{scan['id']}"

    said = phone.client.post(f"{url}/photos/{photo['id']}/shelf", json={"shelf": shelf}).json()
    assert said["scan"] != scan["id"]
    assert phone.client.get(url).json()["captures"] == []
    phone.client.post(f"/api/scans/{said['scan']}/finish")
    after = phone.wait_for_scan(said["scan"])
    assert after["counts"]["new"] == 4 and after["lost"] == 0
    used = f"/api/scans/{said['scan']}/photos/{photo['id']}"
    assert phone.client.post(f"{used}/shelf", json={"hand": True}).status_code == 409
    assert phone.client.delete(used).status_code == 409


def test_a_book_is_in_somebodys_hand_when_they_say_so(phone):
    many = VirtualShelf(row("A-1-1", "Emma / A", "Lolita / B", "Dune / C", "Mort / D"))
    scan = phone.scan(many, SHELVES["A-1-1"])
    (photo,) = scan["captures"]
    said = phone.client.post(
        f"/api/scans/{scan['id']}/photos/{photo['id']}/shelf", json={"hand": True}
    ).json()
    (held,) = phone.client.get(f"/api/scans/{said['scan']}").json()["captures"]
    assert held["loose"] == []  # no cover among them: the app asks for its title
    gone = phone.client.delete(f"/api/scans/{said['scan']}/photos/{photo['id']}")
    assert gone.status_code == 200


def test_details_arrive_after_a_scan(phone):
    with phone.client.app.state.services.sessions.begin() as db:
        # Libraries share what the catalogues say, and other tests looked these books up.
        db.execute(text("TRUNCATE work CASCADE"))
    phone.add_bookcase(START)
    for _ in range(100):
        snapshot = phone.snapshot()
        dune = next(w for w in snapshot["works"] if w["title"] == "Dune")
        told = all("about" in w for w in snapshot["works"])
        if snapshot["series"] and told and "cover" in dune:  # the picture comes last
            break
        time.sleep(0.1)
    assert dune["about"] == "What Dune is about, in one line."
    author = next(a for a in snapshot["authors"] if a["id"] == dune["authors"][0])
    assert author["bio"] == "Frank Herbert wrote books."
    (series,) = snapshot["series"]
    assert [(v["title"], "work" in v) for v in series["volumes"]] == [
        ("Dune", True),
        ("Dune Messiah", False),
        ("Children of Dune", False),
    ]
    picture = phone.client.get(f"/media/{dune['cover']}?w=96")
    assert picture.status_code == 200 and picture.headers["content-type"] == "image/webp"
    assert "immutable" in picture.headers["cache-control"]


def test_snapshot_is_only_sent_when_something_changed(phone):
    first = phone.client.get("/api/snapshot")
    plain = phone.client.get("/api/snapshot", headers={"Accept-Encoding": "identity"})
    assert "content-encoding" not in plain.headers and plain.json() == first.json()
    again = phone.client.get("/api/snapshot", headers={"If-None-Match": first.headers["etag"]})
    assert again.status_code == 304 and not again.content
    phone.op("wish", title="Heretics of Dune", authors=["Frank Herbert"])
    later = phone.client.get("/api/snapshot", headers={"If-None-Match": first.headers["etag"]})
    assert later.status_code == 200
    assert later.json()["wishlist"][0]["title"] == "Heretics of Dune"


def test_changes_from_the_phone(phone):
    phone.add_bookcase(START)
    books = by_title(phone.snapshot())
    dune, shelves = books["Dune"], phone.snapshot()["units"][0]["compartments"]

    op = {"id": str(uuid.uuid4()), "kind": "lend", "copy": dune["id"], "to": "Anna"}
    for _ in range(2):  # sent twice after a bad connection
        assert phone.client.post("/api/ops", json={"ops": [op]}).json()["results"][0]["ok"]
    lent = by_title(phone.snapshot())["Dune"]
    assert lent["status"] == "lent" and lent["loan"]["to"] == "Anna"

    assert phone.op("move", copy=dune["id"], shelf=shelves[1]["id"])["ok"]
    snapshot = phone.snapshot()
    item = next(i for i in snapshot["items"] if i.get("copy") == dune["id"])
    assert item["shelf"] == shelves[1]["id"]
    assert by_title(snapshot)["Dune"]["loan"]["to"] == "Anna"  # another place, still not at home

    assert phone.op("reading", work=dune["work"], status="read", rating=5)["ok"]
    assert phone.snapshot()["states"][0]["rating"] == 5
    added = phone.op(
        "add_book",
        book={"source": "manual", "title": "Kringe in 'n Bos", "authors": ["Dalene Matthee"]},
        shelf=shelves[0]["id"],
    )
    assert added["copy"] == by_title(phone.snapshot())["Kringe in 'n Bos"]["id"]
    assert phone.op("remove", copy=added["copy"])["ok"]
    assert "Kringe in 'n Bos" not in by_title(phone.snapshot())
    bad = phone.op("move", copy=str(uuid.uuid4()), shelf=shelves[0]["id"])
    assert not bad["ok"] and "library" in bad["error"]
    history = phone.client.get(f"/api/history/{dune['id']}").json()
    assert [h["kind"] for h in history] == ["moved", "lent", "placed"]


def test_a_tape_measure_corrects_the_size_of_everything(phone):
    phone.add_bookcase(START)
    before = phone.snapshot()
    unit = before["units"][0]
    assert phone.op("measure_unit", unit=unit["id"], width_mm=unit["width"] * 0.9)["ok"]
    after = phone.snapshot()
    resized = after["units"][0]
    assert resized["height"] == pytest.approx(unit["height"] * 0.9, abs=0.2)
    assert resized["appearance"]["measured"] == "tape"
    sizes = {i["id"]: i["box"] for i in before["items"] if i["box"]}
    for item in after["items"]:
        assert item["box"] == pytest.approx([v * 0.9 for v in sizes[item["id"]]], abs=1.1)

    def in_photo(u: dict, x: float, y: float) -> list[float]:
        m = u["photo"]["fromFace"]
        a, b, w = (row[0] * x + row[1] * y + row[2] for row in m)
        return [a / w, b / w]

    x, y = unit["compartments"][0]["polygon"][2]  # still the same spot in the photo
    assert in_photo(resized, x * 0.9, y * 0.9) == pytest.approx(in_photo(unit, x, y), abs=0.5)
    assert not phone.op("measure_unit", unit=str(uuid.uuid4()), width_mm=900)["ok"]


def test_lens_knows_what_we_have_and_what_is_missing(phone):
    phone.add_bookcase(START)
    for _ in range(100):
        if phone.snapshot()["series"]:
            break
        time.sleep(0.1)
    phone.router.lens_books = [
        {"title": "DUNE", "authors": ["Herbert"], "confidence": 0.9},
        {"title": "Dune Messiah", "authors": ["Frank Herbert"], "confidence": 0.9},
        {"title": "Shantaram", "authors": ["G. D. Roberts"], "confidence": 0.9},
    ]
    photo = {"photo": ("shop.jpg", START.photo(ALL), "image/jpeg")}
    books = phone.client.post("/api/lens", files=photo).json()["books"]
    assert [b["verdict"] for b in books] == ["have", "missing", "new"]
    assert books[1]["series"]["number"] == 2 and books[1]["series"]["have"] == [1]


def test_a_barcode_nobody_knows_is_answered_from_the_cover(phone):
    phone.add_bookcase(START)
    phone.router.lens_books = [{"title": "Dune", "authors": ["Frank Herbert"], "confidence": 0.9}]
    isbn, photo = {"isbn": "9780060175405"}, {"photo": ("c.jpg", START.photo(ALL), "image/jpeg")}
    assert phone.client.post("/api/lens", data=isbn).json()["books"] == []
    (book,) = phone.client.post("/api/lens", data=isbn, files=photo).json()["books"]
    assert book["verdict"] == "have"


def test_a_number_is_known_once_the_front_of_its_book_was_photographed(phone):
    phone.add_bookcase(START)
    isbn, front = "9780060175405", {"photo": ("c.jpg", START.photo(ALL), "image/jpeg")}
    phone.router.lens_books = []
    assert phone.client.post("/api/lens", data={"isbn": isbn}, files=front).json()["books"] == []
    phone.router.lens_books = [{"title": "Piranesi", "authors": ["Clarke"], "confidence": 0.9}]
    phone.client.post("/api/lens", data={"number": isbn}, files=front)
    (book,) = phone.client.post("/api/lens", data={"isbn": isbn}).json()["books"]
    assert (book["title"], book["book"]["isbn"]) == ("Piranesi", isbn)


def test_what_was_looked_up_stays_with_the_person(phone):
    phone.add_bookcase(START)
    phone.router.lens_books = [{"title": "Shantaram", "authors": ["Roberts"], "confidence": 0.9}]
    photo = {"photo": ("shop.jpg", picture(610, 470), "image/jpeg")}
    for _ in range(2):  # the same book twice in a row is one question
        phone.client.post("/api/lens", files=photo)
    (look,) = phone.client.get("/api/looks").json()
    assert look["books"][0]["title"] == "Shantaram" and look["at"]
    assert phone.client.get(f"/media/{look['photo']}?w=96").status_code == 200

    phone.router.lens_books = [{"title": "Piranesi", "authors": ["Clarke"], "confidence": 0.9}]
    phone.client.post("/api/lens", files=photo)
    looks = phone.client.get("/api/looks").json()
    assert [b["title"] for one in looks for b in one["books"]] == ["Piranesi", "Shantaram"]

    # Looking for a book of our own on a shelf isn't kept, nor a photo without a book.
    phone.client.post("/api/lens", files=photo, data={"wanted": str(uuid.uuid4())})
    phone.router.lens_books = []
    phone.client.post("/api/lens", files=photo)
    assert len(phone.client.get("/api/looks").json()) == 2

    phone.client.delete(f"/api/looks/{looks[0]['id']}")
    assert phone.client.get(f"/media/{look['photo']}").status_code == 200  # the other still has it
    phone.client.delete("/api/looks")
    assert phone.client.get("/api/looks").json() == []
    assert phone.client.get(f"/media/{look['photo']}").status_code == 404


def test_a_book_that_was_typed_is_in_the_history_too(phone):
    typed = {"title": "Emma", "authors": ["Jane Austen"], "confidence": 1, "verdict": "new"}
    for _ in range(2):
        assert phone.client.post("/api/looks", json={"book": typed}).status_code == 200
    (look,) = phone.client.get("/api/looks").json()
    assert look["books"] == [typed] and not look["photo"]
    assert phone.client.post("/api/looks", json={"book": {"title": ""}}).status_code == 422

    # Typed right after it was photographed, the photo stays.
    phone.router.lens_books = [{"title": "Piranesi", "authors": ["Clarke"], "confidence": 0.9}]
    photo = {"photo": ("shop.jpg", picture(610, 470), "image/jpeg")}
    phone.client.post("/api/lens", files=photo)
    phone.client.post("/api/looks", json={"book": typed | {"title": "Piranesi"}})
    assert [bool(one["photo"]) for one in phone.client.get("/api/looks").json()] == [True, False]


def test_who_looks_up_a_title_goes_before_the_photos(phone):
    """During a scan hundreds of spines wait for Open Library, at one question a second."""
    (found,) = phone.client.get("/api/catalogue", params={"title": "Piranesi"}).json()
    assert found["authors"] == ["Susanna Clarke"]
    assert phone.web.requests[-1].extensions.get("urgent")


def test_the_cover_of_any_book_comes_through_the_server(phone):
    (found,) = phone.client.get("/api/catalogue", params={"title": "Piranesi"}).json()
    front = phone.client.get(found["coverUrl"])
    assert (front.status_code, front.headers["content-type"]) == (200, "image/jpeg")
    assert phone.client.get("/api/cover").status_code == 404
    assert phone.client.get("/api/cover", params={"google": "../x"}).status_code == 422


def test_a_picture_that_cannot_be_opened_is_explained(phone):
    for data in (b"not a picture", START.photo(ALL)[:300]):
        photo = {"photo": ("IMG_1.HEIC", data, "image/heic")}
        for way in ("/api/lens", "/api/ask"):
            answer = phone.client.post(way, files=photo)
            assert answer.status_code == 422 and "can't be opened" in answer.json()["detail"]


def test_librarian_streams_and_remembers(phone):
    phone.add_bookcase(START)
    form = {"text": "Where is Dune?", "conversation": "c1", "voice": "true"}
    answer = phone.client.post("/api/ask", data=form)
    events = [json.loads(line) for line in answer.text.splitlines()]
    text = "".join(e.get("text", "") for e in events)
    assert text == "It's in the study, with Dune. A long one."  # without the working, or [b1]
    assert events[0] == {"doing": "Reading about it"}
    dune = next(w["id"] for w in phone.snapshot()["works"] if w["title"] == "Dune")
    assert events[-1] == {"books": [dune], "done": True}
    assert events.index({"book": dune}) < events.index({"text": ". A long one."})
    told = phone.router.told[-1]
    assert "You are Nell" in told and "read aloud" in told
    places = re.findall(r"^## (Study.*)$", told, re.MULTILINE)
    assert places and not any("Tall bookcase" in p for p in places)  # the only one in the room
    phone.client.post(
        "/api/ask", data={**form, "text": "And who wrote it?", "voice": "", "persona": "sam"}
    )
    heard = str(phone.router.heard[-1])
    assert "They: Where is Dune?" in heard and "Nell: It's in the study" in heard
    assert "only Sam answers" in heard  # he hears it told, as he never said it himself
    assert "You are Sam" in phone.router.told[-1] and "read on a phone" in phone.router.told[-1]


@pytest.mark.parametrize(("dropped", "ending"), [(1, "books"), (2, "error")])
def test_librarian_tries_once_more_when_the_model_drops_the_line(phone, dropped, ending):
    phone.add_bookcase(START)
    phone.router.dropped_calls = dropped
    answer = phone.client.post("/api/ask", data={"text": "Where is Dune?"})
    events = [json.loads(line) for line in answer.text.splitlines()]
    assert ending in events[-1]
    assert sum("done" in e or "error" in e for e in events) == 1


def test_mcp_needs_a_token_and_answers(phone):
    phone.add_bookcase(START)
    call = {
        "jsonrpc": "2.0",
        "id": 1,
        "method": "tools/call",
        "params": {"name": "search_library", "arguments": {"query": "hobbit"}},
    }
    headers = {"Accept": "application/json, text/event-stream"}
    assert phone.client.post("/mcp/", json=call, headers=headers).status_code == 401
    token = phone.client.post("/api/tokens", json={"name": "Open WebUI"}).json()["token"]
    headers["Authorization"] = f"Bearer {token}"
    answer = phone.client.post("/mcp/", json=call, headers=headers)
    assert answer.status_code == 200, answer.text
    assert "The Hobbit" in answer.text and "left section" in answer.text


def test_other_sites_and_other_people_are_kept_out(phone):
    evil = {"Sec-Fetch-Site": "cross-site"}
    assert phone.client.post("/api/scans", headers=evil).status_code == 403
    link = phone.client.post("/api/links", json={"new_person": "Guest"}).json()
    assert link["url"].startswith("https://shelf.test/join#") and "<svg" in link["qr"]
    guest = TestClient(phone.client.app, base_url="https://shelf.test")
    guest.post("/api/join", json={"link": link["url"].split("#")[1], "device": "Guest phone"})
    assert guest.get("/api/snapshot").status_code == 200
    assert guest.post("/api/links", json={}).status_code == 403  # only the owner invites
    devices = phone.client.get("/api/devices").json()
    guest_device = next(d for d in devices if d["person"] == "Guest")
    assert phone.client.delete(f"/api/devices/{guest_device['id']}").status_code == 200
    assert guest.get("/api/snapshot").status_code == 401


def test_a_key_for_another_program_can_only_read(phone):
    answer = phone.client.post("/api/tokens", json={"name": "Open WebUI"}).json()
    assert answer["url"] == "https://shelf.test/mcp/"
    program = TestClient(phone.client.app, base_url="https://shelf.test")
    program.headers["Authorization"] = f"Bearer {answer['token']}"
    assert program.get("/api/snapshot").status_code == 200
    assert program.post("/api/scans").status_code == 403
    assert program.post("/api/ops", json={"ops": []}).status_code == 403


def test_the_queue_starts_again_after_it_stopped(phone, monkeypatch):
    """When the database is restarted the worker dies; photos would wait forever."""
    monkeypatch.setattr(app_module, "WORKER_PAUSE", 0.2)
    connections = text(
        "SELECT pg_terminate_backend(pid) FROM pg_stat_activity"
        " WHERE datname = current_database() AND pid <> pg_backend_pid()"
    )
    with phone.client.app.state.services.sessions() as db:
        db.execute(connections)
    phone.add_bookcase(START)
    assert phone.client.get("/health").status_code == 200


def test_a_picture_of_the_room_is_kept_with_its_bookcase(phone):
    phone.add_bookcase(START)
    unit = phone.snapshot()["units"][0]["id"]

    def send(time: str, of: str, data: bytes = picture(2000, 1600, ".webp")) -> int:
        files = {"photo": ("view.webp", data, "image/webp")}
        url = f"/api/units/{unit}/view/{time}"
        return phone.client.put(url, data={"of": of}, files=files).status_code

    before = phone.snapshot()["revision"]
    assert send("day", "these books") == 200
    once = phone.snapshot()
    assert once["revision"] == before + 1
    assert send("day", "these books") == 200  # the same again is no news
    assert phone.snapshot()["revision"] == once["revision"]
    assert send("evening", "one book less", picture(900, 750)) == 200
    view = phone.snapshot()["units"][0]["view"]
    assert (view["day"]["of"], view["evening"]["of"]) == ("these books", "one book less")
    kept = phone.client.get(f"/media/{view['day']['image']}")
    assert kept.status_code == 200 and Image.open(io.BytesIO(kept.content)).size == (1600, 1280)

    assert send("noon", "these books") == 422
    assert send("day", "") == 422
    assert send("day", "x" * 65) == 422
    assert send("day", "no picture", b"no picture") == 409
    assert phone.snapshot()["units"][0]["view"] == view
    assert phone.client.delete(f"/api/units/{unit}").status_code == 200
    assert send("day", "these books") == 409
    assert phone.snapshot()["units"] == []


def test_pictures_are_private_and_paths_are_safe(phone):
    assert phone.client.get("/media/spines/../../etc/passwd").status_code in (404, 401)
    assert phone.client.get("/media/spines/abc.webp").status_code == 404
    stranger = TestClient(phone.client.app, base_url="https://shelf.test")
    assert stranger.get(f"/media/spines/{'0' * 24}.webp").status_code == 401
    assert stranger.get("/health").json()["status"] == "ok"


@pytest.mark.parametrize("cut_off", [60_000, 0])
def test_a_broken_photo_leaves_no_empty_bookcase_behind(phone, cut_off):
    """The first bytes say how large it is, so that alone proves nothing."""
    place = json.dumps({"name": "Oak", "room": "Study", "rows": [2]})
    photo = {"photo": ("case.jpg", START.overview()[:cut_off], "image/jpeg")}
    answer = phone.client.post("/api/units", data={"place": place, "corners": CORNERS}, files=photo)
    assert answer.status_code == 409 and "photo" in answer.json()["detail"]
    assert phone.snapshot()["units"] == []


@pytest.mark.parametrize(
    "corners",
    [
        [[0, 0], [0, 0], [0, 0], [0, 0]],
        [[0, 0], [1, 1], [1, 0], [0, 1]],
        [[0, 0], [0.5, 0], [1, 0], [0, 1]],
        [[0, 0], [0, 1], [1, 1], [1, 0]],
        [[0, 0], [1, 0], [1, 1]],
        [[0, 0], [1, 0], [float("nan"), 1], [0, 1]],
    ],
    ids=["one point", "crossed", "on a line", "mirrored", "three", "no number"],
)
def test_corners_that_make_no_rectangle_are_refused(phone, corners):
    place = json.dumps({"name": "Oak", "room": "Study", "rows": [2]})
    answer = phone.client.post(
        "/api/units",
        data={"place": place, "corners": json.dumps(corners)},
        files={"photo": ("case.jpg", START.overview(), "image/jpeg")},
    )
    assert answer.status_code == 422 and "corners" in answer.json()["detail"]
    assert phone.snapshot()["units"] == []
