import { useCallback, useSyncExternalStore } from 'react';

const STORAGE_KEY = 'game-shortcut-patcher.settings';

interface Settings {
  showUnlockedAchievements: boolean;
}

const defaultSettings: Settings = {
  showUnlockedAchievements: false
};

function parseSettings(raw: string | null): Settings | undefined {
  if (!raw) return undefined;

  const parsed = JSON.parse(raw) as Partial<Settings>;
  return {
    showUnlockedAchievements: parsed.showUnlockedAchievements === true
  };
}

function loadSettings(): Settings {
  try {
    return parseSettings(localStorage.getItem(STORAGE_KEY)) ?? defaultSettings;
  } catch {
    return defaultSettings;
  }
}

let store = loadSettings();
const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function getSnapshot() {
  return store;
}

function updateStore(next: Settings) {
  store = next;
  localStorage.setItem(STORAGE_KEY, JSON.stringify(store));
  listeners.forEach((listener) => listener());
}

export function useSettings() {
  const settings = useSyncExternalStore(subscribe, getSnapshot);

  const setShowUnlockedAchievements = useCallback((showUnlockedAchievements: boolean) => {
    updateStore({ ...store, showUnlockedAchievements });
  }, []);

  return { ...settings, setShowUnlockedAchievements };
}
