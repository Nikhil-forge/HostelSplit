"""Build the expense CSV, neutralising spreadsheet formula injection."""

import csv
import io
from collections.abc import Iterable, Mapping, Sequence
from datetime import date
from typing import NamedTuple

from app.logic.money import rupees

# A cell starting with one of these can be executed as a formula by Excel or Sheets.
FORMULA_PREFIXES = ("=", "+", "-", "@", "\t", "\r")


class CsvExpense(NamedTuple):
    spent_on: date
    description: str
    category: str
    amount_paise: int
    paid_by: int
    shares: Mapping[int, int]


def neutralize(cell: str) -> str:
    return "'" + cell if cell.startswith(FORMULA_PREFIXES) else cell


def build_csv(members: Sequence[tuple[int, str]], expenses: Iterable[CsvExpense]) -> str:
    """members is [(user_id, name)]; each gets a column holding their share."""
    names = dict(members)
    buffer = io.StringIO()
    writer = csv.writer(buffer)

    def write(cells):
        writer.writerow([neutralize(cell) for cell in cells])

    write(["Date", "Description", "Category", "Amount (INR)", "Paid by"]
          + [name for _, name in members])
    for expense in expenses:
        write(
            [
                expense.spent_on.isoformat(),
                expense.description,
                expense.category,
                rupees(expense.amount_paise),
                names.get(expense.paid_by, ""),
            ]
            + [rupees(expense.shares.get(user_id, 0)) for user_id, _ in members]
        )
    return buffer.getvalue()
