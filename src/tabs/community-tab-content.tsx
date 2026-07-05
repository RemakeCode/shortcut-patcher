import type { FC } from 'react';
import { useState, useEffect } from 'react';
import { PanelSection, PanelSectionRow, Field } from '@decky/ui';
import { useShortcutMappings } from '@/hooks/useShortcutMappings';

interface SteamCommunityFeedItem {
  published_file_id: string;
  type: number;
  title: string;
  preview_image_url: string;
  full_image_url: string;
  creator: {
    name: string;
    steamid: string;
    avatar: string;
  };
  votes_for: number;
  comment_count: number;
  rating_stars: number;
}

interface SteamCommunityFeedResponse {
  cached: boolean;
  hub: SteamCommunityFeedItem[];
}

interface CommunityTabContentProps {
  appid: string;
}

const API_BASE = 'https://steamcommunity.com/library/appcommunityfeed';
const API_PARAMS =
  'origin=https%3A%2F%2Fsteamloopback.host&p=1&rgSections%5B%5D=2&rgSections%5B%5D=4&rgSections%5B%5D=3&rgSections%5B%5D=9&filterLanguage=english&languageTag=english&nMaxInappropriateScore=1';

const typeLabels: Record<number, string> = {
  3: 'Artwork',
  4: 'Guides',
  5: 'Screenshots',
  9: 'Other'
};

const typeOrder = [3, 4, 5, 9];

const CommunityTabContent: FC<CommunityTabContentProps> = ({ appid }) => {
  const { mappings } = useShortcutMappings();
  const [apiData, setApiData] = useState<SteamCommunityFeedResponse | null>(null);
  const [apiError, setApiError] = useState(false);
  const [loading, setLoading] = useState(false);

  const appIdNum = Number(appid);
  const overview = window.appStore.GetAppOverviewByAppID(appIdNum);
  const displayName = overview?.display_name ?? `App ${appid}`;

  const mappedAppId = mappings.find((m) => m.shortcutAppId === String(appIdNum))?.steamAppId;

  useEffect(() => {
    if (!mappedAppId) {
      setApiData(null);
      setApiError(false);
      setLoading(false);
      return undefined;
    }

    setLoading(true);
    setApiError(false);
    setApiData(null);

    const abortController = new AbortController();
    const url = `${API_BASE}/${mappedAppId}?${API_PARAMS}`;

    fetch(url, { signal: abortController.signal })
      .then((r) => r.json())
      .then((data) => {
        if (abortController.signal.aborted) return;

        setApiData(data as SteamCommunityFeedResponse);
        setLoading(false);
      })
      .catch((error) => {
        if (abortController.signal.aborted) return;

        console.warn('[Game Shortcut Patcher] Failed to load community feed', error);
        setApiError(true);
        setLoading(false);
      });

    return () => abortController.abort();
  }, [mappedAppId, appid]);

  const grouped = apiData?.hub?.length
    ? apiData.hub.reduce<Record<number, SteamCommunityFeedItem[]>>((acc, item) => {
        if (!acc[item.type]) acc[item.type] = [];
        acc[item.type].push(item);
        return acc;
      }, {})
    : {};

  const hasApiContent = Object.keys(grouped).length > 0;

  const showFallback = !mappedAppId || apiError || (!loading && !hasApiContent);

  return (
    <>
      {loading && (
        <PanelSection title='Community Content'>
          <PanelSectionRow>Loading...</PanelSectionRow>
        </PanelSection>
      )}

      {hasApiContent &&
        typeOrder.map((type) => {
          const items = grouped[type];
          if (!items?.length) return null;
          const label = typeLabels[type] ?? 'Other';
          return (
            <PanelSection key={type} title={label}>
              <PanelSectionRow>
                <div
                  style={{
                    display: 'flex',
                    flexWrap: 'wrap',
                    gap: '10px'
                  }}
                >
                  {items.map((item) => (
                    <div
                      key={item.published_file_id}
                      style={{
                        flex: '1 1 220px',
                        maxWidth: '280px',
                        minWidth: '180px',
                        borderRadius: '8px',
                        overflow: 'hidden',
                        background: 'var(--background)'
                      }}
                    >
                      {item.preview_image_url && (
                        <img
                          src={item.preview_image_url}
                          alt={item.title || label}
                          style={{
                            width: '100%',
                            height: '130px',
                            objectFit: 'cover',
                            display: 'block'
                          }}
                        />
                      )}
                      <div style={{ padding: '8px' }}>
                        {item.title && (
                          <div
                            style={{
                              fontSize: '13px',
                              fontWeight: '500',
                              marginBottom: '6px',
                              overflow: 'hidden',
                              textOverflow: 'ellipsis',
                              whiteSpace: 'nowrap'
                            }}
                          >
                            {item.title}
                          </div>
                        )}
                        <div
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: '6px',
                            marginBottom: '4px'
                          }}
                        >
                          {item.creator?.avatar && (
                            <img
                              src={item.creator.avatar}
                              alt=''
                              style={{ width: '20px', height: '20px', borderRadius: '50%' }}
                            />
                          )}
                          <span style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
                            {item.creator?.name ?? 'Unknown'}
                          </span>
                        </div>
                        <div style={{ fontSize: '12px' }}>
                          <span style={{ color: 'var(--accent)' }}>
                            {'★'.repeat(item.rating_stars)}
                            {'☆'.repeat(5 - item.rating_stars)}
                          </span>
                          {item.votes_for > 0 && (
                            <span style={{ marginLeft: '6px', color: 'var(--text-muted)' }}>{item.votes_for}</span>
                          )}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </PanelSectionRow>
            </PanelSection>
          );
        })}

      {showFallback && !loading && (
        <PanelSection title='Game Info'>
          <PanelSectionRow>
            <Field label='Name'>{displayName}</Field>
          </PanelSectionRow>
        </PanelSection>
      )}
    </>
  );
};

export default CommunityTabContent;
