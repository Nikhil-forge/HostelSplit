import type { Category, Expense } from '../api/types';

export const CATEGORIES: { value: Category; label: string }[] = [
  { value: 'food', label: 'Food' },
  { value: 'travel', label: 'Travel' },
  { value: 'rent', label: 'Rent' },
  { value: 'utilities', label: 'Utilities' },
  { value: 'shopping', label: 'Shopping' },
  { value: 'other', label: 'Other' },
];

export const categoryLabel = (category: Category) =>
  CATEGORIES.find((entry) => entry.value === category)?.label ?? category;

export interface CategorySpend {
  category: Category;
  label: string;
  totalPaise: number;
  yourPaise: number;
  /** Share of the group total, 0 to 100. For display only. */
  percent: number;
}

export function spendingByCategory(expenses: Expense[], userId: number) {
  const totals = new Map<Category, { totalPaise: number; yourPaise: number }>();
  let totalPaise = 0;
  let yourPaise = 0;

  for (const expense of expenses) {
    const yours = expense.shares.find((share) => share.user_id === userId)?.share_paise ?? 0;
    const entry = totals.get(expense.category) ?? { totalPaise: 0, yourPaise: 0 };
    entry.totalPaise += expense.amount_paise;
    entry.yourPaise += yours;
    totals.set(expense.category, entry);
    totalPaise += expense.amount_paise;
    yourPaise += yours;
  }

  const rows: CategorySpend[] = [...totals]
    .map(([category, sums]) => ({
      category,
      label: categoryLabel(category),
      ...sums,
      percent: (sums.totalPaise / totalPaise) * 100,
    }))
    .sort((a, b) => b.totalPaise - a.totalPaise);

  return { rows, totalPaise, yourPaise };
}
