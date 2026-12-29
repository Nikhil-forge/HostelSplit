import { useRef, useState } from 'react';
import { errorText, hasStatus, isUncertain } from '../api/client';
import { api } from '../api/endpoints';
import type { Member, Settlement } from '../api/types';
import { formatPaise, parseRupees } from '../lib/money';
import { newRequestId } from '../lib/requestId';
import { matchesPayment, pendingBetween, recentlyConfirmed } from '../lib/settlement';
import type { PaymentDraft } from '../lib/settlement';
import { memberName } from '../lib/text';
import { useSubmit } from './useSubmit';

export interface PaymentFormOptions {
  groupId: number;
  members: Member[];
  userId: number;
  settlements: Settlement[];
  initial: PaymentDraft;
  reload: () => Promise<void>;
  onDone: () => void;
  onNotice: (message: string) => void;
}

export function usePaymentForm(options: PaymentFormOptions) {
  const { groupId, members, userId, settlements, initial, reload, onDone, onNotice } = options;
  const [draft, setDraft] = useState(initial);
  const requestId = useRef<string | null>(null);
  const [saved, setSaved] = useState(false);
  const { busy, error, setError, run, mounted } = useSubmit();

  const { direction, otherId } = draft;
  const fromId = direction === 'paid' ? userId : otherId;
  const toId = direction === 'paid' ? otherId : userId;

  // Recording "I received" next to a pending "I paid" would count the money twice.
  const pending =
    !saved && fromId !== null && toId !== null ? pendingBetween(settlements, fromId, toId) : undefined;
  let blocked: string | null = null;
  if (pending && otherId !== null) {
    const amount = formatPaise(pending.amount_paise);
    const name = memberName(members, otherId);
    blocked =
      direction === 'paid'
        ? `Your payment of ${amount} to ${name} is already waiting to be confirmed.`
        : `${name} has already recorded a payment of ${amount}. Confirm or reject that one instead.`;
  }

  const earlier =
    !saved && fromId !== null && toId !== null ? recentlyConfirmed(settlements, fromId, toId) : undefined;
  const warning = earlier
    ? `A payment of ${formatPaise(earlier.amount_paise)} this way was already confirmed in the last week. Check this is not the same money.`
    : null;

  const update = (changes: Partial<PaymentDraft>) => {
    setError(null);
    setDraft((previous) => ({ ...previous, ...changes }));
  };

  const submit = () => {
    if (saved || blocked) return;
    if (fromId === null || toId === null) {
      setError('Choose a person.');
      return;
    }
    const amount = parseRupees(draft.amount);
    if (amount === null || amount === 0) {
      setError('Enter an amount above zero, like 250 or 99.50 (at most ₹1,00,00,000).');
      return;
    }
    const input = { from_user_id: fromId, to_user_id: toId, amount_paise: amount };

    void run(
      async () => {
        requestId.current ??= newRequestId();
        const record = await api.createSettlement(groupId, {
          ...input,
          client_request_id: requestId.current,
        });
        if (!matchesPayment(record, input)) {
          onNotice(
            `An earlier attempt had already recorded ${formatPaise(record.amount_paise)}. Check the payment list.`,
          );
        }
        setSaved(true);
        await reload();
        if (mounted.current) onDone();
      },
      (caught) => {
        if (isUncertain(caught)) {
          setError(
            `${errorText(caught)} It may or may not have been recorded. Trying again from this form will not record it twice.`,
          );
        }
        if (isUncertain(caught) || hasStatus(caught, 409)) void reload();
      },
    );
  };

  return { draft, update, submit, busy: busy || saved, error, blocked, warning };
}

export type PaymentFormModel = ReturnType<typeof usePaymentForm>;
