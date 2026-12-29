"""Engine construction for SQLite (local) and PostgreSQL (Neon in production)."""

from sqlalchemy import Engine, create_engine, event

from app.config import is_sqlite


def make_engine(url: str) -> Engine:
    if is_sqlite(url):
        engine = create_engine(url, connect_args={"check_same_thread": False, "timeout": 15})

        @event.listens_for(engine, "connect")
        def _enable_foreign_keys(dbapi_connection, _record):
            dbapi_connection.execute("PRAGMA foreign_keys=ON")

        return engine

    return create_engine(
        url,
        # Neon drops idle connections: test each one before use and retire old ones.
        pool_pre_ping=True,
        pool_recycle=300,
        connect_args={
            "connect_timeout": 15,
            # Server-side prepared statements are unreliable behind transaction poolers.
            "prepare_threshold": None,
        },
    )
