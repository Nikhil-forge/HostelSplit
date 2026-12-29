import { useCallback, useEffect, useRef, useState } from 'react';
import { renderGoogleButton } from '../auth/google';

export type GoogleButtonStatus = 'loading' | 'ready' | 'failed';

export function useGoogleButton(clientId: string, onCredential: (credential: string) => void) {
  const container = useRef<HTMLDivElement>(null);
  const handler = useRef(onCredential);
  const [status, setStatus] = useState<GoogleButtonStatus>('loading');
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    handler.current = onCredential;
  });

  useEffect(() => {
    const element = container.current;
    if (!element || !clientId) return;
    let cancelled = false;
    setStatus('loading');
    renderGoogleButton(element, clientId, (credential) => handler.current(credential)).then(
      () => {
        if (!cancelled) setStatus('ready');
      },
      () => {
        if (!cancelled) setStatus('failed');
      },
    );
    return () => {
      cancelled = true;
    };
  }, [clientId, attempt]);

  const retry = useCallback(() => setAttempt((n) => n + 1), []);

  return { container, status, retry };
}
