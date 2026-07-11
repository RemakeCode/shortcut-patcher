import { useEffect } from 'react';
import type { FC } from 'react';
import { useState } from 'react';
import {
  PanelSection,
  PanelSectionRow,
  Field,
  Dropdown,
  TextField,
  SingleDropdownOption,
  DialogButton,
  ToggleField
} from '@decky/ui';
import { useShortcuts } from '@/shared/hooks/useShortcuts';
import { useShortcutMappings } from '@/shared/hooks/useShortcutMappings';
import { useSettings } from '@/shared/hooks/useSettings';
let _pendingAppId: string | null = null;

const ShortcutMappingPanel: FC = () => {
  const shortcuts = useShortcuts();
  const { mappings, setMapping, removeMapping } = useShortcutMappings();
  const { showUnlockedAchievements, setShowUnlockedAchievements } = useSettings();
  const [selectedAppId, setSelectedAppId] = useState<string | null>(null);
  const [steamAppId, setSteamAppId] = useState('');

  useEffect(() => {
    if (_pendingAppId !== null && selectedAppId === null) {
      const id = _pendingAppId;
      setSelectedAppId(id);
      const existing = mappings.find((m) => m.shortcutAppId === id)?.steamAppId;
      setSteamAppId(existing ?? '');
    }
  }, []);

  const dropdownOptions: Array<SingleDropdownOption> = shortcuts.map((s) => ({
    data: s.appid,
    label: s.display_name
  }));

  const existingMapping = selectedAppId ? mappings.find((m) => m.shortcutAppId === selectedAppId) : undefined;

  const handleDropdownChange = (value: SingleDropdownOption) => {
    const appid = typeof value === 'object' ? value.data : value;
    _pendingAppId = appid;
    setSelectedAppId(appid);
    const existing = mappings.find((m) => m.shortcutAppId === appid)?.steamAppId;
    setSteamAppId(existing ?? '');
  };

  const handleSave = () => {
    if (selectedAppId === null) return;
    setMapping(selectedAppId, steamAppId);
    _pendingAppId = null;
    setSelectedAppId(null);
    setSteamAppId('');
  };

  const handleRemove = (shortcutId: string) => {
    removeMapping(shortcutId);
    if (shortcutId === selectedAppId) {
      _pendingAppId = null;
      setSelectedAppId(null);
      setSteamAppId('');
    }
  };

  return (
    <PanelSection title='Shortcut Mappings'>
      <PanelSectionRow>
        <Dropdown
          rgOptions={dropdownOptions}
          selectedOption={selectedAppId}
          strDefaultLabel='Select a shortcut...'
          menuLabel='Game Shortcuts'
          onChange={handleDropdownChange}
        />
      </PanelSectionRow>
      {selectedAppId !== null && (
        <>
          <PanelSectionRow>
            <TextField
              label='Steam App ID'
              mustBeNumeric
              value={steamAppId}
              onChange={(e) => setSteamAppId(e.target.value)}
            />
          </PanelSectionRow>
          <PanelSectionRow>
            <DialogButton
              disabled={steamAppId.trim() === '' || steamAppId === (existingMapping?.steamAppId ?? '')}
              onClick={handleSave}
            >
              Save
            </DialogButton>
          </PanelSectionRow>
        </>
      )}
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
                  <span
                    onClick={() => handleRemove(m.shortcutAppId)}
                    style={{ cursor: 'pointer', color: 'var(--text-muted)' }}
                  >
                    ✕
                  </span>
                </Field>
              </PanelSectionRow>
            );
          })}
        </>
      )}
      <PanelSectionRow>
        <ToggleField
          label='Show Unlocked Achievements from Sentinel'
          description='Use the local Sentinel achievement watcher for unlocks and progress.'
          checked={showUnlockedAchievements}
          onChange={setShowUnlockedAchievements}
        />
      </PanelSectionRow>
    </PanelSection>
  );
};

export default ShortcutMappingPanel;
