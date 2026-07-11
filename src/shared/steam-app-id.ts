const MAX_STEAM_APP_ID = 0xffffffff;

export function parseSteamAppId(value?: string): number | null {
  if (!value || !/^\d+$/.test(value)) return null;

  const appId = Number(value);
  return Number.isSafeInteger(appId) && appId > 0 && appId <= MAX_STEAM_APP_ID ? appId : null;
}
