import { BsController } from 'react-icons/bs';
import { definePlugin } from '@decky/ui';
import MainPage from '@/main';
import { installSteamTabsContentPatch } from '@/steam/steam-tabs-content-patch';

const LOG_PREFIX = '[Game Shortcut Patcher]';

export default definePlugin(() => {
  console.log(`${LOG_PREFIX} plugin loaded`);

  // This patches Steam's Tabs component instead of using routerHook.addPatch because
  // we need to replace only a tab's content field, not the whole App Details route.
  const uninstallSteamTabsContentPatch = installSteamTabsContentPatch();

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
      uninstallSteamTabsContentPatch();
      console.log(`${LOG_PREFIX} unmounting`);
    }
  };
});
