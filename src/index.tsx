import { BsController } from 'react-icons/bs';
import { definePlugin, routerHook } from '@decky/api';
import { Marquee } from '@decky/ui';
import MainPage from '@/main';
import Mappings, { MAPPINGS_ROUTE } from '@/pages/mappings';
import {
  getBackendStateSnapshot,
  hydrateBackendState,
  subscribeBackendState
} from '@/shared/backend-state/state-service';
import { installShortcutCustomArtworkPatch } from '@/shared/shortcut-custom-artwork';
import { installShortcutPlaytime } from '@/shared/shortcut-playtime';
import { installAppDetailsPatch } from '@/tabs/app-details-patch';
import { installActivityPatch } from '@/tabs/activity-tab/activity-patch';
import { installAchievementRoutePatch } from '@/tabs/your-stuff-tab/achievement-route-patch';
import { clearNativeAchievementData } from '@/tabs/your-stuff-tab/achievement-store-patch';

const LOG_PREFIX = '[Game Shortcut Patcher]';

export default definePlugin(() => {
  console.log(`${LOG_PREFIX} plugin loaded`);

  let uninstallMappingPatches: (() => void) | undefined;
  let dismounted = false;
  routerHook.addRoute(MAPPINGS_ROUTE, Mappings);

  const installMappingPatchesWhenReady = () => {
    if (dismounted || uninstallMappingPatches || !getBackendStateSnapshot().state) return;

    // These patches synchronously read the hydrated mapping registry. The shortcut's
    // page-level route and launch identity remain unchanged.
    const cleanup = [
      installShortcutPlaytime(),
      installAppDetailsPatch(),
      installShortcutCustomArtworkPatch(),
      installAchievementRoutePatch(),
      installActivityPatch()
    ];
    uninstallMappingPatches = () => cleanup.reverse().forEach((uninstall) => uninstall());
  };

  const unsubscribeBackendState = subscribeBackendState(installMappingPatchesWhenReady);
  void hydrateBackendState().catch((error: unknown) => {
    console.error(`${LOG_PREFIX} backend hydration failed`, error);
  });
  installMappingPatchesWhenReady();

  return {
    name: 'Game Shortcut Patcher',
    titleView: <Marquee>Game Shortcut Patcher</Marquee>,
    content: <MainPage />,
    icon: <BsController />,
    async onDismount() {
      dismounted = true;
      unsubscribeBackendState();
      uninstallMappingPatches?.();
      routerHook.removeRoute(MAPPINGS_ROUTE);
      clearNativeAchievementData();
      console.log(`${LOG_PREFIX} unmounting`);
    }
  };
});
