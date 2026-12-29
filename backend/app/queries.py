"""Small database helpers shared by several routers."""

from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app.models import Activity, Expense, Membership, Settlement, User


def group_members(db: Session, group_id: int) -> dict[int, str]:
    """{user_id: name} for every member, ordered by user id."""
    rows = db.execute(
        select(User.id, User.name)
        .join(Membership, Membership.user_id == User.id)
        .where(Membership.group_id == group_id)
        .order_by(User.id)
    )
    return {user_id: name for user_id, name in rows}


def record_activity(db: Session, group_id: int, actor_id: int, action: str, summary: str) -> None:
    """Add to the current transaction; the caller commits it together with the change."""
    db.add(Activity(group_id=group_id, actor_id=actor_id, action=action, summary=summary))


def net_balances(db: Session, group_id: int) -> dict[int, int]:
    """Positive means the member is owed money. Always sums to zero."""
    net = dict.fromkeys(group_members(db, group_id), 0)
    expenses = db.scalars(
        select(Expense)
        .where(Expense.group_id == group_id, Expense.deleted_at.is_(None))
        .options(selectinload(Expense.shares))
    )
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
    return f"{paise // 100}.{paise % 100:02d}"
