import type { ReactElement, ReactNode } from 'react';
import { cloneElement, isValidElement, useEffect, useMemo, useState } from 'react';
import { EAppType, type AppDetails, type SteamAppOverview } from '@decky/ui/dist/globals/steam-client/App';
import { parseSteamAppId } from '@/shared/steam-app-id';
import { requestMappedAppDetails } from '@/shared/mapped-app-details';
import LoadingSpinner from '@/shared/components/loading-spinner';
import { Fetcher } from '@/shared/fetcher';
import { useShortcutMappings } from '@/shared/hooks/useShortcutMappings';
import type { TabContentReplacementProps } from '@/tabs/tab-registry';
import { setShortcutArtworkSource } from '@/shared/shortcut-custom-artwork';

const LOG_PREFIX = '[Game Shortcut Patcher][Game Info]';
const STORE_APP_DETAILS_URL = 'https://store.steampowered.com/api/appdetails';
const fetcher = new Fetcher();

interface NativeGameInfoOuterProps {
  children?: ReactNode;
}

interface NativeGameInfoChildProps extends Record<string, unknown> {
  details?: AppDetails;
  overview?: NativeAppOverview;
  bSuppressTransition?: boolean;
}

interface NativeGameInfoElements {
  outer: ReactElement<NativeGameInfoOuterProps>;
  child: ReactElement<NativeGameInfoChildProps>;
  sourceOverview: NativeAppOverview;
}

interface NativeAppOverview extends SteamAppOverview {
  m_setStoreCategories?: Set<number>;
}

interface MappedGameInfoReadyState {
  appId: number;
  status: 'ready';
  details: AppDetails;
  storeCategoryIds: number[];
}

interface MappedGameInfoPendingState {
  appId: number;
  status: 'loading' | 'failed';
}

type MappedGameInfoState = MappedGameInfoReadyState | MappedGameInfoPendingState;

interface StoreAppDetailsPayload {
  success?: boolean;
  data?: {
    categories?: Array<{
      id?: unknown;
    }>;
  };
}

const storeCategoryRequests = new Map<number, Promise<number[]>>();

function requestStoreCategoryIds(appId: number): Promise<number[]> {
  const cachedRequest = storeCategoryRequests.get(appId);
  if (cachedRequest) return cachedRequest;

  const request = fetcher
    .get<Record<string, StoreAppDetailsPayload>>(`${STORE_APP_DETAILS_URL}?appids=${appId}&l=english`)
    .then((payload) => {
      const appPayload = payload[String(appId)];
      if (!appPayload?.success || !appPayload.data) throw new Error('Store app-details response was unavailable');

      return (appPayload.data.categories ?? [])
        .map((category) => category.id)
        .filter(
          (categoryId): categoryId is number =>
            typeof categoryId === 'number' && Number.isSafeInteger(categoryId) && categoryId > 0
        );
    })
    .catch((error) => {
      storeCategoryRequests.delete(appId);
      throw error;
    });

  storeCategoryRequests.set(appId, request);
  return request;
}

function getNativeGameInfoElements(originalContent: ReactNode): NativeGameInfoElements | null {
  if (!isValidElement<NativeGameInfoOuterProps>(originalContent)) return null;

  const child = originalContent.props.children;
  if (!isValidElement<NativeGameInfoChildProps>(child)) return null;

  const sourceOverview = child.props.overview;
  if (!sourceOverview || typeof sourceOverview !== 'object') return null;

  return {
    outer: originalContent,
    child,
    sourceOverview
  };
}

function createMappedOverview(
  sourceOverview: NativeAppOverview,
  details: AppDetails,
  storeCategoryIds: number[]
): NativeAppOverview {
  const mappedOverview = Object.create(
    Object.getPrototypeOf(sourceOverview),
    Object.getOwnPropertyDescriptors(sourceOverview)
  ) as NativeAppOverview;

  Object.assign(mappedOverview, {
    appid: details.unAppID,
    display_name: details.strDisplayName,
    sort_as: details.strDisplayName.toLocaleLowerCase(),
    app_type: EAppType.Game,
    canonicalAppType: EAppType.Game,
    visible_in_game_list: false,
    subscribed_to: details.bIsSubscribedTo,
    minutes_playtime_forever: details.nPlaytimeForever,
    rt_last_time_played: details.rtLastTimePlayed,
    rt_recent_activity_time: details.rtLastTimePlayed,
    m_setStoreCategories: new Set(storeCategoryIds)
  });

  return setShortcutArtworkSource(mappedOverview, sourceOverview);
}

const GameInfoTab = ({ appid: shortcutAppId, originalContent }: TabContentReplacementProps) => {
  const { mappings } = useShortcutMappings();
  const storedAppId = mappings.find((mapping) => mapping.shortcutAppId === shortcutAppId)?.steamAppId;
  const mappedAppId = parseSteamAppId(storedAppId);
  const nativeElements = useMemo(() => getNativeGameInfoElements(originalContent), [originalContent]);
  const [mappedState, setMappedState] = useState<MappedGameInfoState | null>(null);

  useEffect(() => {
    if (!mappedAppId || !nativeElements) {
      setMappedState(null);
      return undefined;
    }

    setMappedState({ appId: mappedAppId, status: 'loading' });

    let isCurrent = true;
    Promise.all([requestMappedAppDetails(mappedAppId), requestStoreCategoryIds(mappedAppId)])
      .then(([details, storeCategoryIds]) => {
        if (!isCurrent) return;
        setMappedState({ appId: mappedAppId, status: 'ready', details, storeCategoryIds });
      })
      .catch((error) => {
        if (!isCurrent) return;
        setMappedState({ appId: mappedAppId, status: 'failed' });
        console.warn(`${LOG_PREFIX} mapped data could not be loaded`, error);
      });

    return () => {
      isCurrent = false;
    };
  }, [mappedAppId, nativeElements]);

  if (!nativeElements || !mappedAppId) return originalContent;

  if (mappedState?.appId !== mappedAppId || mappedState?.status === 'loading') {
    return cloneElement(nativeElements.outer, undefined, <LoadingSpinner />);
  }

  if (mappedState?.status !== 'ready') return originalContent;

  try {
    const overview = createMappedOverview(
      nativeElements.sourceOverview,
      mappedState.details,
      mappedState.storeCategoryIds
    );
    const mappedChild = cloneElement(nativeElements.child, {
      details: mappedState.details,
      overview
    });

    return cloneElement(nativeElements.outer, undefined, mappedChild);
  } catch (error) {
    console.warn(`${LOG_PREFIX} native mapped content could not be rendered`, error);
    return originalContent;
  }
};

export default GameInfoTab;
