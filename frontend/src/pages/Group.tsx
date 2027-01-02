import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router';
import { hasStatus } from '../api/client';
import { api } from '../api/endpoints';
import type { Expense } from '../api/types';
import { BalancesTab } from '../components/BalancesTab';
import { ExpenseForm } from '../components/ExpenseForm';
import { MembersTab } from '../components/MembersTab';
import { Balance, Button, Empty, ErrorText, LoadError, Loading, SectionTitle } from '../components/ui';
import { useCopy } from '../hooks/useCopy';
import { useGroupData } from '../hooks/useGroupData';
import { TABS, useGroupView } from '../hooks/useGroupView';
import { useUser } from '../hooks/useSession';
import { useSubmit } from '../hooks/useSubmit';
import { categoryLabel, spendingByCategory } from '../lib/categories';
import { formatDate, formatDateTime } from '../lib/date';
import { csvFileName, saveBlob } from '../lib/download';
import { formatPaise } from '../lib/money';
import { betweenText, memberName, netText } from '../lib/text';

export function GroupPage() {
  const id = Number(useParams().groupId);
  return <GroupScreen key={id} groupId={id} />;
}

function GroupScreen({ groupId }: { groupId: number }) {
  const { data, error, loading, reload } = useGroupData(groupId);
  const view = useGroupView();
  const user = useUser();
  const [notice, setNotice] = useState<string | null>(null);
  const action = useSubmit();
  const invite = useCopy(data ? `${window.location.origin}/join/${data.group.invite_code}` : '');

  const title = data?.group.name;
  useEffect(() => {
    document.title = title ? `${title} · HostelSplit` : 'HostelSplit';
    return () => {
      document.title = 'HostelSplit';
    };
  }, [title]);

  if (!data) {
    if (loading) return <Loading />;
    return (
      <>
        <LoadError error={error} retry={reload} />
        <Link className="font-semibold text-accent underline" to="/">Your groups</Link>
      </>
    );
  }
  if (hasStatus(error, 404)) {
    return (
      <>
        <LoadError error={error} retry={reload} />
        <Link className="font-semibold text-accent underline" to="/">Your groups</Link>
      </>
    );
  }

  const { group, expenses } = data;
  const people = [...group.members, ...group.former_members];
  const current = new Set(group.members.map((m) => m.id));
  // The server refuses to change these: it would move the balance of someone who left.
  const isLocked = (e: Expense) =>
    !current.has(e.paid_by) || e.shares.some((s) => s.share_paise > 0 && !current.has(s.user_id));
  const editing = expenses.find((e) => e.id === view.editing && !isLocked(e));
  const myNet = data.balances.balances.find((b) => b.user_id === user.id)?.net_paise ?? 0;

  if (view.editing === 'new' || editing) {
    return (
      <ExpenseForm
        key={String(view.editing)}
        groupId={groupId}
        members={group.members}
        userId={user.id}
        expense={editing ?? null}
        reload={reload}
        onDone={view.closeEditor}
        onNotice={setNotice}
      />
    );
  }

  const remove = (expense: Expense) => {
    if (!window.confirm(`Delete "${expense.description}"?`)) return;
    void action.run(
      async () => {
        await api.deleteExpense(groupId, expense.id, expense.version);
        await reload();
      },
      () => void reload(),
    );
  };

  const exportCsv = () =>
    void action.run(async () => saveBlob(await api.exportCsv(groupId), csvFileName(group.name)));

  const spending = spendingByCategory(expenses, user.id);

  const names = group.members.map((m) => (m.id === user.id ? `${m.name} (you)` : m.name)).join(', ');

  return (
    <div className="space-y-5">
      <div className="surface-panel flex flex-col gap-4 p-5 sm:p-6 md:flex-row md:items-end md:justify-between">
        <div className="min-w-0">
          <p className="eyebrow text-accent">Shared ledger / {group.members.length} member{group.members.length === 1 ? '' : 's'}</p>
          <h1 className="mt-1 text-3xl font-semibold tracking-tight md:text-4xl">{group.name}</h1>
          <p className="mt-1 text-sm text-muted">{names}</p>
        </div>
        <div className="md:text-right">
          <p className="eyebrow">Your balance</p>
          <Balance paise={myNet} className="block font-serif text-4xl font-semibold md:text-5xl" />
          <p className="text-sm text-muted">{netText(myNet, 'you')} · total spend {formatPaise(spending.totalPaise)}</p>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2 md:flex md:justify-end">
        <Button variant="primary" className="col-span-2 md:order-last" onClick={() => view.openEditor('new')}>Add expense</Button>
        <Button onClick={() => void invite.copy()}>{invite.status === 'copied' ? 'Link copied' : 'Copy invite link'}</Button>
        <Button onClick={exportCsv} disabled={action.busy}>Export CSV</Button>
      </div>
      {invite.status === 'failed' && (
        <p className="text-sm break-all">Copy this link: {window.location.origin}/join/{group.invite_code}</p>
      )}
      {notice && (
        <p role="status" className="rounded border border-accent bg-paper-low p-3 text-sm">
          {notice} <button className="underline" onClick={() => setNotice(null)}>Dismiss</button>
        </p>
      )}
      <ErrorText>{action.error}</ErrorText>
      {error ? <LoadError error={error} retry={reload} /> : null}

      <nav className="flex justify-between gap-1 overflow-x-auto rounded-xl border border-rule bg-paper-low/80 p-1 sm:justify-start sm:gap-1">
        {TABS.map((tab) => (
          <button
            key={tab}
            onClick={() => view.openTab(tab)}
            aria-current={view.tab === tab ? 'page' : undefined}
            className={`min-h-10 rounded-lg px-3 text-xs font-semibold capitalize transition sm:px-4 sm:text-sm ${view.tab === tab ? 'bg-paper-high text-accent shadow-[inset_0_0_0_1px_rgba(105,245,208,0.14)]' : 'text-muted hover:bg-paper-high/60 hover:text-ink'}`}
          >
            {tab}
          </button>
        ))}
      </nav>

      <div className="grid gap-10 lg:grid-cols-12 lg:items-start">
        <div key={view.tab} className="min-w-0 motion-safe:animate-enter lg:col-span-8">
          {view.tab === 'expenses' && (
            <>
              {expenses.length === 0 && <Empty>No expenses yet. Add the first bill to start splitting.</Empty>}
              {expenses.length > 0 && (
                <div aria-hidden="true" className="hidden grid-cols-12 gap-3 border-b border-rule pb-2 md:grid">
                  <span className="eyebrow col-span-4">Expense</span>
                  <span className="eyebrow col-span-2">Paid by</span>
                  <span className="eyebrow col-span-2 text-right">Amount</span>
                  <span className="eyebrow col-span-2 text-right">My share</span>
                </div>
              )}
              <ul className="divide-y divide-rule border-b border-rule">
                {expenses.map((e) => {
                  const share = e.shares.find((s) => s.user_id === user.id)?.share_paise ?? 0;
                  const tone = share === 0 ? 'text-muted' : e.paid_by === user.id ? 'text-accent' : 'text-danger';
                  const payer = memberName(people, e.paid_by);
                  return (
                    <li key={e.id} className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-3 py-4 md:grid-cols-12 md:items-center">
                      <div className="md:col-span-4">
                        <p className="font-semibold">{e.description}</p>
                        <p className="text-xs text-muted">
                          <span className="md:hidden">Paid by {payer} · </span>
                          {categoryLabel(e.category)} · {formatDate(e.spent_on)}
                        </p>
                      </div>
                      <p className="hidden text-sm md:col-span-2 md:block">{payer}</p>
                      <div className="text-right md:contents">
                        <p className="font-semibold md:col-span-2 md:text-right">{formatPaise(e.amount_paise)}</p>
                        <p className={`text-xs md:col-span-2 md:text-right md:text-sm ${tone}`}>
                          <span className="md:hidden">My share </span>
                          {formatPaise(share)}
                        </p>
                      </div>
                      {isLocked(e) ? (
                        <p className="col-span-2 text-xs text-muted md:col-span-12">Includes someone who left, so it can’t be changed.</p>
                      ) : (
                        <div className="col-span-2 flex justify-end gap-1 text-sm font-semibold md:col-span-2">
                          <button className="min-h-11 rounded px-3 text-muted hover:bg-paper-low hover:text-ink" onClick={() => view.openEditor(e.id)}>Edit</button>
                          <button className="min-h-11 rounded px-3 text-danger hover:bg-danger-soft" disabled={action.busy} onClick={() => remove(e)}>Delete</button>
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
            </>
          )}

          {view.tab === 'balances' && <BalancesTab data={data} userId={user.id} reload={reload} onNotice={setNotice} />}

          {view.tab === 'spending' && (
            <>
              <SectionTitle>Spending by category</SectionTitle>
              {spending.rows.length === 0 && <Empty>Nothing spent yet.</Empty>}
              {spending.rows.length > 0 && (
                <p className="py-3 text-sm text-muted">
                  Group total {formatPaise(spending.totalPaise)}, your share {formatPaise(spending.yourPaise)}
                </p>
              )}
              <ul className="divide-y divide-rule border-y border-rule">
                {spending.rows.map((row) => (
                  <li key={row.category} className="space-y-2 py-4">
                    <div className="flex justify-between text-sm">
                      <span className="font-semibold">{row.label}</span>
                      <span>
                        {formatPaise(row.totalPaise)} <span className="text-muted">({row.percent.toFixed(1)}%)</span>
                      </span>
                    </div>
                    <div className="h-2 bg-paper-high">
                      <div className="h-2 bg-accent" style={{ width: `${row.percent}%` }} />
                    </div>
                  </li>
                ))}
              </ul>
            </>
          )}

          {view.tab === 'activity' && (
            <>
              <SectionTitle>Timeline</SectionTitle>
              <ul className="divide-y divide-rule border-b border-rule">
                {data.activity.map((a) => (
                  <li key={a.id} className="flex flex-col gap-1 py-3 sm:flex-row sm:items-baseline sm:justify-between sm:gap-4">
                    <p className="text-sm">{a.summary}</p>
                    <p className="eyebrow shrink-0">{formatDateTime(a.created_at)}</p>
                  </li>
                ))}
              </ul>
            </>
          )}

          {view.tab === 'members' && <MembersTab group={group} userId={user.id} reload={reload} />}
        </div>

        <aside className="surface-panel hidden p-4 lg:sticky lg:top-4 lg:col-span-4 lg:block">
          <h2 className="border-b border-rule pb-2 text-xl font-semibold">Who pays whom</h2>
          {data.balances.transfers.length === 0 && <p className="pt-3 text-sm text-muted">Nothing left to pay.</p>}
          <ul className="divide-y divide-rule text-sm">
            {data.balances.transfers.map((t) => (
              <li key={`${t.from_user_id}-${t.to_user_id}`} className="flex justify-between gap-3 py-3">
                <span>{betweenText(people, t.from_user_id, t.to_user_id, user.id, 'pays')}</span>
                <strong>{formatPaise(t.amount_paise)}</strong>
              </li>
            ))}
          </ul>
          {data.balances.transfers.length > 0 && view.tab !== 'balances' && (
            <button className="min-h-11 text-sm font-semibold text-accent underline" onClick={() => view.openTab('balances')}>
              View balances
            </button>
          )}
        </aside>
      </div>
    </div>
  );
}
