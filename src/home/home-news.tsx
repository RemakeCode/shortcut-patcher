import { cloneElement, createElement, isValidElement, useEffect, useState, useSyncExternalStore } from 'react';
import { getMappingsSnapshot, getSettingsSnapshot, subscribeBackendState } from '@/shared/backend-state/state-service';
import { getFunctionSource, parseSteamAppId } from '@/shared/utils/utils';
import {
  getNativeFunction,
  mapElements,
  type NativeElement,
  type NativeFunction,
  type NativeProps
} from './home-elements';

interface PartnerEvent {
  appid: number;
  GID: string;
  AnnouncementGID: string;
  postTime: number;
  GetEventType(): number;
}
interface Feed {
  eventsToShow: PartnerEvent[];
  takeoverEvents: PartnerEvent[];
}
interface NewsClient {
  partnerEventStore?: {
    LoadImportantEventsAroundToday(
      count: number,
      apps: number[],
      normal: null,
      low: null,
      cancel: object,
      eventTypes?: number[]
    ): Promise<PartnerEvent[]>;
  };
  libraryEventStore?: {
    GetWhatsNewEvents(): Feed;
    RemoveEvent(gid: string): void;
    AddToDoNotShowList(gid: string): void;
    m_rgEventsHiddenLocally: string[];
  };
  settingsStore?: { clientSettings?: { library_whats_new_show_only_product_updates?: boolean } };
}

const client = window as unknown as NewsClient;
const emptyEvents: PartnerEvent[] = [];
// Steam event types for patch notes, regular updates and major updates.
const productUpdateTypes = [12, 13, 14];

function ManagedNews({ render, nativeProps }: { render: NativeFunction; nativeProps: NativeProps }) {
  const mappings = useSyncExternalStore(subscribeBackendState, getMappingsSnapshot);
  const shortcuts = new Map<number, number>();
  for (const mapping of mappings) {
    const app = parseSteamAppId(mapping.steamAppId);
    const shortcut = parseSteamAppId(mapping.shortcutAppId);
    if (app && shortcut && window.appStore.GetAppOverviewByAppID(shortcut)) shortcuts.set(app, shortcut);
  }
  const appList = [...shortcuts.keys()].sort((a, b) => a - b).join(',');
  const updatesOnly = client.settingsStore?.clientSettings?.library_whats_new_show_only_product_updates;
  const [events, setEvents] = useState(emptyEvents);
  useEffect(() => {
    let active = true;
    const store = client.partnerEventStore;
    if (!appList || !store?.LoadImportantEventsAroundToday) return undefined;
    // Query one candidate per game so a prolific publisher cannot crowd out other mappings.
    const load = async () => {
      const results: PartnerEvent[] = [];
      const apps = appList.split(',').map(Number);
      for (let index = 0; active && index < apps.length; index += 4) {
        const batch = await Promise.allSettled(
          apps
            .slice(index, index + 4)
            .map(async (app) =>
              (
                await store.LoadImportantEventsAroundToday(
                  1,
                  [app],
                  null,
                  null,
                  {},
                  updatesOnly ? productUpdateTypes : undefined
                )
              ).find((event) => event.appid === app && event.GID && event.AnnouncementGID)
            )
        );
        for (const result of batch) if (result.status === 'fulfilled' && result.value) results.push(result.value);
      }
      if (active) setEvents(results.sort((a, b) => b.postTime - a.postTime));
    };
    void load();
    return () => {
      active = false;
    };
  }, [appList, updatesOnly]);

  const store = client.libraryEventStore;
  useEffect(() => {
    if (!events.length || !store?.RemoveEvent || !store.AddToDoNotShowList) return undefined;
    const original = store.RemoveEvent;
    function remove(gid: string) {
      original.call(store, gid);
      if (events.some((event) => event.GID === gid)) {
        store!.AddToDoNotShowList(gid);
        setEvents((previous) => previous.filter((event) => event.GID !== gid));
      }
    }
    store.RemoveEvent = remove;
    return () => {
      if (store.RemoveEvent === remove) store.RemoveEvent = original;
    };
  }, [events, store]);

  if (!store?.GetWhatsNewEvents || !events.length) return render(nativeProps);
  const original = store.GetWhatsNewEvents;
  const fallback = new Map<PartnerEvent, number>();
  // Both the carousel and its announcement-ID selector read this getter synchronously.
  store.GetWhatsNewEvents = () => {
    const feed = original.call(store);
    const seen = new Set([...feed.eventsToShow, ...feed.takeoverEvents].map((event) => event.GID));
    const extra = events.filter((event) => {
      const shortcut = shortcuts.get(event.appid);
      if (!shortcut || seen.has(event.GID) || store.m_rgEventsHiddenLocally.includes(event.GID)) return false;
      if (window.collectionStore?.BIsVisible?.(shortcut) === false) return false;
      if (updatesOnly && !productUpdateTypes.includes(event.GetEventType())) return false;
      seen.add(event.GID);
      if (!window.appStore.GetAppOverviewByAppID(event.appid)) fallback.set(event, shortcut);
      return true;
    });
    return extra.length ? { ...feed, eventsToShow: [...extra, ...feed.eventsToShow] } : feed;
  };
  try {
    return mapElements(render(nativeProps), (carousel) => {
      const item = carousel.props.fnItemRenderer;
      if (carousel.props.name !== 'WhatsNew' || typeof item !== 'function') return carousel;
      return cloneElement(carousel, {
        fnItemRenderer: (...args: unknown[]) => {
          const card = item(...args);
          if (!isValidElement<NativeProps>(card)) return card;
          const event = card.props.event as PartnerEvent;
          const shortcut = fallback.get(event);
          const renderCard = getNativeFunction(card.type);
          return shortcut && renderCard ? (
            <ShortcutNewsCard
              key={card.key}
              render={renderCard}
              nativeProps={card.props}
              event={event}
              shortcut={shortcut}
            />
          ) : (
            card
          );
        }
      });
    });
  } finally {
    store.GetWhatsNewEvents = original;
  }
}

function ShortcutNewsCard({
  render,
  nativeProps,
  event,
  shortcut
}: {
  render: NativeFunction;
  nativeProps: NativeProps;
  event: PartnerEvent;
  shortcut: number;
}) {
  // Native callbacks retain the publisher's event and app ID. Only the synchronous card
  // render needs the shortcut overview for its icon and name.
  const store = window.appStore;
  const original = store.GetAppOverviewByAppID;
  store.GetAppOverviewByAppID = function (appId) {
    return original.call(store, appId) ?? (appId === event.appid ? original.call(store, shortcut) : null);
  };
  try {
    return render(nativeProps);
  } finally {
    store.GetAppOverviewByAppID = original;
  }
}

function NewsContent({ render, nativeProps }: { render: NativeFunction; nativeProps: NativeProps }) {
  const { showManagedGameNews } = useSyncExternalStore(subscribeBackendState, getSettingsSnapshot);
  const tree = render(nativeProps);
  if (!showManagedGameNews) return tree;
  return mapElements(tree, (child) => {
    const section = getNativeFunction(child.type);
    return section && getFunctionSource(section).includes('BasicHomeUpdates') ? (
      <ManagedNews key={child.key} render={section} nativeProps={child.props} />
    ) : (
      child
    );
  });
}

function HomeTabs({ render, nativeProps }: { render: NativeFunction; nativeProps: NativeProps }) {
  const tree = render(nativeProps);
  if (!isValidElement<NativeProps>(tree) || !Array.isArray(tree.props.tabs)) return tree;
  return cloneElement(tree, {
    tabs: tree.props.tabs.map((tab) => {
      if (tab?.id !== 'WhatsNew' || !isValidElement<NativeProps>(tab.content)) return tab;
      const content = getNativeFunction(tab.content.type);
      return content ? { ...tab, content: <NewsContent render={content} nativeProps={tab.content.props} /> } : tab;
    })
  });
}

export function patchHomeNewsTabs(element: NativeElement) {
  const render = getNativeFunction(element.type);
  return render ? createElement(HomeTabs, { key: element.key, render, nativeProps: element.props }) : element;
}
