"""Request dependencies: database session, signed-in user, group membership."""

from collections.abc import AsyncIterator, Iterator
from typing import Annotated

from fastapi import Depends, HTTPException, Request
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.orm import Session

from app.config import Settings
from app.models import Group, User
from app.queries import find_member_group, lock_group
from app.ratelimit import REQUESTS_PER_USER, WRITES_PER_USER
from app.schemas import MAX_ID
from app.security import read_token

bearer = HTTPBearer(auto_error=False)


def get_settings(request: Request) -> Settings:
    return request.app.state.settings


async def database_slot(request: Request) -> AsyncIterator[None]:
    """Queue here, holding no thread, until a connection is sure to be free."""
    async with request.app.state.database_slots:
        yield


def get_db(request: Request, _slot: Annotated[None, Depends(database_slot)]) -> Iterator[Session]:
    with request.app.state.sessionmaker() as session:
        yield session


SettingsDep = Annotated[Settings, Depends(get_settings)]
DbDep = Annotated[Session, Depends(get_db)]


def current_user(
    request: Request,
    settings: SettingsDep,
    db: DbDep,
    credentials: Annotated[HTTPAuthorizationCredentials | None, Depends(bearer)],
) -> User:
    user_id = read_token(credentials.credentials, settings.jwt_secret) if credentials else None
    user = db.get(User, user_id) if user_id and 0 < user_id <= MAX_ID else None
    if user is None:
        raise HTTPException(401, "Please sign in again.", headers={"WWW-Authenticate": "Bearer"})
    limiter = request.app.state.limiter
    limiter.require(f"user:{user.id}", REQUESTS_PER_USER)
    if request.method not in ("GET", "HEAD"):
        limiter.require(f"write:{user.id}", WRITES_PER_USER)
    return user


CurrentUser = Annotated[User, Depends(current_user)]


def member_group(gid: int, request: Request, user: CurrentUser, db: DbDep) -> Group:
    """The group in the path, but only for its current members. Everyone else gets 404."""
    user_id = user.id
    group = find_member_group(db, gid, user_id) if 0 < gid <= MAX_ID else None
    if group is not None and request.method not in ("GET", "HEAD"):
        lock_group(db, gid)
        # Membership may have changed while we waited for the lock.
        group = find_member_group(db, gid, user_id)
    if group is None:
        raise HTTPException(404, "Group not found.")
    return group


MemberGroup = Annotated[Group, Depends(member_group)]
