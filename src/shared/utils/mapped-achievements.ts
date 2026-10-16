/**
 * Shared utility for loading and adapting mapped Steam achievement definitions with optional Sentinel state.
 *
 * Both Your Stuff and Activity use this provider so public catalog requests, Sentinel
 * matching, hidden-state handling, images, progress, and session caching stay identical.
 */
import type { AppAchievement, AppDetails } from '@decky/ui/dist/globals/steam-client/App';
import { Fetcher } from '@/shared/fetcher';
import { getNumber } from '@/shared/utils/utils';

const GAME_ACHIEVEMENTS_URL = 'https://api.steampowered.com/IPlayerService/GetGameAchievements/v1';
const SENTINEL_GAMES_URL = 'http://localhost:48211/decky-backend/games';
const STEAM_COMMUNITY_IMAGES_URL = 'https://shared.steamstatic.com/community_assets/images/apps';
const fetcher = new Fetcher();

interface PublicAchievement {
  internal_name?: unknown;
  localized_name?: unknown;
  localized_desc?: unknown;
  icon?: unknown;
  icon_gray?: unknown;
  hidden?: unknown;
  player_percent_unlocked?: unknown;
  min_progress_int?: unknown;
  max_progress_int?: unknown;
  internal_key?: number;
  groupid?: number;
}

interface PublicAchievementGroup {
  groupid: number;
  archived?: boolean;
}

interface PublicAchievementCatalog {
  achievements: PublicAchievement[];
  groups?: PublicAchievementGroup[];
  schema_hash?: number;
}

interface GameAchievementsResponse {
  response?: Partial<PublicAchievementCatalog>;
}

interface SentinelAchievementState {
  earned?: unknown;
  earned_time?: unknown;
  progress?: unknown;
  max_progress?: unknown;
}

interface SentinelAchievement {
  Name?: unknown;
  CurrentAch?: SentinelAchievementState;
}

interface SentinelGame {
  AppID?: unknown;
  Achievement?: {
    List?: SentinelAchievement[];
  };
}

export interface MappedAchievementData {
  details: AppDetails['achievements'];
  route: AppAchievement[];
  sentinelMatched: boolean;
  snapshotKey: string;
  query?: MappedAchievementQueryData;
}

/** Personal-state format consumed by Steam's achievement-set queries (October 2026 beta). */
export interface MappedAchievementQueryData {
  appid: number;
  schema_hash: number;
  achievements: Record<number, { internal_key: number; unlocked: boolean; unlock_time: number; progress: number }>;
  groups: Record<number, { groupid: number; is_achievable: boolean }>;
}

interface MappedAchievementRequestOptions {
  refreshSentinel?: boolean;
}

const achievementCatalogRequests = new Map<number, Promise<PublicAchievementCatalog>>();
const achievementDataListeners = new Set<(appId: number) => void>();
let sentinelGamesRequest: Promise<SentinelGame[]> | undefined;
let sentinelGamesSnapshot: SentinelGame[] | undefined;

function isPublicAchievement(value: PublicAchievement): boolean {
  return (
    typeof value.internal_name === 'string' &&
    typeof value.localized_name === 'string' &&
    typeof value.localized_desc === 'string' &&
    typeof value.icon_gray === 'string' &&
    typeof value.player_percent_unlocked === 'string'
  );
}

/** Successful public catalogs are reused by every mapped tab for the plugin session. */
function requestPublicAchievementCatalog(appId: number): Promise<PublicAchievementCatalog> {
  const cachedRequest = achievementCatalogRequests.get(appId);
  if (cachedRequest) return cachedRequest;

  const request = fetcher
    .get<GameAchievementsResponse>(`${GAME_ACHIEVEMENTS_URL}?appid=${appId}&language=english`)
    .then((payload) => {
      const achievements = payload.response?.achievements?.filter(isPublicAchievement) ?? [];
      if (achievements.length === 0) throw new Error('Steam public achievement catalog was unavailable');
      return { ...payload.response, achievements };
    })
    .catch((error) => {
      achievementCatalogRequests.delete(appId);
      throw error;
    });

  achievementCatalogRequests.set(appId, request);
  return request;
}

/** Reuses settled Sentinel data until an active mapped page explicitly requests revalidation. */
function requestSentinelGames(refresh: boolean): Promise<SentinelGame[]> {
  if (sentinelGamesRequest) return sentinelGamesRequest;
  if (!refresh && sentinelGamesSnapshot) return Promise.resolve(sentinelGamesSnapshot);

  const request = fetcher.get<SentinelGame[]>(SENTINEL_GAMES_URL);
  sentinelGamesRequest = request;
  void request.then(
    (games) => {
      sentinelGamesSnapshot = games;
      if (sentinelGamesRequest === request) sentinelGamesRequest = undefined;
    },
    () => {
      if (sentinelGamesRequest === request) sentinelGamesRequest = undefined;
    }
  );

  return request;
}

function getAchievementImageUrl(appId: number, iconHash: unknown): string {
  if (typeof iconHash !== 'string' || !iconHash) return '';

  const filename = iconHash.endsWith('.jpg') ? iconHash : `${iconHash}.jpg`;
  return `${STEAM_COMMUNITY_IMAGES_URL}/${appId}/${filename}`;
}

function getSentinelStates(game?: SentinelGame): Map<string, SentinelAchievementState> {
  const states = new Map<string, SentinelAchievementState>();

  for (const achievement of game?.Achievement?.List ?? []) {
    if (typeof achievement.Name === 'string' && achievement.CurrentAch) {
      states.set(achievement.Name, achievement.CurrentAch);
    }
  }

  return states;
}

function createNativeAchievement(
  appId: number,
  achievement: PublicAchievement,
  sentinelState?: SentinelAchievementState
): AppAchievement {
  const achieved = sentinelState?.earned === true;
  const maximumProgress = getNumber(sentinelState?.max_progress, getNumber(achievement.max_progress_int));
  const currentProgress = getNumber(sentinelState?.progress, achieved ? maximumProgress : 0);

  return {
    strID: achievement.internal_name as string,
    strName: achievement.localized_name as string,
    strDescription: achievement.localized_desc as string,
    strImage: getAchievementImageUrl(appId, achieved ? achievement.icon : achievement.icon_gray),
    bHidden: achievement.hidden === true && !achieved,
    bAchieved: achieved,
    rtUnlocked: getNumber(sentinelState?.earned_time),
    flAchieved: getNumber(achievement.player_percent_unlocked),
    flMinProgress: getNumber(achievement.min_progress_int),
    flCurrentProgress: currentProgress,
    flMaxProgress: maximumProgress
  };
}

function compareVisibleUnlockedAchievements(left: AppAchievement, right: AppAchievement): number {
  const leftTime = left.rtUnlocked > 0 ? left.rtUnlocked : 0;
  const rightTime = right.rtUnlocked > 0 ? right.rtUnlocked : 0;
  return rightTime - leftTime;
}

function createMappedAchievementData(
  appId: number,
  catalog: PublicAchievementCatalog,
  sentinelGame?: SentinelGame
): MappedAchievementData {
  const sentinelStates = getSentinelStates(sentinelGame);
  const achievements = catalog.achievements.map((achievement) =>
    createNativeAchievement(appId, achievement, sentinelStates.get(achievement.internal_name as string))
  );
  const unlocked = achievements.filter((achievement) => achievement.bAchieved);
  const query = createAchievementQueryData(appId, catalog, achievements);

  return {
    details: {
      vecHighlight: unlocked.filter((achievement) => !achievement.bHidden).sort(compareVisibleUnlockedAchievements),
      vecUnachieved: achievements.filter((achievement) => !achievement.bAchieved && !achievement.bHidden),
      vecAchievedHidden: unlocked.filter((achievement) => achievement.bHidden),
      nTotal: achievements.length,
      nAchieved: unlocked.length
    } as AppDetails['achievements'],
    route: achievements,
    query,
    sentinelMatched: Boolean(sentinelGame),
    snapshotKey: JSON.stringify([
      query,
      achievements.map((achievement) => [
        achievement.strID,
        achievement.bAchieved,
        achievement.bHidden,
        achievement.rtUnlocked,
        achievement.flCurrentProgress,
        achievement.flMaxProgress,
        achievement.strImage
      ])
    ])
  };
}

/** Converts the same merged snapshot used by Activity; Steam calculates set completion and archive visibility. */
function createAchievementQueryData(
  appId: number,
  catalog: PublicAchievementCatalog,
  achievements: AppAchievement[]
): MappedAchievementQueryData | undefined {
  // Older public schemas remain valid for the legacy adapter. Never invent numeric IDs for the new client.
  if (
    !Number.isSafeInteger(catalog.schema_hash) ||
    !catalog.achievements.every(
      (achievement) => Number.isSafeInteger(achievement.internal_key) && Number.isSafeInteger(achievement.groupid)
    )
  )
    return undefined;

  const groups = new Set(catalog.groups?.map((group) => group.groupid) ?? []);
  const states: MappedAchievementQueryData['achievements'] = {};
  catalog.achievements.forEach((definition, index) => {
    const achievement = achievements[index];
    groups.add(definition.groupid);
    states[definition.internal_key] = {
      internal_key: definition.internal_key,
      unlocked: achievement.bAchieved,
      unlock_time: achievement.rtUnlocked,
      progress: achievement.flCurrentProgress
    };
  });
  return {
    appid: appId,
    schema_hash: catalog.schema_hash,
    achievements: states,
    // Our fallback exposes the full catalog, matching Sentinel. Steam requires this flag even for base group 0.
    // DLC ownership is not inferred here; Steam handles rendering and archived achievements from its schema.
    groups: Object.fromEntries([...groups].map((groupid) => [groupid, { groupid, is_achievable: true }]))
  };
}

/** Notifies native adapters when page-entry or session-end revalidation publishes a new shared snapshot. */
export function subscribeMappedAchievementData(listener: (appId: number) => void): () => void {
  achievementDataListeners.add(listener);
  return () => achievementDataListeners.delete(listener);
}

/**
 * Returns the final adapted collection. Sentinel failure deliberately degrades to a locked
 * public catalog so native mapped content can continue rendering.
 */
export async function requestMappedAchievementData(
  appId: number,
  includeSentinel: boolean,
  options: MappedAchievementRequestOptions = {}
): Promise<MappedAchievementData> {
  const catalog = await requestPublicAchievementCatalog(appId);
  let sentinelGame: SentinelGame | undefined;

  if (includeSentinel) {
    try {
      const games = await requestSentinelGames(options.refreshSentinel === true);
      sentinelGame = games.find((candidate) => candidate.AppID === String(appId));
    } catch {
      sentinelGame = undefined;
    }
  }

  return createMappedAchievementData(appId, catalog, sentinelGame);
}

const sharedMappedAchievementDataRequests = new Map<string, Promise<MappedAchievementData>>();

/**
 * Last fulfilled adapted collection per app, readable synchronously so a remount can
 * paint achievements on its first pass instead of popping them in after Sentinel
 * revalidation. Only overwritten by matched snapshots (or stable catalog-only data)
 * so a Sentinel outage can't replace known unlocks with a locked view.
 */
const latestMappedAchievementData = new Map<string, MappedAchievementData>();

function getAchievementCacheKey(appId: number, includeSentinel: boolean): string {
  return `${appId}:${includeSentinel}`;
}

export function getLatestMappedAchievementData(
  appId: number,
  includeSentinel: boolean
): MappedAchievementData | undefined {
  return latestMappedAchievementData.get(getAchievementCacheKey(appId, includeSentinel));
}

/** Clears revisit seeds and invalidates pending snapshot writers during plugin teardown. */
export function clearLatestMappedAchievementData(): void {
  sharedMappedAchievementDataRequests.clear();
  latestMappedAchievementData.clear();
}

/** Invalidates adapted snapshots and pending loads while retaining the public achievement catalog. */
export function purgeMappedAchievementData(appId: number): void {
  for (const includeSentinel of [false, true]) {
    const key = getAchievementCacheKey(appId, includeSentinel);
    sharedMappedAchievementDataRequests.delete(key);
    latestMappedAchievementData.delete(key);
  }
}

/**
 * Returns a session-shared adapted collection so parallel triggers (details fetch and tab
 * render) overlap instead of serializing identical network work. A forced Sentinel revalidation
 * refreshes the shared entry instead of bypassing it; unmatched refreshes invalidate the entry
 * so an outage cannot permanently overwrite a previously matched snapshot. Rejected requests are
 * evicted so later callers retry.
 */
export function getSharedMappedAchievementDataRequest(
  appId: number,
  includeSentinel: boolean,
  options: MappedAchievementRequestOptions = {}
): Promise<MappedAchievementData> {
  const key = getAchievementCacheKey(appId, includeSentinel);
  if (!options.refreshSentinel) {
    const cachedRequest = sharedMappedAchievementDataRequests.get(key);
    if (cachedRequest) return cachedRequest;
  }

  const request = requestMappedAchievementData(appId, includeSentinel, options).then(
    (data) => {
      // Removed mappings, settings changes, and newer refreshes invalidate this request's
      // right to publish a snapshot, even though its existing callers still receive a result.
      if (sharedMappedAchievementDataRequests.get(key) !== request) return data;
      if (data.sentinelMatched || !includeSentinel || !latestMappedAchievementData.has(key)) {
        latestMappedAchievementData.set(key, data);
        achievementDataListeners.forEach((listener) => listener(appId));
      }
      if (
        options.refreshSentinel &&
        includeSentinel &&
        !data.sentinelMatched &&
        sharedMappedAchievementDataRequests.get(key) === request
      ) {
        sharedMappedAchievementDataRequests.delete(key);
      }
      return data;
    },
    (error: unknown) => {
      if (sharedMappedAchievementDataRequests.get(key) === request) {
        sharedMappedAchievementDataRequests.delete(key);
      }
      throw error;
    }
  );
  sharedMappedAchievementDataRequests.set(key, request);
  return request;
}
