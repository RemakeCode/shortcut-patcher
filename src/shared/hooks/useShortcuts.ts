import { useState, useEffect } from 'react';
import { EAppType } from '@decky/ui/dist/globals/steam-client/App';

export interface ShortcutApp {
  appid: string;
  display_name: string;
}

export const useShortcuts = (): ShortcutApp[] => {
  const [shortcuts, setShortcuts] = useState<ShortcutApp[]>([]);

  useEffect(() => {
    const allApps = (window.appStore as Record<string, unknown>).allApps as Record<string, unknown>[] | undefined;
    if (!Array.isArray(allApps)) {
      setShortcuts([]);
      return;
    }

    const result: ShortcutApp[] = [];
    for (const app of allApps) {
      if (app.app_type === EAppType.Shortcut) {
        result.push({
          appid: String(app.appid),
          display_name: typeof app.display_name === 'string' ? (app.display_name as string) : `App ${app.appid}`
        });
      }
    }
    setShortcuts(result);
  }, []);

  return shortcuts;
};
