"""Getting in with a link, once, and out again; and staying out of other people's libraries."""

from __future__ import annotations

from concurrent.futures import ThreadPoolExecutor
from datetime import timedelta

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select, text

from shelf.db.models import AccessToken, TokenKind
from shelf.services import access
from tests.services.test_ops import Home, server, signed_in

pytestmark = pytest.mark.db


@pytest.fixture
def home(sessions):
    return Home(sessions)


def link_for(home: Home) -> str:
    with home.sessions.begin() as db:
        return access.sign_in_link(db, home.library, home.user)


def join(home: Home, link: str) -> str:
    with home.sessions.begin() as db:
        return access.join(db, link, "Phone")


# ------------------------------------------------------------------------------- links


def test_a_link_lets_one_phone_in_and_no_other(home):
    link = link_for(home)
    phone = join(home, link)
    with pytest.raises(access.AccessDenied, match="ask for a new one"):
        join(home, link)
    with home.sessions.begin() as db:
        visitor = access.recognise(db, phone, TokenKind.DEVICE)
    assert (visitor.user_id, visitor.library_id) == (home.user, home.library)


@pytest.mark.parametrize(("hours", "welcome"), [(23, True), (25, False)])
def test_a_link_works_for_a_day(home, hours, welcome):
    link = link_for(home)
    with home.sessions.begin() as db:
        row = db.scalars(select(AccessToken).where(AccessToken.library_id == home.library)).one()
        row.expires_at -= timedelta(hours=hours)
    if welcome:
        assert join(home, link)
    else:
        with pytest.raises(access.AccessDenied, match="expired"):
            join(home, link)


def test_two_phones_that_open_a_link_at_the_same_moment(home):
    link = link_for(home)
    with home.sessions() as first, ThreadPoolExecutor(1) as tablet:
        assert access.join(first, link, "Phone")
        second = tablet.submit(join, home, link)
        home.until_waiting(second)
        first.commit()
        with pytest.raises(access.AccessDenied):
            second.result()


def test_a_copy_of_the_database_lets_nobody_in(home):
    link = link_for(home)
    phone = join(home, link)
    with home.sessions() as db:
        rows = db.scalars(text("SELECT to_jsonb(t)::text FROM access_token t")).all()
    kept = [row for row in rows if str(home.library) in row]
    assert len(kept) == 2
    assert not any(secret in row for row in kept for secret in (link, phone))


# ---------------------------------------------------------------------- phones and tokens


@pytest.fixture
def client(database_url, tmp_path):
    with server(database_url, tmp_path) as client:
        yield client


def gets_in(client: TestClient, key: str) -> bool:
    """Whether a key opens the library, whichever way it is shown."""
    ways = {"Authorization": f"Bearer {key}"}, {"Cookie": f"shelf_device={key}"}
    answers = {TestClient(client.app).get("/api/snapshot", headers=w).status_code for w in ways}
    assert answers <= {200, 401}
    return 200 in answers


def test_a_phone_that_signs_out_is_out_and_the_tablet_stays(client, home):
    phone, tablet = signed_in(client, home), signed_in(client, home)
    key = phone.cookies["shelf_device"]
    assert gets_in(client, key)
    assert len(tablet.get("/api/devices").json()) == 2

    assert phone.post("/api/leave").status_code == 200
    assert phone.get("/api/snapshot").status_code == 401
    assert not gets_in(client, key)  # also when somebody kept the cookie
    assert tablet.get("/api/snapshot").status_code == 200
    (left,) = tablet.get("/api/devices").json()
    assert left["this"]


def test_a_token_for_another_program_can_be_withdrawn(client, home):
    phone = signed_in(client, home)
    token = phone.post("/api/tokens", json={"name": "Reading list"}).json()["token"]
    assert gets_in(client, token)
    entry = next(d for d in phone.get("/api/devices").json() if d["name"] == "Reading list")
    assert phone.delete(f"/api/devices/{entry['id']}").status_code == 200
    assert not gets_in(client, token)


def test_a_link_opens_nothing_by_itself(client, home):
    """It ends up in browser histories and chats; only the phone's own key is worth something."""
    link = link_for(home)
    assert not gets_in(client, link)
    key = signed_in(client, home).cookies["shelf_device"]
    again = TestClient(client.app).post("/api/join", json={"link": key})
    assert again.status_code == 403


def test_an_owner_is_only_owner_at_home(client, home, sessions):
    others = Home(sessions)
    phone, theirs = signed_in(client, home), signed_in(client, others)
    (device,) = theirs.get("/api/devices").json()
    assert device["id"] not in {d["id"] for d in phone.get("/api/devices").json()}
    assert phone.delete(f"/api/devices/{device['id']}").status_code == 404
    assert phone.post("/api/links", json={"person": str(others.user)}).status_code == 404
    assert theirs.get("/api/snapshot").json()["library"]["id"] == str(others.library)
    assert phone.get("/api/snapshot").json()["library"]["id"] == str(home.library)


def test_a_guest_cannot_send_the_owner_away(client, home):
    owner, guest = signed_in(client, home), signed_in(client, home, home.guest())
    (device, _) = owner.get("/api/devices").json()
    assert device["this"]
    assert guest.delete(f"/api/devices/{device['id']}").status_code == 403
    assert guest.post("/api/tokens", json={"name": "Mine"}).status_code == 403
    assert owner.get("/api/snapshot").status_code == 200


@pytest.mark.parametrize("address", ["https://shelf.test", "http://shelf.test"])
def test_a_phone_stays_signed_in_with_and_without_https(client, home, address):
    phone = TestClient(client.app, base_url=address)
    assert phone.post("/api/join", json={"link": link_for(home)}).status_code == 200
    assert phone.get("/api/snapshot").status_code == 200


def test_a_phone_that_is_used_is_never_signed_out_by_the_calendar(client, home):
    phone = signed_in(client, home)
    first = phone.get("/api/snapshot")
    again = phone.get("/api/snapshot", headers={"If-None-Match": first.headers["etag"]})
    assert (first.status_code, again.status_code) == (200, 304)
    for answer in (first, again):
        assert f"max-age={365 * 24 * 3600}" in answer.headers["set-cookie"].lower()
    assert phone.get("/api/snapshot").status_code == 200


def test_an_invitation_leads_to_the_address_people_use(client, home):
    """The server sits behind a proxy that knows the real name."""
    proxy = {"X-Forwarded-Proto": "https", "X-Forwarded-Host": "books.home.test"}
    phone = signed_in(client, home)
    invitation = phone.post("/api/links", json={"new_person": "Guest"}, headers=proxy).json()
    address, link = invitation["url"].split("#")
    assert address == "https://books.home.test/join"
    guest = TestClient(client.app).post("/api/join", json={"link": link})
    assert guest.json()["name"] == "Guest"
    assert "Guest" in {p["name"] for p in phone.get("/api/snapshot").json()["people"]}


def test_a_person_has_a_name(client, home):
    phone = signed_in(client, home)
    people = home.see()["people"]
    assert phone.post("/api/links", json={"new_person": "  "}).status_code == 422
    assert home.see()["people"] == people
    assert phone.post("/api/links", json={"new_person": " Anna "}).status_code == 200
    assert "Anna" in [p["name"] for p in home.see()["people"]]
