import type { FC } from 'react';
import CommunityTabContent from '@/tabs/community-tab-content';

export const REPLACEABLE_TAB_IDS = {
  community: 'Community'
} as const;

export type ReplaceableTabId = (typeof REPLACEABLE_TAB_IDS)[keyof typeof REPLACEABLE_TAB_IDS];

export const tabContentRegistry: Record<ReplaceableTabId, FC<{ appid: string }>> = {
  [REPLACEABLE_TAB_IDS.community]: CommunityTabContent
};
