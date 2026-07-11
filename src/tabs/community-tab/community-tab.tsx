import type { FC } from 'react';
import { useEffect, useState } from 'react';
import { requestMappedAppDetails } from '@/shared/mapped-app-details';
import { parseSteamAppId } from '@/shared/steam-app-id';
import { useShortcutMappings } from '@/shared/hooks/useShortcutMappings';
import {
  installShortcutCommunityVideoPatch,
  resolveNativeCommunitySection
} from '@/tabs/community-tab/community-section-native';
import type { TabContentReplacementProps } from '@/tabs/tab-registry';

const CommunityTab: FC<TabContentReplacementProps> = ({ appid: shortcutAppId, originalContent }) => {
  const { mappings } = useShortcutMappings();
  const storedAppId = mappings.find((mapping) => mapping.shortcutAppId === shortcutAppId)?.steamAppId;
  const mappedAppId = parseSteamAppId(storedAppId);
  const NativeCommunitySection = mappedAppId ? resolveNativeCommunitySection() : undefined;
  const [isMappedAppReady, setIsMappedAppReady] = useState<number | null>(null);

  useEffect(() => {
    if (!mappedAppId || !NativeCommunitySection) {
      setIsMappedAppReady(null);
      return undefined;
    }

    let isCurrent = true;
    setIsMappedAppReady(null);

    requestMappedAppDetails(mappedAppId)
      .then(() => {
        if (isCurrent) setIsMappedAppReady(mappedAppId);
      })
      .catch((error) => {
        if (isCurrent) console.warn('[Game Shortcut Patcher][Community] mapped details could not be loaded', error);
      });

    return () => {
      isCurrent = false;
    };
  }, [mappedAppId, NativeCommunitySection]);

  useEffect(() => {
    if (isMappedAppReady !== mappedAppId || !NativeCommunitySection) return undefined;
    return installShortcutCommunityVideoPatch();
  }, [mappedAppId, NativeCommunitySection, isMappedAppReady]);

  if (!mappedAppId || !NativeCommunitySection || isMappedAppReady !== mappedAppId) return originalContent;

  return (
    <div data-gsp-shortcut-community='true'>
      <NativeCommunitySection key={mappedAppId} appid={mappedAppId} />
    </div>
  );
};

export default CommunityTab;
