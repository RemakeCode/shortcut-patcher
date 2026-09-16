import { useCallback, useSyncExternalStore } from 'react';
import {
  createMapping,
  getMappingsSnapshot,
  patchMapping,
  removeMapping,
  subscribeBackendState
} from '@/shared/backend-state/state-service';

export const useShortcutMappings = () => {
  const mappings = useSyncExternalStore(subscribeBackendState, getMappingsSnapshot);

  const setMapping = useCallback(
    (shortcutAppId: string, steamAppId: string, name: string) => {
      return mappings.some((mapping) => mapping.shortcutAppId === shortcutAppId)
        ? patchMapping(shortcutAppId, { steamAppId, name })
        : createMapping(shortcutAppId, steamAppId, name);
    },
    [mappings]
  );

  const remove = useCallback((shortcutAppId: string) => {
    return removeMapping(shortcutAppId);
  }, []);

  return { mappings, setMapping, removeMapping: remove };
};
