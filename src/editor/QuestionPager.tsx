import { Icon } from '../ui/Icon';
import type { EditorText } from './editorText';

/** Opens the question before or after the one on the screen. The order is changed in the question list. */
export function QuestionPager({ index, total, tx, onStep }: { index: number; total: number; tx: EditorText; onStep: (step: -1 | 1) => void }) {
  return (
    <span className="question-pager">
      <button type="button" className="icon-button" disabled={index === 0} aria-label={tx('previousQuestion')} title={`${tx('previousQuestion')} (Alt+↑)`} onClick={() => onStep(-1)}><Icon name="arrowBack" /></button>
      <button type="button" className="icon-button" disabled={index === total - 1} aria-label={tx('nextQuestion')} title={`${tx('nextQuestion')} (Alt+↓)`} onClick={() => onStep(1)}><Icon name="arrowForward" /></button>
    </span>
  );
}
