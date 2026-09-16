import { useCallback, useEffect, useMemo, useState } from 'react';
import type { FC } from 'react';
import { DialogButton, Field, PanelSection, PanelSectionRow } from '@decky/ui';
import {
  upsertMapping,
  refreshBackendState,
  removeMapping,
  requestSavedMappingViews,
  type SavedMappingView
} from '@/shared/backend-state/state-service';
import { useBackendState } from '@/shared/hooks/useBackendState';
import { useShortcutMappings } from '@/shared/hooks/useShortcutMappings';
import { useShortcuts } from '@/shared/hooks/useShortcuts';
import { getSavedRecordRuntimeState } from '@/shared/saved-records';

export const SAVED_RECORDS_ROUTE = '/game-shortcut-patcher/saved-records';

const styles = `
  .gsp-saved-records-page {
    display: flex;
    flex-direction: column;
    gap: 10px;
    padding-bottom: 18px;
  }

  .gsp-saved-record-status {
    opacity: 0.75;
    font-size: 13px;
    line-height: 18px;
  }
`;

const statusLabels: Record<SavedMappingView['status'], string> = {
  candidate: 'Save before shortcut removal',
  pendingRecognition: 'Waiting for Steam to recognize the record',
  active: 'Active',
  suspended: 'Saved; shortcut currently present',
  conflict: 'Conflict requires attention'
};

const SavedRecordPage: FC = () => {
  const { status: backendStatus } = useBackendState();
  const { mappings } = useShortcutMappings();
  const shortcuts = useShortcuts();
  const [views, setViews] = useState<SavedMappingView[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string>();
  const [busyKey, setBusyKey] = useState<string>();

  const runtime = useMemo(
    () => mappings.map((mapping) => getSavedRecordRuntimeState(mapping.shortcutAppId, mapping.steamAppId)),
    [mappings, shortcuts]
  );

  const refresh = useCallback(async () => {
    if (backendStatus !== 'ready') return;
    setLoading(true);
    setError(undefined);
    try {
      setViews(await requestSavedMappingViews(runtime));
    } catch (refreshError: unknown) {
      setError(refreshError instanceof Error ? refreshError.message : 'Saved-record status is unavailable.');
    } finally {
      setLoading(false);
    }
  }, [backendStatus, runtime]);

  useEffect(() => {
    void refresh();
    const timer = window.setInterval((): void => {
      void refresh();
    }, 3000);
    return () => window.clearInterval(timer);
  }, [refresh]);

  const handleAdd = async (view: SavedMappingView) => {
    const key = `${view.shortcutAppId}:${view.steamAppId}`;
    setBusyKey(key);
    setError(undefined);
    try {
      const playtimeResponse = await SteamClient.Apps.GetPlaytime(Number(view.shortcutAppId)).catch(
        (): undefined => undefined
      );
      const playtime =
        typeof playtimeResponse?.nPlaytimeForever === 'number' &&
        Number.isSafeInteger(playtimeResponse.nPlaytimeForever) &&
        playtimeResponse.nPlaytimeForever >= 0
          ? playtimeResponse.nPlaytimeForever
          : undefined;
      await upsertMapping(view.shortcutAppId, view.steamAppId, true, playtime ?? 0);
      await refreshBackendState();
      await refresh();
    } catch (addError: unknown) {
      setError(addError instanceof Error ? addError.message : 'The saved record could not be added.');
    } finally {
      setBusyKey(undefined);
    }
  };

  const handleRemove = async (view: SavedMappingView) => {
    const key = `${view.shortcutAppId}:${view.steamAppId}`;
    setBusyKey(key);
    setError(undefined);
    try {
      await upsertMapping(view.shortcutAppId, view.steamAppId, false);
      await refreshBackendState();
      await refresh();
    } catch (removeError: unknown) {
      setError(removeError instanceof Error ? removeError.message : 'The saved record could not be removed.');
    } finally {
      setBusyKey(undefined);
    }
  };

  const handleRemoveMapping = async (view: SavedMappingView) => {
    const key = `${view.shortcutAppId}:${view.steamAppId}`;
    setBusyKey(key);
    setError(undefined);
    try {
      await removeMapping(view.shortcutAppId);
      await refresh();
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
    <PanelSection title='Saved Steam Records'>
      <style>{styles}</style>
      <div className='gsp-saved-records-page'>
        <Field
          label='Local presentation records'
          description='Save a record before removing its shortcut. Reconciliation creates the Steam manifest after the shortcut disappears.'
        />
        <DialogButton disabled={loading} onClick={() => void refresh()}>
          {loading ? 'Refreshing…' : 'Refresh status'}
        </DialogButton>
        {error && (
          <Field label='Saved-record operation needs attention' description={error}>
            <DialogButton onClick={() => void refresh()}>Retry</DialogButton>
          </Field>
        )}
        {backendStatus !== 'ready' && (
          <Field label='Backend state is unavailable' description='Try again when the plugin backend is ready.' />
        )}
        {backendStatus === 'ready' && views.length === 0 && !loading && (
          <Field label='No retained mappings' description='Create a shortcut mapping in the Quick Access Menu first.' />
        )}
        {views.map((view) => {
          const key = `${view.shortcutAppId}:${view.steamAppId}`;
          const isBusy = busyKey === key;
          const canAdd = view.action === 'add';
          const canRemove = view.action === 'remove' || view.status === 'suspended';
          const playtime = canAdd
            ? 'Playtime captured when saved'
            : view.playtimeAvailable
              ? `${view.playtime} lifetime minutes`
              : 'Playtime unavailable';
          const description = [shortcutName(view.shortcutAppId), statusLabels[view.status], playtime, view.lastError]
            .filter(Boolean)
            .join(' · ');
          return (
            <PanelSectionRow key={key}>
              <Field label={`${destinationName(view.steamAppId)} · AppID ${view.steamAppId}`} description={description}>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                  <span className='gsp-saved-record-status'>
                    Steam may require a restart or library refresh before the native page appears.
                  </span>
                  {canAdd && (
                    <DialogButton disabled={isBusy} onClick={() => void handleAdd(view)}>
                      {isBusy ? 'Working…' : 'Save record'}
                    </DialogButton>
                  )}
                  {canRemove && (
                    <DialogButton disabled={isBusy} onClick={() => void handleRemove(view)}>
                      {isBusy ? 'Working…' : 'Remove saved record'}
                    </DialogButton>
                  )}
                  <DialogButton disabled={isBusy} onClick={() => void handleRemoveMapping(view)}>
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

export default SavedRecordPage;
