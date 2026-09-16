import { useEffect, useState } from 'react';
import type { FC } from 'react';
import { getExternalResourceURL } from '@decky/api';
import { DialogButton, DialogButtonPrimary, Field, Marquee, TextField } from '@decky/ui';
import LoadingSpinner from '@/shared/components/loading-spinner';
import { Fetcher } from '@/shared/fetcher';
import type { ShortcutApp } from '@/shared/hooks/useShortcuts';
import { useSteamAppSearch } from '@/shared/hooks/useSteamAppSearch';
import { parseSteamAppId } from '@/shared/utils/utils';

const STEAM_APP_SEARCH_URL = 'https://steamcommunity.com/actions/SearchApps/';
const MAX_SEARCH_RESULTS = 10;
const fetcher = new Fetcher();

interface SteamAppSearchResult {
  appId: string;
  name: string;
  iconUrl?: string;
}

function mapSearchResults(payload: unknown): SteamAppSearchResult[] {
  if (!Array.isArray(payload)) return [];

  const seenAppIds = new Set<string>();
  const results: SteamAppSearchResult[] = [];

  for (const entry of payload) {
    if (typeof entry !== 'object' || entry === null) continue;

    const { appid, name: resultName, icon } = entry as Record<string, unknown>;
    if (typeof appid !== 'string' || typeof resultName !== 'string') continue;

    const parsedAppId = parseSteamAppId(appid);
    const name = resultName.trim();
    if (parsedAppId === null || name === '') continue;

    const appId = String(parsedAppId);
    if (seenAppIds.has(appId)) continue;

    seenAppIds.add(appId);
    results.push({
      appId,
      name,
      iconUrl: typeof icon === 'string' && icon.trim() !== '' ? icon.trim() : undefined
    });

    if (results.length === MAX_SEARCH_RESULTS) break;
  }

  return results;
}

async function searchSteamApps(query: string, signal?: AbortSignal): Promise<SteamAppSearchResult[]> {
  const normalizedQuery = query.trim();
  if (normalizedQuery.length < 2) return [];

  const searchUrl = `${STEAM_APP_SEARCH_URL}${encodeURIComponent(normalizedQuery)}`;
  const payload = await fetcher.get<unknown>(getExternalResourceURL(searchUrl), signal);
  return mapSearchResults(payload);
}

const steamAppSearchFormStyles = `
  .gsp-steam-app-search-form {
    display: flex;
    flex-direction: column;
    gap: 8px;
    box-sizing: border-box;
    padding: 12px 14px;
    border-radius: 10px;
    background: rgba(255, 255, 255, 0.05);
  }

  .gsp-mapping-review {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  .gsp-mapping-review-heading {
    font-size: 18px;
    font-weight: 600;
    line-height: 24px;
  }

  .gsp-mapping-review-summary {
    display: flex;
    flex-direction: column;
    min-width: 0;
    font-size: 14px;
    line-height: 18px;
    overflow: hidden;
  }

  .gsp-mapping-review-game {
    width: 100%;
    min-width: 0;
    white-space: nowrap;
  }

  .gsp-mapping-review-app-id,
  .gsp-mapping-review-unchanged {
    opacity: 0.7;
  }

  .gsp-mapping-review-actions {
    display: flex;
    flex-direction: column;
    gap: 8px;
    margin-top: 4px;
  }
`;

interface SteamAppSearchFormProps {
  shortcut: ShortcutApp;
  currentSteamAppId?: string;
  onSave: (steamAppId: string, name: string) => Promise<void>;
  onCancel: () => void;
}

interface SteamAppSearchResultButtonProps {
  result: SteamAppSearchResult;
  onSelect: (result: SteamAppSearchResult) => void;
}

const SteamAppSearchResultButton: FC<SteamAppSearchResultButtonProps> = ({ result, onSelect }) => {
  const [imageFailed, setImageFailed] = useState(false);
  const showImage = result.iconUrl !== undefined && !imageFailed;

  return (
    <DialogButton
      className='gsp-steam-app-search-result'
      onClick={() => onSelect(result)}
      style={{
        display: 'flex',
        alignItems: 'center',
        minHeight: '56px',
        padding: '0 14px',
        textAlign: 'left'
      }}
    >
      {showImage ? (
        <img
          src={result.iconUrl}
          alt=''
          draggable={false}
          onError={() => setImageFailed(true)}
          style={{ width: '40px', height: '40px', flexShrink: 0, marginRight: '10px', objectFit: 'contain' }}
        />
      ) : (
        <span
          aria-hidden
          style={{
            display: 'flex',
            width: '40px',
            height: '40px',
            flexShrink: 0,
            alignItems: 'center',
            justifyContent: 'center',
            marginRight: '10px',
            background: 'rgba(255, 255, 255, 0.08)'
          }}
        >
          {result.name.slice(0, 1).toUpperCase()}
        </span>
      )}
      <span style={{ minWidth: 0 }}>
        <span style={{ display: 'block', overflow: 'hidden', textOverflow: 'ellipsis' }}>{result.name}</span>
        <span style={{ display: 'block', opacity: 0.7, fontSize: '12px' }}>AppID {result.appId}</span>
      </span>
    </DialogButton>
  );
};

export const SteamAppSearchForm: FC<SteamAppSearchFormProps> = ({ shortcut, currentSteamAppId, onSave, onCancel }) => {
  const [query, setQuery] = useState(shortcut.display_name);
  const [showAlternateSearch, setShowAlternateSearch] = useState(shortcut.display_name.trim().length < 2);
  const [selectedResult, setSelectedResult] = useState<SteamAppSearchResult | null>(null);
  const [saveError, setSaveError] = useState<string>();
  const [saving, setSaving] = useState(false);
  const { state, retry } = useSteamAppSearch(query, searchSteamApps);

  useEffect(() => {
    if (state.status === 'empty') setShowAlternateSearch(true);
  }, [state.status]);

  if (selectedResult !== null) {
    const mappingUnchanged = selectedResult.appId === currentSteamAppId;
    const handleSave = async () => {
      setSaving(true);
      setSaveError(undefined);
      try {
        await onSave(selectedResult.appId, selectedResult.name);
      } catch (error: unknown) {
        setSaveError(error instanceof Error ? error.message : 'Could not save the mapping.');
        setSaving(false);
      }
    };

    return (
      <>
        <style>{steamAppSearchFormStyles}</style>
        <div className='gsp-steam-app-search-form'>
          <div className='gsp-mapping-review'>
            <div className='gsp-mapping-review-heading'>Review mapping</div>
            <div className='gsp-mapping-review-summary'>
              <Marquee className='gsp-mapping-review-game'>{selectedResult.name}</Marquee>
              <span className='gsp-mapping-review-app-id'>AppID {selectedResult.appId}</span>
              {mappingUnchanged && (
                <span className='gsp-mapping-review-unchanged'>This shortcut already uses this mapping.</span>
              )}
              {saveError && <span className='gsp-mapping-review-unchanged'>{saveError}</span>}
            </div>
            <div className='gsp-mapping-review-actions'>
              <DialogButtonPrimary disabled={mappingUnchanged || saving} onClick={() => void handleSave()}>
                {saving ? 'Saving…' : 'Save mapping'}
              </DialogButtonPrimary>
              <DialogButton onClick={() => setSelectedResult(null)}>Change selection</DialogButton>
            </div>
          </div>
        </div>
      </>
    );
  }

  return (
    <>
      <style>{steamAppSearchFormStyles}</style>
      <div className='gsp-steam-app-search-form'>
        {showAlternateSearch && (
          <TextField
            label='Steam game name'
            description='Search Steam using a different game title.'
            value={query}
            focusOnMount={state.status === 'empty'}
            bShowClearAction
            onChange={(event) => setQuery(event.target.value)}
          />
        )}

        {state.status === 'loading' && (
          <Field label='Searching Steam…' description='Looking for applications that match this shortcut.'>
            <LoadingSpinner />
          </Field>
        )}

        {state.status === 'ready' && (
          <>
            {state.results.map((result) => (
              <SteamAppSearchResultButton key={result.appId} result={result} onSelect={setSelectedResult} />
            ))}
            {!showAlternateSearch && (
              <DialogButton onClick={() => setShowAlternateSearch(true)}>Search another name</DialogButton>
            )}
          </>
        )}

        {state.status === 'empty' && (
          <Field label='No Steam applications found' description='Try another spelling or a shorter game title.' />
        )}

        {state.status === 'error' && (
          <>
            <Field label='Steam search unavailable' description={state.message} />
            <DialogButton onClick={retry}>Retry search</DialogButton>
            {!showAlternateSearch && (
              <DialogButton onClick={() => setShowAlternateSearch(true)}>Search another name</DialogButton>
            )}
          </>
        )}

        {state.status === 'idle' && (
          <Field label='Enter at least two characters' description='Steam application search is based on game names.' />
        )}

        <DialogButton onClick={onCancel}>Cancel mapping</DialogButton>
      </div>
    </>
  );
};
