"""Request dependencies: database session, signed-in user, group membership."""

from collections.abc import Iterator
from typing import Annotated

from fastapi import Depends, HTTPException, Request
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.config import Settings
from app.models import Group, Membership, User
from app.schemas import MAX_ID
from app.security import read_token

bearer = HTTPBearer(auto_error=False)


def get_settings(request: Request) -> Settings:
    return request.app.state.settings


def get_db(request: Request) -> Iterator[Session]:
    with request.app.state.sessionmaker() as session:
        yield session


SettingsDep = Annotated[Settings, Depends(get_settings)]
DbDep = Annotated[Session, Depends(get_db)]


def current_user(
    settings: SettingsDep,
    db: DbDep,
    credentials: Annotated[HTTPAuthorizationCredentials | None, Depends(bearer)],
) -> User:
    user_id = read_token(credentials.credentials, settings.jwt_secret) if credentials else None
    user = db.get(User, user_id) if user_id and 0 < user_id <= MAX_ID else None
    if user is None:
        raise HTTPException(401, "Please sign in again.", headers={"WWW-Authenticate": "Bearer"})
    return user


CurrentUser = Annotated[User, Depends(current_user)]


def member_group(gid: int, user: CurrentUser, db: DbDep) -> Group:
    """The group in the path, but only for its members. Everyone else gets 404."""
    group = None
    if 0 < gid <= MAX_ID:
        group = db.scalar(
            select(Group)
            .join(Membership, Membership.group_id == Group.id)
            .where(Group.id == gid, Membership.user_id == user.id)
        )
    if group is None:
        raise HTTPException(404, "Group not found.")
    return group


MemberGroup = Annotated[Group, Depends(member_group)]
