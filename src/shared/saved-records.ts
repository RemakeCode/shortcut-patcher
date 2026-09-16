import { getBackendStateSnapshot, getSavedMappingSnapshot } from '@/shared/backend-state/state-service';

export interface SavedRecordRuntimeState {
  shortcutAppId: string;
  steamAppId: string;
  sourcePresent: boolean;
  destinationOwned: boolean;
  destinationVisible: boolean;
}

export function isLiveShortcut(shortcutAppId: string): boolean {
  const overview = window.appStore.GetAppOverviewByAppID(Number(shortcutAppId)) as {
    BIsShortcut?: () => boolean;
  } | null;
  return overview?.BIsShortcut?.() ?? false;
}

export function isDestinationOwned(steamAppId: string): boolean {
  const appId = Number(steamAppId);
  const overview = window.appStore.GetAppOverviewByAppID(appId) as { subscribed_to?: boolean } | null;
  const details = window.appDetailsStore.GetAppDetails(appId) as { bIsSubscribedTo?: boolean } | null;
  return overview?.subscribed_to === true || details?.bIsSubscribedTo === true;
}

export function isSavedRecordEligible(steamAppId: number): boolean {
  const backendState = getBackendStateSnapshot();
  if (backendState.status !== 'ready') return false;
  const record = getSavedMappingSnapshot(String(steamAppId));
  if (!record?.saveToSteam) return false;
  if (isLiveShortcut(record.shortcutAppId) || isDestinationOwned(record.steamAppId)) return false;
  if (
    getBackendStateSnapshot().state.mappings.some(
      (mapping) =>
        mapping.steamAppId === record.steamAppId &&
        mapping.shortcutAppId !== record.shortcutAppId &&
        isLiveShortcut(mapping.shortcutAppId)
    )
  ) {
    return false;
  }
  return true;
}

export function getSavedRecordRuntimeState(shortcutAppId: string, steamAppId: string): SavedRecordRuntimeState {
  const destinationOverview = window.appStore.GetAppOverviewByAppID(Number(steamAppId));
  return {
    shortcutAppId,
    steamAppId,
    sourcePresent: isLiveShortcut(shortcutAppId),
    destinationOwned: isDestinationOwned(steamAppId),
    destinationVisible: Boolean(
      destinationOverview && !(destinationOverview as { BIsShortcut?: () => boolean }).BIsShortcut?.()
    )
  };
}
