import { formatWeight } from './weightFormat';
import { forwardRef, useRef, type FocusEvent } from 'react';
import { questionKindOf, ALL_QUESTION_KINDS, type PendingMediaUpload, type Question, type QuestionKind, type QuizLanguage } from '../domain';
import { CheckRow } from '../ui/CheckRow';
import { Icon, type IconName } from '../ui/Icon';
import type { TranslationKey } from '../i18n';
import type { EditorText } from './editorText';
import { AnswerEditor, type OnQuestionChange } from './AnswerEditor';
import { NumberInput } from './NumberInput';
import { InfoTip, LabelWithTip } from '../ui/InfoTip';
import { RequiredMark } from '../ui/RequiredMark';
import { issueCodesOf, type IssueSection } from '../quiz/issueSections';
import { MediaPanel } from './MediaPanel';
import type { QuestionMedia } from './useQuestionMedia';
import { DeliveryPanel } from './DeliveryPanel';
import { POINTS_PRESETS, TIME_PRESETS, TRUE_FALSE_LABELS } from './questionOps';
import { EMPTY_KIND_MEMORY, switchKind } from './kindMemory';

type Translate = (key: TranslationKey, values?: Record<string, string | number>) => string;

const KIND_LABEL: Record<QuestionKind, TranslationKey> = { CHOICE: 'kindChoice', MULTI: 'kindMulti', TRUE_FALSE: 'kindTrueFalse', ORDERING: 'kindOrdering', SLIDER: 'kindSlider', TEXT: 'kindText', ORAL: 'kindOral' };
const PICKER_KINDS = ALL_QUESTION_KINDS.filter((value) => value !== 'MULTI');
const KIND_ICON: Record<QuestionKind, IconName> = { CHOICE: 'list', MULTI: 'checklist', TRUE_FALSE: 'check', ORDERING: 'shuffle', SLIDER: 'tune', TEXT: 'edit', ORAL: 'volumeUp' };

const KIND_TIP = { CHOICE: 'kindTipChoice', MULTI: 'kindTipMulti', TRUE_FALSE: 'kindTipTrueFalse', ORDERING: 'kindTipOrdering', SLIDER: 'kindTipSlider', TEXT: 'kindTipText', ORAL: 'kindTipOral' } as const;

const ANSWERS_TIP = { CHOICE: 'correctTip', MULTI: 'multiTip', TRUE_FALSE: 'tfHint', ORDERING: 'orderTip', SLIDER: 'sliderHint', TEXT: 'acceptedTip', ORAL: 'partsHint' } as const;


type Props = {
  locale: string;
  /** The quiz's base language: what the type writes by itself is in it. */
  language: QuizLanguage;
  question: Question;
  index: number;
  total: number;
  /** Issue codes to show for this question (empty until the author touched it). */
  issueCodes: ReadonlySet<string>;
  /** Focus left a section: show what is still missing there. */
  onTouchSection: (section: IssueSection) => void;
  pendingMedia?: PendingMediaUpload;
  /** A picture question starts with the picture card open. */
  startWithMedia: boolean;
  t: Translate;
  tx: EditorText;
  onChange: OnQuestionChange;
  onUploadMedia: (file: File) => void;
  media: QuestionMedia;
  onDuplicate: () => void;
  onDelete: () => void;
  onMove: (direction: -1 | 1) => void;
  canDelete: boolean;
};

export const QuestionForm = forwardRef<HTMLTextAreaElement, Props>(function QuestionForm({ question, index, total, issueCodes, pendingMedia, startWithMedia, t, tx, locale, onChange, onTouchSection, onUploadMedia, media, onDuplicate, onDelete, onMove, canDelete, language }, promptRef) {
  const kind = questionKindOf(question);
  // What was typed for one type comes back when the author returns to it.
  const kindMemory = useRef(EMPTY_KIND_MEMORY);
  // "Several correct answers" is a tick on a multiple-choice question, not a type of its own in the picker.
  const isChoice = kind === 'CHOICE' || kind === 'MULTI';
  const lastChoice = useRef<'CHOICE' | 'MULTI'>('CHOICE');
  if (isChoice) lastChoice.current = kind;
  const chooseKind = (next: QuestionKind) => {
    if (next === kind) return;
    const switched = switchKind(question, next, TRUE_FALSE_LABELS[language], kindMemory.current);
    kindMemory.current = switched.memory;
    onChange(switched.question);
  };
  const issue = (code: string) => issueCodes.has(code) ? t(`issue_${code}` as TranslationKey) : undefined;
  const messages = (section: IssueSection) => issueCodesOf(section).map(issue).filter(Boolean) as string[];
  const mediaIssues = messages('media').filter((message) => message !== issue('imageUrl'));
  const textIssue = messages('prompt')[0];
  // A section counts as visited once focus leaves it: that is when its empty required fields start to complain.
  const leave = (section: IssueSection) => (event: FocusEvent<HTMLElement>) => {
    if (!event.currentTarget.contains(event.relatedTarget)) onTouchSection(section);
  };
  const errorId = (section: IssueSection) => `${section}-errors-${question.id}`;
  const errors = (section: IssueSection) => {
    const list = messages(section);
    return list.length ? <div id={errorId(section)}>{list.map((message, i) => <small key={i} className="form-error field-error" role="alert">{message}</small>)}</div> : null;
  };

  return (
    <div className={`question-editor${issueCodes.size ? ' has-issues' : ''}`}>
      <header className="editor-head">
        <div>
          <p className="eyebrow">{tx('questionOf', { n: index + 1, total })}</p>
          <h2>{question.text.trim() || tx('untitledQuestion')}</h2>
        </div>
        <div className="question-actions">
          <button type="button" className="icon-button" disabled={index === 0} aria-label={`${t('moveUp')} ${index + 1}`} title={t('moveUp')} onClick={() => onMove(-1)}><Icon name="arrowUp" /></button>
          <button type="button" className="icon-button" disabled={index === total - 1} aria-label={`${t('moveDown')} ${index + 1}`} title={t('moveDown')} onClick={() => onMove(1)}><Icon name="arrowDown" /></button>
          <button type="button" className="icon-button" aria-label={tx('duplicate')} title={tx('duplicate')} onClick={onDuplicate}><Icon name="contentCopy" /></button>
          {canDelete && <button type="button" className="icon-button danger" aria-label={tx('deleteQuestion')} title={tx('deleteQuestion')} onClick={onDelete}><Icon name="delete" /></button>}
        </div>
      </header>
      <p className="required-legend">{tx('requiredLegend')}</p>

      <section className="editor-card" aria-label={tx('sectionQuestion')} onBlur={leave('prompt')}>
        <h3><Icon name="edit" /> <LabelWithTip label={tx('sectionQuestion')} tip={tx('sectionQuestionTip')} /></h3>
        <div className="kind-segmented" role="group" aria-label={t('questionKind')}>
          {PICKER_KINDS.map((value) => {
            const pressed = value === 'CHOICE' ? isChoice : kind === value;
            return <button key={value} type="button" aria-pressed={pressed} title={tx(KIND_TIP[value])} onClick={() => { if (!pressed) chooseKind(value === 'CHOICE' ? lastChoice.current : value); }}><Icon name={KIND_ICON[value]} size="1.1em" /> {t(KIND_LABEL[value])}</button>;
          })}
        </div>
        <p className="kind-hint">{tx(KIND_TIP[kind])}</p>
        <div className="prompt-label tip-field">
          <span className="tip-field-head"><label htmlFor={`prompt-${question.id}`}>{t('yourQuestion')}<RequiredMark /></label><InfoTip text={tx('promptTip')} /></span>
          <textarea id={`prompt-${question.id}`} ref={promptRef} rows={3} maxLength={300} value={question.text} onChange={(event) => onChange({ ...question, text: event.target.value })} placeholder={t('askSomething')} required aria-required="true" aria-invalid={Boolean(textIssue)} aria-describedby={textIssue ? errorId('prompt') : undefined} />
          <small className="char-counter">{question.text.length} / 300</small>
        </div>
        {errors('prompt')}
      </section>

      <MediaPanel onBlur={leave('media')} question={question} index={index} pendingMedia={pendingMedia} startOpen={startWithMedia} imageIssue={issue('imageUrl')} mediaIssues={mediaIssues} t={t} tx={tx} onChange={onChange} onUploadMedia={onUploadMedia} media={media} />

      <section className="editor-card" aria-label={tx('sectionAnswers')} onBlur={leave('answers')}>
        <h3><Icon name="list" /> <LabelWithTip label={tx('sectionAnswers')} tip={tx(ANSWERS_TIP[kind])} /></h3>
        {isChoice && <CheckRow checked={kind === 'MULTI'} onChange={(checked) => chooseKind(checked ? 'MULTI' : 'CHOICE')} label={tx('severalCorrect')} tip={tx('kindTipMulti')} />}
        <AnswerEditor question={question} index={index} t={t} tx={tx} onChange={onChange} />
        {errors('answers')}
      </section>

      <DeliveryPanel question={question} tx={tx} issues={errors('delivery')} onBlur={leave('delivery')} onChange={onChange} />

      <section className="editor-card" aria-label={tx('sectionSettings')} onBlur={leave('settings')}>
        <h3><Icon name="timer" /> <LabelWithTip label={tx('sectionSettings')} tip={tx('sectionSettingsTip')} /></h3>
        <div className="settings-grid">
          <div className="setting">
            <div className="setting-head">
              <span className="label-with-tip"><label className="setting-label" htmlFor={`time-${question.id}`}>{tx('timeLabel')}</label><InfoTip text={tx('timeTip')} /></span>
              <div className="number-field chip-number"><NumberInput id={`time-${question.id}`} min={5} max={120} step={1} value={question.timeLimit} onCommit={(value) => value !== undefined && onChange({ ...question, timeLimit: value })} /><span>{tx('seconds')}</span></div>
            </div>
            <div className="chip-row" role="group" aria-label={tx('timeLabel')}>
              {TIME_PRESETS.map((seconds) => <button key={seconds} type="button" aria-pressed={question.timeLimit === seconds} onClick={() => onChange({ ...question, timeLimit: seconds })}>{seconds}{tx('seconds')}</button>)}
            </div>
          </div>
          <div className="setting">
            <div className="setting-head">
              <span className="label-with-tip"><label className="setting-label" htmlFor={`points-${question.id}`}>{tx('pointsLabel')}</label><InfoTip text={tx('pointsTip')} /></span>
              <div className="number-field chip-number"><NumberInput id={`points-${question.id}`} min={0.01} max={100} step="any" value={question.pointsWeight} onCommit={(value) => value !== undefined && onChange({ ...question, pointsWeight: value })} /><span>×</span></div>
            </div>
            <div className="chip-row" role="group" aria-label={tx('pointsLabel')}>
              {POINTS_PRESETS.map((weight) => <button key={weight} type="button" aria-pressed={question.pointsWeight === weight} onClick={() => onChange({ ...question, pointsWeight: weight })}>{formatWeight(weight, locale)}</button>)}
            </div>
          </div>
        </div>
        {errors('settings')}
      </section>
    </div>
  );
});
