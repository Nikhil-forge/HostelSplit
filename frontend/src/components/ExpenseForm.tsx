import type { Category, Member } from '../api/types';
import { useExpenseForm } from '../hooks/useExpenseForm';
import type { ExpenseFormOptions } from '../hooks/useExpenseForm';
import { CATEGORIES } from '../lib/categories';
import { formatPaise } from '../lib/money';
import { Button, ErrorText, Field, inputClass } from './ui';

export function ExpenseForm(props: ExpenseFormOptions) {
  const form = useExpenseForm(props);
  const { draft, update } = form;
  const equal = draft.splitType === 'equal';
  const remaining = form.customPreview.remainingPaise;

  const toggle = (member: Member, on: boolean) =>
    update({
      participantIds: on
        ? [...draft.participantIds, member.id]
        : draft.participantIds.filter((id) => id !== member.id),
    });

  return (
    <form
      className="mx-auto max-w-xl space-y-4 motion-safe:animate-enter"
      onSubmit={(event) => {
        event.preventDefault();
        form.submit();
      }}
    >
      <h1 className="border-b border-rule pb-4 text-3xl font-semibold">{props.expense ? 'Edit expense' : 'Add expense'}</h1>
      <Field label="Description">
        <input className={inputClass} value={draft.description} onChange={(e) => update({ description: e.target.value })} maxLength={120} />
      </Field>
      <Field label="Amount (₹)">
        <input className={inputClass} inputMode="decimal" value={draft.amount} onChange={(e) => update({ amount: e.target.value })} />
      </Field>
      <Field label="Paid by">
        <select className={inputClass} value={draft.paidBy} onChange={(e) => update({ paidBy: Number(e.target.value) })}>
          {props.members.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
        </select>
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Category">
          <select className={inputClass} value={draft.category} onChange={(e) => update({ category: e.target.value as Category })}>
            {CATEGORIES.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
          </select>
        </Field>
        <Field label="Date">
          <input className={inputClass} type="date" value={draft.spentOn} onChange={(e) => update({ spentOn: e.target.value })} />
        </Field>
      </div>
      <fieldset className="divide-y divide-rule border-y border-rule">
        <legend className="sr-only">Split</legend>
        <div className="flex gap-1 py-3">
          {(['equal', 'custom'] as const).map((type) => (
            <label key={type} className="flex min-h-11 flex-1 cursor-pointer items-center justify-center gap-2 rounded border border-rule text-sm font-semibold has-checked:border-accent has-checked:bg-paper-high has-checked:text-accent">
              <input className="accent-accent" type="radio" name="split" checked={draft.splitType === type} onChange={() => update({ splitType: type })} />
              {type === 'equal' ? 'Equally' : 'Custom amounts'}
            </label>
          ))}
        </div>
        {props.members.map((m) =>
          equal ? (
            <label key={m.id} className="flex min-h-12 items-center gap-3">
              <input className="size-5 accent-accent" type="checkbox" checked={draft.participantIds.includes(m.id)} onChange={(e) => toggle(m, e.target.checked)} />
              <span className="min-w-0 flex-1">{m.name}</span>
              <span className="text-sm text-muted">
                {formatPaise(form.equalPreview.find((s) => s.user_id === m.id)?.share_paise ?? 0)}
              </span>
            </label>
          ) : (
            <label key={m.id} className="flex items-center gap-3 py-2">
              <span className="min-w-0 flex-1">{m.name}</span>
              <input
                className={`${inputClass} max-w-28 shrink-0 text-right`}
                inputMode="decimal"
                value={draft.customShares[m.id] ?? ''}
                onChange={(e) => update({ customShares: { ...draft.customShares, [m.id]: e.target.value } })}
              />
            </label>
          ),
        )}
        {!equal && remaining !== null && (
          <p className={`py-2 text-right text-sm font-semibold ${remaining === 0 ? 'text-accent' : 'text-danger'}`}>
            {remaining >= 0 ? `Remaining: ${formatPaise(remaining)}` : `Over by ${formatPaise(-remaining)}`}
          </p>
        )}
      </fieldset>
      <ErrorText>{form.error}</ErrorText>
      <div className="flex flex-col gap-2 sm:flex-row-reverse">
        <Button type="submit" variant="primary" disabled={form.busy}>{form.busy ? 'Saving…' : 'Save expense'}</Button>
        <Button onClick={props.onDone}>Cancel</Button>
      </div>
    </form>
  );
}
