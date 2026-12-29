import uuid
from concurrent.futures import ThreadPoolExecutor

import pytest
from fastapi.testclient import TestClient

from app.balances import equal_shares, simplify
from app.config import ConfigError, load_settings
from app.factory import create_app
from app.models import Base


def test_equal_shares_add_up():
    assert equal_shares(100, [3, 1, 2]) == {1: 34, 2: 33, 3: 33}


def test_simplify_chain():
    assert simplify({1: -100, 2: 0, 3: 100}) == [(1, 3, 100)]


def test_unsafe_production_config_is_refused():
    url = "postgresql://u:p@h/db"
    with pytest.raises(ConfigError):
        load_settings({"DATABASE_URL": url})
    with pytest.raises(ConfigError):
        load_settings({"DATABASE_URL": url, "JWT_SECRET": "x" * 40, "ALLOW_DEV_LOGIN": "true"})


@pytest.fixture
def client(tmp_path):
    import os

    url = os.environ.get("TEST_DATABASE_URL") or f"sqlite:///{tmp_path}/t.db"
    env = {"DATABASE_URL": url, "ALLOW_DEV_LOGIN": "true", "JWT_SECRET": "t" * 40}
    if url.startswith("postgres"):
        env = {"DATABASE_URL": url, "JWT_SECRET": "t" * 40}
    app = create_app(load_settings(env))
    if url.startswith("postgres"):  # dev login is only refused at startup config level
        from app.routers import auth

        app.include_router(auth.dev_router)
    Base.metadata.drop_all(app.state.engine)
    Base.metadata.create_all(app.state.engine)
    with TestClient(app) as c:
        yield c
    app.state.engine.dispose()


def login(c, name):
    r = c.post("/api/auth/dev", json={"name": name, "email": f"{name}@x.in"}).json()
    return {"Authorization": f"Bearer {r['token']}"}, r["user"]["id"]


@pytest.fixture
def world(client):
    a, a_id = login(client, "asha")
    b, b_id = login(client, "bala")
    g = client.post("/api/groups", json={"name": "Room 12"}, headers=a).json()
    client.post(f"/api/invites/{g['invite_code']}/join", headers=b)
    return client, a, a_id, b, b_id, f"/api/groups/{g['id']}"


def expense(a_id, b_id, **extra):
    body = dict(
        description="Dinner", amount_paise=101, paid_by=a_id, category="food",
        spent_on="2026-12-29", split_type="equal", participant_ids=[a_id, b_id],
        client_request_id=str(uuid.uuid4()),
    )
    return body | extra


def nets(c, url, h):
    return {b["user_id"]: b["net_paise"] for b in c.get(url + "/balances", headers=h).json()["balances"]}


def test_outsiders_get_404_everywhere(world):
    c, a, a_id, _, b_id, url = world
    eid = c.post(url + "/expenses", json=expense(a_id, b_id), headers=a).json()["id"]
    x, _ = login(c, "xavier")
    for path in ["", "/expenses", "/balances", "/settlements", "/activity", "/export.csv"]:
        assert c.get(url + path, headers=x).status_code == 404, path
    assert c.post(url + "/expenses", json=expense(a_id, b_id), headers=x).status_code == 404
    assert c.delete(f"{url}/expenses/{eid}?version=1", headers=x).status_code == 404
    assert c.get(url).status_code == 401


def test_repeat_and_stale_version(world):
    c, a, a_id, b, b_id, url = world
    body = expense(a_id, b_id)
    first = c.post(url + "/expenses", json=body, headers=a)
    again = c.post(url + "/expenses", json=body, headers=a)
    assert (first.status_code, again.status_code) == (201, 200)
    assert first.json()["id"] == again.json()["id"]
    assert nets(c, url, a) == {a_id: 50, b_id: -50}

    edit = body | {"amount_paise": 200, "version": 1}
    path = f"{url}/expenses/{first.json()['id']}"
    assert c.put(path, json=edit, headers=b).json()["version"] == 2
    assert c.put(path, json=edit, headers=a).status_code == 409
    assert c.delete(path + "?version=1", headers=a).status_code == 409
    assert c.delete(path + "?version=2", headers=a).status_code == 204
    assert nets(c, url, a) == {a_id: 0, b_id: 0}


def test_bad_input(world):
    c, a, a_id, _, b_id, url = world
    for bad in [
        {"amount_paise": 1.5},
        {"split_type": "custom", "shares": [{"user_id": a_id, "share_paise": 100}]},
        {"participant_ids": [999]},
        {"paid_by": 999},
    ]:
        r = c.post(url + "/expenses", json=expense(a_id, b_id, **bad), headers=a)
        assert r.status_code == 422 and isinstance(r.json()["detail"], str), bad


def test_settlement_flow(world):
    c, a, a_id, b, b_id, url = world
    c.post(url + "/expenses", json=expense(a_id, b_id, amount_paise=1000), headers=a)

    def pay(h):
        body = dict(from_user_id=b_id, to_user_id=a_id, amount_paise=500,
                    client_request_id=str(uuid.uuid4()))
        return c.post(url + "/settlements", json=body, headers=h)

    pending = pay(b).json()
    assert pending["status"] == "pending" and nets(c, url, a)[b_id] == -500
    assert pay(b).status_code == 409 and pay(a).status_code == 409
    path = f"{url}/settlements/{pending['id']}"
    assert c.post(path + "/confirm", headers=b).status_code == 403
    assert c.post(path + "/confirm", headers=a).status_code == 200
    assert c.post(path + "/confirm", headers=a).status_code == 200
    assert c.post(path + "/cancel", headers=b).status_code == 409
    assert nets(c, url, a) == {a_id: 0, b_id: 0}


def test_simultaneous_double_submit(world):
    c, a, a_id, _, b_id, url = world
    body = expense(a_id, b_id)
    with ThreadPoolExecutor(8) as pool:
        results = list(pool.map(lambda _: c.post(url + "/expenses", json=body, headers=a), range(8)))
    assert {r.status_code for r in results} <= {200, 201}
    assert len(c.get(url + "/expenses", headers=a).json()) == 1


def test_csv_formula_is_neutralised(world):
    c, a, a_id, _, b_id, url = world
    c.post(url + "/expenses", json=expense(a_id, b_id, description="=1+1"), headers=a)
    assert "'=1+1" in c.get(url + "/export.csv", headers=a).text
