import { useRef, useState } from 'react';
import { errorText, hasStatus, isUncertain } from '../api/client';
import { api } from '../api/endpoints';
import type { Expense, Member } from '../api/types';
import { draftFromExpense, draftToInput, matchesInput, newDraft } from '../lib/expense';
import type { ExpenseDraft } from '../lib/expense';
import { parseRupees } from '../lib/money';
import { newRequestId } from '../lib/requestId';
import { equalShares, previewCustom } from '../lib/split';
import { useSubmit } from './useSubmit';

export interface ExpenseFormOptions {
  groupId: number;
  members: Member[];
  userId: number;
  /** Null when adding. */
  expense: Expense | null;
  reload: () => Promise<void>;
  onDone: () => void;
  onNotice: (message: string) => void;
}

export function useExpenseForm(options: ExpenseFormOptions) {
  const { groupId, members, userId, expense, reload, onDone, onNotice } = options;
  const memberIds = members.map((member) => member.id);

  // Frozen when the form opens: the version sent must be the one the user saw.
  const [original] = useState(expense);
  const [draft, setDraft] = useState<ExpenseDraft>(() =>
    original ? draftFromExpense(original) : newDraft(memberIds, userId),
  );
  // One id for this form until it succeeds, so retries cannot add it twice.
  const requestId = useRef<string | null>(null);
  const [saved, setSaved] = useState(false);
  const { busy, error, setError, run, mounted } = useSubmit();

  const amountPaise = parseRupees(draft.amount);

  const update = (changes: Partial<ExpenseDraft>) => {
    setError(null);
    setDraft((previous) => ({ ...previous, ...changes }));
  };

  const finish = () => {
    if (mounted.current) onDone();
  };

  const submit = () => {
    if (saved) return;
    const result = draftToInput(draft, memberIds);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    const { input } = result;

    void run(
      async () => {
        if (original) {
          await api.updateExpense(groupId, original.id, { ...input, version: original.version });
        } else {
          requestId.current ??= newRequestId();
          const record = await api.createExpense(groupId, {
            ...input,
            client_request_id: requestId.current,
          });
          if (!matchesInput(record, input)) {
            onNotice(
              'An earlier attempt had already saved this expense with different details. Check it in the list and edit it if needed.',
            );
          }
        }
        setSaved(true);
        await reload();
        finish();
      },
      (caught) => {
        if (original && hasStatus(caught, 404, 409)) {
          // The form is out of date: show why and go back to fresh data.
          onNotice(errorText(caught));
          void reload();
          finish();
          return;
        }
        if (isUncertain(caught)) {
          setError(
            original
              ? `${errorText(caught)} The change may or may not have been saved. Try again, or go back and check.`
              : `${errorText(caught)} It may or may not have been saved. Saving again from this form will not add it twice.`,
          );
        }
        if (isUncertain(caught) || hasStatus(caught, 409)) void reload();
      },
    );
  };

  return {
    draft,
    update,
    submit,
    busy: busy || saved,
    error,
    amountPaise,
    equalPreview: equalShares(amountPaise ?? 0, draft.participantIds),
    customPreview: previewCustom(amountPaise, draft.customShares),
  };
}

export type ExpenseFormModel = ReturnType<typeof useExpenseForm>;
