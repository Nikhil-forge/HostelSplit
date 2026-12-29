import type { AuthResponse } from '../api/types';

const KEY = 'hostelsplit.session';
const listeners = new Set<() => void>();
let current = read();

function read(): AuthResponse | null {
  try {
    const value = JSON.parse(localStorage.getItem(KEY) ?? 'null');
    if (typeof value?.token === 'string' && typeof value?.user?.id === 'number') return value;
  } catch {
    // Storage blocked or corrupt: treat as signed out.
  }
  return null;
}

const emit = () => listeners.forEach((listener) => listener());

export const getSession = () => current;

export function setSession(session: AuthResponse | null): void {
  current = session;
  try {
    if (session) localStorage.setItem(KEY, JSON.stringify(session));
    else localStorage.removeItem(KEY);
  } catch {
    // Storage blocked: the session lasts until the page is closed.
  }
  emit();
}

export const signOut = () => setSession(null);

/** Ignores a late 401 that belongs to an earlier sign-in. */
export function signOutIfToken(token: string): void {
  if (current?.token === token) signOut();
}

export function subscribeSession(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

// Keep tabs in step.
if (typeof window !== 'undefined') {
  window.addEventListener('storage', (event) => {
    if (event.key !== KEY && event.key !== null) return;
    current = read();
    emit();
  });
}
