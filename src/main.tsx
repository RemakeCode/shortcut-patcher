import type { FC } from 'react';
import { DialogButton, Field, PanelSection, PanelSectionRow } from '@decky/ui';
import ShortcutMappingPanel from '@/qam/shortcut-mapping-panel';
import LoadingSpinner from '@/shared/components/loading-spinner';
import { useBackendState } from '@/shared/hooks/useBackendState';

const MainPage: FC = () => {
  const { state, error, retry } = useBackendState();

  if (!state && error) {
    return (
      <PanelSection title='Backend unavailable'>
        <PanelSectionRow>
          <Field label='Game Shortcut Patcher could not load its state.' description={error}>
            <DialogButton onClick={() => void retry().catch((): void => undefined)}>Retry</DialogButton>
          </Field>
        </PanelSectionRow>
      </PanelSection>
    );
  }
  if (!state) return <LoadingSpinner />;

  return <ShortcutMappingPanel />;
};

export default MainPage;
