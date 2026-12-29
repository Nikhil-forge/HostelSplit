// Tracks whether any request has been waiting long enough to tell the user that
// the (free, sleeping) server is waking up.

const SLOW_AFTER_MS = 4000;

let slowCount = 0;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((listener) => listener());

/** Call when a request starts; call the returned function when it ends. */
export function trackRequest(): () => void {
  let counted = false;
  const timer = setTimeout(() => {
    counted = true;
    slowCount += 1;
    emit();
  }, SLOW_AFTER_MS);

  return () => {
    clearTimeout(timer);
    if (!counted) return;
    counted = false;
    slowCount -= 1;
    emit();
  };
}

export function subscribeSlow(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export const isSlow = () => slowCount > 0;
