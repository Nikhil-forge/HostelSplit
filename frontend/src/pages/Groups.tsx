import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { api } from '../api/endpoints';
import { Button, Empty, ErrorText, inputClass, LoadError, Loading } from '../components/ui';
import { useResource } from '../hooks/useResource';
import { useSubmit } from '../hooks/useSubmit';
import { netText } from '../lib/text';

export function Groups() {
  const groups = useResource(api.listGroups);
  const { busy, error, run } = useSubmit();
  const [name, setName] = useState('');
  const navigate = useNavigate();

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-semibold">Your groups</h1>
      {groups.error ? <LoadError error={groups.error} retry={groups.reload} /> : null}
      {!groups.data && groups.loading && <Loading />}
      {groups.data?.length === 0 && <Empty>No groups yet. Create one below, or open an invite link from a friend.</Empty>}
      <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {groups.data?.map((group) => (
          <li key={group.id}>
            <Link to={`/groups/${group.id}`} className="flex h-full justify-between gap-3 rounded border border-neutral-300 p-4 hover:border-accent">
              <span>
                <span className="block font-medium">{group.name}</span>
                <span className="text-sm text-neutral-600">{group.member_count} member{group.member_count === 1 ? '' : 's'}</span>
              </span>
              <span className={`text-right text-sm ${group.your_net_paise < 0 ? 'text-danger' : ''}`}>
                {netText(group.your_net_paise, 'you')}
              </span>
            </Link>
          </li>
        ))}
      </ul>
      <form
        className="flex max-w-md gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          void run(async () => {
            const group = await api.createGroup(name);
            void navigate(`/groups/${group.id}`);
          });
        }}
      >
        <input className={inputClass} placeholder="New group name" aria-label="New group name" value={name} onChange={(e) => setName(e.target.value)} required maxLength={60} />
        <Button type="submit" variant="primary" disabled={busy || !name.trim()}>Create</Button>
      </form>
      <ErrorText>{error}</ErrorText>
    </div>
  );
}
