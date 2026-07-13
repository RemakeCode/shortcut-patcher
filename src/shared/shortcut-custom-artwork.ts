/**
 * Routes Steam's custom-library artwork for mapped shortcut views back to the shortcut.
 *
 * Steam's native custom-image helpers derive URLs from an overview's `appid`. Mapped views
 * deliberately replace that ID with a Steam app ID for content, while the user's SteamGrid
 * files remain keyed by the shortcut ID. This module preserves that artwork identity only for
 * custom asset resolution; all mapped content and navigation continue using the Steam app ID.
 */
import type { SteamAppOverview } from '@decky/ui/dist/globals/steam-client/App';

interface ArtworkSourceMarker {
  sourceOverview?: SteamAppOverview;
  useOfficialArtwork?: boolean;
}

interface StoredShortcutMapping {
  shortcutAppId?: unknown;
  steamAppId?: unknown;
}

interface ArtworkAwareOverview extends SteamAppOverview {
  subscribed_to?: boolean;
}

type CustomArtworkHelperName =
  'GetCustomVerticalCapsuleURLs' | 'GetCustomLandcapeImageURLs' | 'GetCustomHeroImageURLs' | 'GetCustomLogoImageURLs';

type CustomArtworkHelper = (overview: SteamAppOverview) => string[];

interface AppStoreWithCustomArtwork extends Record<CustomArtworkHelperName, CustomArtworkHelper | undefined> {
  GetAppOverviewByAppID(appId: number): SteamAppOverview | null;
}

interface CustomArtworkPatchMarker {
  original: CustomArtworkHelper;
}

const ARTWORK_SOURCE_MARKER = Symbol.for('game-shortcut-patcher.shortcut-artwork-source');
const CUSTOM_ARTWORK_PATCH_MARKER = Symbol.for('game-shortcut-patcher.custom-artwork-helper');
const MAPPINGS_STORAGE_KEY = 'game-shortcut-patcher.mappings';
const CUSTOM_ARTWORK_HELPERS: CustomArtworkHelperName[] = [
  'GetCustomVerticalCapsuleURLs',
  'GetCustomLandcapeImageURLs',
  'GetCustomHeroImageURLs',
  'GetCustomLogoImageURLs'
];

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

/** Explicitly opts a mapped overview out of the localStorage shortcut-artwork fallback. */
export function useOfficialArtworkSource<T extends SteamAppOverview>(mappedOverview: T): T {
  Object.defineProperty(mappedOverview, ARTWORK_SOURCE_MARKER, {
    configurable: false,
    enumerable: false,
    value: { useOfficialArtwork: true },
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

  try {
    const rawMappings = localStorage.getItem(MAPPINGS_STORAGE_KEY);
    const mappings = rawMappings ? (JSON.parse(rawMappings) as StoredShortcutMapping[]) : [];
    const sourceAppId = Array.isArray(mappings)
      ? mappings.find((mapping) => Number(mapping.steamAppId) === overview.appid)?.shortcutAppId
      : undefined;
    const sourceOverview = appStore.GetAppOverviewByAppID(Number(sourceAppId));
    return hasCustomArtwork(sourceOverview) ? sourceOverview : undefined;
  } catch {
    return undefined;
  }
}

/** Finds custom artwork from an explicit marker first, then from persisted mappings across CEF contexts. */
function getArtworkSource(
  appStore: AppStoreWithCustomArtwork,
  overview: SteamAppOverview
): SteamAppOverview | undefined {
  const marker = getArtworkMarker(overview);
  if (marker?.useOfficialArtwork) return undefined;
  if (hasCustomArtwork(marker?.sourceOverview)) return marker.sourceOverview;
  return getMappedShortcutArtworkSource(appStore, overview);
}

function getPatchMarker(helper: CustomArtworkHelper): CustomArtworkPatchMarker | undefined {
  return (helper as CustomArtworkHelper & { [key: symbol]: CustomArtworkPatchMarker | undefined })[
    CUSTOM_ARTWORK_PATCH_MARKER
  ];
}

/**
 * Wraps only Steam's custom-image helpers. Official image resolution is left entirely to Steam,
 * and every wrapper delegates unchanged unless a mapped non-owned shortcut has custom artwork.
 */
export function installShortcutCustomArtworkPatch(): () => void {
  const appStore = window.appStore as unknown as AppStoreWithCustomArtwork;
  const patchedHelpers: Array<{
    name: CustomArtworkHelperName;
    helper: CustomArtworkHelper;
    original: CustomArtworkHelper;
  }> = [];

  for (const name of CUSTOM_ARTWORK_HELPERS) {
    const currentHelper = appStore[name];
    if (typeof currentHelper !== 'function') continue;

    const originalHelper = getPatchMarker(currentHelper)?.original ?? currentHelper;
    const patchedHelper: CustomArtworkHelper = function (overview) {
      return originalHelper.call(appStore, getArtworkSource(appStore, overview) ?? overview);
    };

    Object.defineProperty(patchedHelper, CUSTOM_ARTWORK_PATCH_MARKER, {
      value: { original: originalHelper }
    });

    appStore[name] = patchedHelper;
    patchedHelpers.push({ name, helper: patchedHelper, original: originalHelper });
  }

  return () => {
    for (const { name, helper, original } of patchedHelpers) {
      if (appStore[name] === helper) appStore[name] = original;
    }
  };
}
