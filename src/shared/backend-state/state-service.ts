import { Fetcher } from '@/shared/fetcher';

const BACKEND_BASE_URL = 'http://127.0.0.1:48212';
const HYDRATION_ATTEMPTS = 5;
const HYDRATION_RETRY_DELAY_MS = 200;
const fetcher = new Fetcher(BACKEND_BASE_URL);

export interface ShortcutMapping {
  shortcutAppId: string;
  steamAppId: string;
}

export interface Settings {
  showUnlockedAchievements: boolean;
  showShortcutPlaytime: boolean;
  useBigPictureYouTubeFallback: boolean;
}

export interface DurableState {
  version: 1;
  mappings: ShortcutMapping[];
  settings: Settings;
}

export type HydrationStatus = 'idle' | 'loading' | 'ready' | 'error';

export interface BackendStateSnapshot {
  status: HydrationStatus;
  state: DurableState;
  error?: string;
}

const defaultState: DurableState = {
  version: 1,
  mappings: [],
  settings: { showUnlockedAchievements: false, showShortcutPlaytime: false, useBigPictureYouTubeFallback: false }
};

let snapshot: BackendStateSnapshot = { status: 'idle', state: defaultState };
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
  return snapshot.state.mappings;
}

export function isMappingCurrent(shortcutAppId: number, steamAppId: number): boolean {
  return (
    snapshot.status === 'ready' &&
    snapshot.state.mappings.some(
      (mapping) => Number(mapping.shortcutAppId) === shortcutAppId && Number(mapping.steamAppId) === steamAppId
    )
  );
}

export function hydrateBackendState(): Promise<void> {
  if (snapshot.status === 'ready') return Promise.resolve();
  if (hydrationRequest) return hydrationRequest;

  publish({ ...snapshot, status: 'loading', error: undefined });
  hydrationRequest = requestInitialState()
    .then((state) => publish({ status: 'ready', state }))
    .catch((error: unknown) => {
      publish({ ...snapshot, status: 'error', error: getErrorMessage(error) });
      throw error;
    })
    .finally(() => {
      hydrationRequest = undefined;
    });
  return hydrationRequest;
}

export function retryBackendHydration(): Promise<void> {
  if (snapshot.status === 'error') publish({ ...snapshot, status: 'idle', error: undefined });
  return hydrateBackendState();
}

export function upsertMapping(shortcutAppId: string, steamAppId: string): Promise<void> {
  return enqueueMutation(() =>
    fetcher.put<DurableState>(`/api/v1/mappings/${encodeURIComponent(shortcutAppId)}`, { steamAppId })
  );
}

export function removeMapping(shortcutAppId: string): Promise<void> {
  return enqueueMutation(() => fetcher.delete<DurableState>(`/api/v1/mappings/${encodeURIComponent(shortcutAppId)}`));
}

export function updateSettings(settings: Partial<Settings>): Promise<void> {
  return enqueueMutation(() => fetcher.patch<DurableState>('/api/v1/settings', settings));
}

async function requestInitialState(): Promise<DurableState> {
  let lastError: unknown;
  for (let attempt = 0; attempt < HYDRATION_ATTEMPTS; attempt += 1) {
    try {
      return validateDurableState(await fetcher.get<unknown>('/api/v1/state'));
    } catch (error: unknown) {
      lastError = error;
      if (attempt + 1 < HYDRATION_ATTEMPTS) await delay(HYDRATION_RETRY_DELAY_MS);
    }
  }
  throw lastError;
}

function enqueueMutation(request: () => Promise<DurableState>): Promise<void> {
  const result = mutationQueue.then(async () => {
    const state = validateDurableState(await request());
    publish({ status: 'ready', state });
  });
  mutationQueue = result.catch((): void => undefined);
  return result;
}

function validateDurableState(value: unknown): DurableState {
  if (!value || typeof value !== 'object') throw new Error('Backend returned an invalid state object');
  const state = value as Partial<DurableState>;
  if (state.version !== 1 || !Array.isArray(state.mappings) || !state.settings) {
    throw new Error('Backend returned an unsupported state shape');
  }
  if (
    !state.mappings.every(
      (mapping) => mapping && isValidAppId(mapping.shortcutAppId) && isValidAppId(mapping.steamAppId)
    ) ||
    typeof state.settings.showUnlockedAchievements !== 'boolean' ||
    typeof state.settings.showShortcutPlaytime !== 'boolean' ||
    typeof state.settings.useBigPictureYouTubeFallback !== 'boolean'
  ) {
    throw new Error('Backend returned invalid mapping or settings data');
  }
  return {
    version: 1,
    mappings: state.mappings.map((mapping) => ({ ...mapping })),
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
