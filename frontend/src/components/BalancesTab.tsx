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
import { Balance, Button, Empty, ErrorText, Field, inputClass, SectionTitle } from './ui';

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
    <div className="space-y-8">
      <section>
        <SectionTitle>Who pays whom</SectionTitle>
        {data.balances.transfers.length === 0 && <Empty>Everyone is settled up.</Empty>}
        <ul className="divide-y divide-rule border-b border-rule">
          {data.balances.transfers.map((t) => {
            const mine = t.from_user_id === userId || t.to_user_id === userId;
            return (
              <li key={`${t.from_user_id}-${t.to_user_id}`} className="flex items-center justify-between gap-3 py-3">
                <span className="min-w-0">
                  {betweenText(people, t.from_user_id, t.to_user_id, userId, 'pays')} <strong>{formatPaise(t.amount_paise)}</strong>
                </span>
                {mine && (
                  <Button
                    className="shrink-0"
                    variant="primary"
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
        <SectionTitle>Balances</SectionTitle>
        <ul>
          {data.balances.balances.map((b) => (
            <li key={b.user_id} className="flex justify-between gap-3 py-3">
              <span className="min-w-0">{b.name}</span>
              <span className="shrink-0 text-right">
                <Balance paise={b.net_paise} className="block font-semibold" />
                <span className="text-xs text-muted">{netText(b.net_paise, 'them')}</span>
              </span>
            </li>
          ))}
        </ul>
      </section>

      <section>
        <SectionTitle>Payments</SectionTitle>
        <ErrorText>{error}</ErrorText>
        {data.settlements.length === 0 && <Empty>No payments recorded yet.</Empty>}
        <ul className="divide-y divide-rule border-b border-rule">
          {[...data.settlements].sort((a, b) => Number(b.status === 'pending') - Number(a.status === 'pending')).map((s) => (
            <li key={s.id} className="py-3">
              <p>
                {betweenText(people, s.from_user_id, s.to_user_id, userId, 'paid')} <strong>{formatPaise(s.amount_paise)}</strong>
              </p>
              <p className="text-sm text-muted">
                {s.status === 'pending' ? 'waiting to be confirmed' : s.status} · {formatDateTime(s.created_at)}
              </p>
              {actionsFor(s, userId).includes('confirm') &&
                recentlyConfirmed(data.settlements, s.from_user_id, s.to_user_id) && (
                  <p className="text-sm text-danger">
                    A payment this way was already confirmed in the last week. Confirm only if this is different money.
                  </p>
                )}
              {actionsFor(s, userId).length > 0 && (
                <div className="mt-2 flex gap-2">
                  {actionsFor(s, userId).map((action) => (
                    <Button key={action} disabled={busy} variant={action === 'confirm' ? 'primary' : action === 'reject' ? 'danger' : 'plain'} onClick={() => act(s, action)}>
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
      className="mt-3 max-w-md space-y-3 rounded border border-rule bg-paper-low p-4"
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
      <p className="text-sm text-muted">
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
