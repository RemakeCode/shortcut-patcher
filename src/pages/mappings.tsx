import type { FC } from 'react';
import { useState } from 'react';
import {
  ConfirmModal,
  DialogBody,
  DialogButton,
  DialogControlsSection,
  Field,
  Focusable,
  PanelSection,
  showModal
} from '@decky/ui';
import { FiTrash2 } from 'react-icons/fi';
import { patchMapping, removeMapping, type ShortcutMapping } from '@/shared/backend-state/state-service';
import { useBackendState } from '@/shared/hooks/useBackendState';
import { useShortcutMappings } from '@/shared/hooks/useShortcutMappings';
import { useShortcuts } from '@/shared/hooks/useShortcuts';

export const MAPPINGS_ROUTE = '/game-shortcut-patcher/mappings';

//language=css
const styles = `
  .gsp-mappings-page {
    padding: 54px 2.4vw
  }
  .gsp-mappings {
    display:flex;
    flex-direction: column;
    gap: 1px;
  }
  .gsp-mappings-header {
    margin-block-end:24px;
    border-radius: var(--round-radius-size);
  }
  .gsp-mappings-item {
    border-radius: var(--round-radius-size);
  }

  .gsp-remove-mapping-button {
    display: flex;
    width: 32px;
    min-width: 32px;
    height: 32px;
    min-height: 32px;
    align-items: center;
    justify-content: center;
    color: var(--text-muted);
    border-radius: 4px;
    cursor: pointer;
  }

  .gsp-remove-mapping-button-focused {
    color: white;
    background: rgba(255, 255, 255, 0.18);
  }
`;

interface MappingConfirmationMessage {
  title: string;
  description: string;
  confirmLabel: string;
}

const mappingConfirmationMessages = {
  removeLiveMapping: (name: string): MappingConfirmationMessage => ({
    title: 'Remove mapping?',
    description: `This will remove the mapping for ${name} and its currently saved playtime value. The shortcut will remain in Steam. If you map it again later, opening and closing the shortcut will allow its current lifetime playtime to be saved again.`,
    confirmLabel: 'Remove mapping'
  }),
  removeMissingMapping: (name: string): MappingConfirmationMessage => ({
    title: 'Remove mapping?',
    description: `The original shortcut for ${name} is no longer in Steam. This will permanently remove the mapping and its saved playtime data. If you add the shortcut again later, it will start as a new mapping without the previous playtime.`,
    confirmLabel: 'Remove mapping'
  }),
  removeSavedMapping: (name: string, sourcePresent: boolean): MappingConfirmationMessage => ({
    title: 'Remove saved Steam record and mapping?',
    description: sourcePresent
      ? `This will remove the plugin-managed Steam record for ${name}, its native library page after Steam refreshes, the mapping, and its saved playtime data. The shortcut will remain in Steam. If you map it again later, opening and closing the shortcut will allow its current lifetime playtime to be saved again.`
      : `This will remove the plugin-managed Steam record for ${name}, its native library page after Steam refreshes, the mapping, and its saved playtime data. The original shortcut will not be restored. If you add and map it again later, opening and closing it will allow playtime to be saved again.`,
    confirmLabel: 'Remove record and mapping'
  }),
  removeSavedRecord: (name: string): MappingConfirmationMessage => ({
    title: 'Remove saved Steam record?',
    description: `This removes the plugin-managed Steam record for ${name} but keeps the mapping and its saved playtime data. You can preserve the mapping again later.`,
    confirmLabel: 'Remove from Steam'
  })
} as const;

function showMappingConfirmation(message: MappingConfirmationMessage, onConfirm: () => Promise<void>): void {
  let modal: ReturnType<typeof showModal> | undefined;
  const closeModal = () => modal?.Close();
  modal = showModal(
    <ConfirmModal
      strDescription={message.description}
      strOKButtonText={message.confirmLabel}
      strCancelButtonText='Cancel'
      bDestructiveWarning
      onCancel={closeModal}
      onOK={() => {
        closeModal();
        void onConfirm();
      }}
    />,
    undefined,
    { strTitle: message.title }
  );
}

const Mappings: FC = () => {
  const { state: backendState, error: backendError } = useBackendState();
  const { mappings } = useShortcutMappings();
  const shortcuts = useShortcuts();
  const [error, setError] = useState<string>();
  const [busyKey, setBusyKey] = useState<string>();

  const handleAdd = async (mapping: ShortcutMapping) => {
    const key = `${mapping.shortcutAppId}:${mapping.steamAppId}`;
    setBusyKey(key);
    setError(undefined);
    try {
      await patchMapping(mapping.shortcutAppId, { playtime: mapping.playtime, saveToSteam: true });
    } catch (addError: unknown) {
      setError(addError instanceof Error ? addError.message : 'The mapping could not be added to Steam.');
    } finally {
      setBusyKey(undefined);
    }
  };

  const handleRemoveSavedRecord = async (mapping: ShortcutMapping) => {
    const key = `${mapping.shortcutAppId}:${mapping.steamAppId}`;
    setBusyKey(key);
    setError(undefined);
    try {
      await patchMapping(mapping.shortcutAppId, { saveToSteam: false });
    } catch (removeError: unknown) {
      setError(removeError instanceof Error ? removeError.message : 'The mapping could not be removed from Steam.');
    } finally {
      setBusyKey(undefined);
    }
  };

  const handleRemoveMapping = async (mapping: ShortcutMapping) => {
    const key = `${mapping.shortcutAppId}:${mapping.steamAppId}`;
    setBusyKey(key);
    setError(undefined);
    try {
      await removeMapping(mapping.shortcutAppId);
    } catch (removeError: unknown) {
      setError(removeError instanceof Error ? removeError.message : 'The mapping could not be removed.');
    } finally {
      setBusyKey(undefined);
    }
  };

  const confirmRemoveMapping = (mapping: ShortcutMapping, sourcePresent: boolean) => {
    const message = mapping.saveToSteam
      ? mappingConfirmationMessages.removeSavedMapping(mapping.name, sourcePresent)
      : sourcePresent
        ? mappingConfirmationMessages.removeLiveMapping(mapping.name)
        : mappingConfirmationMessages.removeMissingMapping(mapping.name);
    showMappingConfirmation(message, async () => handleRemoveMapping(mapping));
  };

  return (
    <>
      <style>{styles}</style>
      <DialogBody className='gsp-mappings-page'>
        <PanelSection title='Steam Game Mappings Management'>
          <DialogControlsSection>
            <Field
              className='gsp-mappings-header'
              label='Manage mappings'
              description={
                !error
                  ? 'Mappings remain available after their Steam shortcuts disappear. Add one to Steam when you want its native page preserved.'
                  : 'Mapping operation needs attention'
              }
            />
          </DialogControlsSection>

          {!backendState && (
            <DialogControlsSection>
              <Field
                label='Backend state is unavailable'
                description={backendError ?? 'Try again when the plugin backend is ready.'}
              />
            </DialogControlsSection>
          )}
          {backendState && mappings.length === 0 && (
            <DialogControlsSection>
              <Field label='No mappings' description='Create a shortcut mapping in the Quick Access Menu first.' />
            </DialogControlsSection>
          )}
          <div className='gsp-mappings'>
            {mappings.map((mapping) => {
              const key = `${mapping.shortcutAppId}:${mapping.steamAppId}`;
              const isBusy = busyKey === key;
              const sourcePresent = shortcuts.some((shortcut) => shortcut.appid === mapping.shortcutAppId);
              const canAdd = !mapping.saveToSteam && !sourcePresent;
              const canRemove = mapping.saveToSteam;
              const status = mapping.saveToSteam
                ? 'Preserved in Steam'
                : sourcePresent
                  ? 'Shortcut present'
                  : 'Ready to preserve';
              return (
                <DialogControlsSection key={key}>
                  <Field label={mapping.name} description={status} className='gsp-mappings-item'>
                    <Focusable
                      className='gsp-remove-mapping-button'
                      focusClassName='gsp-remove-mapping-button-focused'
                      role='button'
                      noFocusRing
                      aria-label={`Remove mapping for ${mapping.name}`}
                      onActivate={() => !isBusy && confirmRemoveMapping(mapping, sourcePresent)}
                      onClick={() => !isBusy && confirmRemoveMapping(mapping, sourcePresent)}
                    >
                      <FiTrash2 aria-hidden size={18} />
                    </Focusable>
                  </Field>
                  {canAdd && (
                    <Field label='Preserve in Steam' description='Create a managed Steam record for this mapping.'>
                      <DialogButton disabled={isBusy} onClick={() => void handleAdd(mapping)}>
                        {isBusy ? 'Working…' : 'Add to Steam'}
                      </DialogButton>
                    </Field>
                  )}
                  {canRemove && (
                    <Field
                      label='Remove from Steam'
                      description='Remove the managed Steam record but keep this mapping.'
                    >
                      <DialogButton
                        disabled={isBusy}
                        onClick={() =>
                          showMappingConfirmation(
                            mappingConfirmationMessages.removeSavedRecord(mapping.name),
                            async () => handleRemoveSavedRecord(mapping)
                          )
                        }
                      >
                        {isBusy ? 'Working…' : 'Remove from Steam'}
                      </DialogButton>
                    </Field>
                  )}
                </DialogControlsSection>
              );
            })}
          </div>
        </PanelSection>
      </DialogBody>
    </>
  );
};

export default Mappings;
