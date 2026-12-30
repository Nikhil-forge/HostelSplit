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
    <div className="space-y-6 motion-safe:animate-enter">
      <div className="flex flex-col gap-4 border-b border-rule pb-6 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="eyebrow">All ledgers</p>
          <h1 className="text-4xl font-semibold">Your groups</h1>
          {list.length > 0 && (
            <p className="text-sm text-muted">You owe {formatPaise(-owe)} · Owed to you {formatPaise(owed)}</p>
          )}
        </div>
        {list.length > 0 && (
          <div className="sm:text-right">
            <p className="eyebrow">Overall balance</p>
            <Balance paise={owed + owe} className="font-serif text-4xl font-semibold md:text-6xl" />
          </div>
        )}
      </div>
      <div className="grid gap-8 lg:grid-cols-12 lg:items-start">
        <section className="lg:col-span-8">
          {groups.error ? <LoadError error={groups.error} retry={groups.reload} /> : null}
          {!groups.data && groups.loading && <Loading />}
          {groups.data?.length === 0 && <Empty>No groups yet. Create one, or open an invite link from a friend.</Empty>}
          <ul className="divide-y divide-rule border-b border-rule">
            {list.map((group) => (
              <li key={group.id}>
                <Link to={`/groups/${group.id}`} className="flex items-center justify-between gap-3 py-4 hover:bg-paper-low">
                  <span className="min-w-0">
                    <span className="block font-semibold">{group.name}</span>
                    <span className="text-xs text-muted">{group.member_count} member{group.member_count === 1 ? '' : 's'}</span>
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
          className="space-y-3 rounded border border-rule bg-paper-low p-4 lg:col-span-4"
          onSubmit={(event) => {
            event.preventDefault();
            void run(async () => {
              const group = await api.createGroup(name);
              void navigate(`/groups/${group.id}`);
            });
          }}
        >
          <h2 className="border-b border-rule pb-2 text-xl font-semibold">Create a new group</h2>
          <input className={inputClass} placeholder="Room 12 or Goa trip" aria-label="New group name" value={name} onChange={(e) => setName(e.target.value)} required maxLength={60} />
          <Button type="submit" variant="primary" className="w-full" disabled={busy || !name.trim()}>Create</Button>
          <ErrorText>{error}</ErrorText>
        </form>
      </div>
    </div>
  );
}
