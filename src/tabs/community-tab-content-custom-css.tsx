import type { FC, KeyboardEvent } from 'react';
import { useState, useEffect } from 'react';
import { Field, Focusable, PanelSection, PanelSectionRow, findClassByName, joinClassNames } from '@decky/ui';
import { useShortcutMappings } from '@/shared/hooks/useShortcutMappings';
import { d } from '@/shared/utils/debug-utils';

d();
interface SteamCommunityFeedItem {
  published_file_id?: string;
  type: number;
  title?: string;
  description?: string;
  file_description?: string;
  short_description?: string;
  preview_image_url?: string;
  full_image_url?: string;
  url?: string;
  item_url?: string;
  image_width?: number;
  image_height?: number;
  creator?: {
    name?: string;
    steamid?: string;
    avatar?: string;
  };
  votes_for?: number;
  comment_count?: number;
  rating_stars?: number;
  views?: number;
}

interface SteamCommunityFeedResponse {
  cached: boolean;
  hub: SteamCommunityFeedItem[];
}

interface CommunityTabContentProps {
  appid: string;
}

interface CommunityCardProps {
  item: SteamCommunityFeedItem;
  index: number;
}

const API_BASE = 'https://steamcommunity.com/library/appcommunityfeed';
const API_PARAMS =
  'origin=https%3A%2F%2Fsteamloopback.host&p=1&rgSections%5B%5D=2&rgSections%5B%5D=4&rgSections%5B%5D=3&rgSections%5B%5D=9&filterLanguage=english&languageTag=english&nMaxInappropriateScore=1';

const TYPE_LABELS: Record<number, string> = {
  4: 'Video',
  3: 'Artwork',
  9: 'Community Guide',
  5: 'Screenshot'
};

function joinOptionalClassNames(...classes: Array<string | false | null | undefined>): string {
  return joinClassNames(...classes.filter((className): className is string => Boolean(className)));
}

const steamClassNames = {
  panel: 'Panel',
  focusableCSS: 'Focusable',
  avatarHolder: 'avatarHolder no-drag Small',
  avatarStatus: 'avatarStatus',
  avatar: joinOptionalClassNames(findClassByName('avatar') || '', 'avatar')
};

const communityTabStyles = `
  .gsp-community-outer-wrapper {
    width: 100%;
    min-width: 0;
  }

  .gsp-community-section {
    width: 100%;
    min-width: 0;
  }

  .gsp-community-heading {
    display: flex;
    align-items: center;
    min-height: 32px;
    margin: 0 0 8px;
    overflow: hidden;
    font-size: 18px;
    font-weight: 500;
    letter-spacing: 0.02em;
    color: #dfe3e6;
  }

  .gsp-community-heading-title-wrap {
    display: flex;
    align-items: center;
    min-width: 0;
  }

  .gsp-community-heading-title {
    color: #dfe3e6;
    font-size: 18px;
    font-weight: 500;
    letter-spacing: 0.02em;
    text-transform: uppercase;
  }

  .gsp-community-body {
    margin-bottom: 8px;
  }

  .gsp-community-grid {
    display: block;
    width: 100%;
    min-width: 0;
  }

  .gsp-community-grid-row {
    display: grid;
    grid-template-columns: repeat(5, minmax(250px, 1fr));
    gap: 12px;
    grid-template-rows: minmax(128px, 1fr);
    grid-auto-flow: dense;
  }

  .gsp-community-card-cell--wide {
    grid-column-end: span 2;
  }

  .gsp-community-card-cell {
    display: flex;
    flex-direction: column;
    min-width: 0;
    overflow: hidden;
    border-radius: 6px;
    background: rgb(35, 38, 46);
    grid-row-end: span 1
  }

  .gsp-community-card-cell--standard {
    min-height: 206px;
    max-height:367px;
    grid-row-end: span 1
  }

  .gsp-community-card-cell--tall {
     grid-row-end: span 2
  }

  .gsp-community-card-cell--guide {
     height: 367px;
  }

  .gsp-community-card-cell--tall {
    min-height: 526px;
  }

  .gsp-community-card-cell--video {
   height: 367px;
  }

  .gsp-community-card-root {
    display: flex;
    flex: 1 1 auto;
    flex-direction: column;
    min-width: 0;
  }

  .gsp-community-card-button {
    display: flex;
    width: 100%;
    min-width: 0;
    min-height: 100%;
    padding: 0;
    color: inherit;
    cursor: pointer;
    outline: none;
  }

  .gsp-community-card-button:focus-visible {
    box-shadow: inset 0 0 0 2px rgba(102, 192, 244, 0.9);
  }

  .gsp-community-card {
    display: flex;
    flex-direction: column;
    width: 100%;
    min-width: 0;
  }

  .gsp-community-media-wrap {
    position: relative;
    overflow: hidden;
    background: rgba(0, 0, 0, 0.2);
    flex: 1;
    display: block;
    overflow: hidden;
    position: relative;
  }

  .gsp-community-card-cell--standard .gsp-community-media-wrap {
    height: 154px;
  }

  .gsp-community-card-cell--tall .gsp-community-media-wrap {
    height: 320px;
  }

  .gsp-community-media {
    display: block;
    width: 100%;
    height: 100%;
    object-fit: cover;
  }

  .gsp-community-label {
    color: #8f98a0;
    font-size: 12px;
    font-weight: 600;
    line-height: 1.25;
    text-transform: uppercase;
  }

  .gsp-community-hidden-label {
    display: none;
  }

  .gsp-community-media-wrap .gsp-community-label {
    position: absolute;
    top: 8px;
    left: 8px;
    z-index: 1;
    padding: 3px 6px;
    border-radius: 4px;
    background: rgba(0, 0, 0, 0.58);
    color: #dfe3e6;
  }

  .gsp-community-card-content {
    display: flex;
    flex: 1;
    flex-direction: column;
    min-width: 0;
    padding: 8px 10px 10px;
    gap: 8px;
  }

  .gsp-community-card-cell--guide .gsp-community-card-content {
    padding: 10px;
  }

  .gsp-community-guide-wrapper {
    display: flex;
    flex-direction: column;
  }

  .gsp-community-guide-row {
    display: flex;
    flex-direction: row;
    gap: 10px;
  }

  .gsp-community-guide-left {
    display: flex;
    flex-direction: column;
    flex: 0 0 auto;
    max-width: 33%;
    gap: 6px;
  }

  .gsp-community-guide-right {
    display: flex;
    flex-direction: column;
    flex: 1;
    min-width: 0;
  }

  .gsp-community-card-cell--guide .gsp-community-description {
    -webkit-line-clamp: 6;
  }

  .gsp-community-media-title {
    display: -webkit-box;
    overflow: hidden;
    color: #dfe3e6;
    font-size: 14px;
    font-weight: 600;
    line-height: 1.25;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 2;
  }

  .gsp-community-card-cell--guide .gsp-community-media-title {
    font-size: 13px;

  }

  .gsp-community-description-wrap {
    display: flex;
    min-width: 0;
    margin-top: 4px;
  }
  .gsp-community-description {
    display: -webkit-box;
    overflow: hidden;
    color: #acb2b8;
    font-size: 12px;
    line-height: 1.35;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 6;
  }

  .gsp-community-creator-row {
    display: flex;
    align-items: center;
    min-width: 0;
    gap: 8px;
    padding: 8px 10px 10px;
    margin-top: auto;
  }

  .gsp-community-card-cell--guide .gsp-community-creator-row {
    padding: 0 10px 10px;
  }

  .gsp-community-avatar-holder {
    width: 28px;
    height: 28px;
    flex: 0 0 auto;
    display: flex;
  }

  .gsp-community-avatar {
    width: 28px;
    height: 28px;
    flex: 0 0 auto;
    border-radius: 50%;
    background: rgba(255, 255, 255, 0.08);
    object-fit: cover;
  }

  .gsp-community-creator-name {
    overflow: hidden;
    color: #c7d5e0;
    font-size: 12px;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .gsp-community-empty-state {
    padding: 10px 0;
    color: #acb2b8;
  }
`;

function getTypeLabel(type: number): string {
  return TYPE_LABELS[type] ?? 'Other';
}

function getCommunityItemUrl(item: SteamCommunityFeedItem): string | undefined {
  if (item.url) return item.url;
  if (item.item_url) return item.item_url;
  if (item.published_file_id) {
    return `https://steamcommunity.com/sharedfiles/filedetails/?id=${encodeURIComponent(item.published_file_id)}`;
  }

  return undefined;
}

function getImageUrl(item: SteamCommunityFeedItem): string | undefined {
  return item.preview_image_url || item.full_image_url;
}

function getDescription(item: SteamCommunityFeedItem): string | undefined {
  return item.description || item.file_description || item.short_description;
}

function getIsTallArtwork(item: SteamCommunityFeedItem): boolean {
  if (item.image_width && item.image_height) return item.image_height > item.image_width * 1.15;
  return item.type === 3;
}

function isGuideItem(item: SteamCommunityFeedItem): boolean {
  return item.type === 9;
}

function isVideoItem(item: SteamCommunityFeedItem): boolean {
  return item.type === 4;
}

const DATA_SIZE_BY_CARD_SHAPE: Record<string, string> = {
  guide: '65',
  tallArtwork: '130',
  standard: '36',
  video: '8'
};

function getCardSizeHint(item: SteamCommunityFeedItem): string {
  if (isGuideItem(item)) return DATA_SIZE_BY_CARD_SHAPE.guide;
  if (isVideoItem(item)) return DATA_SIZE_BY_CARD_SHAPE.video;
  if (getIsTallArtwork(item)) return DATA_SIZE_BY_CARD_SHAPE.tallArtwork;
  return DATA_SIZE_BY_CARD_SHAPE.standard;
}

function getCardWidthHint(item: SteamCommunityFeedItem): string {
  if (isVideoItem(item)) return '2';
  if (getIsTallArtwork(item)) return '0';
  return '1';
}

function openCommunityItem(item: SteamCommunityFeedItem): void {
  const itemUrl = getCommunityItemUrl(item);
  if (!itemUrl) return;

  window.open(itemUrl, '_blank');
}

const CommunityCard: FC<CommunityCardProps> = ({ item, index }) => {
  const label = getTypeLabel(item.type);
  const title = item.title;
  const description = getDescription(item);
  const imageUrl = getImageUrl(item);
  const isGuide = isGuideItem(item);
  const isTallArtwork = !isGuide && getIsTallArtwork(item);
  const buttonLabel = `${label}: ${title}`;

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== 'Enter' && event.key !== ' ') return;

    event.preventDefault();
    openCommunityItem(item);
  };

  const guideContent = (
    <div className='gsp-community-guide-wrapper'>
      <div className='gsp-community-label'>{label}</div>
      <div className='gsp-community-card-content'>
        <div className='gsp-community-guide-row'>
          <div className='gsp-community-guide-left'>
            {imageUrl && (
              <div className='ArtItem'>
                <div className='gsp-community-media-wrap'>
                  <img className='gsp-community-media' src={imageUrl} alt={title} />
                </div>
              </div>
            )}
          </div>
          {title && (
            <div className='gsp-community-guide-right'>
              <div className='gsp-community-media-title'>{title}</div>
            </div>
          )}
        </div>
      </div>
      {description && <div className='gsp-community-description'>{description}</div>}
    </div>
  );

  const mediaContent = (
    <div
      className={joinOptionalClassNames(
        'gsp-community-card',
        isTallArtwork && 'gsp-community-card--artwork',
        `Index${index}`
      )}
    >
      {imageUrl && (
        <div className='gsp-community-media-wrap'>
          <img
            className={joinOptionalClassNames('gsp-community-media', steamClassNames.focusableCSS)}
            src={imageUrl}
            alt={title}
            role='button'
            tabIndex={0}
            aria-label={buttonLabel}
            onClick={() => openCommunityItem(item)}
            onKeyDown={onKeyDown}
          />
        </div>
      )}
      {title && (
        <div className='gsp-community-media-title-wrap'>
          <div className='gsp-community-media-title'>{title}</div>
        </div>
      )}
    </div>
  );

  return (
    <>
      <div className='gsp-community-card-root'>
        {isGuide ? (
          <Focusable
            className='gsp-community-card-button'
            role='button'
            tabIndex={0}
            aria-label={buttonLabel}
            onClick={() => openCommunityItem(item)}
            onActivate={() => openCommunityItem(item)}
            onKeyDown={onKeyDown}
          >
            {guideContent}
          </Focusable>
        ) : (
          <Focusable onActivate={() => {}}>{mediaContent}</Focusable>
        )}
      </div>

      <div className='gsp-community-creator-row'>
        {item.creator?.avatar && (
          <div className={joinOptionalClassNames('gsp-community-avatar-holder', steamClassNames.avatarHolder)}>
            <div className='avatarStatus'></div>
            <img
              className={joinOptionalClassNames('gsp-community-avatar', steamClassNames.avatar)}
              src={item.creator.avatar}
              draggable={false}
              alt=''
            />
          </div>
        )}
        <div className='gsp-community-creator-name'>{item.creator?.name ?? 'Unknown'}</div>
      </div>
    </>
  );
};

const CommunityTabContent: FC<CommunityTabContentProps> = ({ appid }) => {
  const { mappings } = useShortcutMappings();
  const [apiData, setApiData] = useState<SteamCommunityFeedResponse | null>(null);
  const [apiError, setApiError] = useState(false);
  const [loading, setLoading] = useState(false);

  const appIdNum = Number(appid);
  const overview = window.appStore.GetAppOverviewByAppID(appIdNum);
  const displayName = overview?.display_name ?? `App ${appid}`;

  const mappedAppId = mappings.find((mapping) => mapping.shortcutAppId === String(appIdNum))?.steamAppId;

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
      .then((response) => response.json())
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
  }, [mappedAppId]);

  const items = apiData?.hub ?? [];
  const hasApiContent = items.length > 0;
  const showFallback = !mappedAppId || apiError || (!loading && !hasApiContent);

  return (
    <>
      <style>{communityTabStyles}</style>

      {(loading || hasApiContent) && (
        <div className='gsp-community-outer-wrapper'>
          <div className={joinOptionalClassNames('gsp-community-section', 'Panel')}>
            <h2 className='gsp-community-heading'>
              <div className='gsp-community-heading-title-wrap'>
                <div className='gsp-community-heading-title'>Community Content</div>
              </div>
              <div />
            </h2>
            <div className={joinOptionalClassNames('gsp-community-body', 'Panel')}>
              <div />
              {loading ? (
                <div className='gsp-community-empty-state'>Loading...</div>
              ) : (
                <div
                  className={joinOptionalClassNames('gsp-community-grid', 'Panel')}
                  role='grid'
                  aria-readonly='true'
                  aria-rowcount={-1}
                  aria-colcount={-1}
                >
                  <div className='gsp-community-grid-row' role='row'>
                    {items.map((item, itemIndex) => {
                      const isGuide = isGuideItem(item);
                      const isTallArtwork = !isGuide && getIsTallArtwork(item);
                      const isVideo = isVideoItem(item);
                      const cardTypeClass = isGuide
                        ? 'gsp-community-card-cell--guide'
                        : isVideo
                          ? 'gsp-community-card-cell--video'
                          : isTallArtwork
                            ? 'gsp-community-card-cell--tall'
                            : 'gsp-community-card-cell--standard';

                      const widthClass = isVideo ? 'gsp-community-card-cell--wide' : '';

                      return (
                        <div
                          key={item.published_file_id ?? `${item.type}-${itemIndex}`}
                          data-size={getCardSizeHint(item)}
                          data-width={getCardWidthHint(item)}
                          data-id={item.published_file_id}
                          className={joinOptionalClassNames(
                            'gsp-community-card-cell',
                            cardTypeClass,
                            widthClass,
                            `Index${itemIndex}`,
                            steamClassNames.panel
                          )}
                          role='gridcell'
                        >
                          <div style={{ display: 'contents' }}>
                            <CommunityCard item={item} index={itemIndex} />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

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
