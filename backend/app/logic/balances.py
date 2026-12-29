"""Net balances and debt simplification. Pure functions, integer paise only."""

from collections import defaultdict
from collections.abc import Iterable, Mapping
from typing import NamedTuple


class ExpenseEntry(NamedTuple):
    paid_by: int
    amount_paise: int
    shares: Mapping[int, int]


class SettlementEntry(NamedTuple):
    """A confirmed settlement."""

    from_user_id: int
    to_user_id: int
    amount_paise: int


class Transfer(NamedTuple):
    from_user_id: int
    to_user_id: int
    amount_paise: int


def net_balances(
    member_ids: Iterable[int],
    expenses: Iterable[ExpenseEntry],
    settlements: Iterable[SettlementEntry],
) -> dict[int, int]:
    """net = paid - own shares + settlements sent - settlements received.

    Positive means the person is owed money. The values always sum to zero.
    """
    nets: defaultdict[int, int] = defaultdict(int, {user_id: 0 for user_id in member_ids})
    for expense in expenses:
        nets[expense.paid_by] += expense.amount_paise
        for user_id, share in expense.shares.items():
            nets[user_id] -= share
    for settlement in settlements:
        nets[settlement.from_user_id] += settlement.amount_paise
        nets[settlement.to_user_id] -= settlement.amount_paise
    return dict(nets)


def simplify_debts(nets: Mapping[int, int]) -> list[Transfer]:
    """Greedy: the largest debtor pays the largest creditor, ties broken by lower user id.

    Each transfer settles at least one person and the last settles two, so there are
    at most len(nets) - 1 transfers.
    """
    if sum(nets.values()) != 0:
        raise ValueError("Balances must sum to zero.")
    remaining = {user_id: net for user_id, net in nets.items() if net != 0}
    transfers = []
    while remaining:
        debtor = min(remaining, key=lambda u: (remaining[u], u))
        creditor = min(remaining, key=lambda u: (-remaining[u], u))
        amount = min(-remaining[debtor], remaining[creditor])
        transfers.append(Transfer(debtor, creditor, amount))
        remaining[debtor] += amount
        remaining[creditor] -= amount
        for user_id in (debtor, creditor):
            if remaining[user_id] == 0:
                del remaining[user_id]
    return transfers
