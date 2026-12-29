import { useSyncExternalStore } from 'react';
import { getSession, subscribeSession } from '../auth/session';

export const useSession = () => useSyncExternalStore(subscribeSession, getSession);

/** For screens that only render when signed in. */
export function useUser() {
  const session = useSession();
  if (!session) throw new Error('useUser called while signed out');
  return session.user;
}
