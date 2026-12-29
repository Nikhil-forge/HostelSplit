import secrets

from fastapi import APIRouter, HTTPException, Response
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from app.deps import CurrentUser, DbDep, MemberGroup
from app.models import Group, Membership, Settlement, utcnow
from app.queries import group_members, net_balances, record_activity, rupees
from app.schemas import (
    MAX_ID,
    GroupDetailOut,
    GroupIn,
    GroupSummaryOut,
    InviteOut,
    MemberOut,
)

router = APIRouter(prefix="/api")
MAX_MEMBERS = 50


def _new_code() -> str:
    return secrets.token_urlsafe(16)


def _detail(db: Session, group: Group) -> GroupDetailOut:
    current = group_members(db, group.id)
    everyone = group_members(db, group.id, include_former=True)
    return GroupDetailOut(
        id=group.id,
        name=group.name,
        invite_code=group.invite_code,
        owner_id=group.owner_id,
        members=[MemberOut(id=i, name=n) for i, n in current.items()],
        former_members=[MemberOut(id=i, name=n) for i, n in everyone.items() if i not in current],
    )


@router.get("/groups")
def list_groups(user: CurrentUser, db: DbDep) -> list[GroupSummaryOut]:
    groups = db.scalars(
        select(Group)
        .join(Membership, Membership.group_id == Group.id)
        .where(Membership.user_id == user.id, Membership.left_at.is_(None))
        .order_by(Group.id.desc())
    ).all()
    return [
        GroupSummaryOut(
            id=group.id,
            name=group.name,
            member_count=len(group_members(db, group.id)),
            your_net_paise=net_balances(db, group.id)[user.id],
        )
        for group in groups
    ]


@router.post("/groups", status_code=201)
def create_group(body: GroupIn, user: CurrentUser, db: DbDep) -> GroupDetailOut:
    group = Group(name=body.name, invite_code=_new_code(), created_by=user.id, owner_id=user.id)
    db.add(group)
    db.flush()
    db.add(Membership(group_id=group.id, user_id=user.id))
    record_activity(
        db, group.id, user.id, "group_created", f"{user.name} created the group {group.name}"
    )
    db.commit()
    return _detail(db, group)


def _invited(db: Session, code: str, lock: bool = False) -> Group:
    group = None
    if len(code) <= 32 and code.isascii():
        query = select(Group).where(Group.invite_code == code)
        if lock:
            query = query.with_for_update().execution_options(populate_existing=True)
        group = db.scalar(query)
    if group is None:
        raise HTTPException(404, "This invite link is not valid.")
    return group


def _is_current(membership: Membership | None) -> bool:
    return membership is not None and membership.left_at is None


@router.get("/invites/{code}")
def preview_invite(code: str, user: CurrentUser, db: DbDep) -> InviteOut:
    group = _invited(db, code)
    count = db.scalar(
        select(func.count()).where(Membership.group_id == group.id, Membership.left_at.is_(None))
    )
    return InviteOut(
        group_id=group.id,
        name=group.name,
        member_count=count,
        already_member=_is_current(db.get(Membership, (group.id, user.id))),
    )


@router.post("/invites/{code}/join")
def join(code: str, user: CurrentUser, db: DbDep) -> GroupDetailOut:
    user_id, name = user.id, user.name
    group = _invited(db, code, lock=True)
    membership = db.get(Membership, (group.id, user_id), populate_existing=True)
    if not _is_current(membership):
        if len(group_members(db, group.id)) >= MAX_MEMBERS:
            raise HTTPException(409, f"This group is full ({MAX_MEMBERS} members).")
        if membership is None:
            db.add(Membership(group_id=group.id, user_id=user_id))
        else:
            membership.left_at = None
            membership.joined_at = utcnow()
        record_activity(db, group.id, user_id, "member_joined", f"{name} joined the group")
        db.commit()
    return _detail(db, group)


@router.get("/groups/{gid}")
def get_group(group: MemberGroup, db: DbDep) -> GroupDetailOut:
    return _detail(db, group)


def _require_owner(group: Group, user_id: int) -> None:
    if group.owner_id != user_id:
        raise HTTPException(403, "Only the group owner can do this.")


@router.put("/groups/{gid}")
def rename_group(body: GroupIn, group: MemberGroup, user: CurrentUser, db: DbDep) -> GroupDetailOut:
    user_id, name = user.id, user.name
    _require_owner(group, user_id)
    if body.name != group.name:
        record_activity(
            db, group.id, user_id, "group_renamed",
            f"{name} renamed the group from {group.name} to {body.name}",
        )
        group.name = body.name
        db.commit()
    return _detail(db, group)


@router.delete("/groups/{gid}", status_code=204)
def delete_group(group: MemberGroup, user: CurrentUser, db: DbDep) -> Response:
    """Close the group for everyone. The records stay in the database."""
    user_id, name = user.id, user.name
    _require_owner(group, user_id)
    if any(net_balances(db, group.id).values()):
        raise HTTPException(409, "Someone still owes money. Settle up before deleting the group.")
    pending = db.scalar(
        select(Settlement.id)
        .where(Settlement.group_id == group.id, Settlement.status == "pending")
        .limit(1)
    )
    if pending:
        raise HTTPException(409, "A payment is waiting to be confirmed. Resolve it first.")
    memberships = db.scalars(
        select(Membership).where(Membership.group_id == group.id, Membership.left_at.is_(None))
    )
    for membership in memberships:
        membership.left_at = utcnow()
    group.invite_code = _new_code()  # nobody can join a deleted group
    record_activity(db, group.id, user_id, "group_deleted", f"{name} deleted the group")
    db.commit()
    return Response(status_code=204)


def _depart(db: Session, group_id: int, user_id: int, who: str) -> None:
    """Mark someone as gone, but only once nothing is left to settle with them."""
    net = net_balances(db, group_id)[user_id]
    if net:
        if who == "You":
            state = "still owe" if net < 0 else "are still owed"
        else:
            state = "still owes" if net < 0 else "is still owed"
        raise HTTPException(409, f"{who} {state} ₹{rupees(abs(net))}. Settle up first.")
    pending = db.scalar(
        select(Settlement.id)
        .where(
            Settlement.group_id == group_id,
            Settlement.status == "pending",
            or_(Settlement.from_user_id == user_id, Settlement.to_user_id == user_id),
        )
        .limit(1)
    )
    if pending:
        raise HTTPException(409, "A payment is waiting to be confirmed. Resolve it first.")
    db.get(Membership, (group_id, user_id)).left_at = utcnow()
    db.flush()


@router.post("/groups/{gid}/leave", status_code=204)
def leave(group: MemberGroup, user: CurrentUser, db: DbDep) -> Response:
    user_id, name = user.id, user.name
    _depart(db, group.id, user_id, "You")
    record_activity(db, group.id, user_id, "member_left", f"{name} left the group")
    if group.owner_id == user_id:
        heir = db.scalar(
            select(Membership.user_id)
            .where(Membership.group_id == group.id, Membership.left_at.is_(None))
            .order_by(Membership.joined_at, Membership.user_id)
            .limit(1)
        )
        if heir is None:
            group.invite_code = _new_code()  # nobody left: the old link must stop working
        else:
            group.owner_id = heir
            record_activity(
                db, group.id, user_id, "owner_changed",
                f"{group_members(db, group.id)[heir]} is now the group owner",
            )
    db.commit()
    return Response(status_code=204)


@router.delete("/groups/{gid}/members/{uid}")
def remove_member(uid: int, group: MemberGroup, user: CurrentUser, db: DbDep) -> GroupDetailOut:
    user_id, name = user.id, user.name
    _require_owner(group, user_id)
    if uid == user_id:
        raise HTTPException(422, "Use Leave group to remove yourself.")
    members = group_members(db, group.id)
    if not 0 < uid <= MAX_ID or uid not in members:
        raise HTTPException(404, "Member not found.")
    _depart(db, group.id, uid, members[uid])
    group.invite_code = _new_code()  # otherwise they could walk straight back in
    record_activity(
        db, group.id, user_id, "member_removed",
        f"{name} removed {members[uid]} and reset the invite link",
    )
    db.commit()
    return _detail(db, group)


@router.post("/groups/{gid}/invite/reset")
def reset_invite(group: MemberGroup, user: CurrentUser, db: DbDep) -> GroupDetailOut:
    user_id, name = user.id, user.name
    _require_owner(group, user_id)
    group.invite_code = _new_code()
    record_activity(db, group.id, user_id, "invite_reset", f"{name} reset the invite link")
    db.commit()
    return _detail(db, group)
