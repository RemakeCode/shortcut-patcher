import { BsController } from 'react-icons/bs';
import { definePlugin } from '@decky/ui';
import MainPage from '@/main';
import { installShortcutCustomArtworkPatch } from '@/shared/shortcut-custom-artwork';
import { installAppDetailsPatch } from '@/tabs/app-details-patch';
import { installActivityPatch } from '@/tabs/activity-tab/activity-patch';
import { installAchievementRoutePatch } from '@/tabs/your-stuff-tab/achievement-route-patch';
import { clearNativeAchievementData } from '@/tabs/your-stuff-tab/achievement-store-patch';

const LOG_PREFIX = '[Game Shortcut Patcher]';

export default definePlugin(() => {
  console.log(`${LOG_PREFIX} plugin loaded`);

  // This patches Steam's native App Details tabs tree while leaving the shortcut's
  // page-level route and launch identity unchanged.
  const uninstallAppDetailsPatch = installAppDetailsPatch();
  const uninstallShortcutCustomArtworkPatch = installShortcutCustomArtworkPatch();
  const uninstallAchievementRoutePatch = installAchievementRoutePatch();
  const uninstallActivityPatch = installActivityPatch();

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
      uninstallAppDetailsPatch();
      uninstallActivityPatch();
      uninstallAchievementRoutePatch();
      uninstallShortcutCustomArtworkPatch();
      clearNativeAchievementData();
      console.log(`${LOG_PREFIX} unmounting`);
    }
  };
});
