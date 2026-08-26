import type { SteamAppOverview } from '@decky/ui/dist/globals/steam-client/App';
import { getBackendStateSnapshot, subscribeBackendState } from '@/shared/backend-state/state-service';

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

interface Projection {
  overview: SteamAppOverview;
  originalForever: number;
  originalRecent: number;
  injectedForever: number;
  injectedRecent: number;
}

const snapshots = new Map<number, ShortcutPlaytimeSnapshot>();
const listeners = new Set<() => void>();

export function getShortcutPlaytimeSnapshot(appId: number): ShortcutPlaytimeSnapshot | undefined {
  return snapshots.get(appId);
}

export function subscribeShortcutPlaytime(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function publish(): void {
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

  const refresh = (appId: number): void => {
    if (!enabled || disposed) return;
    if (!isShortcut(getOverview(appId))) {
      forget(appId, true);
      return;
    }

    const request = (requests.get(appId) ?? 0) + 1;
    requests.set(appId, request);
    void SteamClient.Apps.GetPlaytime(appId)
      .then((playtime) => {
        if (disposed || !enabled || requests.get(appId) !== request) return;
        if (!playtime || !isMinuteCount(playtime.nPlaytimeForever) || !isMinuteCount(playtime.nPlaytimeLastTwoWeeks)) {
          return;
        }
        if (playtime.nPlaytimeForever === 0) {
          forget(appId, true);
          return;
        }

        const snapshot = {
          minutesForever: playtime.nPlaytimeForever,
          minutesLastTwoWeeks: playtime.nPlaytimeLastTwoWeeks
        };
        const previous = snapshots.get(appId);
        snapshots.set(appId, snapshot);
        if (
          !previous ||
          previous.minutesForever !== snapshot.minutesForever ||
          previous.minutesLastTwoWeeks !== snapshot.minutesLastTwoWeeks
        ) {
          publish();
        }
        apply(appId, snapshot);
      })
      .catch((error: unknown) => {
        if (!disposed && enabled && requests.get(appId) === request) {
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
  };

  const queueProjectionRepair = (): void => {
    if (repairTimer !== undefined) return;
    repairTimer = window.setTimeout(repairOwnedProjections, 0);
  };

  const stop = (): void => {
    if (repairTimer !== undefined) {
      window.clearTimeout(repairTimer);
      repairTimer = undefined;
    }
    enabled = false;
    requests.clear();
    [...projections.keys()].forEach((appId) => restore(appId));
    if (snapshots.size > 0) {
      snapshots.clear();
      publish();
    }
  };

  const syncSetting = (): void => {
    const state = getBackendStateSnapshot();
    const shouldEnable = state.status === 'ready' && state.state.settings.showShortcutPlaytime;
    if (shouldEnable && !enabled) {
      enabled = true;
      reconcile();
    } else if (!shouldEnable && enabled) {
      stop();
    }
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
        refresh(appId);
      } else if (snapshots.has(appId) || projections.has(appId)) {
        forget(appId, false);
      }
      queueProjectionRepair();
    }
    return result;
  };
  const patchedDelete = function (this: AppMap, appId: number): boolean {
    const result = originalDelete.call(this, appId);
    if (!disposed && result && (snapshots.has(appId) || projections.has(appId))) forget(appId, false);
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
    stop();
    if (appMap.set === patchedSet) appMap.set = originalSet;
    if (appMap.delete === patchedDelete) appMap.delete = originalDelete;
  };
}
