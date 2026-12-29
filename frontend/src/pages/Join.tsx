import { Link, Navigate, useNavigate, useParams } from 'react-router';
import { api } from '../api/endpoints';
import { Button, ErrorText, LoadError, Loading } from '../components/ui';
import { useResource } from '../hooks/useResource';
import { useSubmit } from '../hooks/useSubmit';

export function Join() {
  const { code = '' } = useParams();
  return <Invite key={code} code={code} />;
}

function Invite({ code }: { code: string }) {
  const invite = useResource(() => api.previewInvite(code));
  const { busy, error, run } = useSubmit();
  const navigate = useNavigate();

  if (!invite.data) {
    if (invite.loading) return <Loading />;
    return (
      <>
        <LoadError error={invite.error} retry={invite.reload} />
        <Link className="text-accent underline" to="/">Go home</Link>
      </>
    );
  }
  if (invite.data.already_member) return <Navigate to={`/groups/${invite.data.group_id}`} replace />;

  return (
    <div className="mx-auto max-w-sm space-y-3 sm:pt-10">
      <h1 className="text-xl font-semibold">Join {invite.data.name}?</h1>
      <p className="text-neutral-600">Members so far: {invite.data.member_count}</p>
      <Button
        variant="primary"
        disabled={busy}
        onClick={() =>
          void run(async () => {
            const group = await api.joinInvite(code);
            void navigate(`/groups/${group.id}`, { replace: true });
          })
        }
      >
        Join group
      </Button>
      <ErrorText>{error}</ErrorText>
    </div>
  );
}
