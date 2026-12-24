import type { Question } from '../domain';
import { Icon } from '../ui/Icon';
import type { EditorText } from './editorText';
import { QuestionPager } from './QuestionPager';

type Props = {
  question: Question;
  index: number;
  total: number;
  tx: EditorText;
  onStep: (step: -1 | 1) => void;
  onDuplicate: () => void;
  onDelete: () => void;
};

/** Stays on the screen from one question to the next, so that the arrows take every tap of a quick series. */
export function QuestionHeader({ question, index, total, tx, onStep, onDuplicate, onDelete }: Props) {
  return (
    <header className="editor-head">
      <div>
        <p className="eyebrow">{tx('questionOf', { n: index + 1, total })}</p>
        <h2>{question.text.trim() || tx('untitledQuestion')}</h2>
      </div>
      <div className="question-actions">
        <QuestionPager index={index} total={total} tx={tx} onStep={onStep} />
        <button type="button" className="icon-button" aria-label={tx('duplicate')} title={tx('duplicate')} onClick={onDuplicate}><Icon name="contentCopy" /></button>
        {total > 1 && <button type="button" className="icon-button danger" aria-label={tx('deleteQuestion')} title={tx('deleteQuestion')} onClick={onDelete}><Icon name="delete" /></button>}
      </div>
    </header>
  );
}
