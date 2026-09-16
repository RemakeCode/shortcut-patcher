import { useCallback, useSyncExternalStore } from 'react';
import { getSettingsSnapshot, subscribeBackendState, updateSettings } from '@/shared/backend-state/state-service';

export function useSettings() {
  const settings = useSyncExternalStore(subscribeBackendState, getSettingsSnapshot);

  const setShowUnlockedAchievements = useCallback((showUnlockedAchievements: boolean) => {
    return updateSettings({ showUnlockedAchievements });
  }, []);

  const setShowShortcutPlaytime = useCallback((showShortcutPlaytime: boolean) => {
    return updateSettings({ showShortcutPlaytime });
  }, []);

  const setUseBigPictureYouTubeFallback = useCallback((useBigPictureYouTubeFallback: boolean) => {
    return updateSettings({ useBigPictureYouTubeFallback });
  }, []);

  return { ...settings, setShowUnlockedAchievements, setShowShortcutPlaytime, setUseBigPictureYouTubeFallback };
}
