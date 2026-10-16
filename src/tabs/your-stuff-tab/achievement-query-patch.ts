/**
 * Supplies mapped personal state to Steam's achievement-set query cache. Definitions,
 * grouping, sorting, completion, and archive rules remain Steam's native implementation.
 * The legacy adapter is still needed by stable clients and beta Activity achievement cards.
 */
import { findModule } from '@decky/ui';
import {
  getMappingsSnapshot,
  getPreservedMappingSnapshot,
  getSettingsSnapshot,
  subscribeBackendState
} from '@/shared/backend-state/state-service';
import {
  getLatestMappedAchievementData,
  getSharedMappedAchievementDataRequest,
  subscribeMappedAchievementData
} from '@/shared/utils/mapped-achievements';
import type { MappedAchievementQueryData } from '@/shared/utils/mapped-achievements';
import { hasPopulatedNativeAchievementData } from '@/tabs/your-stuff-tab/achievement-store-patch';

const LOG_PREFIX = '[Game Shortcut Patcher][Achievement Queries]';

interface UserAchievementData extends MappedAchievementQueryData {
  steamid: string;
}

interface QueryState {
  data?: unknown;
  dataUpdatedAt: number;
  status: string;
  error?: unknown;
  errorUpdatedAt?: number;
  isInvalidated?: boolean;
}

interface NativeQuery {
  queryKey: unknown[];
  state: QueryState;
  setData(data: UserAchievementData, options: { manual: boolean; updatedAt: number }): unknown;
  setState(state: Partial<QueryState>): void;
}

interface QueryCache {
  getAll(): NativeQuery[];
  subscribe(listener: (event: { type: string; query: NativeQuery }) => void): () => void;
}

interface QueryClient {
  getQueryCache(): QueryCache;
  getQueryData(key: unknown[]): unknown;
  setQueryData(key: unknown[], data: unknown): unknown;
}

interface SteamWebpackRequire {
  (id: string): unknown;
  m: Record<string, { toString(): string }>;
}

interface OwnedQuery {
  original: QueryState;
  value: unknown;
  source: string;
  sentinelEnabled: boolean;
  snapshotKey: string;
}

function isQueryClient(value: unknown): value is QueryClient {
  const client = value as QueryClient;
  return Boolean(
    client &&
    typeof client.getQueryCache === 'function' &&
    typeof client.getQueryData === 'function' &&
    typeof client.setQueryData === 'function'
  );
}

function findQueryClient(exports: unknown): QueryClient | undefined {
  if (isQueryClient(exports)) return exports;
  if (!exports || typeof exports !== 'object') return undefined;
  return Object.values(exports).find(isQueryClient);
}

/** Feature detection, not branch/version detection: stable clients may also contain a generic query client. */
function resolveAchievementQueryCache(): QueryCache | undefined {
  let require: SteamWebpackRequire | undefined;
  window.webpackChunksteamui.push([
    [Symbol('gsp-achievement-queries')],
    {},
    (runtime: SteamWebpackRequire) => {
      require = runtime;
    }
  ]);
  if (!require) return undefined;

  const contractId = Object.keys(require.m).find((id) => {
    const source = require.m[id].toString();
    return ['GetGameAchievements', 'GetUserAchievements', 'user_achievements', 'schema_hash'].every((marker) =>
      source.includes(marker)
    );
  });
  if (!contractId) return undefined;
  const contract = require(contractId);
  if (!contract || typeof contract !== 'object') return undefined;
  const userKey = Object.values(contract).find(
    (value) => typeof value === 'function' && /["']user_achievements["']/.test(value.toString())
  ) as ((appId: number, steamId: string) => unknown) | undefined;
  if (
    JSON.stringify(userKey?.(1, 'gsp-probe')) !== JSON.stringify(['achievements', 1, 'user_achievements', 'gsp-probe'])
  ) {
    return undefined;
  }

  let client = findQueryClient(findModule((candidate) => Boolean(findQueryClient(candidate))));
  if (!client) {
    // Decky's module snapshot can precede the lazy achievement page. Avoid minified module/export IDs.
    const clientId = Object.keys(require.m).find((id) => {
      const source = require.m[id].toString();
      return source.includes('ReactQueryDevtools') && source.includes('defaultOptions') && source.includes('staleTime');
    });
    if (clientId) client = findQueryClient(require(clientId));
  }
  const cache = client?.getQueryCache();
  return cache && typeof cache.getAll === 'function' && typeof cache.subscribe === 'function' ? cache : undefined;
}

function getCurrentSteamId(): string | undefined {
  const store = window.appDetailsStore as unknown as {
    m_CMInterface?: { m_steamid?: { ConvertTo64BitString?(): string } };
  };
  return store.m_CMInterface?.m_steamid?.ConvertTo64BitString?.();
}

function getSource(appId: number): string | undefined {
  const preserved = getPreservedMappingSnapshot(String(appId));
  if (preserved) return preserved.shortcutAppId;
  if (window.appDetailsStore.GetAppDetails(appId)?.bIsSubscribedTo === true) return undefined;
  return getMappingsSnapshot().find((mapping) => {
    if (Number(mapping.steamAppId) !== appId) return false;
    const overview = window.appStore.GetAppOverviewByAppID(Number(mapping.shortcutAppId)) as {
      BIsShortcut?(): boolean;
    } | null;
    return overview?.BIsShortcut?.() === true;
  })?.shortcutAppId;
}

function isUserAchievementData(data: unknown, appId: number, steamId: string): data is UserAchievementData {
  const value = data as UserAchievementData;
  return Boolean(
    value &&
    value.appid === appId &&
    value.steamid === steamId &&
    value.achievements &&
    typeof value.achievements === 'object' &&
    !Array.isArray(value.achievements) &&
    value.groups &&
    typeof value.groups === 'object' &&
    !Array.isArray(value.groups) &&
    typeof value.schema_hash === 'number'
  );
}

/** Installs only when the new contract is available; current clients retain the legacy integration unchanged. */
export function installAchievementQueryPatch(): () => void {
  const owned = new Map<NativeQuery, OwnedQuery>();
  const pending = new Set<string>();
  let cache: QueryCache | undefined;
  let unsubscribeCache: (() => void) | undefined;
  let stopped = false;
  let writing = false;

  function restore(query: NativeQuery): void {
    const entry = owned.get(query);
    owned.delete(query);
    if (!entry || query.state.data !== entry.value) return;
    writing = true;
    try {
      query.setState(entry.original);
    } finally {
      writing = false;
    }
  }

  function synchronize(query: NativeQuery): void {
    if (stopped || writing) return;
    const [namespace, appId, category, steamId] = query.queryKey;
    if (
      namespace !== 'achievements' ||
      category !== 'user_achievements' ||
      query.queryKey.length !== 4 ||
      typeof appId !== 'number' ||
      !Number.isSafeInteger(appId) ||
      appId <= 0 ||
      typeof steamId !== 'string' ||
      steamId !== getCurrentSteamId() ||
      typeof query.setData !== 'function' ||
      typeof query.setState !== 'function'
    ) {
      restore(query);
      return;
    }
    const source = getSource(appId);
    const sentinelEnabled = getSettingsSnapshot().showUnlockedAchievements;
    const previous = owned.get(query);
    if (!source || hasPopulatedNativeAchievementData(appId)) {
      restore(query);
      return;
    }
    if (previous && (previous.source !== source || previous.sentinelEnabled !== sentinelEnabled)) restore(query);

    const current = query.state.data;
    if (!isUserAchievementData(current, appId, steamId)) return;
    if (
      current !== owned.get(query)?.value &&
      (Object.keys(current.achievements).length > 0 || Object.keys(current.groups).length > 0)
    ) {
      // A populated Steam response wins, including a newer response received while our fallback was installed.
      owned.delete(query);
      return;
    }

    const snapshot = getLatestMappedAchievementData(appId, sentinelEnabled);
    if (!snapshot) {
      const requestKey = `${appId}:${source}:${sentinelEnabled}`;
      if (!pending.has(requestKey)) {
        pending.add(requestKey);
        void getSharedMappedAchievementDataRequest(appId, sentinelEnabled)
          .catch((error: unknown) => console.warn(`${LOG_PREFIX} mapped data unavailable for ${appId}`, error))
          .finally(() => pending.delete(requestKey));
      }
      return;
    }
    if (!snapshot.query || snapshot.query.appid !== appId) return;
    const installed = owned.get(query);
    if (installed?.value === current && installed.snapshotKey === snapshot.snapshotKey) return;

    const original =
      installed?.value === current
        ? installed.original
        : {
            data: current,
            dataUpdatedAt: query.state.dataUpdatedAt,
            status: query.state.status,
            error: query.state.error,
            errorUpdatedAt: query.state.errorUpdatedAt,
            isInvalidated: query.state.isInvalidated
          };
    writing = true;
    try {
      const value = query.setData(
        { ...snapshot.query, steamid: steamId },
        {
          manual: true,
          updatedAt: Math.max(Date.now(), query.state.dataUpdatedAt + 1)
        }
      );
      owned.set(query, { original, value, source, sentinelEnabled, snapshotKey: snapshot.snapshotKey });
    } finally {
      writing = false;
    }
  }

  function refresh(appId?: number): void {
    if (stopped) return;
    if (!cache) {
      try {
        cache = resolveAchievementQueryCache();
      } catch (error: unknown) {
        console.warn(`${LOG_PREFIX} new Steam contract unavailable`, error);
      }
      if (!cache) return;
      unsubscribeCache = cache.subscribe((event) => {
        if (event.type === 'removed') owned.delete(event.query);
        else synchronizeSafely(event.query);
      });
    }
    for (const query of cache.getAll()) {
      if (appId === undefined || query.queryKey[1] === appId) synchronizeSafely(query);
    }
  }

  function synchronizeSafely(query: NativeQuery): void {
    try {
      synchronize(query);
    } catch (error: unknown) {
      // Steam's cache notifications must keep running if a private contract changes.
      console.warn(`${LOG_PREFIX} query could not be adapted`, error);
    }
  }

  const unsubscribeState = subscribeBackendState(() => refresh());
  const unsubscribeData = subscribeMappedAchievementData(refresh);
  refresh();
  return () => {
    stopped = true;
    unsubscribeCache?.();
    unsubscribeState();
    unsubscribeData();
    for (const query of owned.keys()) restore(query);
    pending.clear();
  };
}
