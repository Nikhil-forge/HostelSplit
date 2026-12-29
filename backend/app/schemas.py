"""Request and response shapes from CONTRACT.md."""

import re
from datetime import date, datetime
from typing import Annotated, Literal
from uuid import UUID

from pydantic import AfterValidator, BaseModel, BeforeValidator, Field, StringConstraints

from app.models import MAX_AMOUNT_PAISE

MAX_ID = 2_147_483_647
MAX_SPLIT_PEOPLE = 1000


def _storable(value: str) -> str:
    # PostgreSQL cannot store NUL, and lone surrogates cannot be encoded as UTF-8.
    if "\x00" in value or any("\ud800" <= char <= "\udfff" for char in value):
        raise ValueError("contains characters that are not allowed")
    return value


def _iso_date(value: object) -> date:
    if not isinstance(value, str) or not re.fullmatch(r"[0-9]{4}-[0-9]{2}-[0-9]{2}", value):
        raise ValueError("must be a date in YYYY-MM-DD form")
    return date.fromisoformat(value)


def _text(max_length: int):
    return Annotated[
        str,
        StringConstraints(strip_whitespace=True, min_length=1, max_length=max_length),
        AfterValidator(_storable),
    ]


Name = _text(60)
Description = _text(120)
# Strict: floats, numeric strings and booleans are rejected.
Money = Annotated[int, Field(strict=True, gt=0, le=MAX_AMOUNT_PAISE)]
ShareAmount = Annotated[int, Field(strict=True, ge=0, le=MAX_AMOUNT_PAISE)]
DbId = Annotated[int, Field(strict=True, ge=1, le=MAX_ID)]
Version = Annotated[int, Field(strict=True, ge=1, le=MAX_ID)]
IsoDate = Annotated[date, BeforeValidator(_iso_date)]
Category = Literal["food", "travel", "rent", "utilities", "shopping", "other"]
SplitType = Literal["equal", "custom"]
SettlementStatus = Literal["pending", "confirmed", "rejected", "cancelled"]


# --- Requests ---


class GoogleLoginIn(BaseModel):
    credential: Annotated[str, StringConstraints(min_length=1, max_length=8192)]


class DevLoginIn(BaseModel):
    name: Name
    email: Annotated[
        str,
        StringConstraints(
            strip_whitespace=True,
            to_lower=True,
            max_length=250,
            pattern=r"^[^@\s]+@[^@\s]+$",
        ),
        AfterValidator(_storable),
    ]


class GroupIn(BaseModel):
    name: Name


class ShareIn(BaseModel):
    user_id: DbId
    share_paise: ShareAmount


class ExpenseIn(BaseModel):
    description: Description
    amount_paise: Money
    paid_by: DbId
    category: Category
    spent_on: IsoDate
    split_type: SplitType
    participant_ids: Annotated[list[DbId], Field(max_length=MAX_SPLIT_PEOPLE)] | None = None
    shares: Annotated[list[ShareIn], Field(max_length=MAX_SPLIT_PEOPLE)] | None = None


class ExpenseCreateIn(ExpenseIn):
    client_request_id: UUID


class ExpenseUpdateIn(ExpenseIn):
    version: Version


class SettlementIn(BaseModel):
    from_user_id: DbId
    to_user_id: DbId
    amount_paise: Money
    client_request_id: UUID


# --- Responses ---


class UserOut(BaseModel):
    id: int
    name: str
    email: str


class AuthOut(BaseModel):
    token: str
    user: UserOut


class GroupSummaryOut(BaseModel):
    id: int
    name: str
    member_count: int
    your_net_paise: int


class MemberOut(BaseModel):
    id: int
    name: str


class GroupDetailOut(BaseModel):
    id: int
    name: str
    invite_code: str
    owner_id: int
    members: list[MemberOut]
    former_members: list[MemberOut]


class InviteOut(BaseModel):
    group_id: int
    name: str
    member_count: int
    already_member: bool


class ShareOut(BaseModel):
    user_id: int
    share_paise: int


class ExpenseOut(BaseModel):
    id: int
    description: str
    amount_paise: int
    paid_by: int
    category: Category
    spent_on: date
    split_type: SplitType
    shares: list[ShareOut]
    version: int
    created_by: int
    created_at: datetime
    updated_at: datetime


class BalanceOut(BaseModel):
    user_id: int
    name: str
    net_paise: int


class TransferOut(BaseModel):
    from_user_id: int
    to_user_id: int
    amount_paise: int


class BalancesOut(BaseModel):
    balances: list[BalanceOut]
    transfers: list[TransferOut]


class SettlementOut(BaseModel):
    id: int
    from_user_id: int
    to_user_id: int
    amount_paise: int
    status: SettlementStatus
    created_by: int
    created_at: datetime
    resolved_at: datetime | None


class ActivityOut(BaseModel):
    id: int
    actor_name: str
    action: str
    summary: str
    created_at: datetime
