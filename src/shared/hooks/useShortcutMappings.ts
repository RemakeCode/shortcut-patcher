import { useCallback, useSyncExternalStore } from 'react';
import {
  getBackendStateSnapshot,
  removeMapping,
  subscribeBackendState,
  upsertMapping
} from '@/shared/backend-state/state-service';

export const useShortcutMappings = () => {
  const { state } = useSyncExternalStore(subscribeBackendState, getBackendStateSnapshot);

  const setMapping = useCallback((shortcutAppId: string, steamAppId: string) => {
    return upsertMapping(shortcutAppId, steamAppId);
  }, []);

  const remove = useCallback((shortcutAppId: string) => {
    return removeMapping(shortcutAppId);
  }, []);

  return { mappings: state.mappings, setMapping, removeMapping: remove };
};
