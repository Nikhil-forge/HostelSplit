import os
import uuid

import pytest
from fastapi.testclient import TestClient

from app.config import load_settings
from app.factory import create_app
from app.models import Base


@pytest.fixture
def client(tmp_path):
    url = os.environ.get("TEST_DATABASE_URL") or f"sqlite:///{tmp_path}/t.db"
    env = {"DATABASE_URL": url, "JWT_SECRET": "t" * 40, "GOOGLE_CLIENT_ID": "test-client"}
    postgres = url.startswith("postgres")
    if not postgres:
        env["ALLOW_DEV_LOGIN"] = "true"
    app = create_app(load_settings(env))
    if postgres:  # startup refuses dev login on a real database, so add it for tests only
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


def payment(payer, receiver, amount):
    return dict(from_user_id=payer, to_user_id=receiver, amount_paise=amount,
                client_request_id=str(uuid.uuid4()))


def nets(c, url, h):
    rows = c.get(url + "/balances", headers=h).json()["balances"]
    return {b["user_id"]: b["net_paise"] for b in rows}
