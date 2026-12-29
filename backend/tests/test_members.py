import os
from concurrent.futures import ThreadPoolExecutor

import pytest
from conftest import expense, login, nets, payment


def invite(c, url, h):
    return c.get(url, headers=h).json()["invite_code"]


def test_cannot_leave_or_be_removed_while_money_is_open(world):
    c, a, a_id, b, b_id, url = world
    c.post(url + "/expenses", json=expense(a_id, b_id, amount_paise=1000), headers=a)
    assert c.post(url + "/leave", headers=b).status_code == 409
    assert c.delete(f"{url}/members/{b_id}", headers=a).status_code == 409
    pending = c.post(url + "/settlements", json=payment(b_id, a_id, 500), headers=b).json()
    assert c.post(url + "/leave", headers=b).status_code == 409
    c.post(f"{url}/settlements/{pending['id']}/confirm", headers=a)
    assert c.post(url + "/leave", headers=b).status_code == 204


def test_former_member_loses_access_and_history_is_frozen(world):
    c, a, a_id, b, b_id, url = world
    eid = c.post(url + "/expenses", json=expense(a_id, b_id, amount_paise=1000), headers=a).json()["id"]
    c.post(url + "/settlements", json=payment(b_id, a_id, 500), headers=a)
    code = invite(c, url, a)
    assert c.post(url + "/leave", headers=b).status_code == 204

    assert c.get(url, headers=b).status_code == 404
    assert c.get("/api/groups", headers=b).json() == []
    detail = c.get(url, headers=a).json()
    assert [m["id"] for m in detail["former_members"]] == [b_id]
    assert nets(c, url, a) == {a_id: 0}
    edit = expense(a_id, b_id, participant_ids=[a_id], version=1)
    assert c.put(f"{url}/expenses/{eid}", json=edit, headers=a).status_code == 409
    assert c.delete(f"{url}/expenses/{eid}?version=1", headers=a).status_code == 409
    new = c.post(url + "/expenses", json=expense(a_id, b_id), headers=a)
    assert new.status_code == 422
    assert c.get(url + "/export.csv", headers=a).status_code == 200

    assert c.post(f"/api/invites/{code}/join", headers=b).status_code == 200
    assert c.delete(f"{url}/expenses/{eid}?version=1", headers=a).status_code == 204


def test_only_the_owner_removes_and_resets(world):
    c, a, a_id, b, b_id, url = world
    old = invite(c, url, a)
    assert c.delete(f"{url}/members/{a_id}", headers=b).status_code == 403
    assert c.post(url + "/invite/reset", headers=b).status_code == 403
    assert c.delete(f"{url}/members/{a_id}", headers=a).status_code == 422
    new = c.post(url + "/invite/reset", headers=a).json()["invite_code"]
    x, _ = login(c, "xavier")
    assert new != old
    assert c.post(f"/api/invites/{old}/join", headers=x).status_code == 404

    removed = c.delete(f"{url}/members/{b_id}", headers=a).json()
    assert removed["invite_code"] != new
    assert c.post(f"/api/invites/{new}/join", headers=b).status_code == 404
    assert c.delete(f"{url}/members/{b_id}", headers=a).status_code == 404


def test_ownership_passes_on_and_empty_group_link_dies(world):
    c, a, a_id, b, b_id, url = world
    code = invite(c, url, a)
    assert c.post(url + "/leave", headers=a).status_code == 204
    assert c.get(url, headers=b).json()["owner_id"] == b_id
    assert c.post(url + "/leave", headers=b).status_code == 204
    assert c.post(f"/api/invites/{code}/join", headers=a).status_code == 404


@pytest.mark.skipif(
    not os.environ.get("TEST_DATABASE_URL"), reason="needs PostgreSQL row locks"
)
def test_leaving_while_an_expense_is_added_never_strands_money(world):
    c, a, a_id, b, b_id, url = world
    for _ in range(8):
        with ThreadPoolExecutor(2) as pool:
            added = pool.submit(c.post, url + "/expenses", json=expense(a_id, b_id), headers=a)
            left = pool.submit(c.post, url + "/leave", headers=b)
        codes = (added.result().status_code, left.result().status_code)
        # Exactly one of the two may win.
        assert codes in {(201, 409), (422, 204)}, codes
        if codes[1] == 204:
            break
        for e in c.get(url + "/expenses", headers=a).json():
            c.delete(f"{url}/expenses/{e['id']}?version={e['version']}", headers=a)


def test_only_the_owner_renames_and_deletes(world):
    c, a, _, b, _, url = world
    assert c.put(url, json={"name": "Mine"}, headers=b).status_code == 403
    assert c.delete(url, headers=b).status_code == 403
    assert c.put(url, json={"name": "  "}, headers=a).status_code == 422
    assert c.put(url, json={"name": "Flat 3"}, headers=a).json()["name"] == "Flat 3"


def test_a_group_is_deleted_only_when_settled(world):
    c, a, a_id, b, b_id, url = world
    code = invite(c, url, a)
    c.post(url + "/expenses", json=expense(a_id, b_id, amount_paise=1000), headers=a)
    assert c.delete(url, headers=a).status_code == 409
    c.post(url + "/settlements", json=payment(b_id, a_id, 500), headers=a)
    assert c.delete(url, headers=a).status_code == 204
    for headers in (a, b):
        assert c.get(url, headers=headers).status_code == 404
        assert c.get("/api/groups", headers=headers).json() == []
        assert c.post(f"/api/invites/{code}/join", headers=headers).status_code == 404
