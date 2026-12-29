"""Our own session tokens, and verification of Google ID tokens."""

from datetime import timedelta

import jwt
import requests
from google.auth.transport.requests import Request as GoogleRequest
from google.oauth2 import id_token

from app.models import utcnow

ALGORITHM = "HS256"
TOKEN_LIFETIME = timedelta(days=30)

_google_session = requests.Session()


def create_token(user_id: int, secret: str) -> str:
    now = utcnow()
    payload = {"sub": str(user_id), "iat": now, "exp": now + TOKEN_LIFETIME}
    return jwt.encode(payload, secret, algorithm=ALGORITHM)


def read_token(token: str, secret: str) -> int | None:
    """Return the user id, or None if the token is invalid or expired."""
    try:
        payload = jwt.decode(
            token, secret, algorithms=[ALGORITHM], options={"require": ["exp", "sub"]}
        )
        return int(payload["sub"])
    except (jwt.InvalidTokenError, ValueError):
        return None


def verify_google_credential(credential: str, client_id: str) -> dict:
    """Check signature, expiry, issuer and audience. Raises ValueError or GoogleAuthError."""
    if not client_id:
        # google-auth skips the audience check for an empty audience, so never call it that way.
        raise RuntimeError("GOOGLE_CLIENT_ID is not configured")
    return id_token.verify_oauth2_token(
        credential,
        GoogleRequest(session=_google_session),
        audience=client_id,
        clock_skew_in_seconds=10,
    )
