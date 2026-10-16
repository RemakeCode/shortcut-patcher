/**
 * Bridges adapted shortcut achievements into Steam's full native achievement route.
 *
 * Steam's App Details summary, full achievement page, and Decky plugin may use different
 * CEF/module contexts. This module therefore combines a scoped SteamClient interception,
 * a same-origin localStorage payload, and synchronization with Steam's private MobX cache.
 * Every patched method and replaced cache entry is restored during plugin teardown.
 */
import type { AppAchievement, AppAchievementResponse, SteamAppOverview } from '@decky/ui/dist/globals/steam-client/App';
import { findModule } from '@decky/ui';
import { EResult } from '@decky/ui/dist/globals/steam-client/shared';
import {
  getBackendStateSnapshot,
  getMappingsSnapshot,
  getPreservedMappingSnapshot
} from '@/shared/backend-state/state-service';
import { type MappedAchievementData, getSharedMappedAchievementDataRequest } from '@/shared/utils/mapped-achievements';
import { createPreservedAppOverview } from '@/shared/utils/mapped-app-overview';
import {
  clearNativeAchievementDataForApp,
  getNativeAchievementData,
  getNativeAchievementRouteData,
  hasPopulatedNativeAchievementData,
  setNativeAchievementData
} from '@/tabs/your-stuff-tab/achievement-store-patch';

interface AchievementRoutePatchMarker {
  original: typeof SteamClient.Apps.GetMyAchievementsForApp;
}

interface AppOverviewPatchMarker {
  original: typeof window.appStore.GetAppOverviewByAppID;
}

const ACHIEVEMENT_ROUTE_PATCH_MARKER = Symbol.for('game-shortcut-patcher.get-my-achievements-patch');
const APP_OVERVIEW_PATCH_MARKER = Symbol.for('game-shortcut-patcher.get-achievement-app-overview-patch');
const ROUTE_ACHIEVEMENTS_STORAGE_PREFIX = 'game-shortcut-patcher.route-achievements.';
const routeAppOverviews = new Map<number, SteamAppOverview>();
const routeAchievements = new Map<number, AppAchievement[]>();
const routeOverviewSources = new Map<number, string>();
const routeAchievementSources = new Map<number, string>();
const savedAchievementLoads = new Map<
  number,
  { includeUnlockedAchievements: boolean; request: Promise<MappedAchievementData | undefined> }
>();
const persistedRouteAppIds = new Set<number>();

interface PersistedRoutePayload {
  sourceShortcutAppId: string;
  appId: number;
  achievements: AppAchievement[];
}

interface NativeAchievementPageData {
  achieved: Record<string, AppAchievement>;
  unachieved: Record<string, AppAchievement>;
  hidden: Record<string, AppAchievement>;
}

interface NativeAchievementPageStore {
  m_mapMyAchievements: MutableMapLike<number, unknown>;
  m_mapGlobalAchievements: MutableMapLike<number, unknown>;
  GetMyAchievements(appId: number): unknown;
  GetGlobalAchievements(appId: number): unknown;
}

interface MutableMapLike<Key, Value> {
  get(key: Key): Value | undefined;
  set(key: Key, value: Value): unknown;
  has(key: Key): boolean;
  delete(key: Key): boolean;
}

interface SteamWebpackRequire {
  (moduleId: string): unknown;
  m: Record<string, { toString(): string }>;
}

interface OriginalAchievementPageCache {
  myHadValue: boolean;
  myValue: unknown;
  globalHadValue: boolean;
  globalValue: unknown;
}

interface AchievementPageCacheMarker {
  original: OriginalAchievementPageCache;
}

const ACHIEVEMENT_PAGE_CACHE_MARKER = Symbol.for('game-shortcut-patcher.achievement-page-cache');
const originalAchievementPageCaches = new Map<number, OriginalAchievementPageCache>();
let cachedAchievementPageStore: NativeAchievementPageStore | undefined;

function getPatchMarker(
  method: typeof SteamClient.Apps.GetMyAchievementsForApp
): AchievementRoutePatchMarker | undefined {
  return (method as typeof method & { [key: symbol]: AchievementRoutePatchMarker | undefined })[
    ACHIEVEMENT_ROUTE_PATCH_MARKER
  ];
}

function getRouteAchievements(appId: number): AppAchievement[] | undefined {
  clearInactiveRouteData(appId);
  if (hasPopulatedNativeAchievementData(appId)) {
    if (routeAchievements.has(appId)) {
      const overview = routeAppOverviews.get(appId);
      const sourceShortcutAppId = routeOverviewSources.get(appId);
      clearNativeAchievementRouteData(appId);
      if (overview && sourceShortcutAppId && isSelectedSource(appId, sourceShortcutAppId)) {
        setNativeAchievementRouteOverview(appId, overview, sourceShortcutAppId);
      }
    }
    return undefined;
  }

  if (getNativeAchievementData(appId) && isMappedFallbackEligible(appId)) {
    return routeAchievements.get(appId) ?? getNativeAchievementRouteData(appId);
  }

  return getPersistedRouteAchievements(appId);
}

export function loadSavedAchievementData(appId: number): Promise<AppAchievement[] | undefined> {
  const mapping = getPreservedMappingSnapshot(String(appId));
  if (!mapping || !isMappedFallbackEligible(appId)) return Promise.resolve(undefined);

  const overview = window.appStore.GetAppOverviewByAppID(appId);
  if (!overview || hasPopulatedNativeAchievementData(appId)) return Promise.resolve(undefined);

  const settings = getBackendStateSnapshot().state.settings;
  const existing = savedAchievementLoads.get(appId);
  let request =
    existing?.includeUnlockedAchievements === settings.showUnlockedAchievements ? existing.request : undefined;

  if (!request) {
    const cachedRequest: Promise<MappedAchievementData | undefined> = getSharedMappedAchievementDataRequest(
      appId,
      settings.showUnlockedAchievements
    ).catch((): undefined => {
      if (savedAchievementLoads.get(appId)?.request === cachedRequest) savedAchievementLoads.delete(appId);
      return undefined;
    });
    request = cachedRequest;
    savedAchievementLoads.set(appId, {
      includeUnlockedAchievements: settings.showUnlockedAchievements,
      request: cachedRequest
    });
  }

  return request.then((data) => {
    const currentMapping = getPreservedMappingSnapshot(String(appId));
    if (!data || !currentMapping || !isMappedFallbackEligible(appId) || hasPopulatedNativeAchievementData(appId)) {
      return undefined;
    }

    const currentOverview = window.appStore.GetAppOverviewByAppID(appId);
    const details = window.appDetailsStore.GetAppDetails(appId);
    if (!currentOverview || details?.unAppID !== appId) return undefined;

    const routeOverview = settings.showShortcutPlaytime
      ? createPreservedAppOverview(currentOverview, currentMapping.playtime)
      : currentOverview;
    setNativeAchievementRouteData(appId, routeOverview, data.route, {
      sourceShortcutAppId: currentMapping.shortcutAppId
    });
    setNativeAchievementData(appId, data.details, data.route, currentMapping.shortcutAppId);
    return data.route;
  });
}

/** Keeps the active-shortcut gate while allowing explicitly preserved mappings regardless of Steam ownership. */
function isMappedFallbackEligible(appId: number): boolean {
  try {
    if (!getBackendStateSnapshot().state) return false;
    if (getPreservedMappingSnapshot(String(appId))) return true;

    const details = window.appDetailsStore.GetAppDetails(appId);
    const activeShortcut = getMappingsSnapshot().some((mapping) => {
      if (Number(mapping.steamAppId) !== appId) return false;
      const sourceOverview = window.appStore.GetAppOverviewByAppID(Number(mapping.shortcutAppId)) as {
        BIsShortcut?: () => boolean;
      } | null;
      return sourceOverview?.BIsShortcut?.() ?? false;
    });
    return activeShortcut && details?.bIsSubscribedTo !== true;
  } catch {
    return false;
  }
}

/** Reads the final adapted payload written by another same-origin Steam CEF context. */
function getPersistedRouteAchievements(appId: number): AppAchievement[] | undefined {
  if (!isMappedFallbackEligible(appId) || hasPopulatedNativeAchievementData(appId)) return undefined;

  try {
    const rawPayload = localStorage.getItem(`${ROUTE_ACHIEVEMENTS_STORAGE_PREFIX}${appId}`);
    const payload = rawPayload ? (JSON.parse(rawPayload) as Partial<PersistedRoutePayload>) : undefined;

    if (
      !payload ||
      typeof payload.sourceShortcutAppId !== 'string' ||
      payload.appId !== appId ||
      !Array.isArray(payload.achievements) ||
      !isSelectedSource(appId, payload.sourceShortcutAppId)
    ) {
      return undefined;
    }
    return payload.achievements;
  } catch {
    return undefined;
  }
}

/** Publishes a route snapshot for SteamUI contexts that do not share this module instance. */
function persistRouteAchievements(
  appId: number,
  achievements: AppAchievement[],
  context?: { sourceShortcutAppId: string }
): void {
  if (!context || !isMappedFallbackEligible(appId) || !isSelectedSource(appId, context.sourceShortcutAppId)) return;
  try {
    const payload: PersistedRoutePayload = {
      sourceShortcutAppId: context.sourceShortcutAppId,
      appId,
      achievements
    };
    localStorage.setItem(`${ROUTE_ACHIEVEMENTS_STORAGE_PREFIX}${appId}`, JSON.stringify(payload));
    persistedRouteAppIds.add(appId);
  } catch {
    // The in-memory registry remains usable in contexts where storage is unavailable.
  }
}

function isSelectedSource(appId: number, sourceShortcutAppId: string): boolean {
  const mapping = getMappingsSnapshot().find(
    (candidate) => Number(candidate.steamAppId) === appId && candidate.shortcutAppId === sourceShortcutAppId
  );
  if (!mapping) return false;
  if (getPreservedMappingSnapshot(String(appId))?.shortcutAppId === sourceShortcutAppId) return true;

  const sourceAppId = Number(sourceShortcutAppId);
  if (sourceAppId === appId) return false;
  const currentLookup = window.appStore.GetAppOverviewByAppID;
  const sourceLookup =
    (currentLookup as typeof currentLookup & { [key: symbol]: AppOverviewPatchMarker | undefined })[
      APP_OVERVIEW_PATCH_MARKER
    ]?.original ?? currentLookup;
  const sourceOverview = sourceLookup.call(window.appStore, sourceAppId) as {
    BIsShortcut?: () => boolean;
  } | null;
  return sourceOverview?.BIsShortcut?.() ?? false;
}

function clearInactiveRouteData(appId: number): void {
  const sourceShortcutAppId = routeOverviewSources.get(appId) ?? routeAchievementSources.get(appId);
  if (sourceShortcutAppId && !isSelectedSource(appId, sourceShortcutAppId)) {
    clearNativeAchievementRouteData(appId, sourceShortcutAppId);
  }
}

/**
 * Identifies Steam's private achievement singleton without relying on its minified export name.
 * MobX replaces the native Maps with ObservableMaps, so map behavior is checked separately.
 */
function isAchievementPageStore(value: unknown): value is NativeAchievementPageStore {
  if (!value || typeof value !== 'object') return false;

  const store = value as Partial<NativeAchievementPageStore>;
  return (
    isMutableMapLike(store.m_mapMyAchievements) &&
    isMutableMapLike(store.m_mapGlobalAchievements) &&
    typeof store.GetMyAchievements === 'function' &&
    typeof store.GetGlobalAchievements === 'function'
  );
}

function isMutableMapLike(value: unknown): value is MutableMapLike<unknown, unknown> {
  if (!value || typeof value !== 'object') return false;

  const map = value as Partial<MutableMapLike<unknown, unknown>>;
  return (
    typeof map.get === 'function' &&
    typeof map.set === 'function' &&
    typeof map.has === 'function' &&
    typeof map.delete === 'function'
  );
}

function findAchievementPageStoreInModule(moduleExports: unknown): NativeAchievementPageStore | undefined {
  if (!moduleExports || typeof moduleExports !== 'object') return undefined;
  return Object.values(moduleExports).find(isAchievementPageStore);
}

/**
 * Searches Steam's live webpack factories when Decky's startup module snapshot missed the
 * lazily loaded achievement module. Source markers are used instead of the current module ID.
 */
function resolveAchievementPageStoreFromRuntime(): NativeAchievementPageStore | undefined {
  let webpackRequire: SteamWebpackRequire | undefined;
  const probeId = Symbol('game-shortcut-patcher-achievement-store');

  window.webpackChunksteamui.push([
    [probeId],
    {},
    (require: SteamWebpackRequire) => {
      webpackRequire = require;
    }
  ]);

  if (!webpackRequire) return undefined;

  const moduleId = Object.keys(webpackRequire.m).find((candidateId) => {
    const source = webpackRequire?.m[candidateId]?.toString() ?? '';
    return (
      source.includes('m_mapMyAchievements') &&
      source.includes('m_mapGlobalAchievements') &&
      source.includes('GetMyAchievementsForApp')
    );
  });

  return moduleId ? findAchievementPageStoreInModule(webpackRequire(moduleId)) : undefined;
}

/** Resolves and caches the live Steam AchievementStore used by the full achievement page. */
function resolveAchievementPageStore(): NativeAchievementPageStore | undefined {
  if (cachedAchievementPageStore) return cachedAchievementPageStore;

  const moduleExports = findModule((candidate) => {
    return Boolean(candidate && typeof candidate === 'object' && Object.values(candidate).some(isAchievementPageStore));
  });
  cachedAchievementPageStore =
    findAchievementPageStoreInModule(moduleExports) ?? resolveAchievementPageStoreFromRuntime();
  return cachedAchievementPageStore;
}

function getCacheMarker(value: unknown): AchievementPageCacheMarker | undefined {
  if (!value || typeof value !== 'object') return undefined;
  return (value as { [key: symbol]: AchievementPageCacheMarker | undefined })[ACHIEVEMENT_PAGE_CACHE_MARKER];
}

function createAchievementPageData(achievements: AppAchievement[]): NativeAchievementPageData {
  const data: NativeAchievementPageData = { achieved: {}, unachieved: {}, hidden: {} };

  for (const achievement of achievements) {
    if (achievement.bAchieved) data.achieved[achievement.strID] = achievement;
    else if (achievement.bHidden) data.hidden[achievement.strID] = achievement;
    else data.unachieved[achievement.strID] = achievement;
  }

  return data;
}

/**
 * Replaces only the mapped app's observable page-cache entries with Steam's native data shape.
 * The first original values are retained so Decky reloads do not permanently modify SteamUI.
 */
function setAchievementPageCache(appId: number, achievements: AppAchievement[]): boolean {
  // TODO: Remove this legacy MobX adapter after achievement sets leave beta AND Steam's Activity
  // achievement cards stop reading GetMyAchievements. The new page uses achievement-query-patch.ts.
  const store = resolveAchievementPageStore();
  if (!store) return false;

  const currentMyValue = store.m_mapMyAchievements.get(appId);
  const inheritedOriginal = getCacheMarker(currentMyValue)?.original;
  if (!originalAchievementPageCaches.has(appId)) {
    originalAchievementPageCaches.set(
      appId,
      inheritedOriginal ?? {
        myHadValue: store.m_mapMyAchievements.has(appId),
        myValue: currentMyValue,
        globalHadValue: store.m_mapGlobalAchievements.has(appId),
        globalValue: store.m_mapGlobalAchievements.get(appId)
      }
    );
  }

  const original = originalAchievementPageCaches.get(appId) as OriginalAchievementPageCache;
  const myValue = { data: createAchievementPageData(achievements) };
  Object.defineProperty(myValue, ACHIEVEMENT_PAGE_CACHE_MARKER, {
    value: { original }
  });

  const globalData = Object.fromEntries(achievements.map((achievement) => [achievement.strID, achievement.flAchieved]));
  const globalValue = { data: globalData };
  Object.defineProperty(globalValue, ACHIEVEMENT_PAGE_CACHE_MARKER, {
    value: { original }
  });
  store.m_mapMyAchievements.set(appId, myValue);
  store.m_mapGlobalAchievements.set(appId, globalValue);
  return true;
}

/** Restores cache presence as well as values because the original entry may not have existed. */
function restoreAchievementPageCache(appId: number, original: OriginalAchievementPageCache): void {
  const store = resolveAchievementPageStore();
  if (!store) return;

  const currentMyValue = store.m_mapMyAchievements.get(appId);
  if (getCacheMarker(currentMyValue)?.original === original) {
    if (original.myHadValue) store.m_mapMyAchievements.set(appId, original.myValue);
    else store.m_mapMyAchievements.delete(appId);
  }

  const currentGlobalValue = store.m_mapGlobalAchievements.get(appId);
  if (getCacheMarker(currentGlobalValue)?.original === original) {
    if (original.globalHadValue) store.m_mapGlobalAchievements.set(appId, original.globalValue);
    else store.m_mapGlobalAchievements.delete(appId);
  }
}

/** Restores every mapped cache entry after all route registrations are removed. */
function restoreAchievementPageCaches(): void {
  for (const [appId, original] of originalAchievementPageCaches) {
    restoreAchievementPageCache(appId, original);
  }

  originalAchievementPageCaches.clear();
}

/** Registers the mapped overview used by native navigation before achievement data is available. */
export function setNativeAchievementRouteOverview(
  appId: number,
  overview: SteamAppOverview,
  sourceShortcutAppId?: string
): void {
  routeAppOverviews.set(appId, overview);
  if (sourceShortcutAppId) routeOverviewSources.set(appId, sourceShortcutAppId);
  else routeOverviewSources.delete(appId);
}

/** Registers the final overview and achievement snapshot for summary and full-route consumers. */
export function setNativeAchievementRouteData(
  appId: number,
  overview: SteamAppOverview,
  achievements: AppAchievement[],
  context?: { sourceShortcutAppId: string }
): void {
  setNativeAchievementRouteOverview(appId, overview, context?.sourceShortcutAppId);
  routeAchievements.set(appId, achievements);
  if (context?.sourceShortcutAppId) routeAchievementSources.set(appId, context.sourceShortcutAppId);
  else routeAchievementSources.delete(appId);
  persistRouteAchievements(appId, achievements, context);
  setAchievementPageCache(appId, achievements);
}

/** Removes a public fallback so Steam can return to its native route data. */
export function clearNativeAchievementRouteData(appId: number, expectedSourceShortcutAppId?: string): void {
  if (expectedSourceShortcutAppId !== undefined) {
    const overviewSource = routeOverviewSources.get(appId);
    const achievementSource = routeAchievementSources.get(appId);
    if (
      (overviewSource !== undefined && overviewSource !== expectedSourceShortcutAppId) ||
      (achievementSource !== undefined && achievementSource !== expectedSourceShortcutAppId) ||
      (overviewSource !== expectedSourceShortcutAppId && achievementSource !== expectedSourceShortcutAppId)
    ) {
      return;
    }
  }

  routeAppOverviews.delete(appId);
  routeOverviewSources.delete(appId);
  routeAchievements.delete(appId);
  routeAchievementSources.delete(appId);
  savedAchievementLoads.delete(appId);
  clearNativeAchievementDataForApp(appId, expectedSourceShortcutAppId);

  const originalCache = originalAchievementPageCaches.get(appId);
  if (originalCache) {
    restoreAchievementPageCache(appId, originalCache);
    originalAchievementPageCaches.delete(appId);
  }

  try {
    const storageKey = `${ROUTE_ACHIEVEMENTS_STORAGE_PREFIX}${appId}`;
    const stored = localStorage.getItem(storageKey);
    const payload = stored ? (JSON.parse(stored) as Partial<PersistedRoutePayload>) : undefined;
    if (expectedSourceShortcutAppId === undefined || payload?.sourceShortcutAppId === expectedSourceShortcutAppId) {
      localStorage.removeItem(storageKey);
    }
  } catch {
    // Storage can be unavailable in a secondary Steam CEF context.
  }
  persistedRouteAppIds.delete(appId);
}

/**
 * Installs shortcut-aware SteamClient/appStore interception and returns its complete cleanup.
 * Unmapped apps and apps with populated native achievements delegate to Steam's original methods.
 */
export function installAchievementRoutePatch(): () => void {
  const apps = SteamClient.Apps;
  const appStore = window.appStore;
  const currentMethod = apps.GetMyAchievementsForApp;
  const originalMethod = getPatchMarker(currentMethod)?.original ?? currentMethod;
  const currentOverviewMethod = appStore.GetAppOverviewByAppID;
  const originalOverviewMethod =
    (currentOverviewMethod as typeof currentOverviewMethod & { [key: symbol]: AppOverviewPatchMarker | undefined })[
      APP_OVERVIEW_PATCH_MARKER
    ]?.original ?? currentOverviewMethod;

  const patchedMethod = async function (appId: string): Promise<AppAchievementResponse> {
    // TODO: Retire the legacy API override after the beta rollout and migration of Activity cards.
    // Keep it for current clients and beta consumers of GetMyAchievementsForApp until then.
    const numericAppId = Number(appId);
    let achievements = Number.isSafeInteger(numericAppId) ? getRouteAchievements(numericAppId) : undefined;
    if (!achievements && Number.isSafeInteger(numericAppId)) {
      achievements = await loadSavedAchievementData(numericAppId);
    }

    if (achievements) {
      return {
        result: EResult.OK,
        data: { rgAchievements: achievements }
      };
    }

    return originalMethod.call(apps, appId);
  };

  Object.defineProperty(patchedMethod, ACHIEVEMENT_ROUTE_PATCH_MARKER, {
    value: { original: originalMethod }
  });

  const patchedOverviewMethod = function (appId: number): SteamAppOverview | null {
    clearInactiveRouteData(appId);
    return routeAppOverviews.get(appId) ?? originalOverviewMethod.call(appStore, appId);
  };

  Object.defineProperty(patchedOverviewMethod, APP_OVERVIEW_PATCH_MARKER, {
    value: { original: originalOverviewMethod }
  });

  apps.GetMyAchievementsForApp = patchedMethod;
  appStore.GetAppOverviewByAppID = patchedOverviewMethod;

  return () => {
    if (apps.GetMyAchievementsForApp === patchedMethod) {
      apps.GetMyAchievementsForApp = originalMethod;
    }
    if (appStore.GetAppOverviewByAppID === patchedOverviewMethod) {
      appStore.GetAppOverviewByAppID = originalOverviewMethod;
    }
    routeAppOverviews.clear();
    routeAchievements.clear();
    routeOverviewSources.clear();
    routeAchievementSources.clear();
    savedAchievementLoads.clear();
    restoreAchievementPageCaches();
    for (const appId of persistedRouteAppIds) {
      try {
        localStorage.removeItem(`${ROUTE_ACHIEVEMENTS_STORAGE_PREFIX}${appId}`);
      } catch {
        // The in-memory route registry is still cleaned up.
      }
    }
    persistedRouteAppIds.clear();
    cachedAchievementPageStore = undefined;
  };
}
