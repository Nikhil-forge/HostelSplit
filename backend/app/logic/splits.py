"""Turn a split request into exact per-person shares. Pure functions, integer paise only."""

from collections.abc import Collection, Sequence


class SplitError(ValueError):
    """The requested split is invalid. The message is shown to the user."""


def equal_split(amount_paise: int, participant_ids: Sequence[int]) -> dict[int, int]:
    """Everyone gets amount // n; the lowest user ids absorb the leftover paise, one each."""
    if not participant_ids:
        raise SplitError("Choose at least one person to split with.")
    if len(set(participant_ids)) != len(participant_ids):
        raise SplitError("The same person is listed twice in the split.")
    base, extra = divmod(amount_paise, len(participant_ids))
    return {
        user_id: base + (1 if position < extra else 0)
        for position, user_id in enumerate(sorted(participant_ids))
    }


def custom_split(amount_paise: int, shares: Sequence[tuple[int, int]]) -> dict[int, int]:
    """Validate explicit (user_id, share_paise) pairs that must add up to the amount."""
    if not shares:
        raise SplitError("Enter a share for at least one person.")
    result = dict(shares)
    if len(result) != len(shares):
        raise SplitError("The same person is listed twice in the split.")
    if any(share < 0 for share in result.values()):
        raise SplitError("Shares cannot be negative.")
    if sum(result.values()) != amount_paise:
        raise SplitError("Shares must add up exactly to the amount.")
    return dict(sorted(result.items()))


def resolve_split(
    split_type: str,
    amount_paise: int,
    participant_ids: Sequence[int] | None,
    shares: Sequence[tuple[int, int]] | None,
    member_ids: Collection[int],
) -> dict[int, int]:
    """Return {user_id: share_paise} for an expense, or raise SplitError."""
    if split_type == "equal":
        result = equal_split(amount_paise, participant_ids or [])
    elif split_type == "custom":
        result = custom_split(amount_paise, shares or [])
    else:
        raise SplitError("Unknown split type.")
    if not set(result) <= set(member_ids):
        raise SplitError("Everyone in the split must be a member of the group.")
    return result
