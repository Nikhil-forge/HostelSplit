import { useSyncExternalStore } from 'react';
import { isSlow, subscribeSlow } from '../api/slow';

export const useServerSlow = () => useSyncExternalStore(subscribeSlow, isSlow);
