import secrets

from fastapi import APIRouter, HTTPException
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.deps import CurrentUser, DbDep, MemberGroup
from app.models import Group, Membership
from app.queries import group_members, net_balances, record_activity
from app.schemas import GroupDetailOut, GroupIn, GroupSummaryOut, InviteOut, MemberOut

router = APIRouter(prefix="/api")


def _detail(db: Session, group: Group) -> GroupDetailOut:
    members = [MemberOut(id=i, name=n) for i, n in group_members(db, group.id).items()]
    return GroupDetailOut(
        id=group.id, name=group.name, invite_code=group.invite_code, members=members
    )


@router.get("/groups")
def list_groups(user: CurrentUser, db: DbDep) -> list[GroupSummaryOut]:
    groups = db.scalars(
        select(Group)
        .join(Membership, Membership.group_id == Group.id)
        .where(Membership.user_id == user.id)
        .order_by(Group.id.desc())
    ).all()
    result = []
    for group in groups:
        net = net_balances(db, group.id)
        result.append(
            GroupSummaryOut(
                id=group.id, name=group.name, member_count=len(net), your_net_paise=net[user.id]
            )
        )
    return result


@router.post("/groups", status_code=201)
def create_group(body: GroupIn, user: CurrentUser, db: DbDep) -> GroupDetailOut:
    group = Group(name=body.name, invite_code=secrets.token_urlsafe(16), created_by=user.id)
    db.add(group)
    db.flush()
    db.add(Membership(group_id=group.id, user_id=user.id))
    record_activity(
        db, group.id, user.id, "group_created", f"{user.name} created the group {group.name}"
    )
    db.commit()
    return _detail(db, group)


def _invited(db: Session, code: str) -> Group:
    group = None
    if len(code) <= 32 and code.isascii():
        group = db.scalar(select(Group).where(Group.invite_code == code))
    if group is None:
        raise HTTPException(404, "This invite link is not valid.")
    return group


@router.get("/invites/{code}")
def preview_invite(code: str, user: CurrentUser, db: DbDep) -> InviteOut:
    group = _invited(db, code)
    count = db.scalar(select(func.count()).where(Membership.group_id == group.id))
    return InviteOut(
        group_id=group.id,
        name=group.name,
        member_count=count,
        already_member=db.get(Membership, (group.id, user.id)) is not None,
    )


@router.post("/invites/{code}/join")
def join(code: str, user: CurrentUser, db: DbDep) -> GroupDetailOut:
    group = _invited(db, code)
    user_id, name = user.id, user.name
    if db.get(Membership, (group.id, user_id)) is None:
        db.add(Membership(group_id=group.id, user_id=user_id))
        record_activity(db, group.id, user_id, "member_joined", f"{name} joined the group")
        try:
            db.commit()
        except IntegrityError:  # joined twice at once
            db.rollback()
            group = _invited(db, code)
    return _detail(db, group)


@router.get("/groups/{gid}")
def get_group(group: MemberGroup, db: DbDep) -> GroupDetailOut:
    return _detail(db, group)
