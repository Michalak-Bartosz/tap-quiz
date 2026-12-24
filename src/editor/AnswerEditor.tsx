import { useState, type DragEvent, type MouseEvent } from 'react';
import { flushSync } from 'react-dom';
import { ORDERING_MAX_ITEMS, correctOptions, questionKindOf, type Question } from '../domain';
import { Icon } from '../ui/Icon';
import type { TranslationKey } from '../i18n';
import type { EditorText } from './editorText';
import { NumberInput } from './NumberInput';
import { useFocusNewRow } from './useFocusNewRow';
import { TipField } from './TipField';
import { LabelWithTip } from '../ui/InfoTip';
import { CheckRow } from '../ui/CheckRow';
import { DEFAULT_SLIDER, defaultCloseRange, moveInList, orderAfterRemoval, removeOption } from './questionOps';
import { ORAL_MAX_PARTS, PART_LABEL_MAX_LENGTH, PART_VALUE_MAX_LENGTH, TEXT_MAX_ACCEPTED, TEXT_MAX_LENGTH, type AnswerPart } from '../domain';

type Translate = (key: TranslationKey, values?: Record<string, string | number>) => string;
type Props = { question: Question; index: number; t: Translate; tx: EditorText; onChange: OnQuestionChange };
/** `optionOrder[newIndex]` is the previous index of each answer when answers were removed or reordered. */
export type OnQuestionChange = (question: Question, optionOrder?: number[]) => void;

const letter = (index: number) => String.fromCharCode(65 + index);

/** A question keeps at least two answers, so the button shows only above that. */
function RemoveAnswer({ question, index, t, onChange }: Pick<Props, 'question' | 't' | 'onChange'> & { index: number }) {
  if (question.options.length <= 2) return null;
  return <button type="button" className="remove-option" aria-label={`${t('removeAnswer')} ${index + 1}`} onClick={() => onChange(removeOption(question, index), orderAfterRemoval(question.options.length, index))}><Icon name="close" /></button>;
}

export function AnswerEditor({ question, index, t, tx, onChange }: Props) {
  const kind = questionKindOf(question);
  const { rowsRef, rowAdded } = useFocusNewRow<HTMLDivElement>(question.options.length);
  const setOption = (i: number, value: string) => onChange({ ...question, options: question.options.map((item, k) => k === i ? value : item) });

  if (kind === 'TRUE_FALSE') {
    // Same row as a choice answer; the two texts are fixed, so the whole row picks the correct one.
    return (
      <div className="answers-editor">
        <div className="editor-options" role="radiogroup" aria-label={t('answerOptions')}>
          {question.options.map((option, i) => {
            const correct = question.correctOptionIndex === i;
            return (
              <label key={i} className={`editor-option tf-choice option-editor-${i}${correct ? ' correct' : ''}`}>
                <span className="option-letter">{letter(i)}</span>
                <span className="tf-text">{option}</span>
                <span className="correct-picker" title={tx('answerCorrect')}>
                  <input type="radio" name={`correct-${index}`} checked={correct} aria-label={`${tx('answerCorrect')}: ${option}`} onChange={() => onChange({ ...question, correctOptionIndex: i })} />
                  <Icon name="check" />
                </span>
              </label>
            );
          })}
        </div>
      </div>
    );
  }

  if (kind === 'SLIDER') return <SliderEditor question={question} tx={tx} onChange={onChange} />;
  if (kind === 'TEXT') return <TextEditor question={question} tx={tx} onChange={onChange} />;
  if (kind === 'ORAL') return <PartsEditor question={question} tx={tx} onChange={onChange} />;

  if (kind === 'ORDERING') return <OrderingEditor question={question} index={index} t={t} tx={tx} onChange={onChange} setOption={setOption} />;

  const multi = kind === 'MULTI';
  const marked = correctOptions(question);
  const mark = (i: number) => onChange(multi
    ? { ...question, correctOptionIndexes: marked.includes(i) ? marked.filter((item) => item !== i) : [...marked, i].sort((a, b) => a - b) }
    : { ...question, correctOptionIndex: i });

  return (
    <div className="answers-editor" ref={rowsRef}>
      <div className="editor-options">
        {question.options.map((option, i) => {
          const correct = marked.includes(i);
          return (
            <div key={i} data-answer-row className={`editor-option option-editor-${i}${correct ? ' correct' : ''}`}>
              <span className="option-letter">{letter(i)}</span>
              <input value={option} maxLength={150} aria-label={`${t('answerLabel')} ${letter(i)}`} onChange={(event) => setOption(i, event.target.value)} placeholder={`${t('answerLabel')} ${letter(i)}`} required />
              <label className="correct-picker" title={tx('answerCorrect')}>
                <input type={multi ? 'checkbox' : 'radio'} name={`correct-${index}`} checked={correct} aria-label={`${tx('answerCorrect')}: ${letter(i)}`} onChange={() => mark(i)} />
                <Icon name="check" />
              </label>
              <RemoveAnswer question={question} index={i} t={t} onChange={onChange} />
            </div>
          );
        })}
      </div>
      {question.options.length < 4 && <button className="add-option" type="button" onClick={() => { rowAdded(); onChange({ ...question, options: [...question.options, ''] }); }}>{t('addAnswerOption')}</button>}
    </div>
  );
}

function OrderingEditor({ question, t, tx, onChange, setOption }: Props & { setOption: (i: number, value: string) => void }) {
  const [from, setFrom] = useState<number | null>(null);
  const [over, setOver] = useState<number | null>(null);
  // A draggable row would start moving when the author selects text in it with the mouse.
  const dragUnlessText = (event: MouseEvent<HTMLLIElement>) => { event.currentTarget.draggable = !(event.target instanceof HTMLInputElement); };
  const { rowsRef, rowAdded } = useFocusNewRow<HTMLOListElement>(question.options.length);
  const move = (a: number, b: number) => onChange({ ...question, options: moveInList(question.options, a, b) }, moveInList(question.options.map((_, k) => k), a, b));
  const onDrop = (event: DragEvent, to: number) => { event.preventDefault(); if (from !== null) move(from, to); setFrom(null); setOver(null); };
  // The focus follows the moved item, so pressing the same arrow again moves the same item on.
  const step = (a: number, b: number) => {
    flushSync(() => move(a, b));
    const buttons = rowsRef.current?.children[b]?.querySelectorAll<HTMLButtonElement>('.order-move button');
    const [same, other] = b < a ? [buttons?.[0], buttons?.[1]] : [buttons?.[1], buttons?.[0]];
    (same?.disabled ? other : same)?.focus();
  };
  return (
    <div className="answers-editor">
      <ol className="order-editor" ref={rowsRef}>
        {question.options.map((option, i) => (
          <li key={i} data-answer-row className={`order-row${over === i && from !== null && from !== i ? ' over' : ''}`} draggable onMouseDown={dragUnlessText} onDragStart={(event) => { setFrom(i); event.dataTransfer.effectAllowed = 'move'; event.dataTransfer.setData('text/plain', String(i)); }} onDragOver={(event) => { if (from !== null) { event.preventDefault(); setOver(i); } }} onDrop={(event) => onDrop(event, i)} onDragEnd={() => { setFrom(null); setOver(null); }}>
            <span className="order-grip" aria-hidden="true"><Icon name="dragIndicator" size="1.1em" /></span>
            <span className="option-letter">{i + 1}</span>
            <input value={option} maxLength={150} aria-label={`${t('orderItemLabel')} ${i + 1}`} onChange={(event) => setOption(i, event.target.value)} placeholder={`${t('orderItemLabel')} ${i + 1}`} required />
            <span className="order-move">
              <button type="button" disabled={i === 0} aria-label={`${tx('moveItemUp')} ${i + 1}`} onClick={() => step(i, i - 1)}><Icon name="arrowUp" size="1.1em" /></button>
              <button type="button" disabled={i === question.options.length - 1} aria-label={`${tx('moveItemDown')} ${i + 1}`} onClick={() => step(i, i + 1)}><Icon name="arrowDown" size="1.1em" /></button>
            </span>
            <RemoveAnswer question={question} index={i} t={t} onChange={onChange} />
          </li>
        ))}
      </ol>
      {question.options.length < ORDERING_MAX_ITEMS && <button className="add-option" type="button" onClick={() => { rowAdded(); onChange({ ...question, options: [...question.options, ''] }); }}>{t('addOrderItem')}</button>}
    </div>
  );
}

type FreeProps = { question: Question; tx: EditorText; onChange: OnQuestionChange };

function NumberField({ id, label, tip, value, min, onCommit }: { id: string; label: string; tip: string; value: number; min?: number; onCommit: (value: number) => void }) {
  return <TipField id={id} label={label} tip={tip} className="slider-field"><NumberInput id={id} step="any" min={min} value={value} onCommit={(next) => next !== undefined && onCommit(next)} /></TipField>;
}

function SliderEditor({ question, tx, onChange }: FreeProps) {
  const slider = question.slider ?? { ...DEFAULT_SLIDER };
  const field = (name: 'min' | 'max' | 'step' | 'correct' | 'tolerance', label: string, tip: string, min?: number) => (
    <NumberField id={`slider-${name}-${question.id}`} label={label} tip={tip} value={slider[name]} min={min} onCommit={(value) => onChange({ ...question, slider: { ...slider, [name]: value } })} />
  );
  return (
    <div className="answers-editor slider-editor">
      <div className="slider-fields">
        {field('min', tx('sliderMin'), tx('sliderMinTip'))}
        {field('max', tx('sliderMax'), tx('sliderMaxTip'))}
        {field('step', tx('sliderStep'), tx('sliderStepTip'), 0)}
        {field('correct', tx('sliderCorrect'), tx('sliderCorrectTip'))}
        {field('tolerance', tx('sliderTolerance'), tx('sliderToleranceTip'), 0)}
        {slider.closeRange !== undefined && <NumberField id={`slider-closeRange-${question.id}`} label={tx('sliderCloseRange')} tip={tx('sliderCloseRangeTip')} value={slider.closeRange} min={0} onCommit={(value) => onChange({ ...question, slider: { ...slider, closeRange: value } })} />}
      </div>
      <CheckRow checked={slider.closeRange !== undefined} label={tx('sliderCloseness')} tip={tx('sliderClosenessTip')}
        onChange={(checked) => { const { closeRange: _range, ...rest } = slider; onChange({ ...question, slider: checked ? { ...rest, closeRange: defaultCloseRange(slider) } : rest }); }} />
    </div>
  );
}

function TextEditor({ question, tx, onChange }: FreeProps) {
  const accepted = question.acceptedAnswers ?? [''];
  const set = (answers: string[]) => onChange({ ...question, acceptedAnswers: answers });
  const { rowsRef, rowAdded } = useFocusNewRow<HTMLDivElement>(accepted.length);
  return (
    <div className="answers-editor text-editor" ref={rowsRef}>
      <div className="editor-options">
        {accepted.map((answer, i) => (
          <div key={i} data-answer-row className={`editor-option option-editor-${i % 4}${i === 0 ? ' correct' : ''}`}>
            <span className="option-letter">{i + 1}</span>
            <input value={answer} maxLength={TEXT_MAX_LENGTH} aria-label={`${tx('acceptedAnswer')} ${i + 1}`} placeholder={`${tx('acceptedAnswer')} ${i + 1}`} onChange={(event) => set(accepted.map((item, k) => k === i ? event.target.value : item))} required />
            {accepted.length > 1 && <button type="button" className="remove-option" aria-label={`${tx('removeAccepted')} ${i + 1}`} onClick={() => set(accepted.filter((_, k) => k !== i))}><Icon name="close" /></button>}
          </div>
        ))}
      </div>
      {accepted.length < TEXT_MAX_ACCEPTED && <button className="add-option" type="button" onClick={() => { rowAdded(); set([...accepted, '']); }}>{tx('addAccepted')}</button>}
    </div>
  );
}

const AddMark = () => <span aria-hidden="true">＋ </span>;

/** The things the Host judges in a spoken answer (an artist, a title). Only the Host and the judge ever see them. */
function PartsEditor({ question, tx, onChange }: { question: Question; tx: EditorText; onChange: OnQuestionChange }) {
  const parts = question.parts ?? [];
  const set = (next: AnswerPart[]) => onChange({ ...question, parts: next });
  const { rowsRef, rowAdded } = useFocusNewRow<HTMLDivElement>(parts.length);
  const add = (id: string, label: string) => { rowAdded(); set([...parts, { id: parts.some((part) => part.id === id) ? `${id}${parts.length + 1}` : id, label, value: '' }]); };
  return (
    <div className="answers-editor parts-editor" ref={rowsRef}>
      {parts.length > 0 && (
        <div className="parts-head">
          <LabelWithTip label={tx('partLabel')} tip={tx('partLabelTip')} />
          <LabelWithTip label={tx('partValue')} tip={tx('partValueTip')} />
          <span />
        </div>
      )}
      {parts.map((part, i) => (
        <div key={part.id} data-answer-row className="part-row">
          <input value={part.label} maxLength={PART_LABEL_MAX_LENGTH} aria-label={`${tx('partLabel')} ${i + 1}`} placeholder={tx('partLabel')} onChange={(event) => set(parts.map((item, k) => k === i ? { ...item, label: event.target.value } : item))} required />
          <input value={part.value} maxLength={PART_VALUE_MAX_LENGTH} aria-label={`${tx('partValue')} ${i + 1}`} placeholder={tx('partValue')} onChange={(event) => set(parts.map((item, k) => k === i ? { ...item, value: event.target.value } : item))} required />
          <button type="button" className="remove-option" aria-label={`${tx('removePart')} ${i + 1}`} onClick={() => set(parts.filter((_, k) => k !== i))}><Icon name="close" /></button>
        </div>
      ))}
      {parts.length < ORAL_MAX_PARTS && (
        <div className="parts-add">
          {!parts.some((part) => part.id === 'artist') && <button className="add-option" type="button" onClick={() => add('artist', tx('addArtist'))}><AddMark />{tx('addArtist')}</button>}
          {!parts.some((part) => part.id === 'title') && <button className="add-option" type="button" onClick={() => add('title', tx('addTitle'))}><AddMark />{tx('addTitle')}</button>}
          <button className="add-option" type="button" onClick={() => add(`part${parts.length + 1}`, '')}><AddMark />{tx('addPart')}</button>
        </div>
      )}
    </div>
  );
}
