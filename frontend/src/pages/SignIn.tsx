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
    <div className="mx-auto max-w-sm space-y-4 border-y border-rule py-8 sm:mt-20">
      <p className="eyebrow">Hostel and trip ledger</p>
      <h1 className="text-4xl font-semibold">Sign in</h1>
      <p className="text-muted">Split room bills, mess groceries and trip costs without the spreadsheet.</p>
      {GOOGLE_CLIENT_ID ? (
        <>
          <div ref={google.container} className="min-h-11" />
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
          className="space-y-3 border-t border-neutral-200 pt-4"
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
  );
}
