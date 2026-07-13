/**
 * Bridges adapted shortcut achievements into Steam's full native achievement route.
 *
 * Steam's App Details summary, full achievement page, and Decky plugin may use different
 * CEF/module contexts. This module therefore combines a scoped SteamClient interception,
 * a cross-context serialized payload, and synchronization with Steam's private MobX cache.
 * Every patched method and replaced cache entry is restored during plugin teardown.
 */
import type { AppAchievement, AppAchievementResponse, SteamAppOverview } from '@decky/ui/dist/globals/steam-client/App';
import { findModule } from '@decky/ui';
import { EResult } from '@decky/ui/dist/globals/steam-client/shared';
import { getNativeAchievementData, getNativeAchievementRouteData } from '@/tabs/your-stuff-tab/achievement-store-patch';

interface AchievementRoutePatchMarker {
  original: typeof SteamClient.Apps.GetMyAchievementsForApp;
}

interface AppOverviewPatchMarker {
  original: typeof window.appStore.GetAppOverviewByAppID;
}

const ACHIEVEMENT_ROUTE_PATCH_MARKER = Symbol.for('game-shortcut-patcher.get-my-achievements-patch');
const APP_OVERVIEW_PATCH_MARKER = Symbol.for('game-shortcut-patcher.get-achievement-app-overview-patch');
const MAPPINGS_STORAGE_KEY = 'game-shortcut-patcher.mappings';
const ROUTE_ACHIEVEMENTS_STORAGE_PREFIX = 'game-shortcut-patcher.route-achievements.';
const routeAppOverviews = new Map<number, SteamAppOverview>();
const routeAchievements = new Map<number, AppAchievement[]>();
const persistedRouteAppIds = new Set<number>();

interface StoredShortcutMapping {
  steamAppId?: unknown;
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
  if (getNativeAchievementData(appId)) {
    return routeAchievements.get(appId) ?? getNativeAchievementRouteData(appId);
  }

  return getPersistedRouteAchievements(appId);
}

/** Limits serialized fallback data to mapped apps that Steam does not consider owned. */
function isMappedNonOwnedApp(appId: number): boolean {
  try {
    const details = window.appDetailsStore.GetAppDetails(appId);
    if (details?.bIsSubscribedTo) return false;

    const rawMappings = localStorage.getItem(MAPPINGS_STORAGE_KEY);
    const mappings = rawMappings ? (JSON.parse(rawMappings) as StoredShortcutMapping[]) : [];
    return Array.isArray(mappings) && mappings.some((mapping) => Number(mapping.steamAppId) === appId);
  } catch {
    return false;
  }
}

/** Reads the final adapted payload written by another same-origin Steam CEF context. */
function getPersistedRouteAchievements(appId: number): AppAchievement[] | undefined {
  if (!isMappedNonOwnedApp(appId)) return undefined;

  try {
    const rawAchievements = localStorage.getItem(`${ROUTE_ACHIEVEMENTS_STORAGE_PREFIX}${appId}`);
    const achievements = rawAchievements ? (JSON.parse(rawAchievements) as unknown) : undefined;
    return Array.isArray(achievements) ? (achievements as AppAchievement[]) : undefined;
  } catch {
    return undefined;
  }
}

/** Publishes a route snapshot for SteamUI contexts that do not share this module instance. */
function persistRouteAchievements(appId: number, achievements: AppAchievement[]): void {
  try {
    localStorage.setItem(`${ROUTE_ACHIEVEMENTS_STORAGE_PREFIX}${appId}`, JSON.stringify(achievements));
    persistedRouteAppIds.add(appId);
  } catch {
    // The in-memory marker and registry remain usable in contexts where storage is unavailable.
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
  store.m_mapMyAchievements.set(appId, myValue);
  store.m_mapGlobalAchievements.set(appId, { data: globalData });
  return true;
}

/** Restores cache presence as well as values because the original entry may not have existed. */
function restoreAchievementPageCache(appId: number, original: OriginalAchievementPageCache): void {
  const store = resolveAchievementPageStore();
  if (!store) return;

  if (original.myHadValue) store.m_mapMyAchievements.set(appId, original.myValue);
  else store.m_mapMyAchievements.delete(appId);

  if (original.globalHadValue) store.m_mapGlobalAchievements.set(appId, original.globalValue);
  else store.m_mapGlobalAchievements.delete(appId);
}

/** Restores every mapped cache entry after all route registrations are removed. */
function restoreAchievementPageCaches(): void {
  for (const [appId, original] of originalAchievementPageCaches) {
    restoreAchievementPageCache(appId, original);
  }

  originalAchievementPageCaches.clear();
}

/** Registers the mapped overview used by native navigation before achievement data is available. */
export function setNativeAchievementRouteOverview(appId: number, overview: SteamAppOverview): void {
  routeAppOverviews.set(appId, overview);
}

/** Registers the final overview and achievement snapshot for summary and full-route consumers. */
export function setNativeAchievementRouteData(
  appId: number,
  overview: SteamAppOverview,
  achievements: AppAchievement[]
): void {
  setNativeAchievementRouteOverview(appId, overview);
  routeAchievements.set(appId, achievements);
  persistRouteAchievements(appId, achievements);
  setAchievementPageCache(appId, achievements);
}

/** Removes a public fallback so an owned app can return to Steam's authoritative route data. */
export function clearNativeAchievementRouteData(appId: number): void {
  routeAppOverviews.delete(appId);
  routeAchievements.delete(appId);

  const originalCache = originalAchievementPageCaches.get(appId);
  if (originalCache) {
    restoreAchievementPageCache(appId, originalCache);
    originalAchievementPageCaches.delete(appId);
  }

  localStorage.removeItem(`${ROUTE_ACHIEVEMENTS_STORAGE_PREFIX}${appId}`);
  persistedRouteAppIds.delete(appId);
}

/**
 * Installs shortcut-aware SteamClient/appStore interception and returns its complete cleanup.
 * Unmapped and owned apps always delegate to Steam's original methods.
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
    const numericAppId = Number(appId);
    const achievements = Number.isSafeInteger(numericAppId) ? getRouteAchievements(numericAppId) : undefined;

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
    restoreAchievementPageCaches();
    for (const appId of persistedRouteAppIds) {
      localStorage.removeItem(`${ROUTE_ACHIEVEMENTS_STORAGE_PREFIX}${appId}`);
    }
    persistedRouteAppIds.clear();
  };
}
