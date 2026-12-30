import { useState } from 'react';
import { useNavigate } from 'react-router';
import { api } from '../api/endpoints';
import type { GroupDetail, Member } from '../api/types';
import { useCopy } from '../hooks/useCopy';
import { useSubmit } from '../hooks/useSubmit';
import { Button, ErrorText, inputClass } from './ui';

interface Props {
  group: GroupDetail;
  userId: number;
  reload: () => Promise<void>;
}

export function MembersTab({ group, userId, reload }: Props) {
  const { busy, error, run } = useSubmit();
  const navigate = useNavigate();
  const link = `${window.location.origin}/join/${group.invite_code}`;
  const invite = useCopy(link);
  const isOwner = group.owner_id === userId;
  const [name, setName] = useState(group.name);

  const rename = () =>
    void run(async () => {
      await api.renameGroup(group.id, name);
      await reload();
    });

  const destroy = () =>
    change(`Delete ${group.name} for everyone? This cannot be undone.`, async () => {
      await api.deleteGroup(group.id);
      void navigate('/', { replace: true });
    });

  const change = (question: string, task: () => Promise<void>) => {
    if (window.confirm(question)) void run(task, () => void reload());
  };

  const remove = (member: Member) =>
    change(`Remove ${member.name}? The invite link will also be reset.`, async () => {
      await api.removeMember(group.id, member.id);
      await reload();
    });

  const reset = () =>
    change('Reset the invite link? The old link will stop working.', async () => {
      await api.resetInvite(group.id);
      await reload();
    });

  const leave = () =>
    change(`Leave ${group.name}?`, async () => {
      await api.leaveGroup(group.id);
      void navigate('/', { replace: true });
    });

  return (
    <div className="max-w-xl space-y-8">
      <ErrorText>{error}</ErrorText>
      <ul className="divide-y divide-rule border-y border-rule">
        {group.members.map((member) => (
          <li key={member.id} className="flex items-center justify-between gap-2 py-3">
            <span className="min-w-0">
              {member.name}
              <span className="text-sm text-muted">
                {member.id === userId ? ' (you)' : ''}
                {member.id === group.owner_id ? ' · owner' : ''}
              </span>
            </span>
            {isOwner && member.id !== userId && (
              <Button className="shrink-0" variant="danger" disabled={busy} aria-label={`Remove ${member.name}`} onClick={() => remove(member)}>
                Remove
              </Button>
            )}
          </li>
        ))}
      </ul>

      <section className="space-y-2">
        <h2 className="text-xl font-semibold">Invite link</h2>
        <input className={inputClass} readOnly value={link} aria-label="Invite link" onFocus={(e) => e.target.select()} />
        <div className="flex gap-2">
          <Button onClick={() => void invite.copy()}>{invite.status === 'copied' ? 'Copied' : 'Copy'}</Button>
          {isOwner && <Button disabled={busy} onClick={reset}>Reset link</Button>}
        </div>
      </section>

      {isOwner && (
        <form
          className="space-y-2"
          onSubmit={(event) => {
            event.preventDefault();
            rename();
          }}
        >
          <h2 className="text-xl font-semibold">Group name</h2>
          <div className="flex gap-2">
            <input className={inputClass} aria-label="Group name" value={name} onChange={(e) => setName(e.target.value)} maxLength={60} />
            <Button type="submit" disabled={busy || !name.trim() || name.trim() === group.name}>Rename</Button>
          </div>
        </form>
      )}

      <section className="space-y-1">
        <Button variant="danger" disabled={busy} onClick={leave}>Leave group</Button>
        <p className="text-sm text-muted">You can leave once your balance is zero.</p>
      </section>

      {isOwner && (
        <section className="space-y-1">
          <Button variant="danger" disabled={busy} onClick={destroy}>Delete group</Button>
          <p className="text-sm text-muted">Removes it for everyone. All balances must be zero.</p>
        </section>
      )}
    </div>
  );
}
