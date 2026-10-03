/**
 * Bridges mapped announcements, Sentinel achievements, and shortcut media into Steam's native Activity integrations.
 *
 * Persistent events are merged into eligible UserNews responses without server writes. Recent
 * events live in a synthetic post-game session keyed by the shortcut, never the mapped Steam app.
 * Both native method wrappers are active only while a mapped shortcut Activity component is
 * registered and are restored completely during plugin teardown.
 */
import type { AppAchievement } from '@decky/ui/dist/globals/steam-client/App';
import type { Screenshot } from '@decky/ui/dist/globals/steam-client/Screenshots';
import { findModuleExport } from '@decky/ui';
import { getPreservedMappingSnapshot, isMappingCurrent } from '@/shared/backend-state/state-service';
import { hasPopulatedNativeAchievementData } from '@/tabs/your-stuff-tab/achievement-store-patch';

const LOG_PREFIX = '[Game Shortcut Patcher][Activity Patch]';
const USER_NEWS_PATCH_MARKER = Symbol.for('game-shortcut-patcher.activity-user-news-patch');
const POST_GAME_GET_PATCH_MARKER = Symbol.for('game-shortcut-patcher.activity-post-game-get-patch');
const PARTNER_EVENT_HISTORY_PATCH_MARKER = Symbol.for('game-shortcut-patcher.activity-partner-event-history-patch');
const SHORTCUT_SCREENSHOT_APP_ID_MASK = 0x00ff_ffff;
const SHORTCUT_GAME_ID_TYPE = 0x0200_0000n;
const STEAM_LOOPBACK_BASE_URL = 'https://steamloopback.host/';
const MEDIA_REQUEST_TIMEOUT_MS = 10_000;

interface ActivityRegistrationInput {
  shortcutAppId: number;
  mappedAppId: number;
  achievements: AppAchievement[];
  preservedEntry?: boolean;
}

interface InjectedActivityRecords {
  mappedAppId: number;
  injectedNewsEventKeys: Set<string>;
  injectedAchievementDisplayIds: Set<string>;
}

interface ActivityRegistration extends ActivityRegistrationInput, InjectedActivityRecords {
  token: symbol;
  syntheticSessionKey: string;
}

interface ActivityRefreshOptions {
  skipRefetch?: boolean;
  rebuildCache?: boolean;
}

interface NativeRequestBody {
  toObject?(includeInstance?: boolean): NativeUserNewsRequest;
}

interface NativeUnifiedRequest {
  m_body?: NativeRequestBody;
  toObject?(includeInstance?: boolean): NativeUserNewsRequest;
}

interface NativeUserNewsRequest {
  count?: number;
  starttime?: number;
  endtime?: number;
  filterappid?: number;
}

interface NativeProtoConstructor<Value> {
  fromObject(value: Record<string, unknown>): Value;
  M?(): NativeProtoMetadata;
}

interface NativeProtoMetadata {
  fields: Record<string, NativeProtoField<unknown>>;
}

interface NativeProtoField<Value> {
  c: NativeProtoConstructor<Value>;
}

interface NativeNewsEvent {
  eventtype(): number;
  eventtime(): number;
  gameid(): string;
  achievement_names(): string[];
  serializeBinary(): Uint8Array;
}

interface NativeAchievementDisplayEntry {
  name(): string;
}

interface NativeAchievementDisplay {
  appid(): number;
  achievements(): NativeAchievementDisplayEntry[];
  add_achievements(entry: NativeAchievementDisplayEntry): void;
  constructor: NativeProtoConstructor<NativeAchievementDisplay>;
}

interface NativeUserNewsBody {
  news(): NativeNewsEvent[];
  add_news(event: NativeNewsEvent): void;
  set_news(events: NativeNewsEvent[]): void;
  achievement_display_data(): NativeAchievementDisplay[];
  add_achievement_display_data(display: NativeAchievementDisplay): void;
  constructor: NativeProtoConstructor<NativeUserNewsBody>;
}

interface NativeUserNewsResponse {
  Body(): NativeUserNewsBody;
}

type GetUserNewsMethod = (
  transport: unknown,
  request: NativeUnifiedRequest | NativeRequestBody
) => Promise<NativeUserNewsResponse>;

interface NativeUserNewsService {
  GetUserNews: GetUserNewsMethod;
}

interface NativeSessionAchievement {
  unAppID: number;
  nMaxProgress: number;
  nCurrentProgress: number;
  achievement: AppAchievement;
}

interface NativeClipSummary {
  clip_id: string;
  game_id: string;
  date_recorded: number;
  [key: string]: unknown;
}

interface NativePostGameSessionEvent {
  m_achievement?: NativeSessionAchievement;
  m_screenshot?: Screenshot;
  m_clip?: NativeClipSummary;
}

interface NativePostGameSession {
  AddAchievement(achievement: NativeSessionAchievement): void;
  BAddScreenshotNotification(notification: {
    strOperation: 'written';
    unAppID: number;
    hScreenshot: number;
    details: Screenshot;
  }): boolean;
  AddClip(clip: NativeClipSummary): void;
  ClearSessionEvents(): void;
  GetSessionEvents(): NativePostGameSessionEvent[];
  HasSessionEvents(): boolean;
}

interface NativePostGameAppData {
  m_bLoadedPreviousSessionData: boolean;
  m_session: NativePostGameSession;
  m_postGameSummary: NativePostGameSession | null;
}

type GetPostGameSummaryMethod = (appId: number | string) => NativePostGameSession | null;

interface NativePostGameStore {
  m_mapAppData?: Map<number | string, NativePostGameAppData>;
  GetOrCreateAppData(appId: number | string): NativePostGameAppData;
  GetPostGameSummary: GetPostGameSummaryMethod;
  GetStartOfSessionTimestamp(appId: number | string): number;
}

interface NativeClipProto {
  toObject(): NativeClipSummary;
}

interface NativeGetClipsResponse {
  Body(): {
    clip(): NativeClipProto[];
  };
}

interface NativeGameRecordingService {
  GetClips(request: { game_id: string; created_after: number }): Promise<NativeGetClipsResponse>;
}

interface RecentShortcutMedia {
  screenshots: Screenshot[];
  clips: NativeClipSummary[];
}

interface NativeAppActivity {
  m_rtLatestUserNewsTime: number;
  m_rgCachedUserNewsEvents: NativeNewsEvent[];
  GetAchievementMapCache(): string;
  GetUserNewsCache(): string[];
}

interface MutableMapLike<Key, Value> extends Iterable<[Key, Value]> {
  get(key: Key): Value | undefined;
  set(key: Key, value: Value): unknown;
  has(key: Key): boolean;
  delete(key: Key): boolean;
}

interface MutableSetLike<Value> {
  add(value: Value): unknown;
  delete(value: Value): boolean;
}

interface NativeActivityStore {
  m_mapAppActivity: MutableMapLike<number, NativeAppActivity>;
  m_setAppsLoading?: MutableSetLike<number>;
  m_setAppFetchRequested?: MutableSetLike<number>;
  RestoreActivity(appId: number): Promise<void>;
  FetchLatestActivity(appId: number, force: boolean): void;
}

interface NativeAppDetailsCacheEntry {
  version: number;
  data: unknown;
}

interface NativeAppDetailsCache {
  m_mapAppDetailsCache: MutableMapLike<number, MutableMapLike<unknown, NativeAppDetailsCacheEntry>>;
  SetCachedDataForApp(appId: number, key: unknown, version: number, data: unknown): Promise<unknown>;
}

interface SteamWebpackRequire {
  (moduleId: string): unknown;
  m: Record<string, { toString(): string }>;
}

interface MethodPatchMarker<Method> {
  original: Method;
}

type RouterHistoryPush = (path: unknown, state?: unknown, ...remainingArgs: unknown[]) => unknown;

interface RouterHistory {
  location?: {
    pathname?: string;
  };
  push: RouterHistoryPush;
}

interface FocusedWindowInstance {
  m_history?: RouterHistory;
  m_locationPathname?: string;
}

interface SteamUIStoreLike {
  GetFocusedWindowInstance?(): FocusedWindowInstance | undefined;
}

interface PartnerEventNavigationState {
  event_to_show?: {
    appid?: unknown;
    eventid?: unknown;
  };
}

interface RouterHistoryPatch {
  original: RouterHistoryPush;
  patched: RouterHistoryPush;
}

const activeRegistrations = new Map<number, ActivityRegistration>();
let nativePostGameStore: NativePostGameStore | undefined;
let nativeGameRecordingService: NativeGameRecordingService | undefined;
let nativeActivityStore: NativeActivityStore | undefined;
let nativeAppDetailsCache: NativeAppDetailsCache | undefined;
const activityRefreshTokens = new Map<number, symbol>();
const pendingActivityRefreshes = new Map<
  number,
  { registration: InjectedActivityRecords; options: ActivityRefreshOptions }
>();
const partnerEventHistoryPatches = new Map<RouterHistory, RouterHistoryPatch>();

function isMappedRegistrationCurrent(registration: ActivityRegistration): boolean {
  if (activeRegistrations.get(registration.mappedAppId)?.token !== registration.token) return false;
  if (registration.preservedEntry) {
    if (hasPopulatedNativeAchievementData(registration.mappedAppId)) return false;
    const mapping = getPreservedMappingSnapshot(String(registration.mappedAppId));
    return mapping?.shortcutAppId === String(registration.shortcutAppId);
  }

  return isMappingCurrent(registration.shortcutAppId, registration.mappedAppId);
}

function getPatchMarker<Method>(method: Method, marker: symbol): MethodPatchMarker<Method> | undefined {
  if (typeof method !== 'function') return undefined;
  return (method as Method & { [key: symbol]: MethodPatchMarker<Method> | undefined })[marker];
}

function getLibraryAppId(path: unknown): number | undefined {
  if (typeof path !== 'string') return undefined;
  const match = path.match(/^\/(?:routes\/)?library\/app\/(\d+)(?:\/|$)/);
  if (!match) return undefined;
  const appId = Number(match[1]);
  return Number.isSafeInteger(appId) ? appId : undefined;
}

function isBaseLibraryAppRoute(path: unknown, appId: number): path is string {
  if (typeof path !== 'string') return false;
  return new RegExp(`^/(?:routes/)?library/app/${appId}/?$`).test(path);
}

function installPartnerEventHistoryPatch(): void {
  const steamUIStore = (window as unknown as { SteamUIStore?: SteamUIStoreLike }).SteamUIStore;
  let focusedWindow: FocusedWindowInstance | undefined;
  try {
    focusedWindow = steamUIStore?.GetFocusedWindowInstance?.();
  } catch {
    return;
  }

  const history = focusedWindow?.m_history;
  if (!history || typeof history.push !== 'function' || partnerEventHistoryPatches.has(history)) return;

  const currentPush = history.push;
  const originalPush = getPatchMarker(currentPush, PARTNER_EVENT_HISTORY_PATCH_MARKER)?.original ?? currentPush;
  const patchedPush: RouterHistoryPush = function (this: unknown, path, state, ...remainingArgs) {
    const eventToShow = (state as PartnerEventNavigationState | undefined)?.event_to_show;
    const mappedAppId = Number(eventToShow?.appid);
    const registration = Number.isSafeInteger(mappedAppId) ? activeRegistrations.get(mappedAppId) : undefined;
    const currentPath = history.location?.pathname ?? focusedWindow?.m_locationPathname ?? '';
    const currentAppId = getLibraryAppId(currentPath);
    const eventId = eventToShow?.eventid;

    const shouldRewrite =
      registration !== undefined &&
      currentAppId === registration.shortcutAppId &&
      isBaseLibraryAppRoute(path, registration.mappedAppId) &&
      (typeof eventId === 'string' || typeof eventId === 'number') &&
      String(eventId).length > 0 &&
      isMappedRegistrationCurrent(registration);

    const rewrittenPath = shouldRewrite
      ? (path as string).replace(
          new RegExp(`(/library/app/)${registration.mappedAppId}(?=/?$)`),
          `$1${registration.shortcutAppId}`
        )
      : path;

    return originalPush.call(this, rewrittenPath, state, ...remainingArgs);
  };

  Object.defineProperty(patchedPush, PARTNER_EVENT_HISTORY_PATCH_MARKER, {
    value: { original: originalPush }
  });
  history.push = patchedPush;
  partnerEventHistoryPatches.set(history, { original: originalPush, patched: patchedPush });
}

function restorePartnerEventHistoryPatches(): void {
  for (const [history, patch] of partnerEventHistoryPatches) {
    if (history.push === patch.patched) history.push = patch.original;
  }
  partnerEventHistoryPatches.clear();
}

function getRequestObject(request: NativeUnifiedRequest | NativeRequestBody): NativeUserNewsRequest {
  const body = 'm_body' in request && request.m_body ? request.m_body : request;
  return body.toObject?.(false) ?? (body as NativeUserNewsRequest);
}

function getCurrentSteamId(): string | undefined {
  const appDetailsStore = window.appDetailsStore as unknown as {
    m_CMInterface?: {
      m_steamid?: {
        ConvertTo64BitString?(): string;
      };
    };
  };
  return appDetailsStore.m_CMInterface?.m_steamid?.ConvertTo64BitString?.();
}

function isInsideRequestRange(achievement: AppAchievement, request: NativeUserNewsRequest): boolean {
  const timestamp = achievement.rtUnlocked;
  if (!achievement.bAchieved || !timestamp || timestamp <= 0) return false;
  if (request.starttime && timestamp < request.starttime) return false;
  if (request.endtime && timestamp > request.endtime) return false;
  return true;
}

function getNewsEventKey(event: NativeNewsEvent): string {
  return `${event.eventtype()}|${event.gameid()}|${event.eventtime()}|${[...event.achievement_names()].sort().join(',')}`;
}

function getImageFilename(imageUrl: string): string {
  return imageUrl.split('/').pop() ?? '';
}

function getProtoFields(value: unknown, context: string): NativeProtoMetadata['fields'] | undefined {
  const constructor = (value as { constructor?: Partial<NativeProtoConstructor<unknown>> } | null)?.constructor;
  const getMetadata = constructor?.M;
  if (typeof getMetadata !== 'function') {
    console.error(`${LOG_PREFIX} Steam protobuf metadata is unavailable for ${context}.`);
    return undefined;
  }

  const fields = getMetadata.call(constructor)?.fields;
  if (!fields) {
    console.error(`${LOG_PREFIX} Steam returned invalid protobuf metadata for ${context}.`);
    return undefined;
  }
  return fields;
}

/** Mutates only the response object returned to the currently active shortcut Activity feed. */
function mergeAchievementEvents(
  response: NativeUserNewsResponse,
  request: NativeUserNewsRequest,
  registration: ActivityRegistration
): void {
  const actorSteamId = getCurrentSteamId();
  if (!actorSteamId) return;

  const body = response.Body();
  const fields = getProtoFields(body, 'the UserNews response');
  if (!fields) return;

  const NewsEvent = fields.news?.c as NativeProtoConstructor<NativeNewsEvent> | undefined;
  const AchievementDisplay = fields.achievement_display_data?.c as
    NativeProtoConstructor<NativeAchievementDisplay> | undefined;
  if (!NewsEvent || !AchievementDisplay) return;

  const eligibleAchievements = registration.achievements.filter((achievement) =>
    isInsideRequestRange(achievement, request)
  );
  if (eligibleAchievements.length === 0) return;

  for (const achievement of eligibleAchievements) {
    const eventAlreadyExists = body
      .news()
      .some(
        (event) =>
          event.eventtype() === 2 &&
          event.gameid() === String(registration.mappedAppId) &&
          event.achievement_names().includes(achievement.strID)
      );

    if (!eventAlreadyExists) {
      const event = NewsEvent.fromObject({
        eventtype: 2,
        eventtime: achievement.rtUnlocked,
        steamid_actor: actorSteamId,
        steamid_target: '0',
        gameid: String(registration.mappedAppId),
        achievement_names: [achievement.strID],
        appids: []
      });
      body.add_news(event);
      registration.injectedNewsEventKeys.add(getNewsEventKey(event));
    }
  }

  const sortedEvents = [...body.news()].sort((left, right) => right.eventtime() - left.eventtime());
  body.set_news(request.count && request.count > 0 ? sortedEvents.slice(0, request.count) : sortedEvents);

  let display = body.achievement_display_data().find((entry) => entry.appid() === registration.mappedAppId);
  if (!display) {
    display = AchievementDisplay.fromObject({
      appid: registration.mappedAppId,
      achievements: []
    });
    body.add_achievement_display_data(display);
  }

  const displayFields = getProtoFields(display, 'the achievement display');
  if (!displayFields) return;

  const AchievementData = displayFields.achievements?.c as
    NativeProtoConstructor<NativeAchievementDisplayEntry> | undefined;
  if (!AchievementData) return;

  for (const achievement of eligibleAchievements) {
    if (display.achievements().some((entry) => entry.name() === achievement.strID)) continue;

    display.add_achievements(
      AchievementData.fromObject({
        name: achievement.strID,
        display_name: achievement.strName,
        display_description: achievement.strDescription,
        icon: getImageFilename(achievement.strImage),
        unlocked_pct: achievement.flAchieved
      })
    );
    registration.injectedAchievementDisplayIds.add(achievement.strID);
  }
}

function resolveUserNewsService(): NativeUserNewsService | undefined {
  return findModuleExport((value: unknown) => {
    if (!value || typeof value !== 'object') return false;
    const method = (value as Partial<NativeUserNewsService>).GetUserNews;
    return typeof method === 'function' && method.toString().includes('UserNews.GetUserNews#1');
  }) as NativeUserNewsService | undefined;
}

function resolvePostGameStore(): NativePostGameStore | undefined {
  return findModuleExport((value: unknown) => {
    if (!value || typeof value !== 'object') return false;
    const store = value as Partial<NativePostGameStore>;
    return (
      typeof store.GetOrCreateAppData === 'function' &&
      typeof store.GetPostGameSummary === 'function' &&
      typeof store.GetStartOfSessionTimestamp === 'function'
    );
  }) as NativePostGameStore | undefined;
}

function isGameRecordingService(value: unknown): value is NativeGameRecordingService {
  if (!value || typeof value !== 'object') return false;
  const method = (value as Partial<NativeGameRecordingService>).GetClips;
  return typeof method === 'function' && method.toString().includes('GameRecording.GetClips#1');
}

function isMutableMapLike(value: unknown): value is MutableMapLike<unknown, unknown> {
  if (!value || typeof value !== 'object') return false;
  const map = value as Partial<MutableMapLike<unknown, unknown>>;
  return (
    typeof map.get === 'function' &&
    typeof map.set === 'function' &&
    typeof map.has === 'function' &&
    typeof map.delete === 'function' &&
    Symbol.iterator in map
  );
}

function isActivityStore(value: unknown): value is NativeActivityStore {
  if (!value || typeof value !== 'object') return false;
  const store = value as Partial<NativeActivityStore>;
  return (
    isMutableMapLike(store.m_mapAppActivity) &&
    typeof store.RestoreActivity === 'function' &&
    typeof store.FetchLatestActivity === 'function'
  );
}

function isAppDetailsCache(value: unknown): value is NativeAppDetailsCache {
  if (!value || typeof value !== 'object') return false;
  const cache = value as Partial<NativeAppDetailsCache>;
  return isMutableMapLike(cache.m_mapAppDetailsCache) && typeof cache.SetCachedDataForApp === 'function';
}

/** Finds a singleton from a Steam module loaded after Decky's startup module snapshot. */
function findRuntimeSteamSingleton<T>(sourceMarker: string, matches: (value: unknown) => value is T): T | undefined {
  let webpackRequire: SteamWebpackRequire | undefined;
  const probeId = Symbol('game-shortcut-patcher-activity-store');

  window.webpackChunksteamui.push([
    [probeId],
    {},
    (require: SteamWebpackRequire) => {
      webpackRequire = require;
    }
  ]);

  if (!webpackRequire) return undefined;
  const moduleId = Object.keys(webpackRequire.m).find((candidateId) =>
    webpackRequire?.m[candidateId]?.toString().includes(sourceMarker)
  );
  if (!moduleId) return undefined;

  const exports = webpackRequire(moduleId);
  if (matches(exports)) return exports;
  if (!exports || typeof exports !== 'object') return undefined;
  return Object.values(exports).find(matches);
}

function resolveActivityStore(): NativeActivityStore | undefined {
  if (nativeActivityStore) return nativeActivityStore;

  nativeActivityStore =
    (findModuleExport(isActivityStore) as NativeActivityStore | undefined) ??
    findRuntimeSteamSingleton('FetchLatestActivityFromServer', isActivityStore);
  return nativeActivityStore;
}

function resolveAppDetailsCache(): NativeAppDetailsCache | undefined {
  if (nativeAppDetailsCache) return nativeAppDetailsCache;

  nativeAppDetailsCache =
    (findModuleExport(isAppDetailsCache) as NativeAppDetailsCache | undefined) ??
    findRuntimeSteamSingleton('SetCachedDataForApp', isAppDetailsCache);
  return nativeAppDetailsCache;
}

function resolveGameRecordingService(): NativeGameRecordingService | undefined {
  if (nativeGameRecordingService) return nativeGameRecordingService;

  nativeGameRecordingService =
    (findModuleExport(isGameRecordingService) as NativeGameRecordingService | undefined) ??
    findRuntimeSteamSingleton('GameRecording.GetClips#1', isGameRecordingService);
  return nativeGameRecordingService;
}

function encodeBinary(bytes: Uint8Array): string {
  let binary = '';
  for (let offset = 0; offset < bytes.length; offset += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(offset, offset + 0x8000));
  }
  return window.btoa(binary);
}

function getRetainedUserNewsCache(appActivity: NativeAppActivity, registration: InjectedActivityRecords): string[] {
  return appActivity.m_rgCachedUserNewsEvents
    .filter((event) => !registration.injectedNewsEventKeys.has(getNewsEventKey(event)))
    .map((event) => encodeBinary(event.serializeBinary()));
}

function getRetainedAchievementMapCache(appActivity: NativeAppActivity, registration: InjectedActivityRecords): string {
  const originalCache = appActivity.GetAchievementMapCache();
  const achievementIds = registration.injectedAchievementDisplayIds;
  if (achievementIds.size === 0) return originalCache;

  try {
    const cache = JSON.parse(originalCache) as unknown;
    if (!Array.isArray(cache)) return originalCache;

    return JSON.stringify(
      cache.map((appEntry) => {
        if (!Array.isArray(appEntry) || Number(appEntry[0]) !== registration.mappedAppId) return appEntry;
        const achievements = Array.isArray(appEntry[1])
          ? appEntry[1].filter(
              (achievementEntry) => !Array.isArray(achievementEntry) || !achievementIds.has(String(achievementEntry[0]))
            )
          : appEntry[1];
        return [appEntry[0], achievements];
      })
    );
  } catch {
    return originalCache;
  }
}

/**
 * Injected identifiers retained after a page closes, so mapping removal and plugin teardown
 * can still name and strip our records once the registration object is gone. Merged sets
 * across closes; entries are consumed (deleted) when stripped.
 */
const retainedInjectedRecords = new Map<number, { newsKeys: Set<string>; displayIds: Set<string> }>();

function retainInjectedRecords(registration: InjectedActivityRecords): void {
  const existing = retainedInjectedRecords.get(registration.mappedAppId);
  if (existing) {
    registration.injectedNewsEventKeys.forEach((key) => existing.newsKeys.add(key));
    registration.injectedAchievementDisplayIds.forEach((id) => existing.displayIds.add(id));
    return;
  }
  retainedInjectedRecords.set(registration.mappedAppId, {
    newsKeys: new Set(registration.injectedNewsEventKeys),
    displayIds: new Set(registration.injectedAchievementDisplayIds)
  });
}

/** Removes and returns the retained identifiers for an app, if any. */
export function takeRetainedInjectedRecords(appId: number):
  | {
      newsKeys: Set<string>;
      displayIds: Set<string>;
    }
  | undefined {
  const retained = retainedInjectedRecords.get(appId);
  if (retained) retainedInjectedRecords.delete(appId);
  return retained;
}

/**
 * Removes named synthetic events from the live Activity entry in place: no cache delete,
 * no restore, no refetch, so the painted feed keeps everything else untouched. Display
 * entries are keyed lookups rebuilt by the refresh paths; only feed events need removal.
 */
export function stripInjectedRecords(appId: number, newsKeys: Set<string>, _displayIds: Set<string>): void {
  if (newsKeys.size === 0) return;
  const activityStore = resolveActivityStore();
  const appActivity = activityStore?.m_mapAppActivity.get(appId);
  if (!appActivity) return;

  try {
    const retained = appActivity.m_rgCachedUserNewsEvents.filter((event) => !newsKeys.has(getNewsEventKey(event)));
    appActivity.m_rgCachedUserNewsEvents.splice(0, appActivity.m_rgCachedUserNewsEvents.length, ...retained);
  } catch (error) {
    console.warn(`${LOG_PREFIX} failed to strip synthetic Activity events`, error);
  }
}
/**
 * Removes owned achievement records from Activity caches and restores the native model.
 * Native announcements are serialized directly, including those outside Steam's cache window.
 * Ordinary page teardown retains the live feed; disabling achievements rebuilds caches
 * without a forced server fetch.
 */
function refreshMappedActivity(registration: InjectedActivityRecords, options: ActivityRefreshOptions = {}): void {
  const activityStore = resolveActivityStore();
  if (!activityStore) return;

  const appId = registration.mappedAppId;
  if (activityRefreshTokens.has(appId)) {
    const pending = pendingActivityRefreshes.get(appId);
    if (pending) {
      registration.injectedNewsEventKeys.forEach((key) => pending.registration.injectedNewsEventKeys.add(key));
      registration.injectedAchievementDisplayIds.forEach((id) =>
        pending.registration.injectedAchievementDisplayIds.add(id)
      );
      pending.options.skipRefetch = Boolean(pending.options.skipRefetch && options.skipRefetch);
      pending.options.rebuildCache ||= options.rebuildCache;
    } else {
      pendingActivityRefreshes.set(appId, {
        registration: {
          mappedAppId: appId,
          injectedNewsEventKeys: new Set(registration.injectedNewsEventKeys),
          injectedAchievementDisplayIds: new Set(registration.injectedAchievementDisplayIds)
        },
        options: { ...options }
      });
    }
    return;
  }
  if (options.skipRefetch && !options.rebuildCache) return;

  const appDetailsCache = resolveAppDetailsCache();
  const cachedAppDetails = appDetailsCache?.m_mapAppDetailsCache.get(appId);
  if (!cachedAppDetails) return;

  const records: InjectedActivityRecords = {
    mappedAppId: appId,
    injectedNewsEventKeys: new Set(registration.injectedNewsEventKeys),
    injectedAchievementDisplayIds: new Set(registration.injectedAchievementDisplayIds)
  };
  const refreshToken = Symbol(`activity-refresh-${appId}`);
  activityRefreshTokens.set(appId, refreshToken);
  retainInjectedRecords(records);

  void (async () => {
    if (!activityStore.m_mapAppActivity.has(appId)) {
      await activityStore.RestoreActivity(appId);
    }
    const appActivity = activityStore.m_mapAppActivity.get(appId);
    if (!appActivity) return;

    const userNewsEntry = cachedAppDetails.get('usernews');
    const achievementMapEntry = cachedAppDetails.get('achievementmap');
    cachedAppDetails.set('usernews', {
      version: userNewsEntry?.version ?? 5,
      data: getRetainedUserNewsCache(appActivity, records)
    });
    cachedAppDetails.set('achievementmap', {
      version: achievementMapEntry?.version ?? 5,
      data: getRetainedAchievementMapCache(appActivity, records)
    });
    const remainingCachedDetails = Array.from(cachedAppDetails);

    activityStore.m_mapAppActivity.delete(appId);
    activityStore.m_setAppFetchRequested?.delete(appId);
    activityStore.m_setAppsLoading?.add(appId);

    let persisted = false;
    try {
      await window.SteamClient.Apps.SetCachedAppDetails(appId, JSON.stringify(remainingCachedDetails));
      persisted = true;
    } catch (error) {
      console.warn(`${LOG_PREFIX} failed to persist the refreshed Activity cache`, error);
    }

    await activityStore.RestoreActivity(appId);
    const restoredActivity = activityStore.m_mapAppActivity.get(appId);
    if (restoredActivity) restoredActivity.m_rtLatestUserNewsTime = 0;
    if (!options.skipRefetch) activityStore.FetchLatestActivity(appId, true);

    // Keep ownership after failures, or if an enabled registration may have re-added
    // the same identifiers while this restore was pending.
    const active = activeRegistrations.get(appId);
    if (persisted && restoredActivity && !active?.achievements.length) {
      const retained = retainedInjectedRecords.get(appId);
      records.injectedNewsEventKeys.forEach((key) => {
        retained?.newsKeys.delete(key);
        active?.injectedNewsEventKeys.delete(key);
      });
      records.injectedAchievementDisplayIds.forEach((id) => {
        retained?.displayIds.delete(id);
        active?.injectedAchievementDisplayIds.delete(id);
      });
      if (retained && retained.newsKeys.size === 0 && retained.displayIds.size === 0) {
        retainedInjectedRecords.delete(appId);
      }
    }
  })()
    .catch((error) => {
      activityStore.m_setAppsLoading?.delete(appId);
      activityStore.m_setAppFetchRequested?.delete(appId);
      console.warn(`${LOG_PREFIX} failed to restore refreshed Activity`, error);
    })
    .finally(() => {
      if (activityRefreshTokens.get(appId) !== refreshToken) return;
      activityRefreshTokens.delete(appId);
      const pending = pendingActivityRefreshes.get(appId);
      if (pending) {
        pendingActivityRefreshes.delete(appId);
        refreshMappedActivity(pending.registration, pending.options);
      }
    });
}

/** Removes active and warm-retained Sentinel data without touching native achievements or media. */
export function clearNativeActivityAchievements(appId: number): void {
  const active = activeRegistrations.get(appId);
  const retained = retainedInjectedRecords.get(appId);
  const records: InjectedActivityRecords = {
    mappedAppId: appId,
    injectedNewsEventKeys: new Set(retained?.newsKeys),
    injectedAchievementDisplayIds: new Set(retained?.displayIds)
  };
  if (active) {
    active.injectedNewsEventKeys.forEach((key) => records.injectedNewsEventKeys.add(key));
    active.injectedAchievementDisplayIds.forEach((id) => records.injectedAchievementDisplayIds.add(id));
    active.achievements = [];

    if (!active.preservedEntry && nativePostGameStore) {
      const appData = nativePostGameStore.m_mapAppData?.get(active.syntheticSessionKey);
      if (appData) {
        const media: RecentShortcutMedia = { screenshots: [], clips: [] };
        for (const event of appData.m_session.GetSessionEvents()) {
          if (event.m_screenshot) media.screenshots.push(event.m_screenshot);
          if (event.m_clip) media.clips.push(event.m_clip);
        }
        populateSyntheticPostGameSession(
          appData.m_session,
          active,
          nativePostGameStore.GetStartOfSessionTimestamp(active.syntheticSessionKey),
          media
        );
        appData.m_postGameSummary = appData.m_session.HasSessionEvents() ? appData.m_session : null;
      }
    }
  }
  if (records.injectedNewsEventKeys.size === 0 && records.injectedAchievementDisplayIds.size === 0) return;
  retainInjectedRecords(records);
  stripInjectedRecords(appId, records.injectedNewsEventKeys, records.injectedAchievementDisplayIds);
  refreshMappedActivity(records, { skipRefetch: true, rebuildCache: true });
}

function getShortcutScreenshotAppId(shortcutAppId: number): number {
  return shortcutAppId & SHORTCUT_SCREENSHOT_APP_ID_MASK;
}

function getShortcutGameId(shortcutAppId: number): string {
  return ((BigInt(shortcutAppId) << 32n) | SHORTCUT_GAME_ID_TYPE).toString();
}

function normalizeScreenshotUrl(url: string): string {
  try {
    return new URL(url, STEAM_LOOPBACK_BASE_URL).href;
  } catch {
    return url;
  }
}

function withMediaRequestTimeout<Value>(request: Promise<Value>, source: string): Promise<Value> {
  let timeout: number | undefined;
  const timeoutRequest = new Promise<never>((_, reject) => {
    timeout = window.setTimeout(
      () => reject(new Error(`Timed out while loading recent shortcut ${source}`)),
      MEDIA_REQUEST_TIMEOUT_MS
    );
  });
  return Promise.race([request, timeoutRequest]).finally(() => window.clearTimeout(timeout));
}

async function loadRecentShortcutMedia(shortcutAppId: number, startTime: number): Promise<RecentShortcutMedia> {
  const shortcutScreenshotAppId = getShortcutScreenshotAppId(shortcutAppId);
  const screenshotRequest = withMediaRequestTimeout(
    window.SteamClient.Screenshots.GetAllAppsLocalScreenshots().then((screenshots) =>
      screenshots
        .filter(
          (screenshot) =>
            screenshot.nAppID === shortcutScreenshotAppId &&
            screenshot.strGameID === String(shortcutScreenshotAppId) &&
            screenshot.nCreated >= startTime
        )
        .map((screenshot) => ({ ...screenshot, strUrl: normalizeScreenshotUrl(screenshot.strUrl) }))
    ),
    'screenshots'
  );

  const gameRecordingService = resolveGameRecordingService();
  const shortcutGameId = getShortcutGameId(shortcutAppId);
  const clipRequest = gameRecordingService
    ? withMediaRequestTimeout(
        gameRecordingService
          .GetClips({ game_id: shortcutGameId, created_after: startTime })
          .then((response) =>
            (response.Body().clip() ?? [])
              .map((clip) => clip.toObject())
              .filter((clip) => clip.game_id === shortcutGameId && Number(clip.date_recorded) >= startTime)
          ),
        'clips'
      )
    : Promise.resolve([] as NativeClipSummary[]);

  const [screenshotResult, clipResult] = await Promise.allSettled([screenshotRequest, clipRequest]);
  if (screenshotResult.status === 'rejected') {
    console.warn(`${LOG_PREFIX} failed to load recent shortcut screenshots`, screenshotResult.reason);
  }
  if (clipResult.status === 'rejected') {
    console.warn(`${LOG_PREFIX} failed to load recent shortcut clips`, clipResult.reason);
  }

  return {
    screenshots: screenshotResult.status === 'fulfilled' ? screenshotResult.value : [],
    clips: clipResult.status === 'fulfilled' ? clipResult.value : []
  };
}

function populateSyntheticPostGameSession(
  session: NativePostGameSession,
  registration: ActivityRegistration,
  startTime: number,
  media: RecentShortcutMedia
): void {
  const events: Array<
    | { type: 'achievement'; timestamp: number; achievement: AppAchievement }
    | { type: 'screenshot'; timestamp: number; screenshot: Screenshot }
    | { type: 'clip'; timestamp: number; clip: NativeClipSummary }
  > = [];

  for (const achievement of registration.achievements) {
    if (achievement.bAchieved && achievement.rtUnlocked >= startTime) {
      events.push({ type: 'achievement', timestamp: achievement.rtUnlocked, achievement });
    }
  }
  for (const screenshot of media.screenshots) {
    events.push({ type: 'screenshot', timestamp: screenshot.nCreated, screenshot });
  }
  for (const clip of media.clips) {
    events.push({ type: 'clip', timestamp: Number(clip.date_recorded), clip });
  }

  events.sort((left, right) => left.timestamp - right.timestamp);
  session.ClearSessionEvents();

  for (const event of events) {
    if (event.type === 'achievement') {
      const maximumProgress = event.achievement.flMaxProgress > 0 ? event.achievement.flMaxProgress : 1;
      session.AddAchievement({
        unAppID: registration.mappedAppId,
        nMaxProgress: maximumProgress,
        nCurrentProgress: maximumProgress,
        achievement: event.achievement
      });
    } else if (event.type === 'screenshot') {
      session.BAddScreenshotNotification({
        strOperation: 'written',
        unAppID: event.screenshot.nAppID,
        hScreenshot: event.screenshot.hHandle,
        details: event.screenshot
      });
    } else {
      session.AddClip(event.clip);
    }
  }
}

function prepareSyntheticPostGameSummary(registration: ActivityRegistration): void {
  if (registration.preservedEntry || !nativePostGameStore) return;

  const store = nativePostGameStore;
  const appData = store.GetOrCreateAppData(registration.syntheticSessionKey);
  const session = appData.m_session;
  const startTime = store.GetStartOfSessionTimestamp(registration.syntheticSessionKey);
  appData.m_bLoadedPreviousSessionData = true;
  populateSyntheticPostGameSession(session, registration, startTime, { screenshots: [], clips: [] });
  appData.m_postGameSummary = session.HasSessionEvents() ? session : null;

  void loadRecentShortcutMedia(registration.shortcutAppId, startTime)
    .then((media) => {
      if (
        activeRegistrations.get(registration.mappedAppId)?.token !== registration.token ||
        !isMappedRegistrationCurrent(registration) ||
        nativePostGameStore !== store ||
        (store.m_mapAppData?.get(registration.syntheticSessionKey) ?? appData) !== appData
      ) {
        return;
      }

      populateSyntheticPostGameSession(session, registration, startTime, media);
      appData.m_postGameSummary = session.HasSessionEvents() ? session : null;
    })
    .catch((error) => console.warn(`${LOG_PREFIX} failed to populate recent shortcut media`, error));
}

function clearSyntheticPostGameSummary(registration: ActivityRegistration): void {
  if (registration.preservedEntry || !nativePostGameStore) return;
  const appData = nativePostGameStore.GetOrCreateAppData(registration.syntheticSessionKey);
  appData.m_session.ClearSessionEvents();
  appData.m_postGameSummary = null;
  nativePostGameStore.m_mapAppData?.delete(registration.syntheticSessionKey);
}

/** Whether the shortcut already owns the mapped app’s Activity integration. */
export function hasNativeActivityRegistration(shortcutAppId: number, mappedAppId: number): boolean {
  const registration = activeRegistrations.get(mappedAppId);
  return registration?.shortcutAppId === shortcutAppId && !registration.preservedEntry;
}

/** Registers one active shortcut route and prepares its isolated recent-session summary. */
export function registerNativeActivity(input: ActivityRegistrationInput): () => void {
  const registration: ActivityRegistration = {
    ...input,
    token: Symbol(`activity-${input.shortcutAppId}-${input.mappedAppId}`),
    syntheticSessionKey: `game-shortcut-patcher.activity.${input.shortcutAppId}.${input.mappedAppId}`,
    injectedNewsEventKeys: new Set(),
    injectedAchievementDisplayIds: new Set()
  };

  if (registration.achievements.length === 0) clearNativeActivityAchievements(input.mappedAppId);
  const priorRegistration = activeRegistrations.get(input.mappedAppId);
  if (priorRegistration) {
    // Replacement keeps the painted feed unless the empty-registration cleanup above
    // explicitly requested a cache rebuild.
    retainInjectedRecords(priorRegistration);
    clearSyntheticPostGameSummary(priorRegistration);
    refreshMappedActivity(priorRegistration, { skipRefetch: true });
  }
  activeRegistrations.set(input.mappedAppId, registration);
  installPartnerEventHistoryPatch();
  prepareSyntheticPostGameSummary(registration);

  return () => {
    if (activeRegistrations.get(input.mappedAppId)?.token !== registration.token) return;
    activeRegistrations.delete(input.mappedAppId);
    clearSyntheticPostGameSummary(registration);
    // Mapping gone (removed while open): strip live records now while their identifiers
    // exist. Warm-close keeps them painted; the removal hook handles closed pages.
    if (!isMappingCurrent(registration.shortcutAppId, registration.mappedAppId)) {
      stripInjectedRecords(
        registration.mappedAppId,
        registration.injectedNewsEventKeys,
        registration.injectedAchievementDisplayIds
      );
    }
    retainInjectedRecords(registration);
    refreshMappedActivity(registration, { skipRefetch: true });
  };
}

/** Installs reload-safe native method wrappers and returns their complete teardown. */
export function installActivityPatch(): () => void {
  const userNewsService = resolveUserNewsService();
  nativePostGameStore = resolvePostGameStore();
  const cleanupCallbacks: Array<() => void> = [];

  if (userNewsService) {
    const currentMethod = userNewsService.GetUserNews;
    const originalMethod = (getPatchMarker(currentMethod, USER_NEWS_PATCH_MARKER)?.original ??
      currentMethod) as GetUserNewsMethod;
    const patchedMethod: GetUserNewsMethod = function (transport, request) {
      const requestObject = getRequestObject(request);
      const registration = requestObject.filterappid ? activeRegistrations.get(requestObject.filterappid) : undefined;
      const token = registration?.token;

      return originalMethod.call(userNewsService, transport, request).then((response: NativeUserNewsResponse) => {
        if (
          registration &&
          token &&
          activeRegistrations.get(registration.mappedAppId)?.token === token &&
          isMappedRegistrationCurrent(registration)
        ) {
          try {
            mergeAchievementEvents(response, requestObject, registration);
          } catch (error: unknown) {
            console.error(`${LOG_PREFIX} Mapped achievement Activity injection failed.`, error);
          }
        }
        return response;
      });
    };

    Object.defineProperty(patchedMethod, USER_NEWS_PATCH_MARKER, {
      value: { original: originalMethod }
    });
    userNewsService.GetUserNews = patchedMethod;
    cleanupCallbacks.push(() => {
      if (userNewsService.GetUserNews === patchedMethod) userNewsService.GetUserNews = originalMethod;
    });
  } else {
    console.warn(`${LOG_PREFIX} UserNews service was not found`);
  }

  if (nativePostGameStore) {
    const store = nativePostGameStore;
    const currentGetMethod = store.GetPostGameSummary;
    const originalGetMethod =
      getPatchMarker(currentGetMethod, POST_GAME_GET_PATCH_MARKER)?.original ?? currentGetMethod;

    const patchedGetMethod: GetPostGameSummaryMethod = function (appId) {
      const numericAppId = Number(appId);
      const registration = Number.isSafeInteger(numericAppId) ? activeRegistrations.get(numericAppId) : undefined;
      return registration && !registration.preservedEntry && isMappedRegistrationCurrent(registration)
        ? originalGetMethod.call(store, registration.syntheticSessionKey)
        : originalGetMethod.call(store, appId);
    };

    Object.defineProperty(patchedGetMethod, POST_GAME_GET_PATCH_MARKER, {
      value: { original: originalGetMethod }
    });
    store.GetPostGameSummary = patchedGetMethod;

    cleanupCallbacks.push(() => {
      if (store.GetPostGameSummary === patchedGetMethod) store.GetPostGameSummary = originalGetMethod;
    });
  } else {
    console.warn(`${LOG_PREFIX} post-game summary store was not found`);
  }

  return () => {
    restorePartnerEventHistoryPatches();
    for (const registration of activeRegistrations.values()) {
      clearSyntheticPostGameSummary(registration);
      refreshMappedActivity(registration);
    }
    activeRegistrations.clear();
    for (const [appId, retained] of retainedInjectedRecords) {
      stripInjectedRecords(appId, retained.newsKeys, retained.displayIds);
    }
    retainedInjectedRecords.clear();
    for (const cleanup of cleanupCallbacks.reverse()) cleanup();
    nativePostGameStore = undefined;
    nativeGameRecordingService = undefined;
    nativeActivityStore = undefined;
    nativeAppDetailsCache = undefined;
  };
}
