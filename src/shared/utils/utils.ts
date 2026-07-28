import type { SteamAppOverview } from '@decky/ui/dist/globals/steam-client/App';

const MAX_STEAM_APP_ID = 0xffffffff;

/** Runtime-free values from Steam's EAppType enum. */
export const STEAM_APP_TYPE_GAME = 1 satisfies SteamAppOverview['app_type'];
export const STEAM_APP_TYPE_SHORTCUT = 1_073_741_824 satisfies SteamAppOverview['app_type'];

/** Parses a persisted decimal Steam app ID and rejects invalid or out-of-range values. */
export function parseSteamAppId(value?: string): number | null {
  if (!value || !/^\d+$/.test(value)) return null;

  const appId = Number(value);
  return Number.isSafeInteger(appId) && appId > 0 && appId <= MAX_STEAM_APP_ID ? appId : null;
}

/** Normalizes an unknown numeric value while retaining a caller-provided fallback. */
export function getNumber(value: unknown, fallback = 0): number {
  const number = typeof value === 'number' ? value : typeof value === 'string' ? Number(value) : Number.NaN;
  return Number.isFinite(number) ? number : fallback;
}

/** Returns source text only for callable values used in Steam webpack discovery. */
export function getFunctionSource(value: unknown): string {
  return typeof value === 'function' ? Function.prototype.toString.call(value) : '';
}
