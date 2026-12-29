import { useCallback, useEffect, useRef, useState } from 'react';

interface State<T> {
  data: T | null;
  error: unknown;
  loading: boolean;
}

/**
 * Loads data, keeps the last good copy if a refresh fails, and refetches when
 * the user comes back to the app. `load` is captured on first render: remount
 * (with `key`) to load something else.
 */
export function useResource<T>(load: () => Promise<T>) {
  const loader = useRef(load);
  const latest = useRef(0);
  const inFlight = useRef(false);
  const [state, setState] = useState<State<T>>({ data: null, error: null, loading: true });

  const reload = useCallback(async () => {
    const run = ++latest.current;
    inFlight.current = true;
    setState((previous) => ({ ...previous, loading: true }));
    try {
      const data = await loader.current();
      // A newer load has started: drop this older answer.
      if (run !== latest.current) return;
      inFlight.current = false;
      setState({ data, error: null, loading: false });
    } catch (error) {
      if (run !== latest.current) return;
      inFlight.current = false;
      setState((previous) => ({ ...previous, error, loading: false }));
    }
  }, []);

  useEffect(() => {
    void reload();
    const onReturn = () => {
      if (document.visibilityState === 'visible' && !inFlight.current) void reload();
    };
    window.addEventListener('focus', onReturn);
    document.addEventListener('visibilitychange', onReturn);
    return () => {
      latest.current += 1;
      inFlight.current = false;
      window.removeEventListener('focus', onReturn);
      document.removeEventListener('visibilitychange', onReturn);
    };
  }, [reload]);

  return { ...state, reload };
}
