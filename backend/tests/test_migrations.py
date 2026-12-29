import os
import subprocess
import sys

from sqlalchemy import create_engine, text


def alembic(url, *args):
    env = os.environ | {"DATABASE_URL": url}
    subprocess.run([sys.executable, "-m", "alembic", *args], env=env, check=True, capture_output=True)


def test_upgrading_keeps_existing_groups_and_matches_models(tmp_path):
    url = f"sqlite:///{tmp_path}/m.db"
    alembic(url, "upgrade", "0001")
    engine = create_engine(url)
    with engine.begin() as db:
        db.execute(text("INSERT INTO users (id, sub, email, name, created_at) "
                        "VALUES (1, 's', 'a@x.in', 'A', '2026-01-01')"))
        db.execute(text("INSERT INTO groups (id, name, invite_code, created_by, created_at) "
                        "VALUES (1, 'Room', 'code', 1, '2026-01-01')"))
    alembic(url, "upgrade", "head")
    with engine.connect() as db:
        assert db.execute(text("SELECT owner_id FROM groups")).scalar() == 1
    alembic(url, "check")
    engine.dispose()
