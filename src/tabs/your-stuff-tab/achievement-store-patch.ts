/**
 * Patches Steam's appDetailsStore with a session-scoped mapped achievement override.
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

/** Detects Steam-owned achievement data that must take precedence over the public fallback. */
export function hasPopulatedNativeAchievementData(appId: number): boolean {
  const appDetailsStore = window.appDetailsStore as unknown as AppDetailsStoreWithDetails;
  const achievements = appDetailsStore.GetAppDetails(appId)?.achievements;
  if (!achievements || getNativeAchievementMarker(achievements)) return false;

  return (
    achievements.nTotal > 0 ||
    achievements.nAchieved > 0 ||
    achievements.vecHighlight.length > 0 ||
    achievements.vecUnachieved.length > 0 ||
    achievements.vecAchievedHidden.length > 0
  );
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

  const existingMarker = getNativeAchievementMarker(achievements);
  if (existingMarker) {
    if (details.achievements !== achievements) details.achievements = achievements;
    return;
  }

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

/** Restores one mapped details entry when it must defer back to Steam's native achievement state. */
export function clearNativeAchievementDataForApp(appId: number): void {
  const originalState = originalAchievementStates.get(appId);
  if (!originalState) return;

  const currentAchievements = originalState.details.achievements;
  const marker = currentAchievements && getNativeAchievementMarker(currentAchievements);
  if (marker?.originalAchievements === originalState.achievements) {
    originalState.details.achievements = originalState.achievements;
  }
  originalAchievementStates.delete(appId);
}

/** Restores every overridden observable value during plugin teardown. */
export function clearNativeAchievementData(): void {
  for (const { details, achievements } of originalAchievementStates.values()) {
    const marker = details.achievements && getNativeAchievementMarker(details.achievements);
    if (marker?.originalAchievements === achievements) details.achievements = achievements;
  }

  originalAchievementStates.clear();
}
