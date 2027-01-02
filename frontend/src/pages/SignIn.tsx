import { useState } from 'react';
import { api } from '../api/endpoints';
import { setSession } from '../auth/session';
import { Button, ErrorText, Field, inputClass } from '../components/ui';
import { DEV_LOGIN, GOOGLE_CLIENT_ID } from '../config';
import { useGoogleButton } from '../hooks/useGoogleButton';
import { useSubmit } from '../hooks/useSubmit';

export function SignIn() {
  const { busy, error, run } = useSubmit();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const google = useGoogleButton(GOOGLE_CLIENT_ID, (credential) => {
    void run(async () => setSession(await api.googleLogin(credential)));
  });

  return (
    <div className="surface-panel relative mx-auto mt-8 max-w-lg overflow-hidden p-6 sm:mt-20 sm:p-9">
      <div aria-hidden="true" className="pointer-events-none absolute -right-16 -top-20 size-64 rounded-full border border-accent/10 bg-accent/[0.03] shadow-[0_0_90px_rgba(105,245,208,0.08)]" />
      <div className="relative space-y-4">
      <p className="eyebrow text-accent">Shared expenses / simplified</p>
      <h1 className="text-4xl font-semibold tracking-tight sm:text-5xl">Good accounts.<br /><span className="text-muted">No awkward maths.</span></h1>
      <p className="max-w-sm text-muted">Keep room bills, groceries, and trip costs in sync with your people.</p>
      <div className="flex flex-wrap gap-2 py-2 text-[11px] text-muted">
        <span className="rounded-full border border-rule bg-paper-low px-3 py-1.5">SPLIT FAIRLY</span>
        <span className="rounded-full border border-rule bg-paper-low px-3 py-1.5">TRACK TOGETHER</span>
        <span className="rounded-full border border-rule bg-paper-low px-3 py-1.5">SETTLE CLEARLY</span>
      </div>
      {GOOGLE_CLIENT_ID ? (
        <>
          <div ref={google.container} className="min-h-11 rounded-lg" />
          {google.status === 'failed' && (
            <p className="text-sm">
              Google sign-in did not load. <Button onClick={google.retry}>Retry</Button>
            </p>
          )}
        </>
      ) : (
        !DEV_LOGIN && <ErrorText>Sign-in is not configured. Set VITE_GOOGLE_CLIENT_ID.</ErrorText>
      )}
      {busy && <p className="text-sm text-neutral-600">Signing in…</p>}
      <ErrorText>{error}</ErrorText>
      {DEV_LOGIN && (
        <form
          className="space-y-3 border-t border-rule pt-4"
          onSubmit={(event) => {
            event.preventDefault();
            void run(async () => setSession(await api.devLogin(name, email)));
          }}
        >
          <p className="text-sm text-neutral-600">Development login (local testing only)</p>
          <Field label="Name">
            <input className={inputClass} value={name} onChange={(e) => setName(e.target.value)} required maxLength={60} />
          </Field>
          <Field label="Email">
            <input className={inputClass} type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
          </Field>
          <Button type="submit" variant="primary" disabled={busy}>Sign in</Button>
        </form>
      )}
      </div>
    </div>
  );
}
