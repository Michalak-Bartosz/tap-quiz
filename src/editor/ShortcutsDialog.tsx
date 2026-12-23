import { useModalFocus } from '../ui/useModalFocus';
import type { useEditorText } from './editorText';

const SHORTCUTS = [['Ctrl+S', 'shortcutSave'], ['Ctrl+Z', 'shortcutUndo'], ['Ctrl+Shift+Z', 'shortcutRedo'], ['Ctrl+Enter', 'shortcutAdd'], ['Ctrl+D', 'shortcutDuplicate'],
  ['Alt+Delete', 'shortcutDelete'], ['Alt+↑ / ↓', 'shortcutNav'], ['Alt+Shift+↑ / ↓', 'shortcutMove']] as const;

export function ShortcutsDialog({ tx, onClose }: { tx: ReturnType<typeof useEditorText>; onClose: () => void }) {
  const { ref, onKeyDown } = useModalFocus<HTMLDivElement>(onClose);
  return (
    <div className="crop-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <div ref={ref} className="crop-dialog shortcuts-dialog" role="dialog" aria-modal="true" aria-label={tx('shortcuts')} tabIndex={-1} onKeyDown={onKeyDown}>
        <h2>{tx('shortcuts')}</h2>
        <dl>
          {SHORTCUTS.map(([keys, label]) => <div key={keys}><dt><kbd>{keys}</kbd></dt><dd>{tx(label)}</dd></div>)}
        </dl>
        <div className="crop-actions"><button type="button" className="button button-primary" onClick={onClose}>{tx('close')}</button></div>
      </div>
    </div>
  );
}
