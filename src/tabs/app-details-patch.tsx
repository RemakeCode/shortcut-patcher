/** Patches Steam's native App Details tabs with mapped shortcut data. */
import type { ComponentType, Context, ReactNode } from 'react';
import { cloneElement, isValidElement, useContext, useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { findModuleByExport, ReactRouter } from '@decky/ui';
import type { AppDetails, SteamAppOverview } from '@decky/ui/dist/globals/steam-client/App';
import { getPreservedMappingSnapshot } from '@/shared/backend-state/state-service';
import { useSettings } from '@/shared/hooks/useSettings';
import { useShortcutMappings } from '@/shared/hooks/useShortcutMappings';
import { getShortcutPlaytimeSnapshot, subscribeShortcutPlaytime } from '@/shared/shortcut-playtime';
import { type MappedAchievementData, requestMappedAchievementData } from '@/shared/utils/mapped-achievements';
import { requestMappedAppDetails } from '@/shared/utils/mapped-app-details';
import {
  createMappedAppOverview,
  createPreservedAppOverview,
  type MappedStoreMetadata,
  requestMappedStoreMetadata
} from '@/shared/utils/mapped-app-overview';
import { getFunctionSource, parseSteamAppId } from '@/shared/utils/utils';
import { registerNativeActivity } from '@/tabs/activity-tab/activity-patch';
import { installCommunityVideoPatch } from '@/tabs/community-tab/video-patch';
import {
  clearNativeAchievementRouteData,
  loadSavedAchievementData,
  setNativeAchievementRouteData,
  setNativeAchievementRouteOverview
} from '@/tabs/your-stuff-tab/achievement-route-patch';
import {
  clearNativeAchievementDataForApp,
  hasPopulatedNativeAchievementData,
  setNativeAchievementData
} from '@/tabs/your-stuff-tab/achievement-store-patch';

const LOG_PREFIX = '[Game Shortcut Patcher][App Details Patch]';
const SENTINEL_REFRESH_INTERVAL_MS = 10_000;
const retainedAchievementAppIdsByShortcut = new Map<number, number>();
const MAPPED_SECTIONS = new Set([
  'info',
  'spotlightdlc',
  'spotlightreview',
  'postgamesummary',
  'friends',
  'achievements',
  'notes',
  'cards',
  'dlc',
  'screenshots',
  'review',
  'activity',
  'activityrollup',
  'community',
  'additionalcontent',
  'mastersubincluded',
  'timedtrialbanner',
  'playtestinvites',
  'controller'
]);

function releaseRetainedAchievementApp(shortcutAppId: number, mappedAppId: number): void {
  retainedAchievementAppIdsByShortcut.delete(shortcutAppId);
  if ([...retainedAchievementAppIdsByShortcut.values()].includes(mappedAppId)) return;
  clearNativeAchievementRouteData(mappedAppId);
  clearNativeAchievementDataForApp(mappedAppId);
}

interface RouterContextValue {
  location?: {
    pathname?: string;
  };
}

interface SteamTab extends Record<string, unknown> {
  id?: unknown;
  content?: ReactNode;
}

interface SteamTabsProps extends Record<string, unknown> {
  tabs?: SteamTab[];
}

interface PatchComponentMetadata {
  __gameShortcutPatcherAppDetailsOriginalType?: ComponentType<SteamTabsProps>;
  // Retained so a plugin reload can unwrap an instance installed by the former patch name.
  __gameShortcutPatcherMappedTabsOriginalType?: ComponentType<SteamTabsProps>;
}

interface SteamTabsCandidate {
  type?: ComponentType<SteamTabsProps> & PatchComponentMetadata;
  [key: string]: unknown;
}

interface WrappedCandidate {
  candidate: SteamTabsCandidate;
  originalType: ComponentType<SteamTabsProps>;
}

interface MappedState {
  appId: number;
  status: 'loading' | 'ready' | 'failed';
  details?: AppDetails;
  communityIconHash?: string;
  storeCategoryIds?: number[];
}

interface AchievementState {
  appId: number;
  status: 'loading' | 'ready' | 'unavailable';
  includeSentinel: boolean;
  data?: MappedAchievementData;
}

interface MappedAppDetailsTabsProps {
  OriginalType: ComponentType<SteamTabsProps>;
  shortcutAppId: string;
  tabsProps: SteamTabsProps;
}

function findRouterContext(): Context<RouterContextValue> | null {
  const reactRouter = ReactRouter as Record<string, unknown>;
  for (const value of Object.values(reactRouter)) {
    if (
      value &&
      typeof value === 'object' &&
      (value as { displayName?: unknown }).displayName === 'Router' &&
      'Provider' in value
    ) {
      return value as unknown as Context<RouterContextValue>;
    }
  }
  return null;
}

function looksLikeSteamTabsExport(value: unknown): boolean {
  const source = getFunctionSource(value);
  return source.includes('.TabRowTabs') && source.includes('activeTab:');
}

function looksLikeSteamTabsCandidate(value: unknown): value is SteamTabsCandidate {
  if (!value || typeof value !== 'object') return false;
  const type = (value as SteamTabsCandidate).type;
  return (
    typeof type === 'function' && (getFunctionSource(type).includes('(function()') || looksLikeSteamTabsExport(type))
  );
}

function getAppIdFromPathname(pathname: string): string | null {
  return pathname.match(/\/library\/app\/(\d+)/)?.[1] ?? null;
}

function isShortcutApp(appId: string | null): boolean {
  if (!appId) return false;
  const numericAppId = Number(appId);
  if (!Number.isSafeInteger(numericAppId)) return false;
  const overview = window.appStore.GetAppOverviewByAppID(numericAppId) as { BIsShortcut?: () => boolean } | null;
  return overview?.BIsShortcut?.() ?? false;
}

function isGameApp(appId: string | null): boolean {
  if (!appId) return false;
  const numericAppId = Number(appId);
  if (!Number.isSafeInteger(numericAppId)) return false;
  const overview = window.appStore.GetAppOverviewByAppID(numericAppId);
  return typeof overview?.app_type === 'number' && (overview.app_type & 1) === 1;
}

function mapNativeTree(
  node: ReactNode,
  shortcutAppId: number | undefined,
  mappedDetails: AppDetails,
  mappedOverview: SteamAppOverview
): ReactNode {
  if (Array.isArray(node)) {
    return node.map((child) => mapNativeTree(child, shortcutAppId, mappedDetails, mappedOverview));
  }
  if (!isValidElement<Record<string, unknown>>(node)) return node;

  const props = node.props;
  const replacements: Record<string, unknown> = {};
  let changed = false;

  if (Object.prototype.hasOwnProperty.call(props, 'details')) {
    replacements.details = mappedDetails;
    changed = true;
  }
  if (Object.prototype.hasOwnProperty.call(props, 'overview')) {
    replacements.overview = mappedOverview;
    changed = true;
  }
  if (
    shortcutAppId !== undefined &&
    Object.prototype.hasOwnProperty.call(props, 'appid') &&
    Number(props.appid) === shortcutAppId
  ) {
    replacements.appid = mappedDetails.unAppID;
    changed = true;
  }
  if (Object.prototype.hasOwnProperty.call(props, 'setSections')) {
    replacements.setSections = new Set(MAPPED_SECTIONS);
    changed = true;
  }
  if (Object.prototype.hasOwnProperty.call(props, 'children')) {
    const mappedChildren = mapNativeTree(props.children as ReactNode, shortcutAppId, mappedDetails, mappedOverview);
    if (mappedChildren !== props.children) {
      replacements.children = mappedChildren;
      changed = true;
    }
  }

  return changed ? cloneElement(node, replacements) : node;
}

function mapPreservedTree(node: ReactNode, appId: number, details: AppDetails, overview: SteamAppOverview): ReactNode {
  if (Array.isArray(node)) {
    return node.map((child) => mapPreservedTree(child, appId, details, overview));
  }
  if (!isValidElement<Record<string, unknown>>(node)) return node;

  const props = node.props;
  const replacements: Record<string, unknown> = {};
  let changed = false;
  const currentDetails = props.details as Partial<AppDetails> | undefined;
  const currentOverview = props.overview as Partial<SteamAppOverview> | undefined;

  if (Number(currentDetails?.unAppID) === appId) {
    replacements.details = details;
    changed = true;
  }
  if (Number(currentOverview?.appid) === appId) {
    replacements.overview = overview;
    changed = true;
  }
  if (Object.prototype.hasOwnProperty.call(props, 'children')) {
    const mappedChildren = mapPreservedTree(props.children as ReactNode, appId, details, overview);
    if (mappedChildren !== props.children) {
      replacements.children = mappedChildren;
      changed = true;
    }
  }

  return changed ? cloneElement(node, replacements) : node;
}

const MappedAppDetailsTabs = ({ OriginalType, shortcutAppId, tabsProps }: MappedAppDetailsTabsProps) => {
  const { mappings } = useShortcutMappings();
  const { showUnlockedAchievements } = useSettings();
  const storedAppId = mappings.find((mapping) => mapping.shortcutAppId === shortcutAppId)?.steamAppId;
  const mappedAppId = parseSteamAppId(storedAppId);
  const numericShortcutAppId = Number(shortcutAppId);
  const sourceOverview = window.appStore.GetAppOverviewByAppID(numericShortcutAppId);
  const shortcutPlaytime = useSyncExternalStore(subscribeShortcutPlaytime, () =>
    getShortcutPlaytimeSnapshot(numericShortcutAppId)
  );
  const [mappedState, setMappedState] = useState<MappedState | null>(null);
  const [achievementState, setAchievementState] = useState<AchievementState | null>(null);
  const [activeRegistrationKey, setActiveRegistrationKey] = useState<string | null>(null);

  useEffect(() => {
    const retainedAppId = retainedAchievementAppIdsByShortcut.get(numericShortcutAppId);
    if (retainedAppId !== undefined && retainedAppId !== mappedAppId) {
      releaseRetainedAchievementApp(numericShortcutAppId, retainedAppId);
    }
    if (mappedAppId !== null) retainedAchievementAppIdsByShortcut.set(numericShortcutAppId, mappedAppId);
  }, [mappedAppId, numericShortcutAppId]);

  useEffect(() => {
    if (!mappedAppId || !sourceOverview) {
      setMappedState(null);
      return undefined;
    }

    let isCurrent = true;
    setMappedState({ appId: mappedAppId, status: 'loading' });
    Promise.all([
      requestMappedAppDetails(mappedAppId),
      requestMappedStoreMetadata(mappedAppId).catch((error): MappedStoreMetadata => {
        console.warn(`${LOG_PREFIX} mapped Store metadata could not be loaded`, error);
        return { storeCategoryIds: [] };
      })
    ])
      .then(([details, storeMetadata]) => {
        if (!isCurrent) return;
        setMappedState({ appId: mappedAppId, status: 'ready', details, ...storeMetadata });
      })
      .catch((error) => {
        if (!isCurrent) return;
        setMappedState({ appId: mappedAppId, status: 'failed' });
        console.warn(`${LOG_PREFIX} mapped details could not be loaded`, error);
      });

    return () => {
      isCurrent = false;
    };
  }, [mappedAppId, sourceOverview]);

  useEffect(() => {
    if (mappedState?.status !== 'ready' || !mappedState.details) {
      setAchievementState(null);
      return undefined;
    }

    let isCurrent = true;
    setAchievementState((currentState) =>
      currentState?.appId === mappedState.appId && currentState.status === 'ready'
        ? currentState
        : { appId: mappedState.appId, status: 'loading', includeSentinel: showUnlockedAchievements }
    );
    const loadAchievementData = (refreshSentinel: boolean) => {
      void requestMappedAchievementData(mappedState.appId, showUnlockedAchievements, { refreshSentinel })
        .then((data) => {
          if (!isCurrent) return;
          setAchievementState((currentState) => {
            if (
              currentState?.appId === mappedState.appId &&
              currentState.status === 'ready' &&
              currentState.includeSentinel === showUnlockedAchievements &&
              currentState.data?.snapshotKey === data.snapshotKey
            ) {
              return currentState;
            }

            return {
              appId: mappedState.appId,
              status: 'ready',
              includeSentinel: showUnlockedAchievements,
              data
            };
          });
        })
        .catch((error) => {
          if (!isCurrent) return;
          setAchievementState((currentState) =>
            currentState?.appId === mappedState.appId && currentState.status === 'ready'
              ? currentState
              : {
                  appId: mappedState.appId,
                  status: 'unavailable',
                  includeSentinel: showUnlockedAchievements
                }
          );
          console.warn(`${LOG_PREFIX} mapped achievements could not be loaded`, error);
        });
    };

    loadAchievementData(showUnlockedAchievements);
    const refreshInterval = showUnlockedAchievements
      ? window.setInterval(() => loadAchievementData(true), SENTINEL_REFRESH_INTERVAL_MS)
      : undefined;

    return () => {
      isCurrent = false;
      if (refreshInterval !== undefined) window.clearInterval(refreshInterval);
    };
  }, [mappedState, showUnlockedAchievements]);

  const achievementData =
    achievementState?.appId === mappedState?.appId && achievementState?.status === 'ready'
      ? achievementState.data
      : undefined;
  const expectedRegistrationKey =
    mappedState?.status === 'ready' && mappedState.details && sourceOverview
      ? `${numericShortcutAppId}:${mappedState.appId}:${shortcutPlaytime ? `${shortcutPlaytime.minutesForever}:${shortcutPlaytime.minutesLastTwoWeeks}` : 'native-playtime'}:${achievementData ? `${achievementState?.includeSentinel}:${achievementData.sentinelMatched}:${achievementData.snapshotKey}` : 'no-achievement-data'}`
      : null;
  const registrationIncludesSentinel =
    achievementState?.status === 'ready' && achievementState.includeSentinel && achievementData?.sentinelMatched;
  const hasUsableActiveRegistration = activeRegistrationKey !== null && !activeRegistrationKey.startsWith('failed:');

  useEffect(() => {
    if (!expectedRegistrationKey || mappedState?.status !== 'ready' || !mappedState.details || !sourceOverview) {
      setActiveRegistrationKey(null);
      return undefined;
    }

    try {
      if (hasPopulatedNativeAchievementData(mappedState.appId)) {
        clearNativeAchievementRouteData(mappedState.appId);
        clearNativeAchievementDataForApp(mappedState.appId);
        if (shortcutPlaytime) {
          const achievementRouteOverview = createMappedAppOverview(sourceOverview, mappedState.details, {
            communityIconHash: mappedState.communityIconHash,
            shortcutPlaytime
          });
          setNativeAchievementRouteOverview(mappedState.appId, achievementRouteOverview);
        }
      } else if (achievementData) {
        const achievementRouteOverview = createMappedAppOverview(sourceOverview, mappedState.details, {
          communityIconHash: mappedState.communityIconHash,
          shortcutPlaytime
        });
        setNativeAchievementRouteOverview(mappedState.appId, achievementRouteOverview);
        setNativeAchievementRouteData(mappedState.appId, achievementRouteOverview, achievementData.route, {
          sourceShortcutAppId: shortcutAppId
        });
        setNativeAchievementData(mappedState.appId, achievementData.details, achievementData.route);
      }
    } catch (error) {
      console.warn(`${LOG_PREFIX} native achievement data could not be installed`, error);
      setActiveRegistrationKey(`failed:${expectedRegistrationKey}`);
      return undefined;
    }

    let unregister: () => void;
    try {
      unregister = registerNativeActivity({
        shortcutAppId: numericShortcutAppId,
        mappedAppId: mappedState.appId,
        achievements: registrationIncludesSentinel
          ? (achievementData?.route.filter((achievement) => achievement.bAchieved) ?? [])
          : []
      });
    } catch (error) {
      console.warn(`${LOG_PREFIX} native Activity registration failed`, error);
      setActiveRegistrationKey(`failed:${expectedRegistrationKey}`);
      return undefined;
    }

    setActiveRegistrationKey(expectedRegistrationKey);
    return unregister;
  }, [
    achievementData,
    achievementState?.includeSentinel,
    expectedRegistrationKey,
    mappedState,
    numericShortcutAppId,
    registrationIncludesSentinel,
    shortcutPlaytime,
    sourceOverview
  ]);

  useEffect(() => {
    if (!hasUsableActiveRegistration) return undefined;
    return installCommunityVideoPatch(numericShortcutAppId);
  }, [hasUsableActiveRegistration]);

  const mappedTabs = useMemo(() => {
    if (
      !mappedAppId ||
      !sourceOverview ||
      mappedState?.appId !== mappedAppId ||
      mappedState.status !== 'ready' ||
      !mappedState.details ||
      !Array.isArray(tabsProps.tabs)
    ) {
      return null;
    }

    const officialMappedOverview = createMappedAppOverview(sourceOverview, mappedState.details, {
      communityIconHash: mappedState.communityIconHash,
      preserveShortcutArtwork: false,
      shortcutPlaytime
    });
    const shortcutArtworkOverview = createMappedAppOverview(sourceOverview, mappedState.details, { shortcutPlaytime });
    const gameInfoOverview = createMappedAppOverview(sourceOverview, mappedState.details, {
      shortcutPlaytime,
      storeCategoryIds: mappedState.storeCategoryIds
    });
    return tabsProps.tabs.map((tab) => {
      const mappedOverview =
        tab.id === 'GameInfo'
          ? gameInfoOverview
          : tab.id === 'YourStuff'
            ? shortcutArtworkOverview
            : officialMappedOverview;
      const originalRenderTabAddon = tab.renderTabAddon;
      const mappedContent = mapNativeTree(
        tab.content,
        numericShortcutAppId,
        mappedState.details as AppDetails,
        mappedOverview
      );
      return {
        ...tab,
        content:
          tab.id === 'WhatsNew' && isValidElement(mappedContent)
            ? cloneElement(mappedContent, { key: `game-shortcut-patcher.activity.${activeRegistrationKey}` })
            : mappedContent,
        ...(tab.id === 'GameInfo' && typeof originalRenderTabAddon === 'function'
          ? {
              renderTabAddon: (...args: unknown[]) =>
                mapNativeTree(
                  originalRenderTabAddon.apply(tab, args) as ReactNode,
                  numericShortcutAppId,
                  mappedState.details as AppDetails,
                  gameInfoOverview
                )
            }
          : {})
      };
    });
  }, [
    activeRegistrationKey,
    mappedAppId,
    mappedState,
    numericShortcutAppId,
    shortcutPlaytime,
    sourceOverview,
    tabsProps.tabs
  ]);

  if (!mappedAppId || !sourceOverview || mappedState?.status === 'failed') {
    return <OriginalType {...tabsProps} />;
  }
  if (!mappedTabs) return <OriginalType {...tabsProps} />;
  return <OriginalType {...tabsProps} tabs={mappedTabs} />;
};

interface GameVideoFallbackHostProps {
  appId: string;
}

const GameVideoFallbackHost = ({ appId }: GameVideoFallbackHostProps): null => {
  useEffect(() => installCommunityVideoPatch(Number(appId)), [appId]);
  return null;
};

/** Installs the shortcut-scoped App Details patch and returns its cleanup. */
export function installAppDetailsPatch(): () => void {
  const RouterContext = findRouterContext();
  const tabsModule = findModuleByExport(looksLikeSteamTabsExport);
  if (!tabsModule || typeof tabsModule !== 'object') {
    console.warn(`${LOG_PREFIX} Steam Tabs module not found`);
    return () => undefined;
  }

  const wrappedCandidates: WrappedCandidate[] = [];
  for (const candidate of Object.values(tabsModule as Record<string, unknown>).filter(looksLikeSteamTabsCandidate)) {
    const currentType = candidate.type;
    if (typeof currentType !== 'function') continue;
    const originalType =
      currentType.__gameShortcutPatcherAppDetailsOriginalType ??
      currentType.__gameShortcutPatcherMappedTabsOriginalType ??
      currentType;

    const PatchedTabs: ComponentType<SteamTabsProps> & PatchComponentMetadata = (props) => {
      const OriginalType = originalType;
      const routerValue = RouterContext ? useContext(RouterContext) : undefined;
      const pathname = routerValue?.location?.pathname ?? window.location?.pathname ?? '';
      const shortcutAppId = getAppIdFromPathname(pathname);
      const numericAppId = parseSteamAppId(shortcutAppId);
      const { mappings } = useShortcutMappings();
      const { showShortcutPlaytime, showUnlockedAchievements, useBigPictureYouTubeFallback } = useSettings();
      const preservedMapping = mappings.find((mapping) => mapping.saveToSteam && mapping.steamAppId === shortcutAppId);
      const preservedDetails = numericAppId === null ? null : window.appDetailsStore.GetAppDetails(numericAppId);
      const preservedOverview = numericAppId === null ? null : window.appStore.GetAppOverviewByAppID(numericAppId);
      const canPatchPreservedApp = Boolean(
        preservedMapping && preservedDetails && preservedOverview && !preservedDetails.bIsSubscribedTo
      );
      const [, setPreservedDataVersion] = useState(0);

      useEffect(() => {
        if (!canPatchPreservedApp || numericAppId === null) return undefined;

        let isCurrent = true;
        void loadSavedAchievementData(numericAppId).then(() => {
          if (isCurrent) setPreservedDataVersion((version) => version + 1);
        });

        return () => {
          isCurrent = false;
          const currentDetails = window.appDetailsStore.GetAppDetails(numericAppId);
          if (!getPreservedMappingSnapshot(String(numericAppId)) || currentDetails?.bIsSubscribedTo) {
            clearNativeAchievementRouteData(numericAppId);
          }
        };
      }, [
        canPatchPreservedApp,
        numericAppId,
        preservedMapping?.playtime,
        preservedMapping?.shortcutAppId,
        showShortcutPlaytime,
        showUnlockedAchievements
      ]);

      if (!shortcutAppId || !Array.isArray(props.tabs)) {
        return <OriginalType {...props} />;
      }
      if (isShortcutApp(shortcutAppId)) {
        return <MappedAppDetailsTabs OriginalType={originalType} shortcutAppId={shortcutAppId} tabsProps={props} />;
      }
      if (canPatchPreservedApp && numericAppId !== null && preservedMapping && preservedDetails && preservedOverview) {
        const overview = showShortcutPlaytime
          ? createPreservedAppOverview(preservedOverview, preservedMapping.playtime)
          : preservedOverview;
        const tabs = props.tabs.map((tab) => ({
          ...tab,
          content: mapPreservedTree(tab.content, numericAppId, preservedDetails, overview)
        }));
        return <OriginalType {...props} tabs={tabs} />;
      }
      if (useBigPictureYouTubeFallback && isGameApp(shortcutAppId)) {
        return (
          <>
            <GameVideoFallbackHost appId={shortcutAppId} />
            <OriginalType {...props} />
          </>
        );
      }
      return <OriginalType {...props} />;
    };

    PatchedTabs.displayName = 'GameShortcutPatcherAppDetailsPatch';
    PatchedTabs.__gameShortcutPatcherAppDetailsOriginalType = originalType;
    // Keep the legacy marker until older loaded plugin instances no longer need to recognize this wrapper.
    PatchedTabs.__gameShortcutPatcherMappedTabsOriginalType = originalType;
    candidate.type = PatchedTabs;
    wrappedCandidates.push({ candidate, originalType });
  }

  return () => {
    for (const { candidate, originalType } of wrappedCandidates) {
      if (candidate.type?.__gameShortcutPatcherAppDetailsOriginalType === originalType) {
        candidate.type = originalType;
      }
    }
    retainedAchievementAppIdsByShortcut.clear();
  };
}
