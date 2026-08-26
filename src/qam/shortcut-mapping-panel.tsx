import { useState } from 'react';
import type { FC } from 'react';
import { Dropdown, Field, Focusable, PanelSection, PanelSectionRow, ToggleField } from '@decky/ui';
import type { SingleDropdownOption } from '@decky/ui';
import { FiX } from 'react-icons/fi';
import { SteamAppSearchForm } from '@/qam/steam-app-search/steam-app-search-form';
import { useShortcuts } from '@/shared/hooks/useShortcuts';
import { useShortcutMappings } from '@/shared/hooks/useShortcutMappings';
import { useSettings } from '@/shared/hooks/useSettings';

const PENDING_APP_ID_TIMEOUT_MS = 1000;

const shortcutMappingPanelStyles = `
  .gsp-shortcut-mapping-editor {
    display: flex;
    flex-direction: column;
    gap: 8px;
    margin-bottom: 8px;
  }

  .gsp-remove-mapping-button {
    display: flex;
    width: 24px;
    min-width: 24px;
    height: 40px;
    min-height: 40px;
    padding: 0;
    align-items: center;
    justify-content: center;
    color: var(--text-muted);
    cursor: pointer;
  }

  .gsp-remove-mapping-button-focused {
    color: white;
    background: rgba(255, 255, 255, 0.18);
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
  const shortcuts = useShortcuts();
  const { mappings, setMapping, removeMapping } = useShortcutMappings();
  const {
    showUnlockedAchievements,
    showShortcutPlaytime,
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

  const existingMapping = selectedAppId ? mappings.find((m) => m.shortcutAppId === selectedAppId) : undefined;
  const selectedShortcut = selectedAppId ? shortcuts.find((shortcut) => shortcut.appid === selectedAppId) : undefined;
  const mappingFlowActive = selectedShortcut !== undefined;

  const handleDropdownChange = (value: SingleDropdownOption) => {
    const appid = String(value.data);
    preservePendingAppId(appid);
    setSelectedAppId(appid);
  };

  const handleSave = async (steamAppId: string) => {
    if (selectedAppId === null) return;
    await setMapping(selectedAppId, steamAppId);
    clearPendingAppId();
    setSelectedAppId(null);
  };

  const handleRemove = (shortcutId: string) => {
    void removeMapping(shortcutId)
      .then(() => {
        if (shortcutId === selectedAppId) {
          clearPendingAppId();
          setSelectedAppId(null);
        }
      })
      .catch((error: unknown) => console.error('[Game Shortcut Patcher] failed to remove mapping', error));
  };

  const handleCancel = () => {
    clearPendingAppId();
    setSelectedAppId(null);
  };

  return (
    <PanelSection title='Shortcut Mappings'>
      <style>{shortcutMappingPanelStyles}</style>
      <div className='gsp-shortcut-mapping-editor'>
        <Dropdown
          rgOptions={dropdownOptions}
          selectedOption={selectedAppId}
          strDefaultLabel='Select a shortcut...'
          menuLabel='Game Shortcuts'
          onChange={handleDropdownChange}
        />
        {selectedShortcut !== undefined && (
          <SteamAppSearchForm
            key={selectedShortcut.appid}
            shortcut={selectedShortcut}
            currentSteamAppId={existingMapping?.steamAppId}
            onSave={handleSave}
            onCancel={handleCancel}
          />
        )}
      </div>
      {mappings.length > 0 && (
        <>
          <PanelSectionRow>
            <Field label='' description='' />
          </PanelSectionRow>
          {mappings.map((m) => {
            const name = shortcuts.find((s) => s.appid === m.shortcutAppId)?.display_name ?? `App ${m.shortcutAppId}`;
            return (
              <PanelSectionRow key={m.shortcutAppId}>
                <Field label={name} description={`Steam ID: ${m.steamAppId}`}>
                  <Focusable
                    className='gsp-remove-mapping-button'
                    focusClassName='gsp-remove-mapping-button-focused'
                    role='button'
                    aria-label={`Remove mapping for ${name}`}
                    onActivate={() => handleRemove(m.shortcutAppId)}
                    onClick={() => handleRemove(m.shortcutAppId)}
                  >
                    <FiX aria-hidden size={16} />
                  </Focusable>
                </Field>
              </PanelSectionRow>
            );
          })}
        </>
      )}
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
        </>
      )}
    </PanelSection>
  );
};

export default ShortcutMappingPanel;
