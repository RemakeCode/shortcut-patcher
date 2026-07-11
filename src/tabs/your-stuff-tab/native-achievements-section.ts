/**
 * Discovers Steam's native App Details achievement summary component.
 * Resolution prefers stable source markers and retains a current-build export signature as a fallback.
 */
import type { ElementType } from 'react';
import { findModule, findModuleDetailsByExport } from '@decky/ui';
import type { AppDetails } from '@decky/ui/dist/globals/steam-client/App';

const LOG_PREFIX = '[Game Shortcut Patcher][Native Achievements]';

export interface NativeAchievementsSectionProps {
  details: AppDetails;
}

type NativeAchievementsSection = ElementType<NativeAchievementsSectionProps>;

let cachedNativeAchievementsSection: NativeAchievementsSection | undefined;
let didWarnAboutResolution = false;

function getComponentSource(value: unknown): string {
  if (typeof value === 'function') return value.toString();
  if (!value || typeof value !== 'object') return '';

  const type = (value as { type?: unknown }).type;
  return typeof type === 'function' ? type.toString() : '';
}

function looksLikeNativeAchievementsSection(value: unknown): value is NativeAchievementsSection {
  const source = getComponentSource(value);
  return source.includes('BasicAppDetailsAchievementsSection') && source.includes('GetAchievements');
}

function looksLikeNativeAchievementsModule(value: unknown): value is { Jq: NativeAchievementsSection } {
  if (!value || typeof value !== 'object') return false;

  const exports = value as Record<string, unknown>;
  return ['Jq', 'Qv', 'Tv', 'hs', 'pr', 'tm'].every((key) => key in exports) && typeof exports.Jq !== 'undefined';
}

/**
 * Resolves Steam's native App Details achievement section without depending on
 * its minified export name. The section reads the mapped details-store cache.
 */
export function resolveNativeAchievementsSection(): NativeAchievementsSection | undefined {
  if (cachedNativeAchievementsSection) return cachedNativeAchievementsSection;

  const [, sourceMatchedSection] = findModuleDetailsByExport(looksLikeNativeAchievementsSection);
  const signatureMatchedSection = findModule(looksLikeNativeAchievementsModule)?.Jq;
  const nativeAchievementsSection = sourceMatchedSection ?? signatureMatchedSection;
  if (!nativeAchievementsSection) {
    if (!didWarnAboutResolution) {
      didWarnAboutResolution = true;
      console.warn(`${LOG_PREFIX} Steam achievement section was not found`);
    }
    return undefined;
  }

  cachedNativeAchievementsSection = nativeAchievementsSection;
  return cachedNativeAchievementsSection;
}
