import type { FC } from 'react';
import { useState } from 'react';
import type { SingleDropdownOption } from '@decky/ui';
import {
  DialogButtonPrimary,
  Dropdown,
  Field,
  Navigation,
  PanelSection,
  PanelSectionRow,
  ToggleField
} from '@decky/ui';
import { SteamAppSearchForm } from '@/qam/steam-app-search/steam-app-search-form';
import { MAPPINGS_ROUTE } from '@/pages/mappings';
import { useShortcuts } from '@/shared/hooks/useShortcuts';
import { useShortcutMappings } from '@/shared/hooks/useShortcutMappings';
import { useSettings } from '@/shared/hooks/useSettings';

const PENDING_APP_ID_TIMEOUT_MS = 1000;

const shortcutMappingPanelStyles = `
  .gsp-shortcut-mapping-editor {
    display: flex;
    flex-direction: column;
    gap: 16px;
  }
`;

let _pendingAppId: string | null = null;
let _pendingAppIdTimeout: number | undefined;

function clearPendingAppId() {
  _pendingAppId = null;
  if (_pendingAppIdTimeout !== undefined) {
    window.clearTimeout(_pendingAppIdTimeout);
    _pendingAppIdTimeout = undefined;
  }
}

function preservePendingAppId(appId: string) {
  clearPendingAppId();
  _pendingAppId = appId;
  _pendingAppIdTimeout = window.setTimeout(clearPendingAppId, PENDING_APP_ID_TIMEOUT_MS);
}

function consumePendingAppId() {
  const appId = _pendingAppId;
  clearPendingAppId();
  return appId;
}

const ShortcutMappingPanel: FC = () => {
  const shortcuts = useShortcuts({ unmappedOnly: true });
  const { mappings, setMapping } = useShortcutMappings();
  const {
    showUnlockedAchievements,
    showShortcutPlaytime,
    showManagedGameNews,
    setShowManagedGameNews,
    useBigPictureYouTubeFallback,
    setShowUnlockedAchievements,
    setShowShortcutPlaytime,
    setUseBigPictureYouTubeFallback
  } = useSettings();
  const [selectedAppId, setSelectedAppId] = useState<string | null>(consumePendingAppId);

  const dropdownOptions: Array<SingleDropdownOption> = shortcuts.map((s) => ({
    data: s.appid,
    label: s.display_name
  }));

  const selectedShortcut = selectedAppId ? shortcuts.find((shortcut) => shortcut.appid === selectedAppId) : undefined;
  const mappingFlowActive = selectedShortcut !== undefined;
  const hasAvailableShortcuts = shortcuts.length > 0;

  const handleDropdownChange = (value: SingleDropdownOption) => {
    const appid = String(value.data);
    preservePendingAppId(appid);
    setSelectedAppId(appid);
  };

  const handleSave = async (steamAppId: string, name: string) => {
    if (selectedAppId === null) return;
    await setMapping(selectedAppId, steamAppId, name);
    clearPendingAppId();
    setSelectedAppId(null);
  };

  const handleCancel = () => {
    clearPendingAppId();
    setSelectedAppId(null);
  };

  return (
    <PanelSection title='Shortcut Mappings'>
      <style>{shortcutMappingPanelStyles}</style>
      <Field
        className='gsp-shortcut-mapping-editor'
        highlightOnFocus={false}
        description={
          hasAvailableShortcuts ? 'Select from a list of shortcuts to map to Steam' : 'No shortcuts available'
        }
        label={
          <div style={{ flex: 1 }}>
            <Dropdown
              rgOptions={dropdownOptions}
              selectedOption={selectedShortcut?.appid ?? null}
              strDefaultLabel={hasAvailableShortcuts ? 'Select a shortcut...' : 'No shortcuts available'}
              menuLabel='Game Shortcuts'
              disabled={!hasAvailableShortcuts}
              onChange={handleDropdownChange}
            />
            {selectedShortcut !== undefined && (
              <SteamAppSearchForm
                key={selectedShortcut.appid}
                shortcut={selectedShortcut}
                onSave={handleSave}
                onCancel={handleCancel}
              />
            )}
          </div>
        }
      />

      {!mappingFlowActive && (
        <>
          <PanelSectionRow>
            <ToggleField
              label='Show Unlocked Achievements from Sentinel'
              description='Show Sentinel achievement unlocks and progress in Steam.'
              checked={showUnlockedAchievements}
              onChange={(value) => {
                void setShowUnlockedAchievements(value).catch((error: unknown) =>
                  console.error('[Game Shortcut Patcher] failed to update settings', error)
                );
              }}
            />
          </PanelSectionRow>
          <PanelSectionRow>
            <ToggleField
              label='Show Shortcut Playtime'
              description='Show shortcut-owned playtime in Steam Home and achievements.'
              checked={showShortcutPlaytime}
              onChange={(value) => {
                void setShowShortcutPlaytime(value).catch((error: unknown) =>
                  console.error('[Game Shortcut Patcher] failed to update settings', error)
                );
              }}
            />
          </PanelSectionRow>
          <PanelSectionRow>
            <ToggleField
              label='Show managed game news on Home'
              description="Include announcements from mapped games in What's New."
              checked={showManagedGameNews}
              onChange={(value) => {
                void setShowManagedGameNews(value).catch((error: unknown) =>
                  console.error('[Game Shortcut Patcher] failed to update settings', error)
                );
              }}
            />
          </PanelSectionRow>
          <PanelSectionRow>
            <ToggleField
              label='Use fallback YouTube player in Big Picture'
              description='Use the plugin player when Community videos do not play in Big Picture.'
              checked={useBigPictureYouTubeFallback}
              onChange={(value) => {
                void setUseBigPictureYouTubeFallback(value).catch((error: unknown) =>
                  console.error('[Game Shortcut Patcher] failed to update settings', error)
                );
              }}
            />
          </PanelSectionRow>

          <Field
            highlightOnFocus={false}
            label={
              <DialogButtonPrimary
                onClick={() => {
                  Navigation.Navigate(MAPPINGS_ROUTE);
                  Navigation.CloseSideMenus();
                }}
              >
                Manage Shortcuts{mappings.length > 0 ? ` (${mappings.length})` : ''}
              </DialogButtonPrimary>
            }
          ></Field>
        </>
      )}
    </PanelSection>
  );
};

export default ShortcutMappingPanel;
