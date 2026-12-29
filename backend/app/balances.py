"""Pure money logic. All amounts are integer paise."""


def equal_shares(amount: int, user_ids: list[int]) -> dict[int, int]:
    ids = sorted(user_ids)
    base, extra = divmod(amount, len(ids))
    return {uid: base + (1 if i < extra else 0) for i, uid in enumerate(ids)}


def simplify(net: dict[int, int]) -> list[tuple[int, int, int]]:
    """Greedy: the largest debtor pays the largest creditor. Returns (from, to, amount)."""
    debt = {u: -n for u, n in net.items() if n < 0}
    credit = {u: n for u, n in net.items() if n > 0}
    transfers = []
    while debt and credit:
        d = min(debt, key=lambda u: (-debt[u], u))
        c = min(credit, key=lambda u: (-credit[u], u))
        amount = min(debt[d], credit[c])
        transfers.append((d, c, amount))
        for side, user in ((debt, d), (credit, c)):
            side[user] -= amount
            if not side[user]:
                del side[user]
    return transfers
