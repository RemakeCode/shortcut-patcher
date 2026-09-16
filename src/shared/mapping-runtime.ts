interface MappingRuntimeState {
  shortcutAppId: string;
  steamAppId: string;
  sourcePresent: boolean;
  destinationOwned: boolean;
}

function isLiveShortcut(shortcutAppId: string): boolean {
  const overview = window.appStore.GetAppOverviewByAppID(Number(shortcutAppId)) as {
    BIsShortcut?: () => boolean;
  } | null;
  return overview?.BIsShortcut?.() ?? false;
}

function isDestinationOwned(steamAppId: string): boolean {
  const appId = Number(steamAppId);
  const overview = window.appStore.GetAppOverviewByAppID(appId) as { subscribed_to?: boolean } | null;
  const details = window.appDetailsStore.GetAppDetails(appId) as { bIsSubscribedTo?: boolean } | null;
  return overview?.subscribed_to === true || details?.bIsSubscribedTo === true;
}

export function getMappingRuntimeState(shortcutAppId: string, steamAppId: string): MappingRuntimeState {
  return {
    shortcutAppId,
    steamAppId,
    sourcePresent: isLiveShortcut(shortcutAppId),
    destinationOwned: isDestinationOwned(steamAppId)
  };
}
