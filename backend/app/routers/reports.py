import csv
import io

from fastapi import APIRouter, Response
from sqlalchemy import select
from sqlalchemy.orm import joinedload

from app.balances import simplify
from app.deps import DbDep, MemberGroup
from app.models import Activity, Expense, User
from app.queries import group_members, net_balances, rupees
from app.schemas import ActivityOut, BalanceOut, BalancesOut, TransferOut

router = APIRouter(prefix="/api/groups/{gid}")


@router.get("/balances")
def balances(group: MemberGroup, db: DbDep) -> BalancesOut:
    names = group_members(db, group.id, include_former=True)
    current = group_members(db, group.id)
    # A former member only appears if something is somehow still open with them.
    net = {u: n for u, n in net_balances(db, group.id).items() if u in current or n}
    return BalancesOut(
        balances=[BalanceOut(user_id=u, name=names[u], net_paise=n) for u, n in net.items()],
        transfers=[
            TransferOut(from_user_id=f, to_user_id=t, amount_paise=a) for f, t, a in simplify(net)
        ],
    )


@router.get("/activity")
def activity(group: MemberGroup, db: DbDep) -> list[ActivityOut]:
    rows = db.execute(
        select(Activity, User.name)
        .join(User, User.id == Activity.actor_id)
        .where(Activity.group_id == group.id)
        .order_by(Activity.id.desc())
        .limit(100)
    )
    return [
        ActivityOut(
            id=a.id, actor_name=name, action=a.action, summary=a.summary, created_at=a.created_at
        )
        for a, name in rows
    ]


def _safe(cell: str) -> str:
    """Stop spreadsheet apps from running a cell as a formula."""
    return "'" + cell if cell.startswith(("=", "+", "-", "@", "\t", "\r")) else cell


@router.get("/export.csv")
def export_csv(group: MemberGroup, db: DbDep) -> Response:
    names = group_members(db, group.id, include_former=True)
    out = io.StringIO()
    writer = csv.writer(out)
    writer.writerow(
        ["Date", "Description", "Category", "Amount (INR)", "Paid by"]
        + [_safe(n) for n in names.values()]
    )
    rows = db.scalars(
        select(Expense)
        .where(Expense.group_id == group.id, Expense.deleted_at.is_(None))
        .options(joinedload(Expense.shares))
        .order_by(Expense.spent_on, Expense.id)
    )
    for e in rows.unique():
        shares = {s.user_id: s.share_paise for s in e.shares}
        writer.writerow(
            [e.spent_on, _safe(e.description), e.category, rupees(e.amount_paise),
             _safe(names[e.paid_by])] + [rupees(shares.get(u, 0)) for u in names]
        )
    # The byte order mark makes Excel read the file as UTF-8.
    return Response(
        "\ufeff" + out.getvalue(),
        media_type="text/csv; charset=utf-8",
        headers={"Content-Disposition": 'attachment; filename="expenses.csv"'},
    )
