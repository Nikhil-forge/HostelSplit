"""Settings read from the environment, including the startup safety checks."""

import os
from collections.abc import Mapping
from dataclasses import dataclass

DEFAULT_DATABASE_URL = "sqlite:///./dev.db"
DEFAULT_CORS_ORIGINS = "http://localhost:5173"
DEV_JWT_SECRET = "dev-only-insecure-jwt-secret-never-use-in-production"
MIN_SECRET_LENGTH = 32


class ConfigError(RuntimeError):
    """The configuration is unsafe, so the app must not start."""


@dataclass(frozen=True)
class Settings:
    database_url: str
    jwt_secret: str
    google_client_id: str
    cors_origins: tuple[str, ...]
    allow_dev_login: bool


# Each of these hosts sets its variable automatically.
HOSTING_VARIABLES = ("RENDER", "VERCEL", "RAILWAY_ENVIRONMENT_NAME")


def normalize_database_url(url: str) -> str:
    """Apply the default and point plain PostgreSQL URLs at the psycopg 3 driver."""
    url = url.strip() or DEFAULT_DATABASE_URL
    for prefix in ("postgres://", "postgresql://"):
        if url.startswith(prefix):
            return "postgresql+psycopg://" + url.removeprefix(prefix)
    return url


def is_sqlite(url: str) -> bool:
    return url.startswith("sqlite")


def load_settings(env: Mapping[str, str] | None = None) -> Settings:
    env = os.environ if env is None else env
    database_url = normalize_database_url(env.get("DATABASE_URL", ""))
    jwt_secret = env.get("JWT_SECRET", "").strip()
    allow_dev_login = env.get("ALLOW_DEV_LOGIN", "").strip().lower() in {"1", "true", "yes", "on"}

    if not is_sqlite(database_url):
        if jwt_secret in ("", DEV_JWT_SECRET) or len(jwt_secret) < MIN_SECRET_LENGTH:
            raise ConfigError(
                f"JWT_SECRET must be set to a random string of at least {MIN_SECRET_LENGTH} "
                "characters when the database is not SQLite."
            )
        if allow_dev_login:
            raise ConfigError("ALLOW_DEV_LOGIN must not be true when the database is not SQLite.")
    elif any(env.get(name) for name in HOSTING_VARIABLES):
        # Hosted disks are not permanent, and SQLite would also allow the public dev secret.
        raise ConfigError("DATABASE_URL must point to PostgreSQL on a hosting service.")

    origins = env.get("CORS_ORIGINS", "").strip() or DEFAULT_CORS_ORIGINS
    return Settings(
        database_url=database_url,
        jwt_secret=jwt_secret or DEV_JWT_SECRET,
        google_client_id=env.get("GOOGLE_CLIENT_ID", "").strip(),
        cors_origins=tuple(o.strip().rstrip("/") for o in origins.split(",") if o.strip()),
        allow_dev_login=allow_dev_login,
    )
