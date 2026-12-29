"""The real API, except that Google's public keys are replaced with a throwaway test key."""

import sys
import tempfile
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "backend"))

import jwt
import uvicorn
from cryptography.hazmat.primitives import serialization
from cryptography.hazmat.primitives.asymmetric import rsa
from google.oauth2 import id_token

from app.config import load_settings
from app.factory import create_app
from app.models import Base

key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
public = key.public_key().public_bytes(
    serialization.Encoding.PEM, serialization.PublicFormat.SubjectPublicKeyInfo
)
id_token._fetch_certs = lambda request, url: {"e2e": public.decode()}

database = f"sqlite:///{tempfile.mkdtemp()}/e2e.db"
app = create_app(load_settings({"DATABASE_URL": database, "GOOGLE_CLIENT_ID": "e2e-client"}))
Base.metadata.create_all(app.state.engine)


@app.get("/test/token")
def token(name: str):
    now = int(time.time())
    claims = {
        "iss": "https://accounts.google.com", "aud": "e2e-client", "sub": f"e2e-{name}",
        "email": f"{name}@example.com", "email_verified": True, "name": name,
        "iat": now, "exp": now + 600,
    }
    return {"credential": jwt.encode(claims, key, algorithm="RS256", headers={"kid": "e2e"})}


uvicorn.run(app, port=8000, log_level="warning")
