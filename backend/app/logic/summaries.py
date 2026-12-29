"""Human-readable activity lines. Each one reads naturally after the actor's name."""

from collections.abc import Mapping
from datetime import date
from typing import NamedTuple

from app.logic.money import rupees


class ExpenseFacts(NamedTuple):
    description: str
    amount_paise: int
    paid_by: int
    category: str
    spent_on: date
    split_type: str
    shares: Mapping[int, int]


def money(paise: int) -> str:
    return f"₹{rupees(paise)}"


def group_created(name: str) -> str:
    return f'created the group "{name}"'


def member_joined() -> str:
    return "joined the group"


def expense_added(description: str, amount_paise: int) -> str:
    return f'added "{description}" ({money(amount_paise)})'


def expense_deleted(description: str, amount_paise: int) -> str:
    return f'deleted "{description}" ({money(amount_paise)})'


def expense_edited(old: ExpenseFacts, new: ExpenseFacts, names: Mapping[int, str]) -> str:
    changes = []
    if old.description != new.description:
        changes.append(f'description "{old.description}" -> "{new.description}"')
    if old.amount_paise != new.amount_paise:
        changes.append(f"amount {money(old.amount_paise)} -> {money(new.amount_paise)}")
    if old.paid_by != new.paid_by:
        changes.append(f"paid by {names.get(old.paid_by)} -> {names.get(new.paid_by)}")
    if old.category != new.category:
        changes.append(f"category {old.category} -> {new.category}")
    if old.spent_on != new.spent_on:
        changes.append(f"date {old.spent_on.isoformat()} -> {new.spent_on.isoformat()}")
    if old.split_type != new.split_type:
        changes.append(f"split {old.split_type} -> {new.split_type}")
    elif set(old.shares) != set(new.shares):
        changes.append("people in the split changed")
    elif new.split_type == "custom" and dict(old.shares) != dict(new.shares):
        changes.append("shares changed")
    detail = ", ".join(changes) if changes else "no changes"
    return f'edited "{new.description}": {detail}'


def settlement(verb: str, amount_paise: int, from_name: str, to_name: str) -> str:
    """verb is one of recorded, confirmed, rejected, cancelled."""
    return f"{verb} a payment of {money(amount_paise)} from {from_name} to {to_name}"
