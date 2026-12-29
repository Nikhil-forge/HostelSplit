import time

import jwt
import pytest
from conftest import login
from cryptography.hazmat.primitives import serialization
from cryptography.hazmat.primitives.asymmetric import rsa
from google.oauth2 import id_token

KEY = rsa.generate_private_key(public_exponent=65537, key_size=2048)
OTHER_KEY = rsa.generate_private_key(public_exponent=65537, key_size=2048)


@pytest.fixture(autouse=True)
def google_certificates(monkeypatch):
    """Stand in for Google's published keys, so the real verification code runs."""
    public = KEY.public_key().public_bytes(
        serialization.Encoding.PEM, serialization.PublicFormat.SubjectPublicKeyInfo
    )
    monkeypatch.setattr(id_token, "_fetch_certs", lambda request, url: {"k1": public.decode()})


def google_token(key=KEY, **changes):
    now = int(time.time())
    claims = dict(
        iss="https://accounts.google.com", aud="test-client", sub="g-123",
        email="asha@gmail.com", email_verified=True, name="Asha", iat=now, exp=now + 600,
    )
    return jwt.encode(claims | changes, key, algorithm="RS256", headers={"kid": "k1"})


def sign_in(c, token):
    return c.post("/api/auth/google", json={"credential": token})


def test_a_valid_google_token_signs_in_the_same_user_each_time(client):
    first, again = sign_in(client, google_token()), sign_in(client, google_token())
    assert first.status_code == 200
    assert first.json()["user"]["id"] == again.json()["user"]["id"]
    headers = {"Authorization": f"Bearer {first.json()['token']}"}
    assert client.get("/api/me", headers=headers).json()["name"] == "Asha"


@pytest.mark.parametrize(
    "token",
    [
        lambda: google_token(aud="someone-elses-app"),
        lambda: google_token(iss="https://evil.example"),
        lambda: google_token(exp=int(time.time()) - 3600),
        lambda: google_token(email_verified=False),
        lambda: google_token(key=OTHER_KEY),
        lambda: "not-a-token",
    ],
)
def test_bad_google_tokens_are_refused(client, token):
    assert sign_in(client, token()).status_code == 401


def test_forged_session_token_is_refused(client):
    forged = jwt.encode({"sub": "1", "exp": time.time() + 60}, "x" * 40, algorithm="HS256")
    login(client, "asha")
    assert client.get("/api/me", headers={"Authorization": f"Bearer {forged}"}).status_code == 401


def test_too_many_writes_are_slowed_down(client):
    a, _ = login(client, "asha")
    codes = [client.post("/api/groups", json={"name": "g"}, headers=a).status_code for _ in range(61)]
    assert codes.count(201) == 60 and codes[-1] == 429


def test_huge_requests_are_refused(client):
    r = client.post("/api/auth/google", json={"credential": "x" * 200_000})
    assert r.status_code == 413


def test_huge_requests_without_a_length_are_refused(client):
    def chunks():
        yield b'{"credential": "'
        for _ in range(30):
            yield b"x" * 10_000
        yield b'"}'

    headers = {"Content-Type": "application/json"}
    r = client.post("/api/auth/google", content=chunks(), headers=headers)
    assert r.status_code == 413, r.text
