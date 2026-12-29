import { useState } from 'react';
import { Link, useParams } from 'react-router';
import { hasStatus } from '../api/client';
import { api } from '../api/endpoints';
import type { Expense } from '../api/types';
import { BalancesTab } from '../components/BalancesTab';
import { ExpenseForm } from '../components/ExpenseForm';
import { Button, Empty, ErrorText, LoadError, Loading } from '../components/ui';
import { useCopy } from '../hooks/useCopy';
import { useGroupData } from '../hooks/useGroupData';
import { TABS, useGroupView } from '../hooks/useGroupView';
import { useUser } from '../hooks/useSession';
import { useSubmit } from '../hooks/useSubmit';
import { categoryLabel, spendingByCategory } from '../lib/categories';
import { formatDate, formatDateTime } from '../lib/date';
import { csvFileName, saveBlob } from '../lib/download';
import { formatPaise } from '../lib/money';
import { memberName } from '../lib/text';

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

  if (!data) {
    if (loading) return <Loading />;
    return (
      <>
        <LoadError error={error} retry={reload} />
        <Link className="text-accent underline" to="/">Your groups</Link>
      </>
    );
  }
  if (hasStatus(error, 404)) return <LoadError error={error} retry={reload} />;

  const { group, expenses } = data;
  const editing = typeof view.editing === 'number' ? expenses.find((e) => e.id === view.editing) : undefined;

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

  return (
    <div className="space-y-3">
      <div>
        <h1 className="text-xl font-semibold">{group.name}</h1>
        <p className="text-sm text-neutral-600">{group.members.map((m) => m.name).join(', ')}</p>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button variant="primary" onClick={() => view.openEditor('new')}>Add expense</Button>
        <Button onClick={() => void invite.copy()}>{invite.status === 'copied' ? 'Link copied' : 'Copy invite link'}</Button>
        <Button onClick={exportCsv} disabled={action.busy}>Export CSV</Button>
      </div>
      {invite.status === 'failed' && (
        <p className="text-sm break-all">Copy this link: {window.location.origin}/join/{group.invite_code}</p>
      )}
      {notice && (
        <p role="status" className="rounded border border-accent p-2 text-sm">
          {notice} <button className="underline" onClick={() => setNotice(null)}>Dismiss</button>
        </p>
      )}
      <ErrorText>{action.error}</ErrorText>
      {error ? <LoadError error={error} retry={reload} /> : null}

      <nav className="flex border-b border-neutral-200">
        {TABS.map((tab) => (
          <button
            key={tab}
            onClick={() => view.openTab(tab)}
            aria-current={view.tab === tab ? 'page' : undefined}
            className={`flex-1 border-b-2 py-2 text-sm capitalize ${view.tab === tab ? 'border-accent font-semibold text-accent' : 'border-transparent text-neutral-600'}`}
          >
            {tab}
          </button>
        ))}
      </nav>

      {view.tab === 'expenses' && (
        <>
          {expenses.length === 0 && <Empty>No expenses yet.</Empty>}
          <ul className="divide-y divide-neutral-200">
            {expenses.map((e) => {
              const share = e.shares.find((s) => s.user_id === user.id)?.share_paise ?? 0;
              return (
                <li key={e.id} className="py-3">
                  <div className="flex justify-between gap-3">
                    <span className="min-w-0 font-medium">{e.description}</span>
                    <strong>{formatPaise(e.amount_paise)}</strong>
                  </div>
                  <p className="text-sm text-neutral-600">
                    {memberName(group.members, e.paid_by)} paid · {categoryLabel(e.category)} · {formatDate(e.spent_on)} · your share {formatPaise(share)}
                  </p>
                  <div className="mt-1 flex gap-3 text-sm">
                    <button className="text-accent underline" onClick={() => view.openEditor(e.id)}>Edit</button>
                    <button className="text-danger underline" disabled={action.busy} onClick={() => remove(e)}>Delete</button>
                  </div>
                </li>
              );
            })}
          </ul>
        </>
      )}

      {view.tab === 'balances' && <BalancesTab data={data} userId={user.id} reload={reload} onNotice={setNotice} />}

      {view.tab === 'spending' && (
        <>
          {spending.rows.length === 0 && <Empty>Nothing spent yet.</Empty>}
          {spending.rows.length > 0 && (
            <p>Group total {formatPaise(spending.totalPaise)}, your share {formatPaise(spending.yourPaise)}</p>
          )}
          <ul className="space-y-3">
            {spending.rows.map((row) => (
              <li key={row.category}>
                <div className="flex justify-between text-sm">
                  <span>{row.label}</span>
                  <span>{formatPaise(row.totalPaise)}</span>
                </div>
                <div className="h-2 rounded bg-neutral-200">
                  <div className="h-2 rounded bg-accent" style={{ width: `${row.percent}%` }} />
                </div>
              </li>
            ))}
          </ul>
        </>
      )}

      {view.tab === 'activity' && (
        <ul className="divide-y divide-neutral-200">
          {data.activity.map((a) => (
            <li key={a.id} className="py-2">
              <p>{a.summary}</p>
              <p className="text-sm text-neutral-600">{formatDateTime(a.created_at)}</p>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
