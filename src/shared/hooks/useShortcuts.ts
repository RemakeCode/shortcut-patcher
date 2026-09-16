import { useState, useEffect } from 'react';
import { useShortcutMappings } from '@/shared/hooks/useShortcutMappings';
import { STEAM_APP_TYPE_SHORTCUT } from '@/shared/utils/utils';

export interface ShortcutApp {
  appid: string;
  display_name: string;
}

interface UseShortcutsOptions {
  unmappedOnly?: boolean;
}

export const useShortcuts = ({ unmappedOnly = false }: UseShortcutsOptions = {}): ShortcutApp[] => {
  const [shortcuts, setShortcuts] = useState<ShortcutApp[]>([]);
  const { mappings } = useShortcutMappings();

  useEffect(() => {
    const refresh = () => {
      const allApps = (window.appStore as Record<string, unknown>).allApps as Record<string, unknown>[] | undefined;
      if (!Array.isArray(allApps)) {
        setShortcuts([]);
        return;
      }

      const result: ShortcutApp[] = [];
      for (const app of allApps) {
        if (app.app_type === STEAM_APP_TYPE_SHORTCUT) {
          result.push({
            appid: String(app.appid),
            display_name: typeof app.display_name === 'string' ? (app.display_name as string) : `App ${app.appid}`
          });
        }
      }
      setShortcuts(result);
    };

    refresh();
    const refreshTimer = window.setInterval(refresh, 1000);
    return () => window.clearInterval(refreshTimer);
  }, []);

  if (!unmappedOnly) return shortcuts;

  const mappedShortcutAppIds = new Set(mappings.map((mapping) => mapping.shortcutAppId));
  return shortcuts.filter((shortcut) => !mappedShortcutAppIds.has(shortcut.appid));
};
