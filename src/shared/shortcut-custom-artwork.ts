/**
 * Resolves mapped official artwork while preserving the shortcut's custom-library artwork.
 *
 * Steam's native custom-image helpers derive URLs from an overview's `appid`. Mapped views
 * deliberately replace that ID with a Steam app ID for content, while the user's SteamGrid
 * files remain keyed by the shortcut ID. This module preserves that artwork identity only for
 * custom asset resolution; all mapped content and navigation continue using the Steam app ID.
 */
import type { SteamAppOverview } from '@decky/ui/dist/globals/steam-client/App';
import { getMappingsSnapshot, subscribeBackendState } from '@/shared/backend-state/state-service';
import { requestSharedMappedAppDetails } from '@/shared/utils/mapped-app-details';
import { parseSteamAppId } from '@/shared/utils/utils';

interface ArtworkStoreItemCache {
  GetApp(appId: number):
    | {
        GetAssets():
          | {
              GetLibraryCapsuleURL?(): string;
              GetHeaderURL?(): string;
            }
          | undefined;
      }
    | undefined;
  HintLoadStoreApps(appIds: number[], request: { include_assets: boolean }): Promise<unknown>;
}

type ArtworkResolver = (overview: SteamAppOverview, ...args: unknown[]) => unknown;
type ArtworkStore = Record<string, ArtworkResolver | undefined>;

/** Use Steam's current hashed asset paths instead of legacy filenames for mapped artwork. */
export function getMappedArtworkMetadata(appId: number): Partial<SteamAppOverview> {
  const assets = (window as unknown as { StoreItemCache?: ArtworkStoreItemCache }).StoreItemCache?.GetApp(
    appId
  )?.GetAssets();
  const metadata: Partial<SteamAppOverview> = {};
  for (const [field, value] of [
    ['library_capsule_filename', assets?.GetLibraryCapsuleURL?.()],
    ['header_filename', assets?.GetHeaderURL?.()]
  ] as const) {
    if (!value) continue;
    try {
      const url = new URL(value);
      const prefix = `/store_item_assets/steam/apps/${appId}/`;
      const offset = url.pathname.indexOf(prefix);
      if (offset < 0) continue;
      metadata[field] = url.pathname.slice(offset + prefix.length);
      const timestamp = Number(url.searchParams.get('t'));
      if (Number.isSafeInteger(timestamp) && timestamp > 0) metadata.rt_store_asset_mtime = timestamp;
    } catch {
      // Missing or unsupported Store assets retain Steam's normal fallback.
    }
  }
  return metadata;
}

interface ArtworkSourceMarker {
  sourceOverview?: SteamAppOverview;
}

interface ArtworkAwareOverview extends SteamAppOverview {
  subscribed_to?: boolean;
}

type CustomArtworkHelperName =
  'GetCustomVerticalCapsuleURLs' | 'GetCustomLandcapeImageURLs' | 'GetCustomHeroImageURLs' | 'GetCustomLogoImageURLs';

type CustomArtworkHelper = (overview: SteamAppOverview) => string[];

interface AppStoreWithCustomArtwork extends Record<CustomArtworkHelperName, CustomArtworkHelper | undefined> {
  GetAppOverviewByAppID(appId: number): SteamAppOverview | null;
  GetVerticalCapsuleURLForApp(overview: SteamAppOverview): string;
}

interface CustomArtworkPatchMarker {
  original: CustomArtworkHelper;
}

const ARTWORK_SOURCE_MARKER = Symbol.for('game-shortcut-patcher.shortcut-artwork-source');
const CUSTOM_ARTWORK_PATCH_MARKER = Symbol.for('game-shortcut-patcher.custom-artwork-helper');
const LOG_PREFIX = '[Game Shortcut Patcher][Shortcut Artwork]';
const CUSTOM_ARTWORK_HELPERS: CustomArtworkHelperName[] = [
  'GetCustomVerticalCapsuleURLs',
  'GetCustomLandcapeImageURLs',
  'GetCustomHeroImageURLs',
  'GetCustomLogoImageURLs'
];

let artworkPatchCleanup: (() => void) | undefined;
let didWarnArtworkHelpersMissing = false;

function hasCustomArtwork(overview: SteamAppOverview | null | undefined): overview is SteamAppOverview {
  return Boolean(overview && overview.rt_custom_image_mtime > 0);
}

/** Marks a mapped overview with the shortcut overview that owns its custom artwork files. */
export function setShortcutArtworkSource<T extends SteamAppOverview>(
  mappedOverview: T,
  sourceOverview: SteamAppOverview
): T {
  Object.defineProperty(mappedOverview, ARTWORK_SOURCE_MARKER, {
    configurable: false,
    enumerable: false,
    value: { sourceOverview },
    writable: false
  });
  return mappedOverview;
}

function getArtworkMarker(overview: SteamAppOverview): ArtworkSourceMarker | undefined {
  return (overview as unknown as { [key: symbol]: ArtworkSourceMarker | undefined })[ARTWORK_SOURCE_MARKER];
}

function getMappedShortcutArtworkSource(
  appStore: AppStoreWithCustomArtwork,
  overview: SteamAppOverview
): SteamAppOverview | undefined {
  if ((overview as ArtworkAwareOverview).subscribed_to) return undefined;

  const sourceAppId = getMappingsSnapshot().find(
    (mapping) => Number(mapping.steamAppId) === overview.appid
  )?.shortcutAppId;
  const sourceOverview = appStore.GetAppOverviewByAppID(Number(sourceAppId));
  return hasCustomArtwork(sourceOverview) ? sourceOverview : undefined;
}

/** Finds custom artwork from an explicit marker first, then from the hydrated mapping registry. */
function getArtworkSource(
  appStore: AppStoreWithCustomArtwork,
  overview: SteamAppOverview
): SteamAppOverview | undefined {
  const marker = getArtworkMarker(overview);
  if (hasCustomArtwork(marker?.sourceOverview)) return marker.sourceOverview;
  return getMappedShortcutArtworkSource(appStore, overview);
}

function getPatchMarker(helper: CustomArtworkHelper): CustomArtworkPatchMarker | undefined {
  return (helper as CustomArtworkHelper & { [key: symbol]: CustomArtworkPatchMarker | undefined })[
    CUSTOM_ARTWORK_PATCH_MARKER
  ];
}

function artworkOverview(overview: SteamAppOverview): SteamAppOverview {
  const mapping = getMappingsSnapshot().find((entry) => Number(entry.shortcutAppId) === overview.appid);
  const appId = mapping ? parseSteamAppId(mapping.steamAppId) : null;
  if (appId === null) return overview;
  const source = window.appStore.GetAppOverviewByAppID(overview.appid);
  if (!(source as (SteamAppOverview & { BIsShortcut?: () => boolean }) | null)?.BIsShortcut?.()) return overview;

  // Shadow only artwork fields. Inherited Steam fields and the source overview remain intact.
  const fields: Partial<SteamAppOverview> = {
    appid: appId,
    local_cache_version: 0,
    library_capsule_filename: undefined,
    header_filename: undefined,
    rt_store_asset_mtime: 0,
    ...getMappedArtworkMetadata(appId)
  };
  const mapped = Object.create(
    overview,
    Object.fromEntries(Object.entries(fields).map(([key, value]) => [key, { value, configurable: true }]))
  ) as SteamAppOverview;
  return setShortcutArtworkSource(mapped, source);
}

/**
 * Installs the custom-image helper wrappers, retrying on later renders when Steam has not
 * defined the helpers yet. A cold first load can otherwise skip installation silently and leave
 * mapped pages resolving official artwork where shortcut custom artwork exists.
 */
export function ensureShortcutCustomArtworkPatch(): void {
  if (artworkPatchCleanup) return;

  const appStore = window.appStore as unknown as AppStoreWithCustomArtwork;
  const patchedHelpers: Array<{
    name: CustomArtworkHelperName;
    helper: CustomArtworkHelper;
    original: CustomArtworkHelper;
  }> = [];

  // Validate before installing, so a lazy helper cannot leave partially installed wrappers.
  if (CUSTOM_ARTWORK_HELPERS.some((name) => typeof appStore[name] !== 'function')) {
    if (!didWarnArtworkHelpersMissing) {
      didWarnArtworkHelpersMissing = true;
      console.warn(`${LOG_PREFIX} Steam custom artwork helpers are not ready yet, will retry on next render`);
    }
    return;
  }
  for (const name of CUSTOM_ARTWORK_HELPERS) {
    const currentHelper = appStore[name];
    if (typeof currentHelper !== 'function') continue;

    const originalHelper = getPatchMarker(currentHelper)?.original ?? currentHelper;
    const patchedHelper: CustomArtworkHelper = function (overview) {
      const images = originalHelper.call(appStore, getArtworkSource(appStore, overview) ?? overview);
      // Native shortcut cards only consult the custom portrait helper. Supply official art
      // after custom art without changing their app type or their artwork customization target.
      const mapped = name === 'GetCustomVerticalCapsuleURLs' ? artworkOverview(overview) : overview;
      return mapped !== overview && mapped.library_capsule_filename
        ? [...images, appStore.GetVerticalCapsuleURLForApp(mapped)]
        : images;
    };

    Object.defineProperty(patchedHelper, CUSTOM_ARTWORK_PATCH_MARKER, {
      value: { original: originalHelper }
    });

    appStore[name] = patchedHelper;
    patchedHelpers.push({ name, helper: patchedHelper, original: originalHelper });
  }
  didWarnArtworkHelpersMissing = false;

  const resolverCleanups: Array<() => void> = [];
  const detailsStore = window.appDetailsStore as unknown as ArtworkStore;
  for (const name of ['GetHeaderImages', 'GetHeroImages', 'GetLogoImages']) {
    const original = detailsStore?.[name];
    if (typeof original !== 'function') continue;
    const wrapped: ArtworkResolver = function (this: unknown, overview, ...args) {
      return original.call(this, artworkOverview(overview), ...args);
    };
    detailsStore[name] = wrapped;
    resolverCleanups.push(() => {
      if (detailsStore[name] === wrapped) detailsStore[name] = original;
    });
  }

  artworkPatchCleanup = () => {
    resolverCleanups.reverse().forEach((cleanup) => cleanup());
    for (const { name, helper, original } of patchedHelpers) {
      if (appStore[name] === helper) appStore[name] = original;
    }
  };
}

/** Installs artwork resolution and warms native assets when mappings hydrate or change. */
export function installShortcutCustomArtworkPatch(): () => void {
  const requested = new Set<number>();
  const warmArtwork = () => {
    ensureShortcutCustomArtworkPatch();
    const cache = (window as unknown as { StoreItemCache?: ArtworkStoreItemCache }).StoreItemCache;
    if (!cache) return;
    for (const mapping of getMappingsSnapshot()) {
      const appId = parseSteamAppId(mapping.steamAppId);
      if (appId === null || requested.has(appId)) continue;
      requested.add(appId);
      void Promise.all([
        cache.HintLoadStoreApps([appId], { include_assets: true }),
        requestSharedMappedAppDetails(appId)
      ]).catch((error: unknown) => {
        requested.delete(appId);
        console.warn(`${LOG_PREFIX} could not load mapped artwork`, error);
      });
    }
  };
  const unsubscribe = subscribeBackendState(warmArtwork);
  warmArtwork();
  return () => {
    unsubscribe();
    artworkPatchCleanup?.();
    artworkPatchCleanup = undefined;
  };
}
