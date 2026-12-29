import { useEffect, useState } from 'react';

export type CopyStatus = 'idle' | 'copied' | 'failed';

export function useCopy(text: string) {
  const [status, setStatus] = useState<CopyStatus>('idle');

  useEffect(() => {
    if (status !== 'copied') return;
    const timer = setTimeout(() => setStatus('idle'), 3000);
    return () => clearTimeout(timer);
  }, [status]);

  const copy = async () => {
    try {
      // navigator.clipboard is missing outside HTTPS and in some in-app browsers.
      await navigator.clipboard.writeText(text);
      setStatus('copied');
    } catch {
      setStatus('failed');
    }
  };

  return { status, copy };
}
