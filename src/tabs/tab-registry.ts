import type { FC, ReactNode } from 'react';
import CommunityTab from '@/tabs/community-tab/community-tab';
import GameInfoTab from '@/tabs/game-info-tab/game-info-tab';
import YourStuffTab from '@/tabs/your-stuff-tab/your-stuff-tab';

export interface TabContentReplacementProps {
  appid: string;
  originalContent: ReactNode;
}

export const REPLACEABLE_TAB_IDS = {
  community: 'Community',
  gameInfo: 'GameInfo',
  yourStuff: 'YourStuff'
} as const;

export type ReplaceableTabId = (typeof REPLACEABLE_TAB_IDS)[keyof typeof REPLACEABLE_TAB_IDS];

export const tabContentRegistry: Record<ReplaceableTabId, FC<TabContentReplacementProps>> = {
  [REPLACEABLE_TAB_IDS.community]: CommunityTab,
  [REPLACEABLE_TAB_IDS.gameInfo]: GameInfoTab,
  [REPLACEABLE_TAB_IDS.yourStuff]: YourStuffTab
};
