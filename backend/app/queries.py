"""Small database helpers shared by several routers."""

import re

from sqlalchemy import select
from sqlalchemy.orm import Session, joinedload

from app.models import Activity, Expense, Group, Membership, Settlement, User


def group_members(db: Session, group_id: int, include_former: bool = False) -> dict[int, str]:
    """{user_id: name}, ordered by user id. Former members only when asked for."""
    query = (
        select(User.id, User.name)
        .join(Membership, Membership.user_id == User.id)
        .where(Membership.group_id == group_id)
        .order_by(User.id)
    )
    if not include_former:
        query = query.where(Membership.left_at.is_(None))
    return {user_id: name for user_id, name in db.execute(query)}


def find_member_group(db: Session, group_id: int, user_id: int) -> Group | None:
    return db.scalar(
        select(Group)
        .join(Membership, Membership.group_id == Group.id)
        .where(Group.id == group_id, Membership.user_id == user_id, Membership.left_at.is_(None))
        .execution_options(populate_existing=True)
    )


def lock_group(db: Session, group_id: int) -> None:
    """Make changes within one group take turns until commit (PostgreSQL)."""
    db.execute(select(Group.id).where(Group.id == group_id).with_for_update())


def record_activity(db: Session, group_id: int, actor_id: int, action: str, summary: str) -> None:
    """Add to the current transaction; the caller commits it together with the change."""
    db.add(Activity(group_id=group_id, actor_id=actor_id, action=action, summary=summary))


def net_balances(db: Session, group_id: int) -> dict[int, int]:
    """Positive means the member is owed money. Always sums to zero."""
    net = dict.fromkeys(group_members(db, group_id, include_former=True), 0)
    expenses = db.scalars(
        select(Expense)
        .where(Expense.group_id == group_id, Expense.deleted_at.is_(None))
        .options(joinedload(Expense.shares))
    ).unique()
    for expense in expenses:
        net[expense.paid_by] += expense.amount_paise
        for share in expense.shares:
            net[share.user_id] -= share.share_paise
    paid = db.scalars(
        select(Settlement).where(Settlement.group_id == group_id, Settlement.status == "confirmed")
    )
    for s in paid:
        net[s.from_user_id] += s.amount_paise
        net[s.to_user_id] -= s.amount_paise
    return net


def rupees(paise: int) -> str:
    sign = "-" if paise < 0 else ""
    return f"{sign}{abs(paise) // 100}.{abs(paise) % 100:02d}"


def money(paise: int) -> str:
    """For messages people read, with Indian grouping: ₹12,34,567 or ₹500.50."""
    whole, fraction = divmod(abs(paise), 100)
    digits = str(whole)
    head, tail = digits[:-3], digits[-3:]
    if head:
        tail = f"{re.sub(r'(?<=[0-9])(?=(?:[0-9]{2})+$)', ',', head)},{tail}"
    decimals = f".{fraction:02d}" if fraction else ""
    return f"{'-' if paise < 0 else ''}₹{tail}{decimals}"
