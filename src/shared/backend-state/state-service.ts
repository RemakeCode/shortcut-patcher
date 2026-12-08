import { Fetcher } from '@/shared/fetcher';

const BACKEND_BASE_URL = 'http://127.0.0.1:48212';
const HYDRATION_ATTEMPTS = 3;
const HYDRATION_RETRY_DELAY_MS = 300;
const fetcher = new Fetcher(BACKEND_BASE_URL);
export interface Settings {
  showManagedGameNews: boolean;
  showUnlockedAchievements: boolean;
  showShortcutPlaytime: boolean;
  useBigPictureYouTubeFallback: boolean;
}

export interface ShortcutMapping {
  shortcutAppId: string;
  steamAppId: string;
  name: string;
  saveToSteam: boolean;
  playtime: number;
}
export interface BackendState {
  mappings: ShortcutMapping[];
  settings: Settings;
}
export interface BackendStateSnapshot {
  state?: BackendState;
  error?: string;
}

const defaultState: BackendState = {
  mappings: [],
  settings: {
    showManagedGameNews: true,
    showUnlockedAchievements: false,
    showShortcutPlaytime: false,
    useBigPictureYouTubeFallback: false
  }
};

let snapshot: BackendStateSnapshot = {};
let hydrationRequest: Promise<void> | undefined;
let mutationQueue: Promise<void> = Promise.resolve();

const listeners = new Set<() => void>();

export function subscribeBackendState(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
export function getBackendStateSnapshot(): BackendStateSnapshot {
  return snapshot;
}

export function getMappingsSnapshot(): readonly ShortcutMapping[] {
  return snapshot.state?.mappings ?? defaultState.mappings;
}

export function getSettingsSnapshot(): Settings {
  return snapshot.state?.settings ?? defaultState.settings;
}

export function getPreservedMappingSnapshot(steamAppId: string): ShortcutMapping | undefined {
  return snapshot.state?.mappings.find((mapping) => mapping.steamAppId === steamAppId && mapping.saveToSteam);
}

export function isMappingCurrent(shortcutAppId: number, steamAppId: number): boolean {
  return (
    snapshot.state?.mappings.some(
      (mapping) => Number(mapping.shortcutAppId) === shortcutAppId && Number(mapping.steamAppId) === steamAppId
    ) ?? false
  );
}

export function hydrateBackendState(): Promise<void> {
  return loadBackendState(false);
}

export function refreshBackendState(): Promise<void> {
  return loadBackendState(true);
}

export function retryBackendHydration(): Promise<void> {
  return loadBackendState(true);
}

export function createMapping(shortcutAppId: string, steamAppId: string, name: string): Promise<void> {
  return enqueueMutation(() =>
    fetcher.post<BackendState>(`/api/v1/mappings/${encodeURIComponent(shortcutAppId)}`, { steamAppId, name })
  );
}

export function patchMapping(
  shortcutAppId: string,
  patch: { steamAppId?: string; name?: string; saveToSteam?: boolean; playtime?: number }
): Promise<void> {
  return enqueueMutation(() =>
    fetcher.patch<BackendState>(`/api/v1/mappings/${encodeURIComponent(shortcutAppId)}`, patch)
  );
}
export function removeMapping(shortcutAppId: string): Promise<void> {
  return enqueueMutation(() => fetcher.delete<BackendState>(`/api/v1/mappings/${encodeURIComponent(shortcutAppId)}`));
}

export function updateSettings(settings: Partial<Settings>): Promise<void> {
  return enqueueMutation(() => fetcher.patch<BackendState>('/api/v1/settings', settings));
}

function loadBackendState(force: boolean): Promise<void> {
  if (!force && snapshot.state) return Promise.resolve();
  if (hydrationRequest) return hydrationRequest;

  publish({ ...snapshot, error: undefined });
  hydrationRequest = requestInitialState()
    .then((state) => publish({ state }))
    .catch((error: unknown) => {
      publish({ ...snapshot, error: getErrorMessage(error) });
      throw error;
    })
    .finally(() => {
      hydrationRequest = undefined;
    });
  return hydrationRequest;
}

async function requestInitialState(): Promise<BackendState> {
  let lastError: unknown;
  for (let attempt = 0; attempt < HYDRATION_ATTEMPTS; attempt += 1) {
    try {
      return validateBackendState(await fetcher.get<unknown>('/api/v1/state'));
    } catch (error: unknown) {
      lastError = error;
      if (attempt + 1 < HYDRATION_ATTEMPTS) await delay(HYDRATION_RETRY_DELAY_MS);
    }
  }
  throw lastError;
}

function enqueueMutation(request: () => Promise<BackendState>): Promise<void> {
  const result = mutationQueue.then(async () => publish({ state: validateBackendState(await request()) }));
  mutationQueue = result.catch((): void => undefined);
  return result;
}

function validateBackendState(value: unknown): BackendState {
  if (!value || typeof value !== 'object') throw new Error('Backend returned an invalid state object');
  const state = value as Partial<BackendState>;
  if (!Array.isArray(state.mappings) || !state.settings) throw new Error('Backend returned an unsupported state shape');
  if (
    !state.mappings.every(
      (mapping) =>
        mapping &&
        isValidAppId(mapping.shortcutAppId) &&
        isValidAppId(mapping.steamAppId) &&
        typeof mapping.name === 'string' &&
        mapping.name.trim() !== '' &&
        (mapping.saveToSteam === undefined || typeof mapping.saveToSteam === 'boolean') &&
        (mapping.playtime === undefined || (Number.isSafeInteger(mapping.playtime) && mapping.playtime >= 0))
    ) ||
    typeof state.settings.showManagedGameNews !== 'boolean' ||
    typeof state.settings.showUnlockedAchievements !== 'boolean' ||
    typeof state.settings.showShortcutPlaytime !== 'boolean' ||
    typeof state.settings.useBigPictureYouTubeFallback !== 'boolean'
  )
    throw new Error('Backend returned invalid mapping or settings data');
  return {
    mappings: state.mappings.map((mapping) => ({
      shortcutAppId: mapping.shortcutAppId!,
      steamAppId: mapping.steamAppId!,
      name: mapping.name!,
      saveToSteam: mapping.saveToSteam === true,
      playtime: mapping.playtime ?? 0
    })),
    settings: { ...state.settings }
  };
}

function publish(next: BackendStateSnapshot): void {
  snapshot = next;
  listeners.forEach((listener) => listener());
}

function getErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'Backend state is unavailable';
}

function isValidAppId(value: unknown): value is string {
  if (typeof value !== 'string' || !/^[1-9]\d*$/.test(value)) return false;
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) && parsed <= 0xffff_ffff;
}

function delay(milliseconds: number): Promise<void> {
  return new Promise((resolve) => window.setTimeout(resolve, milliseconds));
}
