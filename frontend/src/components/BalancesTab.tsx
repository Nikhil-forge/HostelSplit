import { useState } from 'react';
import { api } from '../api/endpoints';
import type { Settlement, SettlementAction } from '../api/types';
import { usePaymentForm } from '../hooks/usePaymentForm';
import type { PaymentFormOptions } from '../hooks/usePaymentForm';
import { useSubmit } from '../hooks/useSubmit';
import type { GroupData } from '../hooks/useGroupData';
import { formatDateTime } from '../lib/date';
import { formatPaise, paiseToInput } from '../lib/money';
import { actionsFor, recentlyConfirmed } from '../lib/settlement';
import type { PaymentDraft } from '../lib/settlement';
import { betweenText, netText } from '../lib/text';
import { Button, Empty, ErrorText, Field, inputClass } from './ui';

interface Props {
  data: GroupData;
  userId: number;
  reload: () => Promise<void>;
  onNotice: (message: string) => void;
}

const ACTION_LABEL = { confirm: 'Confirm', reject: 'Reject', cancel: 'Cancel' };

export function BalancesTab({ data, userId, reload, onNotice }: Props) {
  const [payment, setPayment] = useState<PaymentDraft | null>(null);
  const { busy, error, run } = useSubmit();
  const { members, id: groupId } = data.group;
  const people = [...members, ...data.group.former_members];
  const others = members.filter((m) => m.id !== userId);

  const act = (s: Settlement, action: SettlementAction) =>
    void run(
      async () => {
        await api.actOnSettlement(groupId, s.id, action);
        await reload();
      },
      () => void reload(),
    );

  return (
    <div className="space-y-5">
      <section>
        <h2 className="font-semibold">Who pays whom</h2>
        {data.balances.transfers.length === 0 && <Empty>Everyone is settled up.</Empty>}
        <ul className="divide-y divide-neutral-200">
          {data.balances.transfers.map((t) => {
            const mine = t.from_user_id === userId || t.to_user_id === userId;
            return (
              <li key={`${t.from_user_id}-${t.to_user_id}`} className="flex items-center justify-between gap-2 py-2">
                <span>
                  {betweenText(people, t.from_user_id, t.to_user_id, userId, 'pays')} <strong>{formatPaise(t.amount_paise)}</strong>
                </span>
                {mine && (
                  <Button
                    onClick={() =>
                      setPayment({
                        direction: t.from_user_id === userId ? 'paid' : 'received',
                        otherId: t.from_user_id === userId ? t.to_user_id : t.from_user_id,
                        amount: paiseToInput(t.amount_paise),
                      })
                    }
                  >
                    Settle up
                  </Button>
                )}
              </li>
            );
          })}
        </ul>
        {!payment && others.length > 0 && (
          <Button className="mt-2" onClick={() => setPayment({ direction: 'paid', otherId: others[0]!.id, amount: '' })}>
            Record another payment
          </Button>
        )}
        {payment && (
          <PaymentForm
            key={`${payment.direction}-${payment.otherId}-${payment.amount}`}
            groupId={groupId}
            members={members}
            userId={userId}
            settlements={data.settlements}
            initial={payment}
            reload={reload}
            onDone={() => setPayment(null)}
            onNotice={onNotice}
          />
        )}
      </section>

      <section>
        <h2 className="font-semibold">Balances</h2>
        <ul>
          {data.balances.balances.map((b) => (
            <li key={b.user_id} className="flex justify-between py-1">
              <span>{b.name}</span>
              <span className={b.net_paise < 0 ? 'text-danger' : ''}>{netText(b.net_paise, 'them')}</span>
            </li>
          ))}
        </ul>
      </section>

      <section>
        <h2 className="font-semibold">Payments</h2>
        <ErrorText>{error}</ErrorText>
        {data.settlements.length === 0 && <Empty>No payments recorded yet.</Empty>}
        <ul className="divide-y divide-neutral-200">
          {data.settlements.map((s) => (
            <li key={s.id} className="py-2">
              <p>
                {betweenText(people, s.from_user_id, s.to_user_id, userId, 'paid')} <strong>{formatPaise(s.amount_paise)}</strong>
              </p>
              <p className="text-sm text-neutral-600">
                {s.status === 'pending' ? 'waiting to be confirmed' : s.status} · {formatDateTime(s.created_at)}
              </p>
              {actionsFor(s, userId).includes('confirm') &&
                recentlyConfirmed(data.settlements, s.from_user_id, s.to_user_id) && (
                  <p className="text-sm text-danger">
                    A payment this way was already confirmed in the last week. Confirm only if this is different money.
                  </p>
                )}
              {actionsFor(s, userId).length > 0 && (
                <div className="mt-1 flex gap-2">
                  {actionsFor(s, userId).map((action) => (
                    <Button key={action} disabled={busy} variant={action === 'confirm' ? 'primary' : 'plain'} onClick={() => act(s, action)}>
                      {ACTION_LABEL[action]}
                    </Button>
                  ))}
                </div>
              )}
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

function PaymentForm(props: PaymentFormOptions) {
  const form = usePaymentForm(props);
  const { draft, update } = form;
  return (
    <form
      className="mt-3 max-w-md space-y-3 rounded border border-neutral-300 p-3"
      onSubmit={(event) => {
        event.preventDefault();
        form.submit();
      }}
    >
      <Field label="What happened">
        <select className={inputClass} value={draft.direction} onChange={(e) => update({ direction: e.target.value as PaymentDraft['direction'] })}>
          <option value="paid">I paid someone</option>
          <option value="received">I received money</option>
        </select>
      </Field>
      <Field label="Person">
        <select className={inputClass} value={draft.otherId ?? ''} onChange={(e) => update({ otherId: Number(e.target.value) })}>
          {props.members.filter((m) => m.id !== props.userId).map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
        </select>
      </Field>
      <Field label="Amount (₹)">
        <input className={inputClass} inputMode="decimal" value={draft.amount} onChange={(e) => update({ amount: e.target.value })} />
      </Field>
      <p className="text-sm text-neutral-600">
        This only records a payment made outside the app.
        {draft.direction === 'paid' && ' It counts once the receiver confirms it.'}
      </p>
      {form.warning && !form.blocked && <p className="text-sm text-danger">{form.warning}</p>}
      <ErrorText>{form.blocked ?? form.error}</ErrorText>
      <div className="flex gap-2">
        <Button type="submit" variant="primary" disabled={form.busy || !!form.blocked}>Record</Button>
        <Button onClick={props.onDone}>Close</Button>
      </div>
    </form>
  );
}
