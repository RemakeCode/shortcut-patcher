import { useCallback, useSyncExternalStore } from 'react';
import { getBackendStateSnapshot, subscribeBackendState, updateSettings } from '@/shared/backend-state/state-service';

export function useSettings() {
  const { state } = useSyncExternalStore(subscribeBackendState, getBackendStateSnapshot);

  const setShowUnlockedAchievements = useCallback((showUnlockedAchievements: boolean) => {
    return updateSettings({ showUnlockedAchievements });
  }, []);

  const setShowShortcutPlaytime = useCallback((showShortcutPlaytime: boolean) => {
    return updateSettings({ showShortcutPlaytime });
  }, []);

  return { ...state.settings, setShowUnlockedAchievements, setShowShortcutPlaytime };
}
