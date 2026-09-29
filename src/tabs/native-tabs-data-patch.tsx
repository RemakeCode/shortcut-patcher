import {
  Fragment,
  createElement,
  cloneElement,
  isValidElement,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore
} from 'react';
import type { ComponentType, ReactElement, ReactNode } from 'react';
import { routerHook, type RoutePatch } from '@decky/api';
import { findModuleExport } from '@decky/ui';
import type { AppDetails, SteamAppOverview } from '@decky/ui/dist/globals/steam-client/App';
import {
  getMappingsSnapshot,
  getPreservedMappingSnapshot,
  getSettingsSnapshot
} from '@/shared/backend-state/state-service';
import LoadingSpinner from '@/shared/components/loading-spinner';
import { useSettings } from '@/shared/hooks/useSettings';
import { useShortcutMappings } from '@/shared/hooks/useShortcutMappings';
import {
  getShortcutPlaytimeRevision,
  getShortcutPlaytimeSnapshot,
  subscribeShortcutPlaytime
} from '@/shared/shortcut-playtime';
import { ensureShortcutCustomArtworkPatch, installShortcutCustomArtworkPatch } from '@/shared/shortcut-custom-artwork';
import { getSharedMappedAchievementDataRequest, type MappedAchievementData } from '@/shared/utils/mapped-achievements';
import { getSyncMappedAppDetails, requestSharedMappedAppDetails } from '@/shared/utils/mapped-app-details';
import { packCompatCategories, requestSharedMappedCompat } from '@/shared/utils/mapped-compat';
import {
  createMappedAppOverview,
  createPreservedAppOverview,
  type MappedStoreMetadata,
  requestSharedMappedStoreMetadata
} from '@/shared/utils/mapped-app-overview';
import { getFunctionSource, parseSteamAppId } from '@/shared/utils/utils';
import { registerNativeActivity } from '@/tabs/activity-tab/activity-patch';
import { installCommunityVideoPatch } from '@/tabs/community-tab/video-patch';
import {
  clearNativeAchievementRouteData,
  setNativeAchievementRouteData,
  setNativeAchievementRouteOverview
} from '@/tabs/your-stuff-tab/achievement-route-patch';
import {
  clearNativeAchievementDataForApp,
  hasPopulatedNativeAchievementData,
  setNativeAchievementData
} from '@/tabs/your-stuff-tab/achievement-store-patch';

const LIBRARY_APP_ROUTE = '/library/app/:appid';
const LOG_PREFIX = '[Game Shortcut Patcher][Native Tabs Data]';
const SECTION_PATCH_MARKER = Symbol.for('game-shortcut-patcher.native-tabs-data-sections');
const TAB_ROUTE_PATCH_MARKER = Symbol.for('game-shortcut-patcher.native-tabs-tab-route');

interface AppDetailsBodyProps extends Record<string, unknown> {
  overview?: SteamAppOverview;
  details?: AppDetails;
}

interface NativeAppDetailsBodyProps {
  OriginalType: ComponentType<AppDetailsBodyProps>;
  originalProps: AppDetailsBodyProps;
  shortcutAppId: number;
  steamAppId: number;
  preservedEntry?: boolean;
}

interface AppDetailsProviderProps extends Record<string, unknown> {
  value?: unknown;
  children?: ReactNode;
}

interface AppDetailsRouteProps extends Record<string, unknown> {
  renderFunc?: AppDetailsRenderFunction;
}

interface AppDetailsBodyComponent {
  prototype: {
    GetSections?: GetSectionsMethod;
  };
}

type RouterHistoryPush = (path: unknown, state?: unknown, ...remainingArgs: unknown[]) => unknown;
type RouterHistoryReplace = (path: unknown, state?: unknown, ...remainingArgs: unknown[]) => unknown;

interface RouterHistory {
  location?: {
    pathname?: string;
  };
  push: RouterHistoryPush;
  replace: RouterHistoryReplace;
}

interface FocusedWindowInstance {
  m_history?: RouterHistory;
}

interface SteamUIStoreLike {
  GetFocusedWindowInstance?(): FocusedWindowInstance | undefined;
}

type AppDetailsRenderFunction = (overview: SteamAppOverview, details: AppDetails) => ReactNode;
type ReactComponent = (props: AppDetailsBodyProps) => ReactNode;
type GetSectionsMethod = (overview: SteamAppOverview, details: AppDetails) => unknown;

/** Last-known Store metadata per mapped app, so the synchronous section resolver can enrich overviews. */
const latestStoreMetadata = new Map<number, MappedStoreMetadata>();

/** Last-known packed compat categories per mapped app for the synchronous section resolver. */
const latestCompatPacked = new Map<number, number>();

let sectionPatchCleanup: (() => void) | undefined;
let didWarnSectionComponentMissing = false;

function getElementSource(type: unknown): string {
  if (typeof type === 'function') return getFunctionSource(type);
  if (!type || typeof type !== 'object') return '';

  const render = (type as { render?: unknown }).render;
  return getFunctionSource(render);
}

function getMatchingMapping(appId: unknown) {
  const shortcutAppId = typeof appId === 'number' ? appId : Number(appId);
  if (!Number.isSafeInteger(shortcutAppId)) return undefined;

  return getMappingsSnapshot().find((mapping) => Number(mapping.shortcutAppId) === shortcutAppId);
}

function getPatchMarker<Method>(method: Method, marker: symbol): { original: Method } | undefined {
  if (typeof method !== 'function') return undefined;
  return (method as Method & { [key: symbol]: { original: Method } | undefined })[marker];
}

function isAppDetailsBodyComponent(value: unknown): value is AppDetailsBodyComponent {
  if (typeof value !== 'function') return false;

  const getSections = (value as AppDetailsBodyComponent).prototype?.GetSections;
  const source = getFunctionSource(getSections);
  return source.includes('BIsModOrShortcut') && source.includes('activityrollup');
}

function isShortcutOverview(overview: SteamAppOverview | undefined): boolean {
  return (overview as (SteamAppOverview & { BIsShortcut?: () => boolean }) | undefined)?.BIsShortcut?.() ?? false;
}

function isGameOverview(overview: SteamAppOverview | undefined): boolean {
  return typeof overview?.app_type === 'number' && (overview.app_type & 1) === 1;
}

/**
 * Builds the derived mapped overview synchronously from local sources only: the shortcut overview
 * from Steam's app store, mapped details already held by Steam's details store, and last-known
 * Store metadata. Verified against the live client: none of these require a managed ACF.
 */
function buildMappedSectionData(
  shortcutAppId: number,
  steamAppId: number
): { overview: SteamAppOverview; details: AppDetails } | undefined {
  const sourceOverview = window.appStore.GetAppOverviewByAppID(shortcutAppId) ?? undefined;
  if (!sourceOverview || !isShortcutOverview(sourceOverview)) return undefined;

  const details = getSyncMappedAppDetails(steamAppId);
  if (!details) return undefined;

  const metadata = latestStoreMetadata.get(steamAppId);
  return {
    overview: createMappedAppOverview(sourceOverview, details, {
      communityIconHash: metadata?.communityIconHash,
      compatPacked: latestCompatPacked.get(steamAppId),
      shortcutPlaytime: getShortcutPlaytimeSnapshot(shortcutAppId) ?? undefined,
      storeCategoryIds: metadata?.storeCategoryIds
    }),
    details
  };
}

function ensureNativeSectionPatch(): void {
  if (sectionPatchCleanup) return;

  const component = findModuleExport(isAppDetailsBodyComponent);
  const currentMethod = component?.prototype.GetSections;
  if (!component || typeof currentMethod !== 'function') {
    if (!didWarnSectionComponentMissing) {
      didWarnSectionComponentMissing = true;
      console.warn(`${LOG_PREFIX} App Details section resolver not found yet, will retry on next render`);
    }
    return;
  }
  didWarnSectionComponentMissing = false;

  const originalMethod = getPatchMarker(currentMethod, SECTION_PATCH_MARKER)?.original ?? currentMethod;
  const patchedMethod: GetSectionsMethod = function (this: unknown, overview, details) {
    const mapping = getMatchingMapping(overview.appid);
    const steamAppId = mapping ? parseSteamAppId(mapping.steamAppId) : null;
    const mappedData =
      mapping && steamAppId !== null ? buildMappedSectionData(Number(mapping.shortcutAppId), steamAppId) : undefined;

    if (!mappedData) {
      const appId = Number(overview.appid);
      const preservedMapping = getPreservedMappingSnapshot(String(appId));
      if (preservedMapping && details.unAppID === appId && getSettingsSnapshot().showShortcutPlaytime) {
        return originalMethod.call(this, createPreservedAppOverview(overview, preservedMapping.playtime), details);
      }
    }

    return mappedData
      ? originalMethod.call(this, mappedData.overview, mappedData.details)
      : originalMethod.call(this, overview, details);
  };

  Object.defineProperty(patchedMethod, SECTION_PATCH_MARKER, {
    value: { original: originalMethod }
  });
  component.prototype.GetSections = patchedMethod;

  sectionPatchCleanup = () => {
    if (component.prototype.GetSections === patchedMethod) component.prototype.GetSections = originalMethod;
  };
}

function installNativeSectionPatch(): () => void {
  ensureNativeSectionPatch();
  return () => {
    sectionPatchCleanup?.();
    sectionPatchCleanup = undefined;
  };
}

let tabRoutePatchCleanups: Array<() => void> = [];
let didWarnTabHistoryMissing = false;

function getLibraryAppId(path: unknown): number | undefined {
  if (typeof path !== 'string') return undefined;

  const match = path.match(/^\/(?:routes\/)?library\/app\/(\d+)(?:\/|$)/);
  if (!match) return undefined;

  const appId = Number(match[1]);
  return Number.isSafeInteger(appId) ? appId : undefined;
}

function getFocusedWindowHistory(): RouterHistory | undefined {
  const steamUIStore = (window as unknown as { SteamUIStore?: SteamUIStoreLike }).SteamUIStore;
  try {
    return steamUIStore?.GetFocusedWindowInstance?.()?.m_history;
  } catch {
    return undefined;
  }
}

/**
 * Steam derives tab destinations from the body overview's app ID, which the bridge sets to the
 * mapped Steam app ID. Clicking a tab would therefore navigate off the shortcut page onto the
 * mapped app's route (rebuilding the banner for a non-owned app and unmounting the bridge).
 * This narrowly rewrites only mapped `/tab/` destinations back to the shortcut route while the
 * shortcut page is current. Achievement, partner-event, Store, and other mapped destinations are
 * never rewritten.
 */
function rewriteMappedTabRoute(history: RouterHistory, path: unknown): unknown {
  if (typeof path !== 'string') return path;

  const match = path.match(/^(\/(?:routes\/)?library\/app\/)(\d+)(\/tab(?:\/|$).*)$/);
  if (!match) return path;

  const targetAppId = Number(match[2]);
  if (!Number.isSafeInteger(targetAppId)) return path;

  const currentAppId = getLibraryAppId(history.location?.pathname);
  const mapping = getMappingsSnapshot().find(
    (candidate) => Number(candidate.shortcutAppId) === currentAppId && Number(candidate.steamAppId) === targetAppId
  );
  if (!mapping) return path;

  return `${match[1]}${mapping.shortcutAppId}${match[3]}`;
}

function ensureMappedTabRoutePatch(): void {
  if (tabRoutePatchCleanups.length > 0) return;

  const history = getFocusedWindowHistory();
  if (!history || typeof history.push !== 'function' || typeof history.replace !== 'function') {
    if (!didWarnTabHistoryMissing) {
      didWarnTabHistoryMissing = true;
      console.warn(`${LOG_PREFIX} Steam navigation history is not ready yet, will retry on next render`);
    }
    return;
  }
  didWarnTabHistoryMissing = false;

  const currentPush = history.push;
  const currentReplace = history.replace;
  const originalPush = getPatchMarker(currentPush, TAB_ROUTE_PATCH_MARKER)?.original ?? currentPush;
  const originalReplace = getPatchMarker(currentReplace, TAB_ROUTE_PATCH_MARKER)?.original ?? currentReplace;
  const patchedPush: RouterHistoryPush = function (this: unknown, path, state, ...remainingArgs) {
    return originalPush.call(this, rewriteMappedTabRoute(history, path), state, ...remainingArgs);
  };
  const patchedReplace: RouterHistoryReplace = function (this: unknown, path, state, ...remainingArgs) {
    return originalReplace.call(this, rewriteMappedTabRoute(history, path), state, ...remainingArgs);
  };

  Object.defineProperty(patchedPush, TAB_ROUTE_PATCH_MARKER, { value: { original: originalPush } });
  Object.defineProperty(patchedReplace, TAB_ROUTE_PATCH_MARKER, { value: { original: originalReplace } });
  history.push = patchedPush;
  history.replace = patchedReplace;

  tabRoutePatchCleanups = [
    () => {
      if (history.push === patchedPush) history.push = originalPush;
    },
    () => {
      if (history.replace === patchedReplace) history.replace = originalReplace;
    }
  ];
}

function installMappedTabRoutePatch(): () => void {
  ensureMappedTabRoutePatch();
  return () => {
    tabRoutePatchCleanups.reverse().forEach((cleanup) => cleanup());
    tabRoutePatchCleanups = [];
  };
}

function isAppDetailsBodyElement(value: unknown): value is ReactElement<AppDetailsBodyProps> {
  if (!isValidElement<AppDetailsBodyProps>(value)) return false;

  const props = value.props;
  if (!props.overview || !props.details || !Object.prototype.hasOwnProperty.call(props, 'setSections')) return false;

  const source = getElementSource(value.type);
  if (source.includes('WhatsNew') && source.includes('YourStuff') && source.includes('setSections')) return true;

  // Newer Steam clients build the tab definitions in a helper, outside this component's source.
  // Identify the App Details tab controller by its data and header/navigation contract instead.
  return (
    Object.prototype.hasOwnProperty.call(props, 'fnOnCancelFromTabHeader') &&
    source.includes('details.unAppID') &&
    source.includes('onCancelFromTabHeader') &&
    source.includes('activeTab:') &&
    source.includes('tabs:')
  );
}

function replaceAppDetailsBody(
  node: ReactNode,
  shortcutAppId: number,
  steamAppId: number,
  preservedEntry = false
): { node: ReactNode; changed: boolean } {
  if (Array.isArray(node)) {
    let changed = false;
    const children = node.map((child) => {
      const result = replaceAppDetailsBody(child, shortcutAppId, steamAppId, preservedEntry);
      changed ||= result.changed;
      return result.node;
    });
    return { node: changed ? children : node, changed };
  }

  if (!isValidElement<Record<string, unknown>>(node)) return { node, changed: false };
  if (isAppDetailsBodyElement(node)) {
    return {
      node: createElement(preservedEntry ? PreservedAppDetailsBodyBridge : NativeAppDetailsBodyBridge, {
        key: node.key,
        OriginalType: node.type as ReactComponent,
        originalProps: node.props as AppDetailsBodyProps,
        shortcutAppId,
        steamAppId,
        preservedEntry
      }),
      changed: true
    };
  }

  const children = node.props.children as ReactNode;
  const result = replaceAppDetailsBody(children, shortcutAppId, steamAppId, preservedEntry);
  // cloneElement (not createElement) so the original key — and ref — survive. Dropping keys here
  // makes React reconcile the cloned ancestors by position, turning Steam's per-tab re-renders
  // into unmount/remount cascades that reset the banner and action row to native presentation.
  return result.changed
    ? { node: cloneElement(node, { children: result.node }), changed: true }
    : { node, changed: false };
}

function NativeCommunityVideoFallbackHost({ appId }: { appId: number }): null {
  useEffect(() => installCommunityVideoPatch(appId), [appId]);

  return null;
}

function NativeAppDetailsBodyBridge({
  OriginalType,
  originalProps,
  shortcutAppId,
  steamAppId
}: NativeAppDetailsBodyProps) {
  const { showUnlockedAchievements } = useSettings();
  const sourceOverview = window.appStore.GetAppOverviewByAppID(shortcutAppId) ?? undefined;
  const ownsOriginalBody = originalProps.overview?.appid === shortcutAppId && isShortcutOverview(sourceOverview);
  const shortcutPlaytime = useSyncExternalStore(subscribeShortcutPlaytime, () =>
    getShortcutPlaytimeSnapshot(shortcutAppId)
  );
  const [details, setDetails] = useState<AppDetails | undefined>(() => getSyncMappedAppDetails(steamAppId));
  const [detailsFailed, setDetailsFailed] = useState(false);
  const [storeMetadata, setStoreMetadata] = useState<MappedStoreMetadata | undefined>();
  const [compatPacked, setCompatPacked] = useState<number | undefined>();
  const [achievementData, setAchievementData] = useState<MappedAchievementData | undefined>();

  useEffect(() => {
    let active = true;
    setDetailsFailed(false);
    const existingDetails = getSyncMappedAppDetails(steamAppId);
    if (existingDetails) {
      setDetails(existingDetails);
    } else {
      setDetails(undefined);
      void getSharedMappedAchievementDataRequest(steamAppId, showUnlockedAchievements).catch((): void => undefined);

      void requestSharedMappedAppDetails(steamAppId).then(
        (loadedDetails) => {
          if (active) setDetails(loadedDetails);
        },
        (error: unknown) => {
          console.warn(`${LOG_PREFIX} could not load mapped details for ${steamAppId}`, error);
          if (active) setDetailsFailed(true);
        }
      );
    }

    return () => {
      active = false;
    };
  }, [showUnlockedAchievements, steamAppId]);

  useEffect(() => {
    let active = true;
    setStoreMetadata(undefined);
    void requestSharedMappedStoreMetadata(steamAppId).then(
      (metadata) => {
        if (!active) return;
        latestStoreMetadata.set(steamAppId, metadata);
        setStoreMetadata(metadata);
      },
      (error: unknown) => {
        console.warn(`${LOG_PREFIX} mapped Store metadata could not be loaded`, error);
        if (active) setStoreMetadata({ storeCategoryIds: [] });
      }
    );

    return () => {
      active = false;
    };
  }, [steamAppId]);

  useEffect(() => {
    let active = true;
    setCompatPacked(undefined);
    void requestSharedMappedCompat(steamAppId).then(
      (categories) => {
        if (!active) return;
        const packed = packCompatCategories(categories);
        latestCompatPacked.set(steamAppId, packed);
        setCompatPacked(packed);
      },
      (error: unknown) => {
        console.warn(`${LOG_PREFIX} mapped compat data could not be loaded`, error);
      }
    );

    return () => {
      active = false;
    };
  }, [steamAppId]);

  const mappedOverview = useMemo(
    () =>
      sourceOverview && details
        ? createMappedAppOverview(sourceOverview, details, {
            communityIconHash: storeMetadata?.communityIconHash,
            compatPacked,
            shortcutPlaytime,
            storeCategoryIds: storeMetadata?.storeCategoryIds
          })
        : undefined,
    [compatPacked, details, shortcutPlaytime, sourceOverview, storeMetadata]
  );

  // Owns the installed achievement integration across effect runs and session-end refreshes.
  // Keyed by snapshot so identical data is a no-op instead of a destructive unregister/re-register.
  const activeIntegrationRef = useRef<{ appId: number; key: string; unregister: () => void } | null>(null);

  const applyAchievementIntegration = useCallback(
    (data: MappedAchievementData): boolean => {
      const key = `${steamAppId}:${showUnlockedAchievements}:${data.sentinelMatched}:${data.snapshotKey}`;
      if (activeIntegrationRef.current?.key === key) return true;

      let unregister: () => void;
      try {
        if (hasPopulatedNativeAchievementData(steamAppId)) {
          clearNativeAchievementRouteData(steamAppId, String(shortcutAppId));
          clearNativeAchievementDataForApp(steamAppId, String(shortcutAppId));
          setNativeAchievementRouteOverview(steamAppId, mappedOverview, String(shortcutAppId));
        } else {
          setNativeAchievementRouteOverview(steamAppId, mappedOverview, String(shortcutAppId));
          setNativeAchievementRouteData(steamAppId, mappedOverview, data.route, {
            sourceShortcutAppId: String(shortcutAppId)
          });
          setNativeAchievementData(steamAppId, data.details, data.route, String(shortcutAppId));
        }
      } catch (error: unknown) {
        console.warn(`${LOG_PREFIX} native achievement data could not be installed`, error);
        return false;
      }

      try {
        unregister = registerNativeActivity({
          shortcutAppId,
          mappedAppId: steamAppId,
          achievements:
            showUnlockedAchievements && data.sentinelMatched
              ? data.route.filter((achievement) => achievement.bAchieved)
              : []
        });
      } catch (error: unknown) {
        console.warn(`${LOG_PREFIX} native Activity registration failed`, error);
        return false;
      }

      activeIntegrationRef.current?.unregister();
      activeIntegrationRef.current = { appId: steamAppId, key, unregister };
      setAchievementData(data);
      return true;
    },
    [mappedOverview, shortcutAppId, showUnlockedAchievements, steamAppId]
  );

  const releaseAchievementIntegration = useCallback(() => {
    activeIntegrationRef.current?.unregister();
    activeIntegrationRef.current = null;
  }, []);

  useEffect(() => {
    let active = true;
    if (activeIntegrationRef.current?.appId !== steamAppId) setAchievementData(undefined);

    if (!details || !mappedOverview) {
      return () => {
        active = false;
      };
    }

    void getSharedMappedAchievementDataRequest(steamAppId, showUnlockedAchievements, {
      // Revalidate Sentinel on page entry so unlocks earned since the last visit (or a prior
      // Sentinel outage) refresh instead of serving the first snapshot all session.
      refreshSentinel: showUnlockedAchievements
    })
      .then((data) => {
        if (!active) return;
        applyAchievementIntegration(data);
      })
      .catch((error: unknown) => {
        console.warn(`${LOG_PREFIX} could not load achievements for ${steamAppId}`, error);
      });

    const appliedKey = activeIntegrationRef.current?.appId === steamAppId;
    return () => {
      active = false;
      if (appliedKey) releaseAchievementIntegration();
    };
  }, [
    applyAchievementIntegration,
    details,
    mappedOverview,
    releaseAchievementIntegration,
    shortcutAppId,
    showUnlockedAchievements,
    steamAppId
  ]);

  useEffect(() => {
    let stopped = false;
    let unregisterSession: (() => void) | undefined;
    const handleSession: (session: { unAppID: number; bRunning: boolean }) => void = (session) => {
      if (session.bRunning || stopped || session.unAppID !== shortcutAppId) return;
      // A play session just ended on this page: revalidate Sentinel so fresh unlocks reach
      // Your Stuff, the achievement route, and Activity without reopening the page.
      void getSharedMappedAchievementDataRequest(steamAppId, showUnlockedAchievements, {
        refreshSentinel: showUnlockedAchievements
      })
        .then((data) => {
          if (!stopped) applyAchievementIntegration(data);
        })
        .catch((error: unknown) => {
          console.warn(`${LOG_PREFIX} could not reload achievements after session for ${steamAppId}`, error);
        });
    };

    try {
      const registration = SteamClient.GameSessions.RegisterForAppLifetimeNotifications(handleSession);
      unregisterSession = () => registration.unregister();
    } catch (error: unknown) {
      console.warn(`${LOG_PREFIX} app lifetime notifications are unavailable`, error);
      return undefined;
    }

    return () => {
      stopped = true;
      unregisterSession?.();
    };
  }, [applyAchievementIntegration, shortcutAppId, showUnlockedAchievements, steamAppId]);

  if (!ownsOriginalBody) return createElement(OriginalType, originalProps);
  if (!details) {
    if (detailsFailed) return createElement(OriginalType, originalProps);
    return createElement(LoadingSpinner, { fill: true });
  }
  if (!mappedOverview) return createElement(OriginalType, originalProps);

  const mappedProps: AppDetailsBodyProps = {
    ...originalProps,
    overview: mappedOverview,
    details: achievementData
      ? {
          ...details,
          achievements: achievementData.details
        }
      : details
  };

  return createElement(OriginalType, mappedProps);
}

/** Preserved Steam entries need their adapted achievement data before the native summary gate runs. */
function PreservedAppDetailsBodyBridge({
  OriginalType,
  originalProps,
  shortcutAppId,
  steamAppId
}: NativeAppDetailsBodyProps) {
  const { mappings } = useShortcutMappings();
  const { showShortcutPlaytime, showUnlockedAchievements } = useSettings();
  useSyncExternalStore(subscribeShortcutPlaytime, getShortcutPlaytimeRevision);
  const [loadedDetails, setDetails] = useState<AppDetails | undefined>(() => getSyncMappedAppDetails(steamAppId));
  const [detailsFailed, setDetailsFailed] = useState(false);
  const [achievementData, setAchievementData] = useState<MappedAchievementData | undefined>();
  const [achievementLoadFailed, setAchievementLoadFailed] = useState(false);
  const integrationRef = useRef<{ key: string; unregister: () => void } | null>(null);
  const sourceShortcutAppId = String(shortcutAppId);
  const mapping = mappings.find(
    (candidate) =>
      candidate.saveToSteam &&
      candidate.shortcutAppId === sourceShortcutAppId &&
      Number(candidate.steamAppId) === steamAppId
  );
  const details = loadedDetails?.unAppID === steamAppId ? loadedDetails : undefined;
  const originalOverview = originalProps.overview ?? window.appStore.GetAppOverviewByAppID(steamAppId) ?? undefined;
  const currentMapping = getPreservedMappingSnapshot(String(steamAppId));
  const eligible = details !== undefined && currentMapping?.shortcutAppId === sourceShortcutAppId;
  const ownsOriginalBody =
    originalOverview?.appid === steamAppId && !isShortcutOverview(originalOverview) && Boolean(mapping);
  const presentationOverview = useMemo(
    () =>
      originalOverview && showShortcutPlaytime && mapping
        ? createPreservedAppOverview(originalOverview, mapping.playtime)
        : originalOverview,
    [mapping, originalOverview, showShortcutPlaytime]
  );

  useEffect(() => {
    let active = true;
    const existingDetails = getSyncMappedAppDetails(steamAppId);
    if (existingDetails) {
      setDetails(existingDetails);
      setDetailsFailed(false);
    } else {
      setDetails(undefined);
      setDetailsFailed(false);
      void requestSharedMappedAppDetails(steamAppId).then(
        (loadedDetails) => {
          if (!active) return;
          setDetails(loadedDetails);
        },
        (error: unknown) => {
          console.warn(`${LOG_PREFIX} preserved app details could not be loaded for ${steamAppId}`, error);
          if (active) setDetailsFailed(true);
        }
      );
    }

    return () => {
      active = false;
    };
  }, [steamAppId]);

  useEffect(() => {
    let active = true;
    try {
      const store = window.appDetailsStore as unknown as {
        RegisterForAppData(
          appId: number,
          listener: (updatedDetails: AppDetails | null) => void
        ): { unregister(): void };
      };
      const registration = store.RegisterForAppData(steamAppId, (updatedDetails) => {
        if (active) setDetails(updatedDetails?.unAppID === steamAppId ? updatedDetails : undefined);
      });
      return () => {
        active = false;
        registration.unregister();
      };
    } catch {
      return () => {
        active = false;
      };
    }
  }, [steamAppId]);

  const releaseIntegration = useCallback(() => {
    integrationRef.current?.unregister();
    integrationRef.current = null;
  }, []);

  useEffect(() => {
    let active = true;
    if (!ownsOriginalBody || !eligible || !details || !presentationOverview) {
      setAchievementData(undefined);
      setAchievementLoadFailed(false);
      releaseIntegration();
      clearNativeAchievementRouteData(steamAppId, sourceShortcutAppId);
      return () => {
        active = false;
      };
    }

    setAchievementLoadFailed(false);
    setNativeAchievementRouteOverview(steamAppId, presentationOverview, sourceShortcutAppId);
    if (hasPopulatedNativeAchievementData(steamAppId)) {
      setAchievementData(undefined);
      clearNativeAchievementRouteData(steamAppId, sourceShortcutAppId);
      setNativeAchievementRouteOverview(steamAppId, presentationOverview, sourceShortcutAppId);
      releaseIntegration();
      return () => {
        active = false;
      };
    }

    void getSharedMappedAchievementDataRequest(steamAppId, showUnlockedAchievements, {
      refreshSentinel: showUnlockedAchievements
    })
      .then((data) => {
        if (!active) return;
        const latestDetails = getSyncMappedAppDetails(steamAppId);
        const latestMapping = getPreservedMappingSnapshot(String(steamAppId));
        if (
          !latestDetails ||
          latestMapping?.shortcutAppId !== sourceShortcutAppId ||
          hasPopulatedNativeAchievementData(steamAppId)
        ) {
          setAchievementData(undefined);
          clearNativeAchievementRouteData(steamAppId, sourceShortcutAppId);
          releaseIntegration();
          return;
        }

        const key = `${steamAppId}:${sourceShortcutAppId}:${showUnlockedAchievements}:${data.sentinelMatched}:${data.snapshotKey}`;
        if (integrationRef.current?.key === key) {
          setAchievementData(data);
          return;
        }

        try {
          setNativeAchievementRouteData(steamAppId, presentationOverview, data.route, {
            sourceShortcutAppId
          });
          setNativeAchievementData(steamAppId, data.details, data.route, sourceShortcutAppId);
          const unregister = registerNativeActivity({
            shortcutAppId,
            mappedAppId: steamAppId,
            preservedEntry: true,
            achievements:
              showUnlockedAchievements && data.sentinelMatched
                ? data.route.filter((achievement) => achievement.bAchieved)
                : []
          });
          integrationRef.current?.unregister();
          integrationRef.current = { key, unregister };
          setAchievementData(data);
        } catch (error: unknown) {
          clearNativeAchievementRouteData(steamAppId, sourceShortcutAppId);
          releaseIntegration();
          console.warn(`${LOG_PREFIX} preserved achievements could not be installed for ${steamAppId}`, error);
          setAchievementLoadFailed(true);
        }
      })
      .catch((error: unknown) => {
        console.warn(`${LOG_PREFIX} preserved achievements could not be loaded for ${steamAppId}`, error);
        if (active) setAchievementLoadFailed(true);
      });

    return () => {
      active = false;
      releaseIntegration();
    };
  }, [
    details,
    eligible,
    ownsOriginalBody,
    presentationOverview,
    releaseIntegration,
    showUnlockedAchievements,
    shortcutAppId,
    sourceShortcutAppId,
    steamAppId
  ]);

  useEffect(
    () => () => {
      releaseIntegration();
      clearNativeAchievementRouteData(steamAppId, sourceShortcutAppId);
    },
    [releaseIntegration, sourceShortcutAppId, steamAppId]
  );

  if (!ownsOriginalBody || !mapping || !eligible) return createElement(OriginalType, originalProps);
  if (!details) {
    if (detailsFailed) return createElement(OriginalType, originalProps);
    return createElement(LoadingSpinner, { fill: true });
  }
  if (!presentationOverview) return createElement(OriginalType, originalProps);
  if (!hasPopulatedNativeAchievementData(steamAppId) && !achievementData && !achievementLoadFailed) {
    return createElement(LoadingSpinner, { fill: true });
  }

  let presentedDetails: AppDetails = achievementData ? { ...details, achievements: achievementData.details } : details;
  if (
    showShortcutPlaytime &&
    Number.isSafeInteger(mapping.playtime) &&
    mapping.playtime > 0 &&
    !(presentedDetails.nPlaytimeForever > 0)
  ) {
    presentedDetails = { ...presentedDetails, nPlaytimeForever: mapping.playtime };
  }

  return createElement(OriginalType, {
    ...originalProps,
    overview: presentationOverview,
    details: presentedDetails
  });
}

function createRouteRenderWrapper(): (render: AppDetailsRenderFunction) => AppDetailsRenderFunction {
  const renderWrappers = new WeakMap<AppDetailsRenderFunction, AppDetailsRenderFunction>();
  const rootWrappers = new WeakMap<ReactComponent, ReactComponent>();

  return (render) => {
    const existingWrapper = renderWrappers.get(render);
    if (existingWrapper) return existingWrapper;

    const wrappedRender: AppDetailsRenderFunction = (overview, details) => {
      // Retry the lazy patches here as well as at install: a cold first open can render before
      // Steam has loaded the body module, the navigation history, or the custom artwork helpers.
      ensureNativeSectionPatch();
      ensureMappedTabRoutePatch();
      ensureShortcutCustomArtworkPatch();
      const provider = render(overview, details);
      if (!isValidElement<AppDetailsProviderProps>(provider) || typeof provider.props.value !== 'function') {
        return provider;
      }

      const NativeAppDetailsRoot = provider.props.value as ReactComponent;
      let PatchedAppDetailsRoot = rootWrappers.get(NativeAppDetailsRoot);
      if (!PatchedAppDetailsRoot) {
        PatchedAppDetailsRoot = (props) => {
          // Subscribed (unlike the spike's snapshot reads) so a page opened before backend
          // hydration swaps in mapped data live instead of staying unpatched until reopened.
          const { mappings } = useShortcutMappings();
          const { useBigPictureYouTubeFallback } = useSettings();
          const tree = NativeAppDetailsRoot(props);
          const rootOverview = props.overview;
          const appId = rootOverview?.appid;
          if (!Number.isSafeInteger(appId)) return tree;

          const isShortcut = isShortcutOverview(rootOverview);
          const shortcutMapping =
            isShortcut && Number.isSafeInteger(appId)
              ? mappings.find((candidate) => Number(candidate.shortcutAppId) === appId)
              : undefined;
          const preservedMapping =
            !isShortcut && Number.isSafeInteger(appId) ? getPreservedMappingSnapshot(String(appId)) : undefined;
          const mapping = shortcutMapping ?? preservedMapping;
          const steamAppId = mapping ? parseSteamAppId(mapping.steamAppId) : null;
          if (!mapping || steamAppId === null) {
            return useBigPictureYouTubeFallback && isGameOverview(rootOverview)
              ? createElement(
                  Fragment,
                  null,
                  createElement(NativeCommunityVideoFallbackHost, { appId: appId as number }),
                  tree
                )
              : tree;
          }

          const preservedEntry = mapping === preservedMapping;
          const result = replaceAppDetailsBody(tree, Number(mapping.shortcutAppId), steamAppId, preservedEntry);
          if (preservedEntry) return result.node;

          // The video fallback is always mounted for mapped shortcuts; the setting gates only
          // ordinary Steam games.
          return createElement(
            Fragment,
            null,
            createElement(NativeCommunityVideoFallbackHost, { appId: Number(mapping.shortcutAppId) }),
            result.node
          );
        };
        rootWrappers.set(NativeAppDetailsRoot, PatchedAppDetailsRoot);
      }

      return cloneElement(provider, { value: PatchedAppDetailsRoot });
    };

    renderWrappers.set(render, wrappedRender);
    return wrappedRender;
  };
}

export function installNativeTabsDataPatch(): () => void {
  const wrapRender = createRouteRenderWrapper();
  const cleanupSections = installNativeSectionPatch();
  const cleanupTabRoutes = installMappedTabRoutePatch();
  const cleanupArtwork = installShortcutCustomArtworkPatch();
  const routePatch: RoutePatch = (route) => {
    ensureNativeSectionPatch();
    ensureMappedTabRoutePatch();
    ensureShortcutCustomArtworkPatch();
    if (!isValidElement<AppDetailsRouteProps>(route.children)) return route;

    const render = route.children.props.renderFunc;
    if (typeof render !== 'function') return route;

    return {
      ...route,
      children: cloneElement(route.children, { renderFunc: wrapRender(render) })
    };
  };

  routerHook.addPatch(LIBRARY_APP_ROUTE, routePatch);

  return () => {
    routerHook.removePatch(LIBRARY_APP_ROUTE, routePatch);
    cleanupArtwork();
    cleanupTabRoutes();
    cleanupSections();
    latestStoreMetadata.clear();
    latestCompatPacked.clear();
  };
}
