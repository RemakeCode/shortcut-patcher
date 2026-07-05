import {
  Children,
  isValidElement,
  type ComponentType,
  type Context,
  type ReactNode,
  useContext,
  useEffect,
  useRef
} from 'react';
import { findModuleByExport, ReactRouter } from '@decky/ui';
import { tabContentRegistry, type ReplaceableTabId } from '@/tabs/tab-registry';

const LOG_PREFIX = '[Game Shortcut Patcher][Tabs Content Patch]';
const COMMUNITY_DISCOVERY_LOG_LIMIT = 3;
const COMMUNITY_DISCOVERY_MAX_DEPTH = 5;
const COMMUNITY_DISCOVERY_MAX_CHILDREN = 6;
const COMMUNITY_DOM_DISCOVERY_LOG_LIMIT = 6;
const COMMUNITY_DOM_DISCOVERY_MAX_DEPTH = 6;
const COMMUNITY_DOM_DISCOVERY_MAX_CHILDREN = 12;
const COMMUNITY_DOM_DISCOVERY_OBSERVE_MS = 10000;

let communityDiscoveryLogCount = 0;
let communityDomDiscoveryLogCount = 0;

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
  content?: unknown;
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

interface ReactTreeSummary {
  type: string;
  key?: string;
  className?: string;
  id?: string;
  role?: string;
  styleKeys?: string[];
  propKeys?: string[];
  childCount?: number;
  children?: ReactTreeSummary[];
  value?: string;
  truncatedChildren?: number;
}

interface DomTreeSummary {
  tagName: string;
  id?: string;
  className?: string;
  role?: string;
  ariaLabel?: string;
  dataKeys?: string[];
  text?: string;
  childElementCount: number;
  children?: DomTreeSummary[];
  truncatedChildren?: number;
}

interface DomAncestorSummary {
  tagName: string;
  id?: string;
  className?: string;
  role?: string;
  childElementCount: number;
  childIndex: number;
}

interface DomElementSummary {
  tagName: string;
  id?: string;
  className?: string;
  role?: string;
  ariaLabel?: string;
  text?: string;
  href?: string;
  src?: string;
  childElementCount: number;
}

interface CommunityDomLandmarks {
  regions: DomElementSummary[];
  headings: DomElementSummary[];
  images: DomElementSummary[];
  links: DomElementSummary[];
  buttons: DomElementSummary[];
  focusables: DomElementSummary[];
  panelLikeElements: DomElementSummary[];
}

interface CommunityDomRichness {
  imageCount: number;
  linkCount: number;
  focusableCount: number;
  panelLikeCount: number;
  textLength: number;
  isRich: boolean;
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

function isCommunityTabRoute(pathname: string): boolean {
  return /\/library\/app\/\d+\/tab\/Community(?:\/|$)/.test(pathname);
}

function getReactElementTypeName(type: unknown): string {
  if (typeof type === 'string') return type;
  if (typeof type === 'function') {
    const component = type as { displayName?: string; name?: string };
    return component.displayName || component.name || 'anonymous-function';
  }

  if (type && typeof type === 'object') {
    const typedObject = type as { displayName?: unknown; name?: unknown; $$typeof?: unknown };
    if (typeof typedObject.displayName === 'string') return typedObject.displayName;
    if (typeof typedObject.name === 'string') return typedObject.name;
    if (typeof typedObject.$$typeof === 'symbol')
      return typedObject.$$typeof.description ?? typedObject.$$typeof.toString();
  }

  return typeof type;
}

function getOwnEnumerableKeys(value: unknown): string[] | undefined {
  if (!value || typeof value !== 'object') return undefined;

  return Object.keys(value as Record<string, unknown>).sort();
}

function getStringProp(props: Record<string, unknown>, key: string): string | undefined {
  const value = props[key];
  return typeof value === 'string' && value.length > 0 ? value : undefined;
}

function summarizeReactTree(
  node: unknown,
  depth = 0,
  maxDepth = COMMUNITY_DISCOVERY_MAX_DEPTH,
  maxChildren = COMMUNITY_DISCOVERY_MAX_CHILDREN
): ReactTreeSummary {
  if (node === null) return { type: 'null' };
  if (node === undefined) return { type: 'undefined' };

  if (typeof node === 'string' || typeof node === 'number' || typeof node === 'boolean') {
    return {
      type: typeof node,
      value: String(node).slice(0, 80)
    };
  }

  if (Array.isArray(node)) {
    const children = node
      .slice(0, maxChildren)
      .map((child) => summarizeReactTree(child, depth + 1, maxDepth, maxChildren));

    return {
      type: 'array',
      childCount: node.length,
      children,
      truncatedChildren: Math.max(0, node.length - children.length)
    };
  }

  if (!isValidElement(node)) {
    return {
      type: typeof node,
      propKeys: getOwnEnumerableKeys(node)
    };
  }

  const props = node.props as Record<string, unknown>;
  const childArray = Children.toArray(props.children as ReactNode);
  const children =
    depth >= maxDepth
      ? undefined
      : childArray.slice(0, maxChildren).map((child) => summarizeReactTree(child, depth + 1, maxDepth, maxChildren));

  return {
    type: getReactElementTypeName(node.type),
    key: node.key === null ? undefined : String(node.key),
    className: getStringProp(props, 'className'),
    id: getStringProp(props, 'id'),
    role: getStringProp(props, 'role'),
    styleKeys: getOwnEnumerableKeys(props.style),
    propKeys: Object.keys(props)
      .filter((key) => key !== 'children')
      .sort(),
    childCount: childArray.length,
    children,
    truncatedChildren: depth >= maxDepth ? childArray.length : Math.max(0, childArray.length - (children?.length ?? 0))
  };
}

function logCommunityTabDiscovery(appid: string, tabs: SteamTab[]): void {
  if (communityDiscoveryLogCount >= COMMUNITY_DISCOVERY_LOG_LIMIT) return;

  const communityTab = tabs.find((tab) => tab.id === 'Community');
  if (!communityTab) return;

  communityDiscoveryLogCount += 1;

  console.log(`${LOG_PREFIX} original Steam Community tab content tree`, {
    appid,
    logCount: communityDiscoveryLogCount,
    logLimit: COMMUNITY_DISCOVERY_LOG_LIMIT,
    maxDepth: COMMUNITY_DISCOVERY_MAX_DEPTH,
    maxChildren: COMMUNITY_DISCOVERY_MAX_CHILDREN,
    summary: summarizeReactTree(communityTab.content)
  });
}

function getElementClassName(element: Element): string | undefined {
  return typeof element.className === 'string' && element.className.length > 0 ? element.className : undefined;
}

function getElementRole(element: Element): string | undefined {
  return element.getAttribute('role') ?? undefined;
}

function summarizeDomTree(
  element: Element,
  depth = 0,
  maxDepth = COMMUNITY_DOM_DISCOVERY_MAX_DEPTH,
  maxChildren = COMMUNITY_DOM_DISCOVERY_MAX_CHILDREN
): DomTreeSummary {
  const children = Array.from(element.children).slice(0, maxChildren);
  const text =
    element.childElementCount === 0 ? element.textContent?.trim().replace(/\s+/g, ' ').slice(0, 80) : undefined;

  return {
    tagName: element.tagName.toLowerCase(),
    id: element.id || undefined,
    className: getElementClassName(element),
    role: getElementRole(element),
    ariaLabel: element.getAttribute('aria-label') ?? undefined,
    dataKeys: Object.keys((element as HTMLElement).dataset ?? {}).sort(),
    text: text || undefined,
    childElementCount: element.childElementCount,
    children:
      depth >= maxDepth
        ? undefined
        : children.map((child) => summarizeDomTree(child, depth + 1, maxDepth, maxChildren)),
    truncatedChildren:
      depth >= maxDepth ? element.childElementCount : Math.max(0, element.childElementCount - children.length)
  };
}

function summarizeElement(element: Element): DomElementSummary {
  const text = element.textContent?.trim().replace(/\s+/g, ' ').slice(0, 120);

  return {
    tagName: element.tagName.toLowerCase(),
    id: element.id || undefined,
    className: getElementClassName(element),
    role: getElementRole(element),
    ariaLabel: element.getAttribute('aria-label') ?? undefined,
    text: text || undefined,
    href: element instanceof HTMLAnchorElement ? element.href : undefined,
    src: element instanceof HTMLImageElement ? element.src : undefined,
    childElementCount: element.childElementCount
  };
}

function summarizeMatchingElements(parent: Element, selector: string, limit: number): DomElementSummary[] {
  return Array.from(parent.querySelectorAll(selector)).slice(0, limit).map(summarizeElement);
}

function summarizeCommunityDomLandmarks(parent: Element): CommunityDomLandmarks {
  const panelLikeElements = Array.from(parent.querySelectorAll<HTMLElement>('.Panel'))
    .filter((element) => element.textContent?.trim() || element.querySelector('img'))
    .slice(0, 24)
    .map(summarizeElement);

  return {
    regions: summarizeMatchingElements(parent, '[role="region"]', 12),
    headings: summarizeMatchingElements(parent, 'h1, h2, h3, h4, [role="heading"]', 16),
    images: summarizeMatchingElements(parent, 'img', 24),
    links: summarizeMatchingElements(parent, 'a[href]', 24),
    buttons: summarizeMatchingElements(parent, 'button, [role="button"]', 24),
    focusables: summarizeMatchingElements(parent, 'a[href], button, [role="button"], [tabindex]', 24),
    panelLikeElements
  };
}

function getCommunityDomRichness(parent: Element): CommunityDomRichness {
  const imageCount = parent.querySelectorAll('img').length;
  const linkCount = parent.querySelectorAll('a[href]').length;
  const focusableCount = parent.querySelectorAll('a[href], button, [role="button"], [tabindex]').length;
  const panelLikeCount = parent.querySelectorAll('.Panel').length;
  const textLength = parent.textContent?.trim().replace(/\s+/g, ' ').length ?? 0;

  return {
    imageCount,
    linkCount,
    focusableCount,
    panelLikeCount,
    textLength,
    isRich: imageCount > 0 || linkCount > 0 || focusableCount > 0 || panelLikeCount > 4 || textLength > 120
  };
}

function summarizeDomAncestors(element: Element, maxAncestors = 8): DomAncestorSummary[] {
  const ancestors: DomAncestorSummary[] = [];
  let current = element.parentElement;

  while (current && ancestors.length < maxAncestors) {
    ancestors.push({
      tagName: current.tagName.toLowerCase(),
      id: current.id || undefined,
      className: getElementClassName(current),
      role: getElementRole(current),
      childElementCount: current.childElementCount,
      childIndex: current.parentElement ? Array.from(current.parentElement.children).indexOf(current) : -1
    });
    current = current.parentElement;
  }

  return ancestors;
}

function logCommunityDomDiscovery(appid: string, anchor: HTMLElement, reason: string): boolean {
  if (communityDomDiscoveryLogCount >= COMMUNITY_DOM_DISCOVERY_LOG_LIMIT) return false;

  const parent = anchor.parentElement;
  if (!parent) return false;

  const richness = getCommunityDomRichness(parent);
  communityDomDiscoveryLogCount += 1;

  console.log(`${LOG_PREFIX} original Steam Community tab DOM tree`, {
    appid,
    reason,
    logCount: communityDomDiscoveryLogCount,
    logLimit: COMMUNITY_DOM_DISCOVERY_LOG_LIMIT,
    maxDepth: COMMUNITY_DOM_DISCOVERY_MAX_DEPTH,
    maxChildren: COMMUNITY_DOM_DISCOVERY_MAX_CHILDREN,
    observeMs: COMMUNITY_DOM_DISCOVERY_OBSERVE_MS,
    richness,
    ancestors: summarizeDomAncestors(anchor),
    landmarks: summarizeCommunityDomLandmarks(parent),
    parent: summarizeDomTree(parent)
  });

  return richness.isRich;
}

const SteamCommunityDomDiscoveryProbe: ComponentType<{ appid: string }> = ({ appid }) => {
  const anchorRef = useRef<HTMLSpanElement | null>(null);

  useEffect(() => {
    let loggedRichSnapshot = false;
    const timeouts: number[] = [];

    const logSnapshot = (reason: string) => {
      const anchor = anchorRef.current;
      if (!anchor) return false;

      const isRich = logCommunityDomDiscovery(appid, anchor, reason);
      loggedRichSnapshot = loggedRichSnapshot || isRich;
      return isRich;
    };

    timeouts.push(window.setTimeout(() => logSnapshot('initial-500ms'), 500));
    timeouts.push(window.setTimeout(() => logSnapshot('delayed-2500ms'), 2500));
    timeouts.push(window.setTimeout(() => logSnapshot('final-10000ms'), COMMUNITY_DOM_DISCOVERY_OBSERVE_MS));

    const observer = new MutationObserver(() => {
      if (loggedRichSnapshot) return;
      logSnapshot('mutation-richness-check');
    });

    const startObserverTimeout = window.setTimeout(() => {
      const parent = anchorRef.current?.parentElement;
      if (parent) observer.observe(parent, { childList: true, subtree: true, attributes: true });
    }, 0);

    return () => {
      observer.disconnect();
      window.clearTimeout(startObserverTimeout);
      for (const timeout of timeouts) window.clearTimeout(timeout);
    };
  }, [appid]);

  return <span ref={anchorRef} data-game-shortcut-patcher-community-dom-probe style={{ display: 'none' }} />;
};

function getCommunityDiscoveryTabs(tabs: SteamTab[], appid: string): SteamTab[] {
  return tabs.map((tab) => {
    if (tab.id !== 'Community') return tab;

    return {
      ...tab,
      content: (
        <>
          {tab.content as ReactNode}
          <SteamCommunityDomDiscoveryProbe appid={appid} />
        </>
      )
    };
  });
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
      content: <ContentComponent appid={appid} />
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
        if (!isCommunityTabRoute(pathname)) return <OriginalType {...props} />;

        logCommunityTabDiscovery(appid, tabs);
        return <OriginalType {...props} tabs={getCommunityDiscoveryTabs(tabs, appid)} />;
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
