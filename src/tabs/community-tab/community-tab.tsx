import type { FC, ReactNode, CSSProperties } from 'react';
import { useState, useEffect, useRef, useCallback } from 'react';
import { Focusable, joinClassNames, showModal, ModalRoot } from '@decky/ui';
import {
  cls,
  communityClasses,
  sectionClasses,
  seekClasses,
  focusClasses,
  resetClasses,
  headerClasses,
  avatarClasses
} from '@/shared/utils/utils';
import { useShortcutMappings } from '@/shared/hooks/useShortcutMappings';
import AuthorRow from './components/author-row';
import SettingsButton from './components/settings-button';
import ControlsRow from './components/controls-row';
import GuideCard from './components/guide-card';
import MediaCard from './components/media-card';
import VideoCard from './components/video-card';
import FileDetailsModal from './components/file-details-modal';
import type {
  CommunityFeedItem,
  CardVariant,
  SteamCommunityFeedItem,
  SteamCommunityFeedResponse
} from '@/shared/types';
import { getCardVariant, TYPE_LABELS } from '@/shared/utils/utils';
import { getDynamicChunks } from '@/shared/utils/row-packer';
import { Fetcher } from '@/shared/fetcher';
import { d, checkSpecificHashes } from '@/shared/utils/debug-utils';


interface CardCellData {
  item: CommunityFeedItem;
  index: number;
}

interface CardContentProps {
  variant: CardVariant;
  item: CommunityFeedItem;
  label: string;
  classes: Record<string, string>;
}

interface CardCellProps {
  data: CardCellData;
  classes: Record<string, string>;
  style?: CSSProperties;
  onActivate?: (item: CommunityFeedItem) => void;
}

function getVariantSizeClass(variant: CardVariant): string | null {
  switch (variant) {
    case 'standard':
      return 'Large';
    case 'tall-artwork':
      return 'Tall';
    case 'guide':
      return 'Small';
    case 'video':
      return 'VideoAspect';
  }
}

const API_BASE = 'https://steamcommunity.com/library/appcommunityfeed';

function buildParams(page: number): URLSearchParams {
  const params = new URLSearchParams({
    origin: 'https://steamloopback.host',
    p: String(page),
    filterLanguage: 'english',
    languageTag: 'english',
    nMaxInappropriateScore: '1'
  });
  for (const id of ['2', '4', '3', '9']) {
    params.append('rgSections[]', id);
  }
  return params;
}

const fetcher = new Fetcher();

function mapApiItem(item: SteamCommunityFeedItem): CommunityFeedItem {
  return {
    published_file_id: item.published_file_id,
    type: item.type,
    label: TYPE_LABELS[item.type] ?? 'Item',
    title: item.title,
    description: item.description,
    imageUrl: item.preview_image_url,
    fullImageUrl: item.full_image_url,
    imageWidth: item.image_width,
    imageHeight: item.image_height,
    youtubeVideoId: item.youtube_video_id,
    creatorName: item.creator?.name,
    creatorAvatar: item.creator?.avatar,
    votesFor: item.votes_for,
    commentCount: item.comment_count,
    views: item.views,
    ratingStars: item.rating_stars
  };
}

const CardContent: FC<CardContentProps> = ({ variant, item, label, classes }) => {
  switch (variant) {
    case 'guide':
      return (
        <GuideCard
          label={label}
          title={item.title}
          description={item.description}
          imageUrl={item.imageUrl}
          classes={{
            Guide: classes.Guide,
            GuideTitle: classes.GuideTitle,
            Body: classes.Body,
            TopSection: classes.TopSection,
            TopSectionInner: classes.TopSectionInner,
            PreviewContainer: classes.PreviewContainer,
            Preview: classes.Preview,
            Header: classes.Header,
            Title: classes.Title,
            BottomSection: classes.BottomSection,
            Description: classes.Description,
            Panel: 'Panel'
          }}
        />
      );
    case 'video':
      return (
        <VideoCard
          label={label}
          title={item.title}
          thumbnailUrl={item.imageUrl}
          classes={{
            ArtItem: classes.ArtItem,
            PreviewContainer: classes.PreviewContainer,
            Panel: 'Panel',
            VideoPreview: classes.VideoPreview,
            PlayLogo: classes.PlayLogo,
            BottomSection: classes.BottomSection,
            DescriptionRow: classes.DescriptionRow
          }}
        />
      );
    default:
      return (
        <MediaCard
          label={label}
          title={item.title}
          imageUrl={item.imageUrl}
          classes={{
            ArtItem: classes.ArtItem,
            PreviewContainer: classes.PreviewContainer,
            Preview: classes.Preview,
            BottomSection: classes.BottomSection,
            DescriptionRow: classes.DescriptionRow
          }}
        />
      );
  }
};

const CardCell: FC<CardCellProps> = ({ data, classes, style, onActivate }) => {
  const { item, index } = data;
  const variant = getCardVariant(item.type, item.imageWidth, item.imageHeight);
  const label = item.label;
  const sizeClass = getVariantSizeClass(variant);

  const cellClasses = cls(classes.CommunityItem, sizeClass ? classes[sizeClass] : null, `Index${index}`, 'Panel');

  return (
    <Focusable
      style={style}
      data-id={item.published_file_id}
      role='gridcell'
      className={cellClasses}
      onActivate={() => onActivate?.(item)}
    >
      <div className={classes.ChildItem} style={{ display: 'contents' }}>
        <CardContent variant={variant} item={item} label={label} classes={classes} />
        <AuthorRow
          avatarUrl={item.creatorAvatar}
          creatorName={item.creatorName ?? 'Unknown'}
          classes={{
            AuthorSection: classes.AuthorSection,
            Avatar: classes.Avatar,
            AuthorName: classes.AuthorName,
            avatarHolder: avatarClasses.avatarHolder,
            avatarStatus: avatarClasses.avatarStatus,
            avatar: avatarClasses.avatar,
            Small: classes.Small
          }}
        />
        <SettingsButton classes={{ MenuButton: classes.MenuButton }} />
        <ControlsRow
          votesFor={item.votesFor}
          ratingStars={item.ratingStars}
          isGuide={variant === 'guide'}
          classes={{
            Controls: classes.Controls,
            Control: classes.Control,
            Icon16: classes.Icon16,
            Reactions: classes.Reactions,
            ThumbsUp: classes.ThumbsUp,
            ThumbsDown: classes.ThumbsDown,
            HasClickEvent: classes.HasClickEvent,
            Button: classes.Button,
            Count: classes.Count,
            Comments: classes.Comments
          }}
        />
      </div>
    </Focusable>
  );
};

interface CommunityTabProps {
  appid?: string;
  items?: CommunityFeedItem[];
}

const DEFAULT_ITEMS: CommunityFeedItem[] = [
  { published_file_id: '1', type: 5, label: 'Screenshot', title: 'Sample Screenshot', creatorName: 'User1' },
  { published_file_id: '2', type: 3, label: 'Artwork', title: 'Tall Artwork', creatorName: 'User2' },
  { published_file_id: '3', type: 5, label: 'Screenshot', title: 'Another Screenshot', creatorName: 'User3' },
  { published_file_id: '4', type: 5, label: 'Screenshot', title: 'Game Screenshot', creatorName: 'User4' },
  { published_file_id: '5', type: 5, label: 'Screenshot', title: 'Epic Moment', creatorName: 'User5' },
  { published_file_id: '6', type: 3, label: 'Artwork', title: 'Fan Art', creatorName: 'User6' },
  {
    published_file_id: '7',
    type: 9,
    label: 'Community Guide',
    title: 'How to fix issues',
    description: 'Step by step guide.',
    creatorName: 'User7'
  },
  {
    published_file_id: '8',
    type: 9,
    label: 'Community Guide',
    title: 'Tips and Tricks',
    description: 'Advanced techniques.',
    creatorName: 'User8'
  },
  {
    published_file_id: '9',
    type: 9,
    label: 'Community Guide',
    title: 'Getting Started',
    description: 'A beginners guide.',
    creatorName: 'User9'
  },
  {
    published_file_id: '10',
    type: 9,
    label: 'Community Guide',
    title: 'Installation Guide',
    description: 'How to install.',
    creatorName: 'User10'
  },
  {
    published_file_id: '11',
    type: 9,
    label: 'Community Guide',
    title: 'Advanced Tips',
    description: 'Expert strategies.',
    creatorName: 'User11'
  },
  { published_file_id: '12', type: 3, label: 'Artwork', title: 'Beautiful Landscape', creatorName: 'User12' },
  { published_file_id: '13', type: 4, label: 'Video', title: 'Gameplay Trailer', creatorName: 'User13' }
];

const CommunityTab: FC<CommunityTabProps> = ({ appid, items: propItems }) => {
  const { mappings } = useShortcutMappings();
  const [page, setPage] = useState(1);
  const [allItems, setAllItems] = useState<CommunityFeedItem[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [apiError, setApiError] = useState(false);
  const [hasMore, setHasMore] = useState(true);
  const loadMoreRef = useRef<HTMLDivElement>(null);

  const mappedAppId = appid ? mappings.find((mapping) => mapping.shortcutAppId === appid)?.steamAppId : undefined;

  // Debug: print the FileDetails class mappings from the detail modal
  useEffect(() => {
    d();
    checkSpecificHashes();
  }, []);

  const openDetailModal = useCallback((item: CommunityFeedItem) => {
    const modalResult = showModal(
      <ModalRoot bAllowFullSize onCancel={() => modalResult.Close()} className='gsp-artwork-modal'>
        <FileDetailsModal
          onClose={() => modalResult.Close()}
          imageUrl={item.fullImageUrl ?? item.imageUrl}
          creatorName={item.creatorName}
          creatorAvatar={item.creatorAvatar}
          votesFor={item.votesFor}
          commentCount={item.commentCount}
        />
      </ModalRoot>
    );
  }, []);

  // Reset when the mapped app changes
  useEffect(() => {
    setPage(1);
    setAllItems(null);
    setHasMore(true);
    setApiError(false);
    setLoading(false);
  }, [mappedAppId]);

  // Fetch current page
  useEffect(() => {
    if (!mappedAppId) return undefined;

    setLoading(true);
    setApiError(false);

    const abortController = new AbortController();
    const url = `${API_BASE}/${mappedAppId}?${buildParams(page).toString()}`;

    void (async () => {
      try {
        const data = await fetcher.get<SteamCommunityFeedResponse>(url, abortController.signal);
        const newItems = data.hub.map(mapApiItem);
        setAllItems((prev) => (page === 1 ? newItems : [...(prev ?? []), ...newItems]));
        if (newItems.length === 0) setHasMore(false);
        setLoading(false);
      } catch (error) {
        if (error instanceof DOMException && error.name === 'AbortError') return;
        console.warn('[CommunityTab] Failed to fetch community feed', error);
        setApiError(true);
        setLoading(false);
      }
    })();

    return () => abortController.abort();
  }, [mappedAppId, page]);

  // Trigger next page when the load-more element scrolls into view
  useEffect(() => {
    const el = loadMoreRef.current;
    if (el && hasMore && mappedAppId) {
      const observer = new IntersectionObserver(
        ([entry]) => {
          if (entry.isIntersecting && !loading) {
            setPage((p) => p + 1);
          }
        },
        { threshold: 0.1 }
      );

      observer.observe(el);
      return () => observer.disconnect();
    }

    return undefined;
  }, [hasMore, loading, mappedAppId]);

  const items = propItems ?? allItems ?? (mappedAppId ? [] : DEFAULT_ITEMS);

  const classes = communityClasses;

  if (apiError && allItems === null) {
    return <div>Error loading community content.</div>;
  }

  if (loading && allItems === null) {
    return <div>Loading community content...</div>;
  }

  const chunks = getDynamicChunks(items, 5);

  const grid: ReactNode = (
    <Focusable
      role='grid'
      aria-readonly='true'
      aria-rowcount={-1}
      aria-colcount={-1}
      className={joinClassNames(classes.InnerContainer, 'Panel')}
    >
      {chunks.map((chunk, chunkIndex) => (
        <Focusable
          key={chunkIndex}
          role='row'
          aria-rowindex={chunkIndex + 1}
          className={joinClassNames(classes.AppOverviewRow, classes.AutoRow)}
          style={{ display: 'grid', gridTemplateColumns: 'repeat(5, minmax(250px, 1fr))' }}
        >
          {chunk.map((item) => (
            <CardCell
              key={item.published_file_id ?? `${chunkIndex}-${item.gridColStart}`}
              data={{ item: item as unknown as CommunityFeedItem, index: item.gridColStart }}
              classes={classes}
              style={{
                gridColumn: `span ${item.spanWidth}`,
                gridRow: `span ${item.spanHeight}`
              }}
              onActivate={openDetailModal}
            />
          ))}
        </Focusable>
      ))}
      {hasMore && mappedAppId && <div ref={loadMoreRef} />}
    </Focusable>
  );

  return (
    <>
      <div className={cls(seekClasses['AppDetailsContent'])}>
        <div className={cls(seekClasses['SeekTarget'])}>
          <div
            role='region'
            className={cls(sectionClasses['AppDetailsSection'], communityClasses['CommunityContentContainer'], 'Panel')}
          >
            <h2
              className={cls(
                resetClasses['Reset'],
                sectionClasses['SectionHeader'],
                seekClasses['PadLeft'],
                headerClasses['HeaderStyles']
              )}
            >
              <div className={cls(sectionClasses['Label'])}>
                <div className={cls(sectionClasses['LabelText'])}>Community Content</div>
              </div>
              <div />
            </h2>
            <div
              className={cls(
                sectionClasses['AppDetailsSectionContainer'],
                sectionClasses['AppDetailsSectionHasLabel'],
                'Panel'
              )}
            >
              <div className={cls(focusClasses['FocusRingRoot'])} />
              {grid}
            </div>
          </div>
        </div>
      </div>
    </>
  );
};

export default CommunityTab;
