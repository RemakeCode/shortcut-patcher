import { useCallback, useSyncExternalStore } from 'react';

const STORAGE_KEY = 'game-shortcut-patcher.mappings';

interface ShortcutMapping {
  shortcutAppId: string;
  steamAppId: string;
}

const loadMappings = (): ShortcutMapping[] => {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed as ShortcutMapping[];
  } catch {
    return [];
  }
};

let store: ShortcutMapping[] = loadMappings();
const listeners = new Set<() => void>();

const subscribe = (cb: () => void) => {
  listeners.add(cb);
  return () => listeners.delete(cb);
};

const getSnapshot = () => store;

const updateStore = (next: ShortcutMapping[]) => {
  store = next;
  localStorage.setItem(STORAGE_KEY, JSON.stringify(store));
  listeners.forEach((l) => l());
};

export const useShortcutMappings = () => {
  const mappings = useSyncExternalStore(subscribe, getSnapshot);

  const setMapping = useCallback((shortcutAppId: string, steamAppId: string) => {
    const idx = store.findIndex((m) => m.shortcutAppId === shortcutAppId);
    if (idx !== -1) {
      const next = [...store];
      next[idx] = { shortcutAppId, steamAppId };
      updateStore(next);
    } else {
      updateStore([...store, { shortcutAppId, steamAppId }]);
    }
  }, []);

  const removeMapping = useCallback((shortcutAppId: string) => {
    updateStore(store.filter((m) => m.shortcutAppId !== shortcutAppId));
  }, []);

  return { mappings, setMapping, removeMapping };
};
