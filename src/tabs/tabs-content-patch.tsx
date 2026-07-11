import { type ComponentType, type Context, type ReactNode, useContext } from 'react';
import { findModuleByExport, ReactRouter } from '@decky/ui';
import { tabContentRegistry, type ReplaceableTabId } from '@/tabs/tab-registry';

const LOG_PREFIX = '[Game Shortcut Patcher][Tabs Content Patch]';

interface RouterContextValue {
  location?: {
    pathname?: string;
  };
}

interface SteamTabsProps extends Record<string, unknown> {
  tabs?: SteamTab[];
}

interface SteamTab extends Record<string, unknown> {
  id?: unknown;
  content?: ReactNode;
}

interface SteamTabsCandidate {
  type?: ComponentType<SteamTabsProps> & PatchComponentMetadata;
  [key: string]: unknown;
}

interface PatchComponentMetadata {
  __gameShortcutPatcherTabsPatchOriginalType?: ComponentType<SteamTabsProps>;
}

interface WrappedCandidate {
  candidate: SteamTabsCandidate;
  originalType: ComponentType<SteamTabsProps>;
}

/**
 * Finds Steam's React Router context so the patched Tabs component can read the
 * current App Details pathname while rendering inside Steam's React tree.
 */
function findRouterCtx(): Context<RouterContextValue> | null {
  // Decky exposes ReactRouter as a discovered Steam webpack module, so the router context
  // is not available as a named export. Locate it by the displayName Steam assigns to it.
  const rr = ReactRouter as Record<string, unknown>;
  for (const key of Object.keys(rr)) {
    const val = rr[key] as Record<string, unknown> | null;
    if (val && typeof val === 'object' && (val as any)?.displayName === 'Router' && (val as any)?.Provider) {
      return val as unknown as Context<RouterContextValue>;
    }
  }
  return null;
}

function getSource(value: unknown): string {
  return typeof value === 'function' ? value.toString() : '';
}

/**
 * Identifies the Steam Tabs webpack export by matching stable strings in the
 * function source. This is used to find the module that renders App Details tabs.
 */
function looksLikeSteamTabsExport(value: unknown): boolean {
  // Steam's internal Tabs component is not exported by name. These source markers match
  // the same Tabs implementation used by App Details without relying on minified names.
  const source = getSource(value);
  return source.includes('.TabRowTabs') && source.includes('activeTab:');
}

/**
 * Narrows a Steam module export to component objects whose `type` can be wrapped.
 */
function looksLikeSteamTabsCandidate(value: unknown): value is SteamTabsCandidate {
  if (!value || typeof value !== 'object') return false;

  const typeSource = getSource((value as SteamTabsCandidate).type);
  return typeSource.includes('(function()') || looksLikeSteamTabsExport((value as SteamTabsCandidate).type);
}

function getAppIdFromPathname(pathname: string): string | null {
  return pathname.match(/\/library\/app\/(\d+)/)?.[1] ?? null;
}

/**
 * Checks Steam's app overview store to determine whether an app id is a non-Steam shortcut.
 */
function isShortcutApp(appid: string | null): boolean {
  if (!appid) return false;

  const appIdNum = Number(appid);
  if (!appIdNum || Number.isNaN(appIdNum)) return false;

  const overview = window.appStore.GetAppOverviewByAppID(appIdNum);
  const shortcutOverview = overview as { BIsShortcut?: () => boolean } | null;

  return shortcutOverview?.BIsShortcut?.() ?? false;
}

/**
 * Returns the registered replacement id for a Steam tab, or null when the tab should stay untouched.
 */
function getReplaceableTabId(tab: SteamTab): ReplaceableTabId | null {
  return typeof tab.id === 'string' && Object.prototype.hasOwnProperty.call(tabContentRegistry, tab.id)
    ? (tab.id as ReplaceableTabId)
    : null;
}

/**
 * Builds a new Steam tabs array with registered tab content replaced by plugin content.
 * Returns null when none of the tabs have registered replacements.
 */
function getPatchedTabs(tabs: SteamTab[], appid: string): SteamTab[] | null {
  // Preserve Steam's tab objects unless a tab is explicitly registered for replacement.
  // Returning null lets the caller avoid passing a new tabs array when nothing changed.
  let didPatch = false;

  const patchedTabs = tabs.map((tab) => {
    const replaceableTabId = getReplaceableTabId(tab);
    if (!replaceableTabId) return tab;

    const ContentComponent = tabContentRegistry[replaceableTabId];

    didPatch = true;

    return {
      ...tab,
      content: <ContentComponent appid={appid} originalContent={tab.content} />
    };
  });

  return didPatch ? patchedTabs : null;
}

/**
 * Installs a wrapper around Steam's Tabs component and returns an uninstall function.
 * The wrapper only modifies shortcut App Details tabs and replaces each registered
 * tab's `content` prop with the plugin-provided React component.
 */
export function installSteamTabsContentPatch(): () => void {
  // This intentionally patches Steam's Tabs component instead of using routerHook.addPatch:
  // the route patch is too broad, while Tabs exposes the exact tab.content field we need.
  const RouterCtx = findRouterCtx();
  const tabsModule = findModuleByExport(looksLikeSteamTabsExport);

  if (!tabsModule || typeof tabsModule !== 'object') {
    console.warn(`${LOG_PREFIX} Steam Tabs module not found`);
    return () => undefined;
  }

  const candidates = Object.values(tabsModule as Record<string, unknown>).filter(looksLikeSteamTabsCandidate);
  const wrappedCandidates: WrappedCandidate[] = [];

  for (const candidate of candidates) {
    const currentType = candidate.type;

    if (typeof currentType !== 'function') continue;

    const originalType = currentType.__gameShortcutPatcherTabsPatchOriginalType ?? currentType;

    // Wrap the Steam Tabs renderer, but only alter props for shortcut App Details pages.
    // All other Tabs usages render through to Steam unchanged.
    const PatchedSteamTabs: ComponentType<SteamTabsProps> & PatchComponentMetadata = (props) => {
      const routerValue = RouterCtx ? useContext(RouterCtx) : undefined;
      // Steam's window.location can lag behind the rendered route or include a /routes prefix,
      // so prefer Router context for the App Details pathname and only fall back if unavailable.
      const pathname = routerValue?.location?.pathname ?? window.location?.pathname ?? '';
      const appid = getAppIdFromPathname(pathname);
      const tabs = props.tabs;

      if (!Array.isArray(tabs) || !appid) {
        const OriginalType = originalType;
        return <OriginalType {...props} />;
      }

      if (!isShortcutApp(appid)) {
        const OriginalType = originalType;
        return <OriginalType {...props} />;
      }

      const patchedTabs = getPatchedTabs(tabs, appid);
      if (!patchedTabs) {
        const OriginalType = originalType;
        return <OriginalType {...props} />;
      }

      const OriginalType = originalType;
      return <OriginalType {...props} tabs={patchedTabs} />;
    };

    PatchedSteamTabs.displayName = 'GameShortcutPatcherTabsContentPatch';
    PatchedSteamTabs.__gameShortcutPatcherTabsPatchOriginalType = originalType;

    candidate.type = PatchedSteamTabs;
    wrappedCandidates.push({ candidate, originalType });
  }

  if (wrappedCandidates.length === 0) {
    console.warn(`${LOG_PREFIX} no wrappable Steam Tabs candidates found`);
  }

  return () => {
    // Restore the original Steam component types when Decky unloads/reloads the plugin.
    for (const { candidate, originalType } of wrappedCandidates) {
      candidate.type = originalType;
    }
  };
}
