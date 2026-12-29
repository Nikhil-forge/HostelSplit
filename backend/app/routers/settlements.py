from fastapi import APIRouter, HTTPException, Response
from sqlalchemy import select, update
from sqlalchemy.exc import IntegrityError

from app.deps import CurrentUser, DbDep, MemberGroup
from app.models import Settlement, utcnow
from app.queries import group_members, record_activity, rupees
from app.schemas import MAX_ID, SettlementIn, SettlementOut

router = APIRouter(prefix="/api/groups/{gid}/settlements")
PENDING_EXISTS = "A payment between these two is already waiting to be confirmed."
ACTIONS = {"confirm": "confirmed", "reject": "rejected", "cancel": "cancelled"}


def _out(s: Settlement) -> SettlementOut:
    return SettlementOut(**{f: getattr(s, f) for f in SettlementOut.model_fields})


@router.get("")
def list_settlements(group: MemberGroup, db: DbDep) -> list[SettlementOut]:
    rows = db.scalars(
        select(Settlement).where(Settlement.group_id == group.id).order_by(Settlement.id.desc())
    )
    return [_out(s) for s in rows]


@router.post("", status_code=201)
def create_settlement(
    body: SettlementIn, group: MemberGroup, user: CurrentUser, db: DbDep, response: Response
) -> SettlementOut:
    gid, me, name = group.id, user.id, user.name
    key = str(body.client_request_id)
    query = select(Settlement).where(
        Settlement.group_id == gid,
        Settlement.created_by == me,
        Settlement.client_request_id == key,
    )

    def repeat() -> SettlementOut | None:
        existing = db.scalar(query)
        if existing:
            response.status_code = 200
            return _out(existing)
        return None

    if found := repeat():
        return found
    members = group_members(db, gid)
    payer, receiver = body.from_user_id, body.to_user_id
    if payer == receiver or payer not in members or receiver not in members:
        raise HTTPException(422, "Choose two different members of this group.")
    if me not in (payer, receiver):
        raise HTTPException(422, "You can only record payments you made or received.")
    # A pending "I paid" plus a separate "I received" would count the same money twice.
    if db.scalar(
        select(Settlement.id).where(
            Settlement.group_id == gid,
            Settlement.from_user_id == payer,
            Settlement.to_user_id == receiver,
            Settlement.status == "pending",
        )
    ):
        raise HTTPException(409, PENDING_EXISTS)

    received = me == receiver
    settlement = Settlement(
        group_id=gid,
        from_user_id=payer,
        to_user_id=receiver,
        amount_paise=body.amount_paise,
        status="confirmed" if received else "pending",
        resolved_at=utcnow() if received else None,
        created_by=me,
        client_request_id=key,
    )
    db.add(settlement)
    record_activity(
        db, gid, me, "settlement_recorded",
        f"{name} recorded that {members[payer]} paid {members[receiver]} "
        f"₹{rupees(body.amount_paise)}",
    )
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        if found := repeat():
            return found
        raise HTTPException(409, PENDING_EXISTS) from None
    return _out(settlement)


@router.post("/{sid}/{action}")
def act(
    sid: int, action: str, group: MemberGroup, user: CurrentUser, db: DbDep
) -> SettlementOut:
    gid, me, name = group.id, user.id, user.name
    status = ACTIONS.get(action)
    s = db.get(Settlement, sid) if 0 < sid <= MAX_ID else None
    if status is None or s is None or s.group_id != gid:
        raise HTTPException(404, "Payment not found.")
    allowed = s.from_user_id if action == "cancel" else s.to_user_id
    if me != allowed:
        who = "payer can cancel" if action == "cancel" else f"receiver can {action}"
        raise HTTPException(403, f"Only the {who} this payment.")

    changed = db.execute(
        update(Settlement)
        .where(Settlement.id == sid, Settlement.status == "pending")
        .values(status=status, resolved_at=utcnow())
        .execution_options(synchronize_session=False)
    )
    if changed.rowcount == 1:
        record_activity(
            db, gid, me, f"settlement_{status}",
            f"{name} {status} a payment of ₹{rupees(s.amount_paise)}",
        )
        db.commit()
    else:
        db.rollback()
    db.refresh(s)
    if s.status != status:
        raise HTTPException(409, f"This payment was already {s.status}.")
    return _out(s)
