/** Shared utility for mapped app overviews that never mutates Steam's global store or source shortcut. */
import type { AppDetails, SteamAppOverview } from '@decky/ui/dist/globals/steam-client/App';
import { setShortcutArtworkSource, useOfficialArtworkSource } from '@/shared/shortcut-custom-artwork';
import type { ShortcutPlaytimeSnapshot } from '@/shared/shortcut-playtime';
import { STEAM_APP_TYPE_GAME } from '@/shared/utils/utils';

interface MappedAppOverviewOptions {
  communityIconHash?: string;
  compatPacked?: number;
  preserveShortcutArtwork?: boolean;
  shortcutPlaytime?: ShortcutPlaytimeSnapshot;
  storeCategoryIds?: number[];
}

interface NativeStoreItemAssets {
  GetCommunityIconURL(): string;
}

interface NativeStoreItem {
  GetAssets(): NativeStoreItemAssets | undefined;
  GetStoreCategories_Controller?(): number[];
  GetStoreCategories_Features?(): number[];
  GetStoreCategories_SupportedPlayers?(): number[];
}

interface NativeStoreItemCache {
  GetApp(appId: number): NativeStoreItem | undefined;
  HintLoadStoreApps(appIds: number[], request: { include_assets: boolean }): Promise<unknown>;
}

const STORE_ITEM_TIMEOUT_MS = 10_000;

export interface MappedStoreMetadata {
  communityIconHash?: string;
  storeCategoryIds: number[];
}

export function createPreservedAppOverview<T extends SteamAppOverview>(overview: T, playtime: number): T {
  const preservedOverview = Object.create(
    Object.getPrototypeOf(overview),
    Object.getOwnPropertyDescriptors(overview)
  ) as T;
  if (Number.isSafeInteger(playtime) && playtime > 0 && !(overview.minutes_playtime_forever > 0)) {
    preservedOverview.minutes_playtime_forever = playtime;
  }
  return preservedOverview;
}

function getStoreItemCache(): NativeStoreItemCache | undefined {
  return (window as unknown as { StoreItemCache?: NativeStoreItemCache }).StoreItemCache;
}

/** Loads mapped Store metadata through Steam's native cache without adding a second data source. */
export async function requestMappedStoreMetadata(appId: number): Promise<MappedStoreMetadata> {
  const cache = getStoreItemCache();
  if (!cache) return { storeCategoryIds: [] };

  await Promise.race([
    cache.HintLoadStoreApps([appId], { include_assets: true }),
    new Promise<never>((_, reject) => {
      window.setTimeout(() => reject(new Error(`Timed out while loading mapped icon ${appId}`)), STORE_ITEM_TIMEOUT_MS);
    })
  ]);

  const item = cache.GetApp(appId);
  const iconUrl = item?.GetAssets()?.GetCommunityIconURL();
  const match = iconUrl?.match(/\/apps\/(\d+)\/([a-f0-9]{40})(?:_full)?\.(?:jpg|png)(?:[?#]|$)/i);
  const communityIconHash = Number(match?.[1]) === appId ? match?.[2] : undefined;
  const storeCategoryIds = Array.from(
    new Set([
      ...(item?.GetStoreCategories_SupportedPlayers?.() ?? []),
      ...(item?.GetStoreCategories_Features?.() ?? []),
      ...(item?.GetStoreCategories_Controller?.() ?? [])
    ])
  ).filter((categoryId) => Number.isSafeInteger(categoryId) && categoryId > 0);

  return { communityIconHash, storeCategoryIds };
}

/**
 * Session-shared Store metadata requests so parallel triggers and remounts attach to the ongoing
 * load instead of restarting it. Rejected requests are evicted so later callers retry.
 */
const sharedStoreMetadataRequests = new Map<number, Promise<MappedStoreMetadata>>();

export function requestSharedMappedStoreMetadata(appId: number): Promise<MappedStoreMetadata> {
  const cachedRequest = sharedStoreMetadataRequests.get(appId);
  if (cachedRequest) return cachedRequest;

  const request = requestMappedStoreMetadata(appId).catch((error: unknown) => {
    if (sharedStoreMetadataRequests.get(appId) === request) sharedStoreMetadataRequests.delete(appId);
    throw error;
  });
  sharedStoreMetadataRequests.set(appId, request);
  return request;
}

export function createMappedAppOverview<T extends SteamAppOverview>(
  sourceOverview: T,
  details: AppDetails,
  {
    communityIconHash,
    compatPacked,
    preserveShortcutArtwork = true,
    shortcutPlaytime,
    storeCategoryIds
  }: MappedAppOverviewOptions = {}
): T {
  const mappedOverview = Object.create(
    Object.getPrototypeOf(sourceOverview),
    Object.getOwnPropertyDescriptors(sourceOverview)
  ) as T;

  Object.assign(mappedOverview, {
    appid: details.unAppID,
    display_name: details.strDisplayName,
    sort_as: details.strDisplayName.toLocaleLowerCase(),
    app_type: STEAM_APP_TYPE_GAME,
    canonicalAppType: STEAM_APP_TYPE_GAME,
    visible_in_game_list: false,
    subscribed_to: details.bIsSubscribedTo,
    minutes_playtime_forever: shortcutPlaytime?.minutesForever ?? details.nPlaytimeForever,
    ...(shortcutPlaytime ? { minutes_playtime_last_two_weeks: shortcutPlaytime.minutesLastTwoWeeks } : {}),
    rt_last_time_played: details.rtLastTimePlayed,
    rt_recent_activity_time: details.rtLastTimePlayed,
    ...(storeCategoryIds ? { m_setStoreCategories: new Set(storeCategoryIds) } : {}),
    // Reviewed hardware compatibility for GameInfo's badges. A shortcut overview never carries
    // this packed field, so without it every mapped page renders the Unknown badge.
    ...(compatPacked ? { steam_hw_compat_category_packed: compatPacked } : {}),
    ...(communityIconHash
      ? {
          icon_hash: communityIconHash,
          icon_data: undefined,
          icon_data_format: undefined
        }
      : {}),
    // This clone begins with shortcut fields. An official-artwork consumer must not inherit the
    // shortcut's custom-image timestamp, or Steam will still attempt custom mapped-ID URLs.
    ...(preserveShortcutArtwork ? {} : { rt_custom_image_mtime: 0 })
  });

  return preserveShortcutArtwork
    ? setShortcutArtworkSource(mappedOverview, sourceOverview)
    : useOfficialArtworkSource(mappedOverview);
}
