from fastapi import APIRouter, HTTPException, Response
from sqlalchemy import delete, select, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, joinedload

from app.balances import equal_shares
from app.deps import CurrentUser, DbDep, MemberGroup
from app.models import Expense, ExpenseShare, utcnow
from app.queries import group_members, record_activity, rupees
from app.schemas import MAX_ID, ExpenseCreateIn, ExpenseIn, ExpenseOut, ExpenseUpdateIn, ShareOut

router = APIRouter(prefix="/api/groups/{gid}/expenses")
STALE = "This expense was changed by someone else. Reload and try again."


def _out(e: Expense) -> ExpenseOut:
    return ExpenseOut(
        shares=[ShareOut(user_id=s.user_id, share_paise=s.share_paise) for s in e.shares],
        **{f: getattr(e, f) for f in ExpenseOut.model_fields if f != "shares"},
    )


def _shares(body: ExpenseIn, members: dict[int, str]) -> dict[int, int]:
    if body.paid_by not in members:
        raise HTTPException(422, "The payer must be a member of this group.")
    if body.split_type == "equal":
        ids = body.participant_ids or []
    else:
        ids = [s.user_id for s in body.shares or []]
    if not ids:
        raise HTTPException(422, "Choose at least one person to split with.")
    if len(ids) != len(set(ids)) or not set(ids) <= set(members):
        raise HTTPException(422, "Each person in the split must be a member, listed once.")
    if body.split_type == "equal":
        return equal_shares(body.amount_paise, ids)
    shares = {s.user_id: s.share_paise for s in body.shares}
    if sum(shares.values()) != body.amount_paise:
        raise HTTPException(422, "The shares must add up to the total amount.")
    return shares


def _find(db: Session, gid: int, eid: int) -> Expense:
    expense = db.get(Expense, eid) if 0 < eid <= MAX_ID else None
    if expense is None or expense.group_id != gid or expense.deleted_at is not None:
        raise HTTPException(404, "Expense not found.")
    return expense


def _claim(db: Session, expense: Expense, version: int, **values) -> None:
    """Change the row only if nobody else changed it first."""
    changed = db.execute(
        update(Expense)
        .where(Expense.id == expense.id, Expense.version == version, Expense.deleted_at.is_(None))
        .values(version=version + 1, updated_at=utcnow(), **values)
        .execution_options(synchronize_session=False)
    )
    if changed.rowcount != 1:
        db.rollback()
        raise HTTPException(409, STALE)


def _require_present(db: Session, gid: int, expense: Expense) -> None:
    """Changing it would move the balance of someone who has already left."""
    involved = {expense.paid_by} | {s.user_id for s in expense.shares if s.share_paise}
    if not involved <= set(group_members(db, gid)):
        raise HTTPException(
            409, "This expense includes someone who has left the group, so it can't be changed."
        )


@router.get("")
def list_expenses(group: MemberGroup, db: DbDep) -> list[ExpenseOut]:
    rows = db.scalars(
        select(Expense)
        .where(Expense.group_id == group.id, Expense.deleted_at.is_(None))
        .options(joinedload(Expense.shares))
        .order_by(Expense.spent_on.desc(), Expense.id.desc())
    )
    return [_out(e) for e in rows.unique()]


@router.post("", status_code=201)
def create_expense(
    body: ExpenseCreateIn, group: MemberGroup, user: CurrentUser, db: DbDep, response: Response
) -> ExpenseOut:
    gid, user_id, name = group.id, user.id, user.name
    key = str(body.client_request_id)
    query = select(Expense).where(
        Expense.group_id == gid, Expense.created_by == user_id, Expense.client_request_id == key
    )

    def repeat() -> ExpenseOut | None:
        existing = db.scalar(query)
        if existing:
            response.status_code = 200
            return _out(existing)
        return None

    if found := repeat():
        return found
    shares = _shares(body, group_members(db, gid))
    expense = Expense(
        group_id=gid,
        created_by=user_id,
        client_request_id=key,
        shares=[ExpenseShare(user_id=u, share_paise=p) for u, p in sorted(shares.items())],
        **body.model_dump(
            include={"description", "amount_paise", "paid_by", "category", "spent_on", "split_type"}
        ),
    )
    db.add(expense)
    record_activity(
        db, gid, user_id, "expense_added",
        f"{name} added {body.description} (₹{rupees(body.amount_paise)})",
    )
    try:
        db.commit()
    except IntegrityError:  # the same request arrived twice at once
        db.rollback()
        if found := repeat():
            return found
        raise
    return _out(expense)


@router.put("/{eid}")
def edit_expense(
    eid: int, body: ExpenseUpdateIn, group: MemberGroup, user: CurrentUser, db: DbDep
) -> ExpenseOut:
    gid, user_id, name = group.id, user.id, user.name
    expense = _find(db, gid, eid)
    _require_present(db, gid, expense)
    members = group_members(db, gid)
    shares = _shares(body, members)

    changes = []
    if expense.description != body.description:
        changes.append(f"name {expense.description} → {body.description}")
    if expense.amount_paise != body.amount_paise:
        changes.append(f"amount ₹{rupees(expense.amount_paise)} → ₹{rupees(body.amount_paise)}")
    if expense.paid_by != body.paid_by:
        changes.append(f"payer {members[expense.paid_by]} → {members[body.paid_by]}")
    if {s.user_id: s.share_paise for s in expense.shares} != shares:
        changes.append("split")
    if expense.category != body.category:
        changes.append(f"category {expense.category} → {body.category}")
    if expense.spent_on != body.spent_on:
        changes.append(f"date {expense.spent_on} → {body.spent_on}")

    fields = {"description", "amount_paise", "paid_by", "category", "spent_on", "split_type"}
    _claim(db, expense, body.version, **body.model_dump(include=fields))
    db.execute(delete(ExpenseShare).where(ExpenseShare.expense_id == eid))
    db.add_all(ExpenseShare(expense_id=eid, user_id=u, share_paise=p) for u, p in shares.items())
    record_activity(
        db, gid, user_id, "expense_edited",
        f"{name} edited {body.description}: {', '.join(changes) or 'no changes'}",
    )
    db.commit()
    db.expire_all()
    return _out(_find(db, gid, eid))


@router.delete("/{eid}", status_code=204)
def delete_expense(
    eid: int, version: int, group: MemberGroup, user: CurrentUser, db: DbDep
) -> Response:
    gid, user_id, name = group.id, user.id, user.name
    expense = _find(db, gid, eid)
    _require_present(db, gid, expense)
    summary = f"{name} deleted {expense.description} (₹{rupees(expense.amount_paise)})"
    if not 0 < version <= MAX_ID:
        raise HTTPException(409, STALE)
    _claim(db, expense, version, deleted_at=utcnow())
    record_activity(db, gid, user_id, "expense_deleted", summary)
    db.commit()
    return Response(status_code=204)
