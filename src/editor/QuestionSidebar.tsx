import { formatWeight } from './weightFormat';
import { focusPosition } from '../media/imageZoom';
import { useEffect, useRef, useState, type DragEvent, type KeyboardEvent } from 'react';
import { questionKindOf, type Question, type QuestionKind } from '../domain';
import { ActionMenu } from '../ui/ActionMenu';
import { Icon } from '../ui/Icon';
import type { TranslationKey } from '../i18n';
import type { EditorText, EditorTextKey } from './editorText';
import type { NewQuestionPreset } from './questionOps';
import { QuizArtworkIcon } from '../components/QuizArtworkIcon';
import type { QuizColorKey, QuizIconKey } from '../quiz/quizIconCatalog';

const KIND_ICON: Record<QuestionKind, 'check' | 'checklist' | 'shuffle' | 'list' | 'tune' | 'edit' | 'volumeUp'> = {
  CHOICE: 'list', MULTI: 'checklist', TRUE_FALSE: 'check', ORDERING: 'shuffle', SLIDER: 'tune', TEXT: 'edit', ORAL: 'volumeUp',
};

type PresetRow = readonly [NewQuestionPreset, EditorTextKey, EditorTextKey];
const PRESETS: readonly PresetRow[] = [
  ['CHOICE', 'presetChoice', 'presetChoiceHint'],
  ['MULTI', 'presetMulti', 'presetMultiHint'],
  ['TRUE_FALSE', 'presetTrueFalse', 'presetTrueFalseHint'],
  ['ORDERING', 'presetOrdering', 'presetOrderingHint'],
  ['SLIDER', 'presetSlider', 'presetSliderHint'],
  ['TEXT', 'presetText', 'presetTextHint'],
  ['ORAL', 'presetOral', 'presetOralHint'],
  ['IMAGE', 'presetImage', 'presetImageHint'],
  ['MEDIA', 'presetMedia', 'presetMediaHint'],
];

/** As wide as the sidebar's own buttons. */
const MENU_WIDTH = 280;

type Props = {
  locale: string;
  questions: Question[];
  selected: string;
  invalid: ReadonlySet<string>;
  icon: QuizIconKey;
  color: QuizColorKey;
  quizTitle: string;
  summary: string;
  t: (key: TranslationKey) => string;
  tx: EditorText;
  kindLabel: (kind: QuestionKind) => string;
  onSelect: (id: string) => void;
  onReorder: (from: number, to: number) => void;
  onAdd: (preset: NewQuestionPreset) => void;
  onAi: () => void;
  onDuplicate: (id: string) => void;
  onDelete: (id: string) => void;
};

export function QuestionSidebar({ questions, selected, invalid, icon, color, quizTitle, summary, t, tx, locale, kindLabel, onSelect, onReorder, onAdd, onAi, onDuplicate, onDelete }: Props) {
  const [dragFrom, setDragFrom] = useState<number | null>(null);
  const [dropAt, setDropAt] = useState<number | null>(null);
  const listRef = useRef<HTMLOListElement>(null);

  const onDragStart = (event: DragEvent, index: number) => {
    setDragFrom(index);
    event.dataTransfer.effectAllowed = 'move';
    event.dataTransfer.setData('text/plain', String(index));
  };
  const onDragOver = (event: DragEvent, index: number) => {
    if (dragFrom === null) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = 'move';
    setDropAt(index);
  };
  const finishDrag = () => { setDragFrom(null); setDropAt(null); };
  const onDrop = (event: DragEvent, index: number) => {
    event.preventDefault();
    if (dragFrom !== null && dragFrom !== index) onReorder(dragFrom, index);
    finishDrag();
  };

  // The arrows above a question and Alt with an arrow select rows the list may have scrolled past. Only the list scrolls:
  // scrolling the page would move those arrows from under the next tap.
  useEffect(() => {
    const row = listRef.current?.querySelector<HTMLElement>('.sidebar-item.active');
    const list = row?.closest<HTMLElement>('.studio-sidebar');
    if (!row || !list || list.scrollHeight <= list.clientHeight) return;
    const at = row.getBoundingClientRect();
    const box = list.getBoundingClientRect();
    // At the top of the page the list reaches under the save bar.
    const bottom = Math.min(box.bottom, document.querySelector('.studio-footer')?.getBoundingClientRect().top ?? box.bottom);
    const gap = parseFloat(getComputedStyle(list).paddingTop);
    if (at.top < box.top + gap) list.scrollTop -= box.top + gap - at.top;
    else if (at.bottom > bottom - gap) list.scrollTop += at.bottom - bottom + gap;
    // At its very end the list can still reach under the save bar while the page is not scrolled: the page has to move then.
    const hidden = row.getBoundingClientRect().bottom - (bottom - gap);
    if (hidden > 1) window.scrollBy(0, hidden);
  }, [selected, questions.length]);

  // Moving a row down takes its DOM node, and the keyboard focus with it.
  const move = (button: HTMLButtonElement, from: number, to: number) => {
    onReorder(from, to);
    requestAnimationFrame(() => { if (document.activeElement === document.body) button.focus(); });
  };

  const onKeyDown = (event: KeyboardEvent, index: number) => {
    if (event.altKey && event.shiftKey && (event.key === 'ArrowUp' || event.key === 'ArrowDown')) {
      event.preventDefault();
      onReorder(index, index + (event.key === 'ArrowUp' ? -1 : 1));
      return;
    }
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      const next = listRef.current?.querySelectorAll<HTMLButtonElement>('.sidebar-select')[index + (event.key === 'ArrowUp' ? -1 : 1)];
      next?.focus();
    }
  };

  return (
    <nav className="studio-sidebar" aria-label={tx('tabQuestions')}>
      <button type="button" className={`sidebar-details${selected === 'details' ? ' active' : ''}`} aria-current={selected === 'details' ? 'true' : undefined} onClick={() => onSelect('details')}>
        <span className="quiz-art" data-color={color}><QuizArtworkIcon icon={icon} /></span>
        <span className="sidebar-details-text"><strong>{quizTitle.trim() || tx('details')}</strong><small>{tx('detailsHint')}</small></span>
        <Icon name="edit" size="1em" />
      </button>
      <div className="sidebar-heading"><h2>{tx('tabQuestions')} <span className="count-badge">{questions.length}</span></h2><small>{summary}</small></div>
      <ol className="sidebar-list" ref={listRef}>
        {questions.map((question, index) => {
          const kind = questionKindOf(question);
          const active = question.id === selected;
          return (
            <li
              key={question.id}
              className={`sidebar-item${active ? ' active' : ''}${invalid.has(question.id) ? ' invalid' : ''}${dragFrom === index ? ' dragging' : ''}${dropAt === index && dragFrom !== null && dragFrom !== index ? (dragFrom < index ? ' drop-after' : ' drop-before') : ''}`}
              draggable
              onDragStart={(event) => onDragStart(event, index)}
              onDragOver={(event) => onDragOver(event, index)}
              onDrop={(event) => onDrop(event, index)}
              onDragEnd={finishDrag}
            >
              <span className="sidebar-grip" aria-hidden="true" title={tx('dragHandle')}><Icon name="dragIndicator" size="1.1em" /></span>
              <button type="button" className="sidebar-select" aria-current={active ? 'true' : undefined} onClick={() => onSelect(question.id)} onKeyDown={(event) => onKeyDown(event, index)}>
                <span className="sidebar-thumb" aria-hidden="true">
                  {question.imageUrl && /^(https?:|data:image\/)/i.test(question.imageUrl)
                    ? <img src={question.imageUrl} alt="" loading="lazy" style={{ objectPosition: focusPosition(question.imageFocus) }} />
                    : <span className={`thumb-kind kind-${kind.toLowerCase()}`}><Icon name={KIND_ICON[kind]} size="1.4em" /></span>}
                  <b>{index + 1}</b>
                </span>
                <span className="sidebar-copy">
                  <strong>
                    {invalid.has(question.id) && <span className="sidebar-issue" role="img" aria-label={tx('statusIssues', { count: 1 })}><Icon name="warning" size="1.1em" /></span>}
                    {question.pointsWeight !== 1 && <span className="sidebar-weight">{formatWeight(question.pointsWeight, locale)}</span>}
                    {question.text.trim() || tx('untitledQuestion')}
                  </strong>
                  <small>{kindLabel(kind)}</small>
                  {/* Drawn over the picture: beside the type's name they left it a letter or two. */}
                  <span className="thumb-marks">
                    <span className="thumb-time">{question.timeLimit}{tx('seconds')}</span>
                    <span className="thumb-flags">
                      {question.audioSourceType && <span role="img" aria-label={tx('avTitle')} title={tx('avTitle')}><Icon name="musicNote" size="1em" /></span>}
                      {question.delivery === 'buzzer' && <span role="img" aria-label={tx('deliveryBuzzer')} title={tx('deliveryBuzzer')}><Icon name="bolt" size="1em" /></span>}
                      {question.delivery === 'single' && <span role="img" aria-label={tx('deliverySingle')} title={tx('deliverySingle')}><Icon name="person" size="1em" /></span>}
                    </span>
                  </span>
                </span>
              </button>
              <span className="sidebar-actions">
                {questions.length > 1 && <>
                  <button type="button" className="icon-button" disabled={index === 0} aria-label={`${t('moveUp')} ${index + 1}`} title={`${t('moveUp')} (Alt+Shift+↑)`} onClick={(event) => move(event.currentTarget, index, index - 1)}><Icon name="arrowUp" size="1em" /></button>
                  <button type="button" className="icon-button" disabled={index === questions.length - 1} aria-label={`${t('moveDown')} ${index + 1}`} title={`${t('moveDown')} (Alt+Shift+↓)`} onClick={(event) => move(event.currentTarget, index, index + 1)}><Icon name="arrowDown" size="1em" /></button>
                </>}
                <button type="button" className="icon-button" aria-label={`${tx('duplicate')} ${index + 1}`} title={tx('duplicate')} onClick={() => onDuplicate(question.id)}><Icon name="contentCopy" size="1em" /></button>
                {questions.length > 1 && <button type="button" className="icon-button danger" aria-label={`${tx('deleteQuestion')} ${index + 1}`} title={tx('deleteQuestion')} onClick={() => onDelete(question.id)}><Icon name="delete" size="1em" /></button>}
              </span>
            </li>
          );
        })}
      </ol>
      <div className="sidebar-add">
        <div className="add-split">
          <button type="button" className="button button-primary add-main" onClick={() => onAdd('CHOICE')}><Icon name="add" /> {tx('addQuestion')}</button>
          <ActionMenu label={tx('moreTypes')} triggerIcon="expandMore" triggerClass="button button-primary add-more" width={MENU_WIDTH}
            items={PRESETS.map(([preset, label, hint]) => ({ label: tx(label), hint: tx(hint), onSelect: () => onAdd(preset) }))} />
        </div>
        <button type="button" className="button button-quiet add-ai" onClick={onAi}><Icon name="sparkle" /> {tx('aiOpen')}</button>
      </div>
    </nav>
  );
}
