import { formatWeight } from './weightFormat';
import { forwardRef, useRef } from 'react';
import { questionKindOf, ALL_QUESTION_KINDS, type PendingMediaUpload, type Question, type QuestionKind } from '../domain';
import { Icon, type IconName } from '../ui/Icon';
import type { TranslationKey } from '../i18n';
import type { EditorText } from './editorText';
import { AnswerEditor, type OnQuestionChange } from './AnswerEditor';
import { NumberInput } from './NumberInput';
import { InfoTip, LabelWithTip } from '../ui/InfoTip';
import { MediaPanel } from './MediaPanel';
import { DeliveryPanel } from './DeliveryPanel';
import { POINTS_PRESETS, TIME_PRESETS, changeQuestionKind, savedAnswersOf, withSavedAnswers, type SavedAnswers } from './questionOps';

type Translate = (key: TranslationKey, values?: Record<string, string | number>) => string;

const KIND_LABEL: Record<QuestionKind, TranslationKey> = { CHOICE: 'kindChoice', TRUE_FALSE: 'kindTrueFalse', ORDERING: 'kindOrdering', SLIDER: 'kindSlider', TEXT: 'kindText', ORAL: 'kindOral' };
const KIND_ICON: Record<QuestionKind, IconName> = { CHOICE: 'list', TRUE_FALSE: 'check', ORDERING: 'shuffle', SLIDER: 'tune', TEXT: 'edit', ORAL: 'volumeUp' };

const KIND_TIP = { CHOICE: 'kindTipChoice', TRUE_FALSE: 'kindTipTrueFalse', ORDERING: 'kindTipOrdering', SLIDER: 'kindTipSlider', TEXT: 'kindTipText', ORAL: 'kindTipOral' } as const;

const ANSWERS_TIP = { CHOICE: 'correctTip', TRUE_FALSE: 'tfHint', ORDERING: 'orderTip', SLIDER: 'sliderHint', TEXT: 'acceptedTip', ORAL: 'partsHint' } as const;

const MEDIA_ISSUES = ['audioUrl', 'audioBase64', 'audioStart', 'audioEnd', 'audioBoth', 'youtube'] as const;

type Props = {
  locale: string;
  question: Question;
  index: number;
  total: number;
  /** Issue codes to show for this question (empty until the author touched it). */
  issueCodes: ReadonlySet<string>;
  pendingMedia?: PendingMediaUpload;
  t: Translate;
  tx: EditorText;
  onChange: OnQuestionChange;
  onUploadMedia: (file: File) => void;
  onDuplicate: () => void;
  onDelete: () => void;
  onMove: (direction: -1 | 1) => void;
  canDelete: boolean;
};

export const QuestionForm = forwardRef<HTMLTextAreaElement, Props>(function QuestionForm({ question, index, total, issueCodes, pendingMedia, t, tx, locale, onChange, onUploadMedia, onDuplicate, onDelete, onMove, canDelete }, promptRef) {
  const kind = questionKindOf(question);
  // Answers typed before switching to slider / short answer come back when the author switches back.
  const savedAnswers = useRef(new Map<string, SavedAnswers>());
  const switchKind = (next: QuestionKind) => {
    const saved = savedAnswersOf(question);
    if (saved && (next === 'SLIDER' || next === 'TEXT')) savedAnswers.current.set(question.id, saved);
    const changed = changeQuestionKind(question, next, { trueLabel: t('trueLabel'), falseLabel: t('falseLabel') });
    onChange(kind === 'SLIDER' || kind === 'TEXT' ? withSavedAnswers(changed, savedAnswers.current.get(question.id)) : changed);
  };
  const issue = (code: string) => issueCodes.has(code) ? t(`issue_${code}` as TranslationKey) : undefined;
  const answerIssues = ['answerCount', 'answerText', 'correctAnswer', 'slider', 'sliderCorrect', 'sliderTolerance', 'acceptedAnswers', 'trueFalseCount', 'orderingCount', 'noOptions', 'correctIndexZero', 'strayField'].map(issue).filter(Boolean) as string[];
  const settingsIssues = ['timeLimit', 'pointsWeight'].map(issue).filter(Boolean) as string[];
  const mediaIssues = MEDIA_ISSUES.map(issue).filter(Boolean) as string[];
  const textIssue = issue('questionText') ?? issue('other');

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

      <section className="editor-card" aria-label={tx('sectionQuestion')}>
        <h3><Icon name="edit" /> <LabelWithTip label={tx('sectionQuestion')} tip={tx('sectionQuestionTip')} /></h3>
        <div className="kind-segmented" role="group" aria-label={t('questionKind')}>
          {ALL_QUESTION_KINDS.map((value) => (
            <button key={value} type="button" aria-pressed={kind === value} title={tx(KIND_TIP[value])} onClick={() => switchKind(value)}><Icon name={KIND_ICON[value]} size="1.1em" /> {t(KIND_LABEL[value])}</button>
          ))}
        </div>
        <p className="kind-hint">{tx(KIND_TIP[kind])}</p>
        <div className="prompt-label tip-field">
          <span className="tip-field-head"><label htmlFor={`prompt-${question.id}`}>{t('yourQuestion')}</label><InfoTip text={tx('promptTip')} /></span>
          <textarea id={`prompt-${question.id}`} ref={promptRef} rows={3} maxLength={300} value={question.text} onChange={(event) => onChange({ ...question, text: event.target.value })} placeholder={t('askSomething')} required aria-invalid={Boolean(textIssue)} />
          <small className="char-counter">{question.text.length} / 300</small>
        </div>
        {textIssue && <small className="form-error field-error" role="alert">{textIssue}</small>}
      </section>

      <MediaPanel question={question} index={index} pendingMedia={pendingMedia} imageIssue={issue('imageUrl')} mediaIssues={mediaIssues} t={t} tx={tx} onChange={onChange} onUploadMedia={onUploadMedia} />

      <section className="editor-card" aria-label={tx('sectionAnswers')}>
        <h3><Icon name="list" /> <LabelWithTip label={tx('sectionAnswers')} tip={tx(ANSWERS_TIP[kind])} /></h3>
        <AnswerEditor question={question} index={index} t={t} tx={tx} onChange={onChange} />
        {answerIssues.map((message, i) => <small key={i} className="form-error field-error" role="alert">{message}</small>)}
      </section>

      <DeliveryPanel question={question} tx={tx} onChange={onChange} />

      <section className="editor-card" aria-label={tx('sectionSettings')}>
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
        {settingsIssues.map((message, i) => <small key={i} className="form-error field-error" role="alert">{message}</small>)}
      </section>
    </div>
  );
});
