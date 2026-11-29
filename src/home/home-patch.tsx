import { createElement, cloneElement, isValidElement, memo, useSyncExternalStore } from 'react';
import type { NamedExoticComponent, ReactElement, ReactNode } from 'react';
import { routerHook, type RoutePatch } from '@decky/api';
import { getMappingsSnapshot, subscribeBackendState } from '@/shared/backend-state/state-service';
import { getShortcutPlaytimeRevision, subscribeShortcutPlaytime } from '@/shared/shortcut-playtime';
import { getFunctionSource, parseSteamAppId } from '@/shared/utils/utils';

const HOME_ROUTE = '/library/home';
const LOG_PREFIX = '[Game Shortcut Patcher][Home]';
interface NativeProps extends Record<string, unknown> {
  children?: ReactNode;
  games?: unknown;
}
type NativeElement = ReactElement<NativeProps>;
type NativeFunction = (props: NativeProps) => ReactNode;
interface MemoType {
  $$typeof: symbol;
  type: NativeFunction;
  compare?: (previous: NativeProps, next: NativeProps) => boolean;
}

function getNativeFunction(type: unknown): NativeFunction | undefined {
  if (typeof type === 'function') return type.prototype?.isReactComponent ? undefined : (type as NativeFunction);
  const candidate = type as MemoType;
  return candidate?.$$typeof === Symbol.for('react.memo') && typeof candidate.type === 'function'
    ? candidate.type
    : undefined;
}

/** Walk element children only; discovery never inspects DOM nodes or React fibers. */
function mapElements(tree: ReactNode, replace: (element: NativeElement) => ReactNode): ReactNode {
  if (Array.isArray(tree)) {
    const children = tree.map((child) => mapElements(child, replace));
    return children.some((child, index) => child !== tree[index]) ? children : tree;
  }
  if (!isValidElement<NativeProps>(tree)) return tree;
  const replacement = replace(tree);
  if (replacement !== tree) return replacement;
  const children = mapElements(tree.props.children, replace);
  return children === tree.props.children ? tree : cloneElement(tree, undefined, children);
}

function getPreservedAppIds(): ReadonlySet<number> {
  const appIds = new Set<number>();
  for (const mapping of getMappingsSnapshot()) {
    const appId = parseSteamAppId(mapping.steamAppId);
    if (mapping.saveToSteam === true && appId !== null) appIds.add(appId);
  }
  return appIds;
}

export function installHomePatch(): () => void {
  let active = true;
  const listeners = new Set<() => void>();
  const warned = new Set<string>();
  const routeWrappers = new WeakMap<object, NativeFunction>();
  const rootWrappers = new WeakMap<object, NamedExoticComponent<NativeProps>>();
  const sectionWrappers = new WeakMap<object, NamedExoticComponent<NativeProps>>();
  let excluded = getPreservedAppIds();
  const notify = () => {
    listeners.forEach((listener) => listener());
  };
  const unsubscribe = subscribeBackendState(() => {
    const next = getPreservedAppIds();
    if (next.size === excluded.size && [...next].every((appId) => excluded.has(appId))) return;
    excluded = next;
    notify();
  });
  const subscribe = (listener: () => void) => {
    if (!active) return () => {};
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  };
  const getSnapshot = () => excluded;
  const warn = (reason: string) => {
    if (!active || warned.has(reason)) return;
    warned.add(reason);
    console.warn(`${LOG_PREFIX} unsupported Home structure: ${reason}; retaining native output`);
  };

  function filterInputs(tree: ReactNode): ReactNode {
    if (!active || excluded.size === 0) return tree;
    const inputs: NativeElement[] = [];
    mapElements(tree, (element) => {
      if (Object.prototype.hasOwnProperty.call(element.props, 'games')) inputs.push(element);
      return element;
    });
    // The native section currently supplies one background and one carousel games array.
    // Validate the whole boundary first so an update cannot filter just one of them.
    if (
      inputs.length !== 2 ||
      inputs.some(
        ({ props }) => !Array.isArray(props.games) || !props.games.every((id) => Number.isSafeInteger(id) && id > 0)
      )
    ) {
      warn('expected two integer games inputs');
      return tree;
    }
    return mapElements(tree, (element) => {
      if (!inputs.includes(element)) return element;
      const games = element.props.games as number[];
      const filtered = games.filter((appId) => !excluded.has(appId));
      return filtered.length === games.length ? element : cloneElement(element, { games: filtered });
    });
  }

  function wrapSections(tree: ReactNode): ReactNode {
    if (!active) return tree;
    let found = false;
    const result = mapElements(tree, (element) => {
      const original = getNativeFunction(element.type);
      const source = getFunctionSource(original);
      if (
        !source.includes('#Showcase_RecentGames') ||
        !source.includes('JSON.parse') ||
        !source.includes('showBackground')
      )
        return element;
      found = true;
      let wrapped = sectionWrappers.get(element.type as object);
      if (!wrapped) {
        const Section: NativeFunction = (props) => {
          useSyncExternalStore(subscribe, getSnapshot);
          useSyncExternalStore(subscribeShortcutPlaytime, getShortcutPlaytimeRevision);
          return filterInputs(original(props));
        };
        wrapped = memo(Section, (element.type as unknown as MemoType).compare);
        sectionWrappers.set(element.type as object, wrapped);
      }
      return createElement(wrapped, { ...element.props, key: element.key });
    });
    if (!found) warn('Recent Games section not found');
    return result;
  }

  function wrapRoot(tree: ReactNode): ReactNode {
    if (!active || !isValidElement<NativeProps>(tree)) return tree;
    const original = getNativeFunction(tree.type);
    const source = getFunctionSource(original);
    if (!source.includes('HomeTabsActive') || !source.includes('HomeActiveTab') || !source.includes('showBackground')) {
      warn('Home root not found');
      return tree;
    }
    let wrapped = rootWrappers.get(tree.type as object);
    if (!wrapped) {
      wrapped = memo((props: NativeProps) => wrapSections(original(props)), (tree.type as unknown as MemoType).compare);
      rootWrappers.set(tree.type as object, wrapped);
    }
    return createElement(wrapped, { ...tree.props, key: tree.key });
  }

  const patch: RoutePatch = (route) => {
    const child = route.children;
    if (active && isValidElement<NativeProps>(child) && typeof child.type === 'object') {
      const wrappedRoot = wrapRoot(child);
      return wrappedRoot === child ? route : { ...route, children: wrappedRoot };
    }

    if (
      !active ||
      !isValidElement<NativeProps>(child) ||
      typeof child.type !== 'function' ||
      !getNativeFunction(child.type)
    ) {
      warn('route child not found');
      return route;
    }
    let wrapped = routeWrappers.get(child.type);
    if (!wrapped) {
      const original = child.type as NativeFunction;
      wrapped = (props) => wrapRoot(original(props));
      routeWrappers.set(child.type, wrapped);
    }
    return { ...route, children: createElement(wrapped, { ...child.props, key: child.key }) };
  };
  const registered = routerHook.addPatch(HOME_ROUTE, patch);
  return () => {
    active = false;
    unsubscribe();
    excluded = new Set();
    notify();
    listeners.clear();
    warned.clear();
    routerHook.removePatch(HOME_ROUTE, registered);
  };
}
