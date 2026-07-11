/**
 * Owns the session-scoped achievement override installed in Steam's appDetailsStore.
 *
 * The marker distinguishes plugin data from genuine Steam data, survives Decky bundle
 * replacement in the same realm, and retains everything required to restore the original
 * MobX observable value without replacing its property descriptor.
 */
import type { AppAchievement, AppDetails } from '@decky/ui/dist/globals/steam-client/App';

interface AppDetailsStoreWithDetails {
  GetAppDetails(appId: number): AppDetails | null;
}

interface OriginalAchievementState {
  details: AppDetails;
  achievements: AppDetails['achievements'];
}

interface NativeAchievementMarker {
  originalAchievements: AppDetails['achievements'];
  routeAchievements?: AppAchievement[];
}

const NATIVE_ACHIEVEMENT_MARKER = Symbol.for('game-shortcut-patcher.native-achievements');
const originalAchievementStates = new Map<number, OriginalAchievementState>();

function getNativeAchievementMarker(achievements: AppDetails['achievements']): NativeAchievementMarker | undefined {
  return (achievements as unknown as { [key: symbol]: NativeAchievementMarker | undefined })[NATIVE_ACHIEVEMENT_MARKER];
}

export function hasNativeAchievementData(appId: number): boolean {
  if (originalAchievementStates.has(appId)) return true;

  const appDetailsStore = window.appDetailsStore as unknown as AppDetailsStoreWithDetails;
  const details = appDetailsStore.GetAppDetails(appId);
  return Boolean(details && getNativeAchievementMarker(details.achievements));
}

/** Installs adapted data through Steam's existing MobX setter and records its original value. */
export function setNativeAchievementData(
  appId: number,
  achievements: AppDetails['achievements'],
  routeAchievements: AppAchievement[]
): void {
  const appDetailsStore = window.appDetailsStore as unknown as AppDetailsStoreWithDetails;
  const details = appDetailsStore.GetAppDetails(appId);
  if (!details) throw new Error(`Mapped app details are unavailable for ${appId}`);

  const inheritedOriginalAchievements = getNativeAchievementMarker(details.achievements)?.originalAchievements;
  if (!originalAchievementStates.has(appId)) {
    originalAchievementStates.set(appId, {
      details,
      achievements: inheritedOriginalAchievements ?? details.achievements
    });
  }

  const originalAchievements = originalAchievementStates.get(appId)?.achievements ?? details.achievements;
  Object.defineProperty(achievements, NATIVE_ACHIEVEMENT_MARKER, {
    configurable: false,
    enumerable: false,
    value: { originalAchievements, routeAchievements },
    writable: false
  });
  details.achievements = achievements;
}

/** Returns only plugin-owned achievement data, never an ordinary Steam collection. */
export function getNativeAchievementData(appId: number): AppDetails['achievements'] | undefined {
  const appDetailsStore = window.appDetailsStore as unknown as AppDetailsStoreWithDetails;
  const achievements = appDetailsStore.GetAppDetails(appId)?.achievements;
  return achievements && getNativeAchievementMarker(achievements) ? achievements : undefined;
}

/** Returns the complete route payload, including locked hidden achievements omitted from the summary. */
export function getNativeAchievementRouteData(appId: number): AppAchievement[] | undefined {
  const appDetailsStore = window.appDetailsStore as unknown as AppDetailsStoreWithDetails;
  const achievements = appDetailsStore.GetAppDetails(appId)?.achievements;
  return achievements ? getNativeAchievementMarker(achievements)?.routeAchievements : undefined;
}

/** Restores every overridden observable value during plugin teardown. */
export function clearNativeAchievementData(): void {
  for (const { details, achievements } of originalAchievementStates.values()) {
    details.achievements = achievements;
  }

  originalAchievementStates.clear();
}
