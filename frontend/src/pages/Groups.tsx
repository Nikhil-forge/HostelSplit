import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { api } from '../api/endpoints';
import { Balance, Button, Empty, ErrorText, inputClass, LoadError, Loading } from '../components/ui';
import { useResource } from '../hooks/useResource';
import { useSubmit } from '../hooks/useSubmit';
import { formatPaise } from '../lib/money';
import { netText } from '../lib/text';

export function Groups() {
  const groups = useResource(api.listGroups);
  const { busy, error, run } = useSubmit();
  const [name, setName] = useState('');
  const navigate = useNavigate();

  const list = groups.data ?? [];
  const owe = list.reduce((sum, g) => sum + Math.min(g.your_net_paise, 0), 0);
  const owed = list.reduce((sum, g) => sum + Math.max(g.your_net_paise, 0), 0);

  return (
    <div className="space-y-7 motion-safe:animate-enter">
      <div className="surface-panel relative overflow-hidden p-6 sm:p-8">
        <div aria-hidden="true" className="pointer-events-none absolute -right-16 -top-24 size-72 rounded-full border border-accent/10 bg-accent/[0.03] shadow-[0_0_100px_rgba(105,245,208,0.08)]" />
        <div className="relative flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="eyebrow text-accent">Shared space / overview</p>
          <h1 className="mt-2 text-4xl font-semibold tracking-tight">Your groups</h1>
          <p className="mt-2 text-sm text-muted">A clear view of everything you share.</p>
          {list.length > 0 && (
            <p className="mt-4 text-sm text-muted">You owe {formatPaise(-owe)} <span className="px-2 text-rule">/</span> Owed to you {formatPaise(owed)}</p>
          )}
        </div>
        {list.length > 0 && (
          <div className="rounded-xl border border-accent/20 bg-accent/[0.04] px-5 py-4 sm:min-w-52 sm:text-right">
            <p className="eyebrow">Your net position</p>
            <Balance paise={owed + owe} className="mt-1 block font-serif text-4xl font-semibold md:text-5xl" />
          </div>
        )}
        </div>
      </div>
      <div className="grid gap-8 lg:grid-cols-12 lg:items-start">
        <section className="space-y-3 lg:col-span-8">
          <div className="flex items-center justify-between px-1">
            <h2 className="text-lg font-semibold">Active spaces</h2>
            <span className="font-mono text-xs text-muted">{String(list.length).padStart(2, '0')} TOTAL</span>
          </div>
          {groups.error ? <LoadError error={groups.error} retry={groups.reload} /> : null}
          {!groups.data && groups.loading && <Loading />}
          {groups.data?.length === 0 && <Empty>No groups yet. Create one, or open an invite link from a friend.</Empty>}
          <ul className="space-y-2">
            {list.map((group) => (
              <li key={group.id} className="surface-soft overflow-hidden transition duration-150 hover:border-accent/35 hover:bg-paper-high/70">
                <Link to={`/groups/${group.id}`} className="group flex items-center justify-between gap-3 px-4 py-4 sm:px-5">
                  <span className="min-w-0">
                    <span className="block font-semibold transition group-hover:text-accent">{group.name}</span>
                    <span className="mt-1 block font-mono text-[11px] text-muted">{String(group.member_count).padStart(2, '0')} MEMBER{group.member_count === 1 ? '' : 'S'}</span>
                  </span>
                  <span className="text-right">
                    <Balance paise={group.your_net_paise} className="block font-semibold" />
                    <span className="text-xs text-muted">{netText(group.your_net_paise, 'you')}</span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
        <form
          className="surface-panel space-y-4 p-5 lg:col-span-4"
          onSubmit={(event) => {
            event.preventDefault();
            void run(async () => {
              const group = await api.createGroup(name);
              void navigate(`/groups/${group.id}`);
            });
          }}
        >
          <div className="border-b border-rule pb-3"><p className="eyebrow text-accent">Start a shared ledger</p><h2 className="mt-1 text-xl font-semibold">Create a group</h2></div>
          <input className={inputClass} placeholder="Room 12 or Goa trip" aria-label="New group name" value={name} onChange={(e) => setName(e.target.value)} required maxLength={60} />
          <Button type="submit" variant="primary" className="w-full" disabled={busy || !name.trim()}>Create</Button>
          <ErrorText>{error}</ErrorText>
        </form>
      </div>
    </div>
  );
}
