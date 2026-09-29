/**
 * Shared utility for mapped hardware compatibility data.
 *
 * GameInfo's compatibility badges read `steam_hw_compat_category_packed` on the overview, which a
 * shortcut overview never carries. Steam's own store client fetches the reviewed categories from a
 * public, keyless endpoint, so mapped pages can present the genuine reviewed status without an ACF.
 * Bit layout mirrors Steam's native overview getters: deck `packed & 3`, os `packed >> 4 & 3`,
 * machine `packed >> 6 & 3`, frame `packed >> 8 & 3`.
 */
import { Fetcher } from '@/shared/fetcher';

const COMPAT_REPORT_URL = 'https://store.steampowered.com/saleaction/ajaxgetdeckappcompatibilityreport';
const REQUEST_TIMEOUT_MS = 10_000;
const fetcher = new Fetcher();

interface CompatReportResponse {
  success?: unknown;
  results?: {
    appid?: unknown;
    resolved_category?: unknown;
    steamos_resolved_category?: unknown;
    machine_resolved_category?: unknown;
    frame_resolved_category?: unknown;
  };
}

export interface MappedCompatCategories {
  deck: number;
  os: number;
  machine: number;
  frame: number;
}

function toCategory(value: unknown): number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= 3 ? value : 0;
}

/** Packs reviewed categories into Steam's native `steam_hw_compat_category_packed` layout. */
export function packCompatCategories(categories: MappedCompatCategories): number {
  return (
    (categories.deck & 3) | ((categories.os & 3) << 4) | ((categories.machine & 3) << 6) | ((categories.frame & 3) << 8)
  );
}

async function requestMappedCompatCategories(appId: number): Promise<MappedCompatCategories> {
  const payload = await Promise.race([
    fetcher.get<CompatReportResponse>(`${COMPAT_REPORT_URL}?nAppID=${appId}&l=english&cc=US`),
    new Promise<never>((_, reject) => {
      window.setTimeout(
        () => reject(new Error(`Timed out while loading compat data for ${appId}`)),
        REQUEST_TIMEOUT_MS
      );
    })
  ]);

  if (payload.success !== 1 || !payload.results || payload.results.appid !== appId) {
    throw new Error(`Compat report for ${appId} was unavailable`);
  }

  return {
    deck: toCategory(payload.results.resolved_category),
    os: toCategory(payload.results.steamos_resolved_category),
    machine: toCategory(payload.results.machine_resolved_category),
    frame: toCategory(payload.results.frame_resolved_category)
  };
}

/**
 * Session-shared compat requests so parallel triggers and remounts attach to the ongoing load
 * instead of restarting it. Rejected requests are evicted so later callers retry.
 */
const sharedCompatRequests = new Map<number, Promise<MappedCompatCategories>>();

export function requestSharedMappedCompat(appId: number): Promise<MappedCompatCategories> {
  const cachedRequest = sharedCompatRequests.get(appId);
  if (cachedRequest) return cachedRequest;

  const request = requestMappedCompatCategories(appId).catch((error: unknown) => {
    if (sharedCompatRequests.get(appId) === request) sharedCompatRequests.delete(appId);
    throw error;
  });
  sharedCompatRequests.set(appId, request);
  return request;
}
