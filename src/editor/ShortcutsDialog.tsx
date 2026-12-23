import { Fragment, useId, useRef } from 'react';
import { Modal } from '../ui/notify/Modal';
import type { useEditorText } from './editorText';

const SHORTCUTS = [['Ctrl+S', 'shortcutSave'], ['Ctrl+Z', 'shortcutUndo'], ['Ctrl+Shift+Z', 'shortcutRedo'], ['Ctrl+Enter', 'shortcutAdd'], ['Ctrl+D', 'shortcutDuplicate'],
  ['Alt+Delete', 'shortcutDelete'], ['Alt+↑ / ↓', 'shortcutNav'], ['Alt+Shift+↑ / ↓', 'shortcutMove']] as const;

export function ShortcutsDialog({ tx, onClose }: { tx: ReturnType<typeof useEditorText>; onClose: () => void }) {
  const titleId = useId();
  const closeRef = useRef<HTMLButtonElement>(null);
  return (
    <Modal labelledBy={titleId} className="shortcuts-dialog" initialFocus={closeRef} onDismiss={onClose}>
      <h2 id={titleId}>{tx('shortcuts')}</h2>
      <dl>
        {SHORTCUTS.map(([keys, label]) => <div key={keys}><dt>{keys.split('+').map((key, index) => <Fragment key={key}>{index > 0 && <span className="sr-only">+</span>}<kbd>{key}</kbd></Fragment>)}</dt><dd>{tx(label)}</dd></div>)}
      </dl>
      <div className="dialog-actions"><button ref={closeRef} type="button" className="button button-primary" onClick={onClose}>{tx('close')}</button></div>
    </Modal>
  );
}
