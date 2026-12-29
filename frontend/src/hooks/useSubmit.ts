import { useCallback, useEffect, useRef, useState } from 'react';
import { errorText } from '../api/client';

/** Runs one write at a time, exposing busy and error state. */
export function useSubmit() {
  const running = useRef(false);
  const mounted = useRef(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const run = useCallback(
    async (task: () => Promise<void>, onError?: (error: unknown) => void) => {
      // A ref, so a double tap before re-render cannot submit twice.
      if (running.current) return;
      running.current = true;
      setBusy(true);
      setError(null);
      try {
        await task();
      } catch (caught) {
        setError(errorText(caught));
        onError?.(caught);
      } finally {
        running.current = false;
        setBusy(false);
      }
    },
    [],
  );

  return { busy, error, setError, run, mounted };
}
