/**
 * Replaces a shortcut's Your Stuff tab with Steam's native mapped-game presentation.
 *
 * Public Steam data supplies achievement definitions and global rarity. Optional Sentinel
 * data supplies personal unlock/progress state. The final model is installed into Steam's
 * summary and full-page stores while the original shortcut content remains the failure fallback.
 */
import type { ReactElement, ReactNode } from 'react';
import { cloneElement, isValidElement, useEffect, useMemo, useState } from 'react';
import { EAppType, type AppDetails, type SteamAppOverview } from '@decky/ui/dist/globals/steam-client/App';
import LoadingSpinner from '@/shared/components/loading-spinner';
import { Fetcher } from '@/shared/fetcher';
import { useSettings } from '@/shared/hooks/useSettings';
import { useShortcutMappings } from '@/shared/hooks/useShortcutMappings';
import { parseSteamAppId } from '@/shared/steam-app-id';
import { requestMappedAppDetails } from '@/shared/mapped-app-details';
import { setShortcutArtworkSource } from '@/shared/shortcut-custom-artwork';
import type { TabContentReplacementProps } from '@/tabs/tab-registry';
import { hasNativeAchievementData, setNativeAchievementData } from '@/tabs/your-stuff-tab/native-achievement-store';
import {
  setNativeAchievementRouteData,
  syncNativeAchievementPageCache
} from '@/tabs/your-stuff-tab/native-achievement-route';
import { resolveNativeAchievementsSection } from '@/tabs/your-stuff-tab/native-achievements-section';

const LOG_PREFIX = '[Game Shortcut Patcher][Your Stuff]';
const GAME_ACHIEVEMENTS_URL = 'https://api.steampowered.com/IPlayerService/GetGameAchievements/v1';
const SENTINEL_GAMES_URL = 'http://localhost:48211/decky-backend/games';
const STEAM_COMMUNITY_IMAGES_URL = 'https://shared.steamstatic.com/community_assets/images/apps';
const fetcher = new Fetcher();

interface NativeYourStuffOuterProps {
  children?: ReactNode;
}

interface NativeYourStuffChildProps extends Record<string, unknown> {
  details?: AppDetails;
  overview?: NativeAppOverview;
  setSections?: Set<string>;
}

interface NativeYourStuffElements {
  outer: ReactElement<NativeYourStuffOuterProps>;
  child: ReactElement<NativeYourStuffChildProps>;
  sourceOverview: NativeAppOverview;
}

interface NativeAppOverview extends SteamAppOverview {}

interface MappedYourStuffReadyState {
  appId: number;
  status: 'ready';
  details: AppDetails;
}

interface MappedYourStuffPendingState {
  appId: number;
  status: 'loading' | 'failed';
}

type MappedYourStuffState = MappedYourStuffReadyState | MappedYourStuffPendingState;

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
}

interface GameAchievementsResponse {
  response?: {
    achievements?: PublicAchievement[];
  };
}

interface PublicAchievementCatalogReadyState {
  appId: number;
  status: 'ready';
  achievements: PublicAchievement[];
}

interface PublicAchievementCatalogPendingState {
  appId: number;
  status: 'loading' | 'failed' | 'not-needed';
}

type PublicAchievementCatalogState = PublicAchievementCatalogReadyState | PublicAchievementCatalogPendingState;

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

interface SentinelGameReadyState {
  appId: number;
  status: 'ready';
  game?: SentinelGame;
}

interface SentinelGamePendingState {
  appId: number;
  status: 'loading' | 'failed' | 'not-needed';
}

type SentinelGameState = SentinelGameReadyState | SentinelGamePendingState;

interface NativeAchievement {
  strID: string;
  strName: string;
  strDescription: string;
  strImage: string;
  bHidden: boolean;
  bAchieved: boolean;
  rtUnlocked: number;
  flAchieved: number;
  flMinProgress: number;
  flCurrentProgress: number;
  flMaxProgress: number;
}

const achievementCatalogRequests = new Map<number, Promise<PublicAchievement[]>>();
let sentinelGamesRequest: Promise<SentinelGame[]> | undefined;

/** Validates and extracts the native wrapper/child contract supplied by the current Steam build. */
function getNativeYourStuffElements(originalContent: ReactNode): NativeYourStuffElements | null {
  if (!isValidElement<NativeYourStuffOuterProps>(originalContent)) return null;

  const child = originalContent.props.children;
  if (!isValidElement<NativeYourStuffChildProps>(child)) return null;

  const sourceOverview = child.props.overview;
  if (!sourceOverview || typeof sourceOverview !== 'object') return null;

  return {
    outer: originalContent,
    child,
    sourceOverview
  };
}

/**
 * Retargets the shortcut overview to the mapped app while preserving Steam's prototype methods.
 * The derived overview is never inserted into or used to mutate Steam's global app store.
 */
function createMappedOverview(sourceOverview: NativeAppOverview, details: AppDetails): NativeAppOverview {
  const mappedOverview = Object.create(
    Object.getPrototypeOf(sourceOverview),
    Object.getOwnPropertyDescriptors(sourceOverview)
  ) as NativeAppOverview;

  Object.assign(mappedOverview, {
    appid: details.unAppID,
    display_name: details.strDisplayName,
    sort_as: details.strDisplayName.toLocaleLowerCase(),
    app_type: EAppType.Game,
    canonicalAppType: EAppType.Game,
    visible_in_game_list: false,
    subscribed_to: details.bIsSubscribedTo,
    minutes_playtime_forever: details.nPlaytimeForever,
    rt_last_time_played: details.rtLastTimePlayed,
    rt_recent_activity_time: details.rtLastTimePlayed
  });

  return setShortcutArtworkSource(mappedOverview, sourceOverview);
}

const NATIVE_YOUR_STUFF_SECTIONS = ['cards', 'dlc', 'workshop', 'screenshots', 'review', 'notes'] as const;

function createMappedSections(): Set<string> {
  return new Set(NATIVE_YOUR_STUFF_SECTIONS);
}

function hasNativeAchievements(details: AppDetails): boolean {
  const achievements = details.achievements;
  return (
    achievements.nTotal > 0 ||
    achievements.vecHighlight.length > 0 ||
    achievements.vecUnachieved.length > 0 ||
    achievements.vecAchievedHidden.length > 0
  );
}

function isPublicAchievement(value: PublicAchievement): boolean {
  return (
    typeof value.internal_name === 'string' &&
    typeof value.localized_name === 'string' &&
    typeof value.localized_desc === 'string' &&
    typeof value.icon_gray === 'string' &&
    typeof value.player_percent_unlocked === 'string'
  );
}

/** Loads and session-caches Steam's unauthenticated public achievement catalog. */
function requestPublicAchievementCatalog(appId: number): Promise<PublicAchievement[]> {
  const cachedRequest = achievementCatalogRequests.get(appId);
  if (cachedRequest) return cachedRequest;

  const request = fetcher
    .get<GameAchievementsResponse>(`${GAME_ACHIEVEMENTS_URL}?appid=${appId}&language=english`)
    .then((payload) => {
      const achievements = payload.response?.achievements?.filter(isPublicAchievement) ?? [];
      if (achievements.length === 0) throw new Error('Steam public achievement catalog was unavailable');
      return achievements;
    })
    .catch((error) => {
      achievementCatalogRequests.delete(appId);
      throw error;
    });

  achievementCatalogRequests.set(appId, request);
  return request;
}

/** Loads Sentinel once per plugin session; failures clear the promise so a later visit can retry. */
function requestSentinelGames(): Promise<SentinelGame[]> {
  if (sentinelGamesRequest) return sentinelGamesRequest;

  sentinelGamesRequest = fetcher.get<SentinelGame[]>(SENTINEL_GAMES_URL).catch((error) => {
    sentinelGamesRequest = undefined;
    throw error;
  });

  return sentinelGamesRequest;
}

function getAchievementImageUrl(appId: number, iconHash: unknown): string {
  if (typeof iconHash !== 'string' || !iconHash) return '';

  const filename = iconHash.endsWith('.jpg') ? iconHash : `${iconHash}.jpg`;
  return `${STEAM_COMMUNITY_IMAGES_URL}/${appId}/${filename}`;
}

function getNumber(value: unknown, fallback = 0): number {
  const number = typeof value === 'number' ? value : typeof value === 'string' ? Number(value) : Number.NaN;
  return Number.isFinite(number) ? number : fallback;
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

/**
 * Merges one public definition with optional Sentinel state into Steam's native record shape.
 * Steam's public hidden flag means hidden while locked, so an earned entry is always revealed.
 */
function createNativeAchievement(
  appId: number,
  achievement: PublicAchievement,
  sentinelState?: SentinelAchievementState
): NativeAchievement {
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

interface MappedAchievementData {
  details: AppDetails['achievements'];
  route: NativeAchievement[];
}

/**
 * Builds separate summary and route collections. Locked hidden entries count toward the total
 * and remain available to the full route, but are omitted from the visible summary strip.
 */
function createMappedAchievementData(
  appId: number,
  catalog: PublicAchievement[],
  sentinelGame?: SentinelGame
): MappedAchievementData {
  const sentinelStates = getSentinelStates(sentinelGame);
  const achievements = catalog.map((achievement) =>
    createNativeAchievement(appId, achievement, sentinelStates.get(achievement.internal_name as string))
  );
  const unlocked = achievements.filter((achievement) => achievement.bAchieved);

  return {
    details: {
      vecHighlight: unlocked.filter((achievement) => !achievement.bHidden),
      vecUnachieved: achievements.filter((achievement) => !achievement.bAchieved && !achievement.bHidden),
      vecAchievedHidden: unlocked.filter((achievement) => achievement.bHidden),
      nTotal: achievements.length,
      nAchieved: unlocked.length
    } as AppDetails['achievements'],
    route: achievements
  };
}

const YourStuffTab = ({ appid: shortcutAppId, originalContent }: TabContentReplacementProps) => {
  const { mappings } = useShortcutMappings();
  const { showUnlockedAchievements } = useSettings();
  const storedAppId = mappings.find((mapping) => mapping.shortcutAppId === shortcutAppId)?.steamAppId;
  const mappedAppId = parseSteamAppId(storedAppId);
  const nativeElements = useMemo(() => getNativeYourStuffElements(originalContent), [originalContent]);
  const [mappedState, setMappedState] = useState<MappedYourStuffState | null>(null);
  const [catalogState, setCatalogState] = useState<PublicAchievementCatalogState | null>(null);
  const [sentinelState, setSentinelState] = useState<SentinelGameState | null>(null);
  const [achievementRevision, setAchievementRevision] = useState(0);

  // Stage 1: request native mapped details and ignore results from stale mappings/unmounts.
  useEffect(() => {
    if (!mappedAppId || !nativeElements) {
      setMappedState(null);
      return undefined;
    }

    setMappedState({ appId: mappedAppId, status: 'loading' });
    let isCurrent = true;
    requestMappedAppDetails(mappedAppId)
      .then((details) => {
        if (!isCurrent) return;
        setMappedState({ appId: mappedAppId, status: 'ready', details });
      })
      .catch((error) => {
        if (!isCurrent) return;
        setMappedState({ appId: mappedAppId, status: 'failed' });
        console.warn(`${LOG_PREFIX} mapped details could not be loaded`, error);
      });

    return () => {
      isCurrent = false;
    };
  }, [mappedAppId, nativeElements]);

  // Stage 2: use Steam-native achievements when populated; otherwise load the public fallback.
  useEffect(() => {
    if (mappedState?.status !== 'ready') {
      setCatalogState(null);
      return undefined;
    }

    if (hasNativeAchievements(mappedState.details) && !hasNativeAchievementData(mappedState.appId)) {
      setCatalogState({ appId: mappedState.appId, status: 'not-needed' });
      return undefined;
    }

    setCatalogState({ appId: mappedState.appId, status: 'loading' });
    let isCurrent = true;

    requestPublicAchievementCatalog(mappedState.appId)
      .then((achievements) => {
        if (!isCurrent) return;
        setCatalogState({ appId: mappedState.appId, status: 'ready', achievements });
      })
      .catch((error) => {
        if (!isCurrent) return;
        setCatalogState({ appId: mappedState.appId, status: 'failed' });
        console.warn(`${LOG_PREFIX} public achievement catalog could not be loaded`, error);
      });

    return () => {
      isCurrent = false;
    };
  }, [mappedState]);

  // Stage 3: resolve optional personal state only after the public definitions are ready.
  useEffect(() => {
    const catalogIsReady = catalogState?.status === 'ready';
    if (!catalogIsReady || !showUnlockedAchievements) {
      setSentinelState(catalogState?.appId ? { appId: catalogState.appId, status: 'not-needed' } : null);
      return undefined;
    }

    setSentinelState({ appId: catalogState.appId, status: 'loading' });
    let isCurrent = true;

    requestSentinelGames()
      .then((games) => {
        if (!isCurrent) return;
        const game = games.find((candidate) => candidate.AppID === String(catalogState.appId));
        setSentinelState({ appId: catalogState.appId, status: 'ready', game });
      })
      .catch((error) => {
        if (!isCurrent) return;
        setSentinelState({ appId: catalogState.appId, status: 'failed' });
        console.warn(`${LOG_PREFIX} Sentinel achievement state could not be loaded`, error);
      });

    return () => {
      isCurrent = false;
    };
  }, [catalogState, showUnlockedAchievements]);

  // Stage 4: install the final model only after the enabled Sentinel request has settled.
  useEffect(() => {
    if (catalogState?.status !== 'ready' || mappedState?.status !== 'ready' || !nativeElements) return;

    const sentinelIsSettled =
      !showUnlockedAchievements || (sentinelState?.appId === catalogState.appId && sentinelState.status !== 'loading');
    if (!sentinelIsSettled) return;

    const sentinelGame =
      sentinelState?.appId === catalogState.appId && sentinelState.status === 'ready' ? sentinelState.game : undefined;

    try {
      const achievements = createMappedAchievementData(catalogState.appId, catalogState.achievements, sentinelGame);
      setNativeAchievementRouteData(
        catalogState.appId,
        createMappedOverview(nativeElements.sourceOverview, mappedState.details),
        achievements.route
      );
      setNativeAchievementData(catalogState.appId, achievements.details, achievements.route);
      setAchievementRevision((revision) => revision + 1);
    } catch (error) {
      console.warn(`${LOG_PREFIX} native achievement store could not be updated`, error);
    }
  }, [catalogState, mappedState, nativeElements, sentinelState, showUnlockedAchievements]);

  // Steam lazily loads its full-page store while resolving the native section, so retry after render.
  useEffect(() => {
    if (achievementRevision === 0 || mappedState?.status !== 'ready') return;

    // Resolving/rendering Steam's native section loads its AchievementStore module.
    // Synchronize again after that render so the store is guaranteed to be discoverable.
    syncNativeAchievementPageCache(mappedState.appId);
  }, [achievementRevision, mappedState]);

  if (!nativeElements || !mappedAppId) return originalContent;

  if (mappedState?.appId !== mappedAppId || mappedState?.status === 'loading') {
    return cloneElement(nativeElements.outer, undefined, <LoadingSpinner />);
  }

  if (mappedState?.status !== 'ready') return originalContent;

  try {
    const catalog =
      catalogState?.appId === mappedAppId && catalogState.status === 'ready' ? catalogState.achievements : undefined;
    const NativeAchievementsSection =
      catalog && achievementRevision > 0 ? resolveNativeAchievementsSection() : undefined;
    const mappedChild = cloneElement(nativeElements.child, {
      key: `mapped-your-stuff-${mappedAppId}`,
      details: mappedState.details,
      overview: createMappedOverview(nativeElements.sourceOverview, mappedState.details),
      setSections: createMappedSections()
    });

    return cloneElement(
      nativeElements.outer,
      undefined,
      <>
        {NativeAchievementsSection && (
          <NativeAchievementsSection
            key={`mapped-achievements-${mappedAppId}-${achievementRevision}`}
            details={mappedState.details}
          />
        )}
        {mappedChild}
      </>
    );
  } catch (error) {
    console.warn(`${LOG_PREFIX} native mapped content could not be rendered`, error);
    return originalContent;
  }
};

export default YourStuffTab;
