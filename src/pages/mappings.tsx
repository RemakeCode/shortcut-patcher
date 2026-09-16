import { useState } from 'react';
import type { FC } from 'react';
import { DialogButton, Field, PanelSection, PanelSectionRow } from '@decky/ui';
import {
  patchMapping,
  refreshBackendState,
  removeMapping,
  type ShortcutMapping
} from '@/shared/backend-state/state-service';
import { useBackendState } from '@/shared/hooks/useBackendState';
import { useShortcutMappings } from '@/shared/hooks/useShortcutMappings';
import { useShortcuts } from '@/shared/hooks/useShortcuts';

export const MAPPINGS_ROUTE = '/game-shortcut-patcher/mappings';

const styles = `
  .gsp-mappings-page {
    display: flex;
    flex-direction: column;
    gap: 10px;
    padding-bottom: 18px;
  }

  .gsp-mapping-status {
    opacity: 0.75;
    font-size: 13px;
    line-height: 18px;
  }
`;

const Mappings: FC = () => {
  const { status: backendStatus } = useBackendState();
  const { mappings } = useShortcutMappings();
  const shortcuts = useShortcuts();
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string>();
  const [busyKey, setBusyKey] = useState<string>();

  const refresh = async () => {
    setRefreshing(true);
    setError(undefined);
    try {
      await refreshBackendState();
    } catch (refreshError: unknown) {
      setError(refreshError instanceof Error ? refreshError.message : 'Mapping status is unavailable.');
    } finally {
      setRefreshing(false);
    }
  };

  const handleAdd = async (mapping: ShortcutMapping) => {
    const key = `${mapping.shortcutAppId}:${mapping.steamAppId}`;
    setBusyKey(key);
    setError(undefined);
    try {
      await patchMapping(mapping.shortcutAppId, { playtime: mapping.playtime, saveToSteam: true });
    } catch (addError: unknown) {
      setError(addError instanceof Error ? addError.message : 'The mapping could not be added to Steam.');
    } finally {
      setBusyKey(undefined);
    }
  };

  const handleRemove = async (mapping: ShortcutMapping) => {
    const key = `${mapping.shortcutAppId}:${mapping.steamAppId}`;
    setBusyKey(key);
    setError(undefined);
    try {
      await patchMapping(mapping.shortcutAppId, { saveToSteam: false });
    } catch (removeError: unknown) {
      setError(removeError instanceof Error ? removeError.message : 'The mapping could not be removed from Steam.');
    } finally {
      setBusyKey(undefined);
    }
  };

  const handleRemoveMapping = async (mapping: ShortcutMapping) => {
    const key = `${mapping.shortcutAppId}:${mapping.steamAppId}`;
    setBusyKey(key);
    setError(undefined);
    try {
      await removeMapping(mapping.shortcutAppId);
    } catch (removeError: unknown) {
      setError(removeError instanceof Error ? removeError.message : 'The mapping could not be removed.');
    } finally {
      setBusyKey(undefined);
    }
  };

  const shortcutName = (shortcutAppId: string): string =>
    shortcuts.find((shortcut) => shortcut.appid === shortcutAppId)?.display_name ?? `Shortcut ${shortcutAppId}`;

  const destinationName = (steamAppId: string): string => {
    const overview = window.appStore.GetAppOverviewByAppID(Number(steamAppId)) as { display_name?: unknown } | null;
    if (typeof overview?.display_name === 'string' && overview.display_name.trim() !== '') return overview.display_name;
    const details = window.appDetailsStore.GetAppDetails(Number(steamAppId)) as { strDisplayName?: unknown } | null;
    if (typeof details?.strDisplayName === 'string' && details.strDisplayName.trim() !== '')
      return details.strDisplayName;
    return `Steam App ${steamAppId}`;
  };

  return (
    <PanelSection title='Steam Mappings'>
      <style>{styles}</style>
      <div className='gsp-mappings-page'>
        <Field
          label='Mapped games'
          description='Mappings remain available after their Steam shortcuts disappear. Add one to Steam when you want its native page preserved.'
        />
        <DialogButton disabled={refreshing} onClick={() => void refresh()}>
          {refreshing ? 'Refreshing…' : 'Refresh mappings'}
        </DialogButton>
        {error && (
          <Field label='Mapping operation needs attention' description={error}>
            <DialogButton onClick={() => void refresh()}>Retry</DialogButton>
          </Field>
        )}
        {backendStatus !== 'ready' && (
          <Field label='Backend state is unavailable' description='Try again when the plugin backend is ready.' />
        )}
        {backendStatus === 'ready' && mappings.length === 0 && !refreshing && (
          <Field label='No mappings' description='Create a shortcut mapping in the Quick Access Menu first.' />
        )}
        {mappings.map((mapping) => {
          const key = `${mapping.shortcutAppId}:${mapping.steamAppId}`;
          const isBusy = busyKey === key;
          const sourcePresent = shortcuts.some((shortcut) => shortcut.appid === mapping.shortcutAppId);
          const canAdd = !mapping.saveToSteam && !sourcePresent;
          const canRemove = mapping.saveToSteam;
          const status = mapping.saveToSteam
            ? 'Added to Steam'
            : sourcePresent
              ? 'Shortcut currently present'
              : 'Available for posterity';
          const description = [shortcutName(mapping.shortcutAppId), status, `${mapping.playtime} lifetime minutes`]
            .filter(Boolean)
            .join(' · ');
          return (
            <PanelSectionRow key={key}>
              <Field
                label={`${destinationName(mapping.steamAppId)} · AppID ${mapping.steamAppId}`}
                description={description}
              >
                <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                  <span className='gsp-mapping-status'>
                    Steam may require a restart or library refresh before the native page appears.
                  </span>
                  {canAdd && (
                    <DialogButton disabled={isBusy} onClick={() => void handleAdd(mapping)}>
                      {isBusy ? 'Working…' : 'Add to Steam'}
                    </DialogButton>
                  )}
                  {canRemove && (
                    <DialogButton disabled={isBusy} onClick={() => void handleRemove(mapping)}>
                      {isBusy ? 'Working…' : 'Remove from Steam'}
                    </DialogButton>
                  )}
                  <DialogButton disabled={isBusy} onClick={() => void handleRemoveMapping(mapping)}>
                    Remove mapping
                  </DialogButton>
                </div>
              </Field>
            </PanelSectionRow>
          );
        })}
      </div>
    </PanelSection>
  );
};

export default Mappings;
