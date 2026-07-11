import type { FC } from 'react';
import { useEffect } from 'react';
import { Field, PanelSection, PanelSectionRow } from '@decky/ui';
import { useShortcutMappings } from '@/shared/hooks/useShortcutMappings';
import {
  installShortcutCommunityVideoPatch,
  resolveNativeCommunitySection
} from '@/tabs/community-tab/community-section-native';

interface CommunityTabProps {
  appid: string;
}

interface ShortcutOverview {
  display_name?: unknown;
}

const MAX_STEAM_APP_ID = 0xffffffff;

function parseSteamAppId(value?: string): number | null {
  if (!value || !/^\d+$/.test(value)) return null;

  const appId = Number(value);
  return Number.isSafeInteger(appId) && appId > 0 && appId <= MAX_STEAM_APP_ID ? appId : null;
}

function getShortcutDisplayName(shortcutAppId: string): string {
  const numericAppId = Number(shortcutAppId);
  const overview = Number.isSafeInteger(numericAppId)
    ? (window.appStore.GetAppOverviewByAppID(numericAppId) as ShortcutOverview | null)
    : null;

  return typeof overview?.display_name === 'string' ? overview.display_name : `App ${shortcutAppId}`;
}

const GameInfoFallback: FC<{ shortcutAppId: string }> = ({ shortcutAppId }) => (
  <PanelSection title='Game Info'>
    <PanelSectionRow>
      <Field label='Shortcut' description={getShortcutDisplayName(shortcutAppId)} />
    </PanelSectionRow>
  </PanelSection>
);

const CommunityTab: FC<CommunityTabProps> = ({ appid: shortcutAppId }) => {
  const { mappings } = useShortcutMappings();
  const storedAppId = mappings.find((mapping) => mapping.shortcutAppId === shortcutAppId)?.steamAppId;
  const mappedAppId = parseSteamAppId(storedAppId);
  const NativeCommunitySection = mappedAppId ? resolveNativeCommunitySection() : undefined;

  useEffect(() => {
    if (!mappedAppId || !NativeCommunitySection) return undefined;
    return installShortcutCommunityVideoPatch();
  }, [mappedAppId, NativeCommunitySection]);

  if (!mappedAppId || !NativeCommunitySection) return <GameInfoFallback shortcutAppId={shortcutAppId} />;

  return (
    <div data-gsp-shortcut-community='true'>
      <NativeCommunitySection key={mappedAppId} appid={mappedAppId} />
    </div>
  );
};

export default CommunityTab;
