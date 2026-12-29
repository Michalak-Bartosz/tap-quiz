import { useRef, useState } from 'react';
import type { Quiz } from '../../domain';
import type { Locale } from '../../i18n';
import { Modal } from '../../ui/notify/Modal';
import { RoomSetupFields, type RoomSetupValue } from '../rules/RoomSetupFields';
import type { RulesTranslate } from '../rules/types';

/** The Setup screen's choices over the lobby; nothing changes in the Room until they are applied. */
export function RoomRulesDialog({ initial, quiz, onApply, onDismiss, locale, t }: {
  initial: RoomSetupValue; quiz: Quiz; onApply: (value: RoomSetupValue) => void; onDismiss: () => void; locale: Locale; t: RulesTranslate;
}) {
  const cancel = useRef<HTMLButtonElement>(null);
  const [value, setValue] = useState(initial);
  return (
    <Modal labelledBy="room-rules-title" className="room-rules-dialog" initialFocus={cancel} onDismiss={onDismiss}>
      <h2 id="room-rules-title">{t('roomRulesTitle')}</h2>
      <div className="room-rules-fields">
        <RoomSetupFields value={value} onChange={(patch) => setValue((previous) => ({ ...previous, ...patch }))} quiz={quiz} locale={locale} t={t} />
      </div>
      <div className="dialog-actions">
        <button ref={cancel} type="button" className="button button-quiet" onClick={onDismiss}>{t('cancel')}</button>
        <button type="button" className="button button-primary" onClick={() => onApply(value)}>{t('applyRules')}</button>
      </div>
    </Modal>
  );
}
