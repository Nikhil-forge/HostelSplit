import { expect, test } from 'vitest';
import { draftFromExpense, draftToInput, newDraft } from './expense';
import { todayLocal } from './date';

const base = { ...newDraft([1, 2], 1), description: ' Dinner ', amount: '100' };

test('an equal split sends the chosen current members', () => {
  const result = draftToInput({ ...base, participantIds: [2, 1, 99] }, [1, 2]);
  expect(result.ok && result.input.participant_ids).toEqual([1, 2]);
  expect(result.ok && result.input.description).toBe('Dinner');
});

test('custom shares must add up exactly', () => {
  const draft = { ...base, splitType: 'custom' as const, customShares: { 1: '60', 2: '39.99' } };
  expect(draftToInput(draft, [1, 2])).toEqual({ ok: false, error: '₹0.01 is still not assigned.' });
  expect(draftToInput({ ...draft, customShares: { 1: '60', 2: '40' } }, [1, 2]).ok).toBe(true);
});

test('zero amounts and empty splits are refused', () => {
  expect(draftToInput({ ...base, amount: '0' }, [1, 2]).ok).toBe(false);
  expect(draftToInput({ ...base, participantIds: [] }, [1, 2]).ok).toBe(false);
});

test('today is the local calendar date', () => {
  expect(todayLocal(new Date(2026, 0, 5, 0, 30))).toBe('2026-01-05');
});

test('editing drops a zero share left by someone who has gone', () => {
  const draft = draftFromExpense({
    id: 1, description: 'Rent', amount_paise: 100, paid_by: 1, category: 'rent',
    spent_on: '2026-12-29', split_type: 'custom', version: 1, created_by: 1,
    created_at: '', updated_at: '',
    shares: [{ user_id: 1, share_paise: 100 }, { user_id: 3, share_paise: 0 }],
  });
  expect(draftToInput(draft, [1, 2]).ok).toBe(true);
});
