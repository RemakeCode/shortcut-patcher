/**
 * Shared utility providing bounded access to Steam's mapped app-details store.
 *
 * Steam leaves RequestAppDetails pending for some syntactically valid but nonexistent
 * app IDs. Tab replacements use this boundary so those mappings can return to their
 * original shortcut content instead of remaining in a loading state indefinitely.
 */
import type { AppDetails } from '@decky/ui/dist/globals/steam-client/App';

const REQUEST_TIMEOUT_MS = 10_000;

interface AppDetailsStoreWithRequest {
  RequestAppDetails(appId: number): Promise<AppDetails | undefined>;
}

interface AppDetailsStoreWithSync {
  GetAppDetails(appId: number): AppDetails | null;
}

/** Synchronous store read used to skip the request round-trip when Steam already holds the details. */
export function getSyncMappedAppDetails(appId: number): AppDetails | undefined {
  try {
    const details = (window.appDetailsStore as unknown as AppDetailsStoreWithSync).GetAppDetails(appId);
    return details && details.unAppID === appId ? details : undefined;
  } catch {
    return undefined;
  }
}

/**
 * Share in-flight loads, but always prefer Steam's current details object. Settled promises
 * must not pin old details after Steam replaces or evicts its store entry.
 */
const sharedDetailsRequests = new Map<number, Promise<AppDetails>>();

export function requestSharedMappedAppDetails(appId: number): Promise<AppDetails> {
  const syncedDetails = getSyncMappedAppDetails(appId);
  if (syncedDetails) return Promise.resolve(syncedDetails);

  const cachedRequest = sharedDetailsRequests.get(appId);
  if (cachedRequest) return cachedRequest;

  const request = requestMappedAppDetails(appId).finally(() => {
    if (sharedDetailsRequests.get(appId) === request) sharedDetailsRequests.delete(appId);
  });
  sharedDetailsRequests.set(appId, request);
  return request;
}

export function requestMappedAppDetails(appId: number): Promise<AppDetails> {
  const appDetailsStore = window.appDetailsStore as unknown as AppDetailsStoreWithRequest;

  return new Promise<AppDetails>((resolve, reject) => {
    const timeout = window.setTimeout(() => {
      reject(new Error(`Timed out while loading mapped app ${appId}`));
    }, REQUEST_TIMEOUT_MS);

    Promise.resolve()
      .then(() => appDetailsStore.RequestAppDetails(appId))
      .then((details) => {
        if (!details || details.unAppID !== appId) {
          throw new Error(`Mapped app ${appId} did not return matching details`);
        }

        window.clearTimeout(timeout);
        resolve(details);
      })
      .catch((error) => {
        window.clearTimeout(timeout);
        reject(error);
      });
  });
}
