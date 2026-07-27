import { useSyncExternalStore } from 'react';
import {
  getBackendStateSnapshot,
  retryBackendHydration,
  subscribeBackendState
} from '@/shared/backend-state/state-service';

export function useBackendState() {
  const snapshot = useSyncExternalStore(subscribeBackendState, getBackendStateSnapshot);
  return { ...snapshot, retry: retryBackendHydration };
}
