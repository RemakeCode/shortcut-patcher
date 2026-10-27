import type { AppDetails, SteamAppOverview } from '@decky/ui/dist/globals/steam-client/App';
import {
  getBackendStateSnapshot,
  getMappingsSnapshot,
  getPreservedMappingSnapshot,
  patchMapping,
  subscribeBackendState
} from '@/shared/backend-state/state-service';
import { getSyncMappedAppDetails, requestSharedMappedAppDetails } from '@/shared/utils/mapped-app-details';

const LOG_PREFIX = '[Game Shortcut Patcher][Shortcut Playtime]';

export interface ShortcutPlaytimeSnapshot {
  minutesForever: number;
  minutesLastTwoWeeks: number;
}

interface ShortcutOverview extends SteamAppOverview {
  BIsShortcut?: () => boolean;
}

interface AppMap {
  get(appId: number): SteamAppOverview | undefined;
  set(appId: number, overview: SteamAppOverview): unknown;
  delete(appId: number): boolean;
}

interface LiveAppStore {
  allApps?: SteamAppOverview[];
  m_mapApps?: AppMap;
}

interface AppDetailsStoreWithSubscription {
  RegisterForAppData(appId: number, listener?: (details: AppDetails | null) => void): { unregister(): void };
}

interface Projection {
  overview: SteamAppOverview;
  originalForever: number;
  originalRecent: number;
  injectedForever: number;
  injectedRecent: number;
}

interface PreservedOverviewProjection {
  overview: SteamAppOverview;
  originalForever: number;
  injectedForever: number;
}

interface PreservedDetailsProjection {
  details: AppDetails;
  originalForever: number;
  injectedForever: number;
}

const snapshots = new Map<number, ShortcutPlaytimeSnapshot>();
const listeners = new Set<() => void>();
let appStoreRevision = 0;

export function getShortcutPlaytimeSnapshot(appId: number): ShortcutPlaytimeSnapshot | undefined {
  return snapshots.get(appId);
}

export function subscribeShortcutPlaytime(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function getShortcutPlaytimeRevision(): number {
  return appStoreRevision;
}

function publish(): void {
  appStoreRevision += 1;
  listeners.forEach((listener) => listener());
}

function isShortcut(overview: SteamAppOverview | undefined | null): overview is ShortcutOverview {
  return Boolean(overview && (overview as ShortcutOverview).BIsShortcut?.());
}

function isMinuteCount(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0;
}

/** Installs shortcut playtime hydration and returns its ownership-safe cleanup. */
export function installShortcutPlaytime(): () => void {
  const appStore = window.appStore as typeof window.appStore & LiveAppStore;
  const appMap = appStore.m_mapApps;
  if (!appMap || !Array.isArray(appStore.allApps)) {
    console.warn(`${LOG_PREFIX} Steam's live app store is unavailable`);
    return () => undefined;
  }

  const projections = new Map<number, Projection>();
  const requests = new Map<number, number>();
  const preservedOverviewProjections = new Map<number, PreservedOverviewProjection>();
  const preservedDetailsProjections = new Map<number, PreservedDetailsProjection>();
  const preservedDetailsRequests = new Map<number, symbol>();
  const preservedDetailsListeners = new Map<number, () => void>();
  let enabled = false;
  let disposed = false;
  let notifyingSteam = false;
  let repairTimer: number | undefined;
  let unregisterAppLifetimeNotifications: (() => void) | undefined;

  if (snapshots.size > 0) {
    snapshots.clear();
    publish();
  }

  const getOverview = (appId: number): SteamAppOverview | undefined => {
    return appMap.get(appId) ?? appStore.allApps?.find((overview) => overview.appid === appId);
  };

  const notifySteam = (appId: number, overview: SteamAppOverview): void => {
    if (appMap.get(appId) !== overview) return;
    notifyingSteam = true;
    try {
      appMap.set(appId, overview);
    } finally {
      notifyingSteam = false;
    }
  };

  const clearSnapshot = (appId: number): void => {
    if (snapshots.delete(appId)) publish();
  };

  const restore = (appId: number): void => {
    const projection = projections.get(appId);
    if (!projection) return;

    let changed = false;
    if (projection.overview.minutes_playtime_forever === projection.injectedForever) {
      projection.overview.minutes_playtime_forever = projection.originalForever;
      changed = true;
    }
    if (projection.overview.minutes_playtime_last_two_weeks === projection.injectedRecent) {
      projection.overview.minutes_playtime_last_two_weeks = projection.originalRecent;
      changed = true;
    }
    projections.delete(appId);
    if (changed) notifySteam(appId, projection.overview);
  };

  const restorePreservedOverview = (appId: number): void => {
    const projection = preservedOverviewProjections.get(appId);
    if (!projection) return;

    const changed = projection.overview.minutes_playtime_forever === projection.injectedForever;
    if (changed) projection.overview.minutes_playtime_forever = projection.originalForever;
    preservedOverviewProjections.delete(appId);
    if (changed) notifySteam(appId, projection.overview);
  };

  const restorePreservedDetails = (appId: number): void => {
    const projection = preservedDetailsProjections.get(appId);
    if (!projection) return;

    if (projection.details.nPlaytimeForever === projection.injectedForever) {
      projection.details.nPlaytimeForever = projection.originalForever;
    }
    preservedDetailsProjections.delete(appId);
  };

  const forgetPreserved = (appId: number): void => {
    preservedDetailsRequests.delete(appId);
    restorePreservedOverview(appId);
    restorePreservedDetails(appId);
  };

  const unregisterPreservedDetails = (appId: number): void => {
    preservedDetailsListeners.get(appId)?.();
    preservedDetailsListeners.delete(appId);
  };

  const forget = (appId: number, restoreOverview: boolean): void => {
    requests.delete(appId);
    if (restoreOverview) restore(appId);
    else projections.delete(appId);
    clearSnapshot(appId);
  };

  const apply = (appId: number, snapshot: ShortcutPlaytimeSnapshot): void => {
    const overview = getOverview(appId);
    if (!isShortcut(overview)) return;

    const current = projections.get(appId);
    if (
      current &&
      (current.overview !== overview ||
        overview.minutes_playtime_forever !== current.injectedForever ||
        overview.minutes_playtime_last_two_weeks !== current.injectedRecent)
    ) {
      restore(appId);
    }

    const owned = projections.get(appId);
    if (!owned && (overview.minutes_playtime_forever > 0 || overview.minutes_playtime_last_two_weeks > 0)) return;

    if (owned) {
      owned.injectedForever = snapshot.minutesForever;
      owned.injectedRecent = snapshot.minutesLastTwoWeeks;
    } else {
      projections.set(appId, {
        overview,
        originalForever: overview.minutes_playtime_forever,
        originalRecent: overview.minutes_playtime_last_two_weeks,
        injectedForever: snapshot.minutesForever,
        injectedRecent: snapshot.minutesLastTwoWeeks
      });
    }
    overview.minutes_playtime_forever = snapshot.minutesForever;
    overview.minutes_playtime_last_two_weeks = snapshot.minutesLastTwoWeeks;
    notifySteam(appId, overview);
  };

  const applyPreserved = (appId: number, details: AppDetails): void => {
    const mapping = details.unAppID === appId ? getPreservedMappingSnapshot(String(appId)) : undefined;
    const savedMinutes = mapping?.playtime;
    if (!enabled || !mapping || !Number.isSafeInteger(savedMinutes) || (savedMinutes as number) <= 0) {
      forgetPreserved(appId);
      return;
    }

    const overview = getOverview(appId);
    if (overview) {
      const current = preservedOverviewProjections.get(appId);
      if (current && (current.overview !== overview || overview.minutes_playtime_forever !== current.injectedForever)) {
        restorePreservedOverview(appId);
      }

      const owned = preservedOverviewProjections.get(appId);
      if (!owned && overview.minutes_playtime_forever > 0) {
        // A native positive value is authoritative, even when saved shortcut time is newer.
      } else if (owned) {
        owned.injectedForever = savedMinutes as number;
        overview.minutes_playtime_forever = owned.injectedForever;
        notifySteam(appId, overview);
      } else {
        preservedOverviewProjections.set(appId, {
          overview,
          originalForever: overview.minutes_playtime_forever,
          injectedForever: savedMinutes as number
        });
        overview.minutes_playtime_forever = savedMinutes as number;
        notifySteam(appId, overview);
      }
    }

    const currentDetails = getSyncMappedAppDetails(appId);
    if (!currentDetails || currentDetails !== details) return;

    const current = preservedDetailsProjections.get(appId);
    if (current && (current.details !== details || details.nPlaytimeForever !== current.injectedForever)) {
      restorePreservedDetails(appId);
    }

    const owned = preservedDetailsProjections.get(appId);
    if (!owned && details.nPlaytimeForever > 0) {
      // Keep playtime already resolved by Steam.
      return;
    }
    if (owned) {
      owned.injectedForever = savedMinutes as number;
      details.nPlaytimeForever = owned.injectedForever;
      return;
    }

    preservedDetailsProjections.set(appId, {
      details,
      originalForever: details.nPlaytimeForever,
      injectedForever: savedMinutes as number
    });
    details.nPlaytimeForever = savedMinutes as number;
  };

  const reconcilePreservedEntries = (): void => {
    if (disposed) return;
    if (!enabled) {
      [...preservedOverviewProjections.keys()].forEach(forgetPreserved);
      [...preservedDetailsProjections.keys()].forEach(forgetPreserved);
      preservedDetailsRequests.clear();
      [...preservedDetailsListeners.keys()].forEach(unregisterPreservedDetails);
      return;
    }

    const candidates = new Set<number>();
    getMappingsSnapshot().forEach((mapping) => {
      const appId = Number(mapping.steamAppId);
      if (!mapping.saveToSteam || !Number.isSafeInteger(appId)) return;
      candidates.add(appId);
      if (!preservedDetailsListeners.has(appId)) {
        try {
          const store = window.appDetailsStore as unknown as AppDetailsStoreWithSubscription;
          const registration = store.RegisterForAppData(appId, (updatedDetails) => {
            if (!disposed && updatedDetails) applyPreserved(appId, updatedDetails);
          });
          preservedDetailsListeners.set(appId, () => registration.unregister());
        } catch {
          // The bounded request and app-store updates still recheck eligibility without this listener.
        }
      }
      if (!Number.isSafeInteger(mapping.playtime) || mapping.playtime <= 0) {
        forgetPreserved(appId);
        return;
      }

      const details = getSyncMappedAppDetails(appId);
      if (details) {
        preservedDetailsRequests.delete(appId);
        applyPreserved(appId, details);
        return;
      }

      restorePreservedOverview(appId);
      restorePreservedDetails(appId);
      if (preservedDetailsRequests.has(appId)) return;

      const requestToken = Symbol(`preserved-playtime-${appId}`);
      preservedDetailsRequests.set(appId, requestToken);
      void requestSharedMappedAppDetails(appId).then(
        (loadedDetails) => {
          if (disposed || preservedDetailsRequests.get(appId) !== requestToken) return;
          preservedDetailsRequests.delete(appId);
          // The saved mapping and AppID are checked again after Steam resolves details.
          applyPreserved(appId, loadedDetails);
        },
        (error: unknown) => {
          if (preservedDetailsRequests.get(appId) === requestToken) preservedDetailsRequests.delete(appId);
          if (!disposed) console.warn(`${LOG_PREFIX} preserved app details could not be loaded for ${appId}`, error);
        }
      );
    });

    for (const appId of new Set([...preservedOverviewProjections.keys(), ...preservedDetailsProjections.keys()])) {
      if (!candidates.has(appId)) forgetPreserved(appId);
    }
    for (const appId of preservedDetailsListeners.keys()) {
      if (!candidates.has(appId)) unregisterPreservedDetails(appId);
    }
  };

  const refresh = (appId: number): void => {
    if (disposed) return;
    if (!isShortcut(getOverview(appId))) {
      forget(appId, true);
      return;
    }

    const request = (requests.get(appId) ?? 0) + 1;
    requests.set(appId, request);
    void SteamClient.Apps.GetPlaytime(appId)
      .then((playtime) => {
        if (disposed || requests.get(appId) !== request) return;
        if (!isShortcut(getOverview(appId))) {
          forget(appId, true);
          return;
        }
        if (!playtime || !isMinuteCount(playtime.nPlaytimeForever)) {
          return;
        }

        const minutesLastTwoWeeks = isMinuteCount(playtime.nPlaytimeLastTwoWeeks) ? playtime.nPlaytimeLastTwoWeeks : 0;

        const snapshot = {
          minutesForever: playtime.nPlaytimeForever,
          minutesLastTwoWeeks
        };
        const previous = snapshots.get(appId);
        snapshots.set(appId, snapshot);
        // Home subscribers must read the projected overview when the revision changes.
        if (enabled) apply(appId, snapshot);
        if (
          !previous ||
          previous.minutesForever !== snapshot.minutesForever ||
          previous.minutesLastTwoWeeks !== snapshot.minutesLastTwoWeeks
        ) {
          publish();
        }

        const mapping = getBackendStateSnapshot().state.mappings.find(
          (candidate) => candidate.shortcutAppId === String(appId)
        );
        if (mapping && (!previous || previous.minutesForever !== snapshot.minutesForever)) {
          void patchMapping(mapping.shortcutAppId, { playtime: snapshot.minutesForever }).catch((error: unknown) => {
            if (!disposed) {
              console.warn(`${LOG_PREFIX} playtime could not be saved for shortcut ${appId}`, error);
            }
          });
        }
      })
      .catch((error: unknown) => {
        if (!disposed && requests.get(appId) === request) {
          console.warn(`${LOG_PREFIX} playtime could not be loaded for shortcut ${appId}`, error);
        }
      });
  };

  const reconcile = (): void => {
    const appIds = new Set(appStore.allApps?.filter(isShortcut).map((overview) => overview.appid) ?? []);
    appIds.forEach(refresh);
  };

  const repairOwnedProjections = (): void => {
    repairTimer = undefined;
    if (!enabled || disposed) return;
    snapshots.forEach((snapshot, appId) => apply(appId, snapshot));
    reconcilePreservedEntries();
  };

  const queueProjectionRepair = (): void => {
    if (repairTimer !== undefined) return;
    repairTimer = window.setTimeout(repairOwnedProjections, 0);
  };

  const stopProjection = (): void => {
    if (repairTimer !== undefined) {
      window.clearTimeout(repairTimer);
      repairTimer = undefined;
    }
    requests.clear();
    [...projections.keys()].forEach((appId) => restore(appId));
    preservedDetailsRequests.clear();
    [...preservedDetailsListeners.keys()].forEach(unregisterPreservedDetails);
    [...preservedOverviewProjections.keys()].forEach(forgetPreserved);
    [...preservedDetailsProjections.keys()].forEach(forgetPreserved);
    if (snapshots.size > 0) {
      snapshots.clear();
      publish();
    }
  };

  const syncSetting = (): void => {
    const state = getBackendStateSnapshot();
    const shouldEnable = state.state?.settings.showShortcutPlaytime === true;
    if (shouldEnable && !enabled) {
      enabled = true;
      reconcile();
    } else if (!shouldEnable && enabled) {
      enabled = false;
      stopProjection();
    }
    reconcilePreservedEntries();
  };

  const handleAppLifetimeNotification = ({ unAppID, bRunning }: { unAppID: number; bRunning: boolean }): void => {
    if (bRunning || !Number.isSafeInteger(unAppID) || !isShortcut(getOverview(unAppID))) return;
    refresh(unAppID);
  };

  const originalSet = appMap.set;
  const originalDelete = appMap.delete;
  const patchedSet = function (this: AppMap, appId: number, overview: SteamAppOverview): unknown {
    const previous = this.get(appId);
    const wasNotifyingSteam = notifyingSteam;
    const result = originalSet.call(this, appId, overview);
    if (!disposed && !wasNotifyingSteam) {
      if (isShortcut(overview)) {
        if (previous !== overview && snapshots.has(appId)) forget(appId, true);
        if (enabled) refresh(appId);
      } else if (snapshots.has(appId) || projections.has(appId)) {
        forget(appId, false);
      }
      if (
        !isShortcut(overview) &&
        (preservedOverviewProjections.has(appId) || preservedDetailsProjections.has(appId))
      ) {
        forgetPreserved(appId);
      }
      publish();
      queueProjectionRepair();
    }
    return result;
  };
  const patchedDelete = function (this: AppMap, appId: number): boolean {
    const result = originalDelete.call(this, appId);
    if (!disposed && result) {
      if (snapshots.has(appId) || projections.has(appId)) forget(appId, false);
      if (preservedOverviewProjections.has(appId) || preservedDetailsProjections.has(appId)) forgetPreserved(appId);
      publish();
    }
    return result;
  };

  try {
    appMap.set = patchedSet;
    appMap.delete = patchedDelete;
  } catch (error) {
    if (appMap.set === patchedSet) appMap.set = originalSet;
    if (appMap.delete === patchedDelete) appMap.delete = originalDelete;
    console.warn(`${LOG_PREFIX} app-store reconciliation could not be installed`, error);
    return () => undefined;
  }

  const unsubscribe = subscribeBackendState(syncSetting);
  syncSetting();

  try {
    const registration = SteamClient.GameSessions.RegisterForAppLifetimeNotifications(handleAppLifetimeNotification);
    unregisterAppLifetimeNotifications = () => registration.unregister();
  } catch (error) {
    console.warn(`${LOG_PREFIX} app lifetime notifications are unavailable`, error);
  }

  return () => {
    disposed = true;
    unsubscribe();
    unregisterAppLifetimeNotifications?.();
    enabled = false;
    stopProjection();
    if (appMap.set === patchedSet) appMap.set = originalSet;
    if (appMap.delete === patchedDelete) appMap.delete = originalDelete;
  };
}
