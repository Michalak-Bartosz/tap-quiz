import { useState, type DragEvent } from 'react';
import { ORDERING_MAX_ITEMS, questionKindOf, type Question } from '../domain';
import { Icon } from '../ui/Icon';
import { Select } from '../ui/Select';
import { OPTION_ICONS } from '../app/constants';
import type { TranslationKey } from '../i18n';
import type { EditorText } from './editorText';
import { NumberInput } from './NumberInput';
import { TipField } from './TipField';
import { LabelWithTip } from '../ui/InfoTip';
import { DEFAULT_SLIDER, moveInList, orderAfterRemoval, removeOption } from './questionOps';
import { ANSWER_PART_VISIBILITIES, ORAL_MAX_PARTS, PART_LABEL_MAX_LENGTH, PART_VALUE_MAX_LENGTH, TEXT_MAX_ACCEPTED, TEXT_MAX_LENGTH, type AnswerPart } from '../domain';

type Translate = (key: TranslationKey, values?: Record<string, string | number>) => string;
type Props = { question: Question; index: number; t: Translate; tx: EditorText; onChange: OnQuestionChange };
/** `optionOrder[newIndex]` is the previous index of each answer when answers were removed or reordered. */
export type OnQuestionChange = (question: Question, optionOrder?: number[]) => void;

const letter = (index: number) => String.fromCharCode(65 + index);

export function AnswerEditor({ question, index, t, tx, onChange }: Props) {
  const kind = questionKindOf(question);
  const setOption = (i: number, value: string) => onChange({ ...question, options: question.options.map((item, k) => k === i ? value : item) });

  if (kind === 'TRUE_FALSE') {
    return (
      <div className="tf-editor" role="radiogroup" aria-label={t('answerOptions')}>
        {question.options.map((option, i) => (
          <button key={i} type="button" role="radio" aria-checked={question.correctOptionIndex === i} className={`tf-choice option-editor-${i}${question.correctOptionIndex === i ? ' correct' : ''}`} onClick={() => onChange({ ...question, correctOptionIndex: i })}>
            <span className="tf-shape"><Icon name={OPTION_ICONS[i] ?? 'dot'} size="1.1em" /></span>
            <strong>{option}</strong>
            {question.correctOptionIndex === i && <span className="tf-badge"><Icon name="check" size="1em" /> {tx('correctBadge')}</span>}
          </button>
        ))}
      </div>
    );
  }

  if (kind === 'SLIDER') return <SliderEditor question={question} tx={tx} onChange={onChange} />;
  if (kind === 'TEXT') return <TextEditor question={question} tx={tx} onChange={onChange} />;
  if (kind === 'ORAL') return <PartsEditor question={question} tx={tx} onChange={onChange} />;

  if (kind === 'ORDERING') return <OrderingEditor question={question} index={index} t={t} tx={tx} onChange={onChange} setOption={setOption} />;

  return (
    <div className="answers-editor">
      <div className="editor-options">
        {question.options.map((option, i) => {
          const correct = question.correctOptionIndex === i;
          return (
            <div key={i} className={`editor-option option-editor-${i}${correct ? ' correct' : ''}`}>
              <span className="option-letter">{letter(i)}</span>
              <input value={option} maxLength={150} aria-label={`${t('answerLabel')} ${letter(i)}`} onChange={(event) => setOption(i, event.target.value)} placeholder={`${t('answerLabel')} ${letter(i)}`} required />
              <label className="correct-picker" title={tx('answerCorrect')}>
                <input type="radio" name={`correct-${index}`} checked={correct} aria-label={`${tx('answerCorrect')}: ${letter(i)}`} onChange={() => onChange({ ...question, correctOptionIndex: i })} />
                <Icon name="check" />
              </label>
              {question.options.length > 2 && <button type="button" className="remove-option" aria-label={`${t('removeAnswer')} ${i + 1}`} onClick={() => onChange(removeOption(question, i), orderAfterRemoval(question.options.length, i))}><Icon name="close" /></button>}
            </div>
          );
        })}
      </div>
      {question.options.length < 4 && <button className="add-option" type="button" onClick={() => onChange({ ...question, options: [...question.options, ''] })}>{t('addAnswerOption')}</button>}
    </div>
  );
}

function OrderingEditor({ question, t, onChange, setOption }: Props & { setOption: (i: number, value: string) => void }) {
  const [from, setFrom] = useState<number | null>(null);
  const [over, setOver] = useState<number | null>(null);
  const move = (a: number, b: number) => onChange({ ...question, options: moveInList(question.options, a, b) }, moveInList(question.options.map((_, k) => k), a, b));
  const onDrop = (event: DragEvent, to: number) => { event.preventDefault(); if (from !== null) move(from, to); setFrom(null); setOver(null); };
  return (
    <div className="answers-editor">
      <ol className="order-editor">
        {question.options.map((option, i) => (
          <li key={i} className={`order-row${over === i && from !== null && from !== i ? ' over' : ''}`} draggable onDragStart={(event) => { setFrom(i); event.dataTransfer.effectAllowed = 'move'; event.dataTransfer.setData('text/plain', String(i)); }} onDragOver={(event) => { if (from !== null) { event.preventDefault(); setOver(i); } }} onDrop={(event) => onDrop(event, i)} onDragEnd={() => { setFrom(null); setOver(null); }}>
            <span className="order-grip" aria-hidden="true"><Icon name="dragIndicator" size="1.1em" /></span>
            <span className="option-letter">{i + 1}</span>
            <input value={option} maxLength={150} aria-label={`${t('orderItemLabel')} ${i + 1}`} onChange={(event) => setOption(i, event.target.value)} placeholder={`${t('orderItemLabel')} ${i + 1}`} required />
            <span className="order-move">
              <button type="button" disabled={i === 0} aria-label={`${t('moveUp')} ${i + 1}`} onClick={() => move(i, i - 1)}><Icon name="arrowUp" size="1.1em" /></button>
              <button type="button" disabled={i === question.options.length - 1} aria-label={`${t('moveDown')} ${i + 1}`} onClick={() => move(i, i + 1)}><Icon name="arrowDown" size="1.1em" /></button>
            </span>
            {question.options.length > 2 && <button type="button" className="remove-option" aria-label={`${t('removeAnswer')} ${i + 1}`} onClick={() => onChange(removeOption(question, i), orderAfterRemoval(question.options.length, i))}><Icon name="close" /></button>}
          </li>
        ))}
      </ol>
      {question.options.length < ORDERING_MAX_ITEMS && <button className="add-option" type="button" onClick={() => onChange({ ...question, options: [...question.options, ''] })}>{t('addAnswerOption')}</button>}
    </div>
  );
}

type FreeProps = { question: Question; tx: EditorText; onChange: OnQuestionChange };

function NumberField({ id, label, tip, value, min, onCommit }: { id: string; label: string; tip: string; value: number; min?: number; onCommit: (value: number) => void }) {
  return <TipField id={id} label={label} tip={tip} className="slider-field"><NumberInput id={id} step="any" min={min} value={value} onCommit={(next) => next !== undefined && onCommit(next)} /></TipField>;
}

function SliderEditor({ question, tx, onChange }: FreeProps) {
  const slider = question.slider ?? { ...DEFAULT_SLIDER };
  const field = (name: keyof typeof slider, label: string, tip: string, min?: number) => (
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
      </div>
    </div>
  );
}

function TextEditor({ question, tx, onChange }: FreeProps) {
  const accepted = question.acceptedAnswers ?? [''];
  const set = (answers: string[]) => onChange({ ...question, acceptedAnswers: answers });
  return (
    <div className="answers-editor text-editor">
      <div className="editor-options">
        {accepted.map((answer, i) => (
          <div key={i} className={`editor-option option-editor-${i % 4}${i === 0 ? ' correct' : ''}`}>
            <span className="option-letter">{i + 1}</span>
            <input value={answer} maxLength={TEXT_MAX_LENGTH} aria-label={`${tx('acceptedAnswer')} ${i + 1}`} placeholder={`${tx('acceptedAnswer')} ${i + 1}`} onChange={(event) => set(accepted.map((item, k) => k === i ? event.target.value : item))} required />
            {accepted.length > 1 && <button type="button" className="remove-option" aria-label={`${tx('removeAccepted')} ${i + 1}`} onClick={() => set(accepted.filter((_, k) => k !== i))}><Icon name="close" /></button>}
          </div>
        ))}
      </div>
      {accepted.length < TEXT_MAX_ACCEPTED && <button className="add-option" type="button" onClick={() => set([...accepted, ''])}>{tx('addAccepted')}</button>}
    </div>
  );
}

/** The things the Host judges in a spoken answer (an artist, a title). Each has a visibility: hidden parts never reach the Players. */
const PART_VISIBILITY_LABELS = { hidden: 'partVisHidden', hint: 'partVisHint', shown: 'partVisShown' } as const;

function PartsEditor({ question, tx, onChange }: { question: Question; tx: EditorText; onChange: OnQuestionChange }) {
  const parts = question.parts ?? [];
  const set = (next: AnswerPart[]) => onChange({ ...question, parts: next });
  const add = (id: string, label: string) => set([...parts, { id: parts.some((part) => part.id === id) ? `${id}${parts.length + 1}` : id, label, value: '', visibility: 'hidden' }]);
  return (
    <div className="answers-editor parts-editor">
      {parts.length > 0 && (
        <div className="parts-head">
          <LabelWithTip label={tx('partLabel')} tip={tx('partLabelTip')} />
          <LabelWithTip label={tx('partValue')} tip={tx('partValueTip')} />
          <LabelWithTip label={tx('partVisibility')} tip={tx('partVisibilityTip')} />
          <span />
        </div>
      )}
      {parts.map((part, i) => (
        <div key={part.id} className="part-row">
          <input value={part.label} maxLength={PART_LABEL_MAX_LENGTH} aria-label={`${tx('partLabel')} ${i + 1}`} placeholder={tx('partLabel')} onChange={(event) => set(parts.map((item, k) => k === i ? { ...item, label: event.target.value } : item))} required />
          <input value={part.value} maxLength={PART_VALUE_MAX_LENGTH} aria-label={`${tx('partValue')} ${i + 1}`} placeholder={tx('partValue')} onChange={(event) => set(parts.map((item, k) => k === i ? { ...item, value: event.target.value } : item))} required />
          <Select ariaLabel={`${tx('partVisibility')} ${i + 1}`} value={part.visibility} onChange={(visibility) => set(parts.map((item, k) => k === i ? { ...item, visibility } : item))}
            options={ANSWER_PART_VISIBILITIES.map((value) => ({ value, label: tx(PART_VISIBILITY_LABELS[value]) }))} />
          <button type="button" className="remove-option" aria-label={`${tx('removePart')} ${i + 1}`} onClick={() => set(parts.filter((_, k) => k !== i))}><Icon name="close" /></button>
        </div>
      ))}
      {parts.length < ORAL_MAX_PARTS && (
        <div className="parts-add">
          {!parts.some((part) => part.id === 'artist') && <button className="add-option" type="button" onClick={() => add('artist', tx('addArtist'))}>{tx('addArtist')}</button>}
          {!parts.some((part) => part.id === 'title') && <button className="add-option" type="button" onClick={() => add('title', tx('addTitle'))}>{tx('addTitle')}</button>}
          <button className="add-option" type="button" onClick={() => add(`part${parts.length + 1}`, '')}>{tx('addPart')}</button>
        </div>
      )}
    </div>
  );
}
