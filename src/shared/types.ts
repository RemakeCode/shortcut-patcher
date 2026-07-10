export interface CommunityFeedItem {
  published_file_id?: string;
  type: number;
  label: string;
  title?: string;
  description?: string;
  imageUrl?: string;
  fullImageUrl?: string;
  imageWidth?: number;
  imageHeight?: number;
  youtubeVideoId?: string;
  creatorName?: string;
  creatorAvatar?: string;
  votesFor?: number;
  commentCount?: number;
  views?: number;
  ratingStars?: number;
}

export interface SteamCommunityFeedItem {
  published_file_id?: string;
  type: number;
  title?: string;
  description?: string;
  preview_image_url?: string;
  full_image_url?: string;
  image_width?: number;
  image_height?: number;
  youtube_video_id?: string;
  comment_count?: number;
  votes_for?: number;
  rating_stars?: number;
  views?: number;
  creator?: {
    name?: string;
    steamid?: string;
    avatar?: string;
  };
  reactions?: Array<{
    reaction_type: number;
    count: number;
  }>;
}

export interface SteamCommunityFeedResponse {
  cached: boolean;
  hub: SteamCommunityFeedItem[];
}

export type CardVariant = 'standard' | 'tall-artwork' | 'guide' | 'video';
