import { useCallback, useSyncExternalStore } from 'react';
import { getBackendStateSnapshot, subscribeBackendState, updateSettings } from '@/shared/backend-state/state-service';

export function useSettings() {
  const { state } = useSyncExternalStore(subscribeBackendState, getBackendStateSnapshot);

  const setShowUnlockedAchievements = useCallback((showUnlockedAchievements: boolean) => {
    return updateSettings({ showUnlockedAchievements });
  }, []);

  return { ...state.settings, setShowUnlockedAchievements };
}
