// Expense form state, validation and conversion to the API request.
import type { Category, Expense, ExpenseInput, Share, SplitType } from '../api/types';
import { todayLocal } from './date';
import { formatPaise, paiseToInput, parseRupees } from './money';
import { equalShares, previewCustom } from './split';

export interface ExpenseDraft {
  description: string;
  amount: string;
  paidBy: number;
  category: Category;
  spentOn: string;
  splitType: SplitType;
  participantIds: number[];
  customShares: Record<number, string>;
}

export function newDraft(memberIds: number[], userId: number): ExpenseDraft {
  return {
    description: '',
    amount: '',
    paidBy: userId,
    category: 'food',
    spentOn: todayLocal(),
    splitType: 'equal',
    participantIds: [...memberIds],
    customShares: {},
  };
}

export function draftFromExpense(expense: Expense): ExpenseDraft {
  const custom = expense.split_type === 'custom';
  return {
    description: expense.description,
    amount: paiseToInput(expense.amount_paise),
    paidBy: expense.paid_by,
    category: expense.category,
    spentOn: expense.spent_on,
    splitType: expense.split_type,
    participantIds: expense.shares
      .filter((share) => !custom || share.share_paise > 0)
      .map((share) => share.user_id),
    customShares: custom
      ? Object.fromEntries(
          expense.shares
            // A zero share may belong to someone who left, and has no field to remove it.
            .filter((s) => s.share_paise > 0)
            .map((s) => [s.user_id, paiseToInput(s.share_paise)]),
        )
      : {},
  };
}

export type DraftResult = { ok: true; input: ExpenseInput } | { ok: false; error: string };

const fail = (error: string): DraftResult => ({ ok: false, error });

export function draftToInput(draft: ExpenseDraft, memberIds: number[]): DraftResult {
  const description = draft.description.trim();
  if (!description) return fail('Enter a description.');
  if ([...description].length > 120) return fail('Description can be at most 120 characters.');

  const amount = parseRupees(draft.amount);
  if (amount === null) {
    return fail('Enter the amount in rupees, like 250 or 99.50 (at most ₹1,00,00,000).');
  }
  if (amount === 0) return fail('The amount must be more than zero.');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(draft.spentOn)) return fail('Pick a date.');
  if (!memberIds.includes(draft.paidBy)) return fail('Choose who paid.');

  const base = {
    description,
    amount_paise: amount,
    paid_by: draft.paidBy,
    category: draft.category,
    spent_on: draft.spentOn,
  };

  if (draft.splitType === 'equal') {
    const participant_ids = memberIds.filter((id) => draft.participantIds.includes(id));
    if (participant_ids.length === 0) return fail('Choose at least one person to split with.');
    return { ok: true, input: { ...base, split_type: 'equal', participant_ids } };
  }

  const preview = previewCustom(amount, draft.customShares);
  if (preview.invalidIds.length > 0) return fail('Some shares are not valid amounts.');
  const remaining = amount - preview.assignedPaise;
  if (remaining > 0) return fail(`${formatPaise(remaining)} is still not assigned.`);
  if (remaining < 0) return fail(`Shares are ${formatPaise(-remaining)} more than the amount.`);
  return { ok: true, input: { ...base, split_type: 'custom', shares: preview.shares } };
}

const shareKey = (shares: Share[]) =>
  shares
    .filter((share) => share.share_paise > 0)
    .map((share) => `${share.user_id}:${share.share_paise}`)
    .sort()
    .join(',');

/**
 * A repeated client_request_id returns the record from the first attempt. This
 * tells whether that record is what the form is asking for now.
 */
export function matchesInput(saved: Expense, input: ExpenseInput): boolean {
  const wanted =
    input.split_type === 'equal'
      ? equalShares(input.amount_paise, input.participant_ids ?? [])
      : (input.shares ?? []);
  return (
    saved.description === input.description &&
    saved.amount_paise === input.amount_paise &&
    saved.paid_by === input.paid_by &&
    saved.category === input.category &&
    saved.spent_on === input.spent_on &&
    saved.split_type === input.split_type &&
    shareKey(saved.shares) === shareKey(wanted)
  );
}
