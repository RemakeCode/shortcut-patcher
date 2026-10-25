import { BsController } from 'react-icons/bs';
import { definePlugin, routerHook } from '@decky/api';
import { Marquee } from '@decky/ui';
import MainPage from '@/main';
import { installHomePatch } from '@/home/home-patch';
import Mappings, { MAPPINGS_ROUTE } from '@/pages/mappings';
import {
  getBackendStateSnapshot,
  getMappingsSnapshot,
  hydrateBackendState,
  subscribeBackendState
} from '@/shared/backend-state/state-service';
import { installShortcutPlaytime } from '@/shared/shortcut-playtime';
import { requestSharedMappedAppDetails } from '@/shared/utils/mapped-app-details';
import { installActivityPatch } from '@/tabs/activity-tab/activity-patch';
import { installNativeTabsDataPatch } from '@/tabs/native-tabs-data-patch';
import { installAchievementRoutePatch } from '@/tabs/your-stuff-tab/achievement-route-patch';
import { installAchievementQueryPatch } from '@/tabs/your-stuff-tab/achievement-query-patch';
import { clearNativeAchievementData } from '@/tabs/your-stuff-tab/achievement-store-patch';

const LOG_PREFIX = '[Game Shortcut Patcher]';

export default definePlugin(() => {
  console.log(`${LOG_PREFIX} plugin loaded`);

  let uninstallMappingPatches: (() => void) | undefined;
  let dismounted = false;
  routerHook.addRoute(MAPPINGS_ROUTE, Mappings);

  const installMappingPatchesWhenReady = () => {
    if (dismounted) return;

    if (uninstallMappingPatches || !getBackendStateSnapshot().state) return;

    const cleanup = [
      installShortcutPlaytime(),
      installAchievementRoutePatch(),
      installActivityPatch(),
      installAchievementQueryPatch()
    ];
    uninstallMappingPatches = () => cleanup.reverse().forEach((uninstall) => uninstall());
  };

  // The tabs-data patch installs immediately rather than waiting for hydration. Before mappings
  // load the bridge passes Steam's original body through unchanged; the route wrapper subscribes
  // to backend state and swaps in mapped data live once hydration arrives. Gating it would leave
  // a cold first open unpatched until the page is reopened.
  const uninstallNativeTabsDataPatch = installNativeTabsDataPatch();
  const uninstallHomePatch = installHomePatch();

  const unsubscribeBackendState = subscribeBackendState(installMappingPatchesWhenReady);
  // Warm Steam's details cache for mapped apps right after hydration so the first tab
  // open can use getSyncMappedAppDetails() instead of waiting for its first request.
  // Steam may replace these objects later; consumers read the live store on each visit.
  void hydrateBackendState()
    .then(() => {
      if (dismounted) return;
      for (const mapping of getMappingsSnapshot()) {
        const steamAppId = Number(mapping.steamAppId);
        if (Number.isSafeInteger(steamAppId))
          void requestSharedMappedAppDetails(steamAppId).catch((): void => undefined);
      }
    })
    .catch((error: unknown) => {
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
      uninstallNativeTabsDataPatch();
      uninstallHomePatch();
      clearNativeAchievementData();
      routerHook.removeRoute(MAPPINGS_ROUTE);
      console.log(`${LOG_PREFIX} unmounting`);
    }
  };
});
