import { BsController } from 'react-icons/bs';
import { definePlugin } from '@decky/ui';
import MainPage from '@/main';
import { installShortcutCustomArtworkPatch } from '@/shared/shortcut-custom-artwork';
import { installSteamTabsContentPatch } from '@/tabs/tabs-content-patch';
import { installNativeAchievementRoutePatch } from '@/tabs/your-stuff-tab/native-achievement-route';
import { clearNativeAchievementData } from '@/tabs/your-stuff-tab/native-achievement-store';

const LOG_PREFIX = '[Game Shortcut Patcher]';

export default definePlugin(() => {
  console.log(`${LOG_PREFIX} plugin loaded`);

  // This patches Steam's Tabs component instead of using routerHook.addPatch because
  // we need to replace only a tab's content field, not the whole App Details route.
  const uninstallSteamTabsContentPatch = installSteamTabsContentPatch();
  const uninstallShortcutCustomArtworkPatch = installShortcutCustomArtworkPatch();
  const uninstallNativeAchievementRoutePatch = installNativeAchievementRoutePatch();

  return {
    name: 'Game Shortcut Patcher',
    titleView: (
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', width: '100%' }}>
        <span>Game Shortcut Patcher</span>
      </div>
    ),
    content: <MainPage />,
    icon: <BsController />,
    async onDismount() {
      uninstallNativeAchievementRoutePatch();
      uninstallShortcutCustomArtworkPatch();
      clearNativeAchievementData();
      uninstallSteamTabsContentPatch();
      console.log(`${LOG_PREFIX} unmounting`);
    }
  };
});
