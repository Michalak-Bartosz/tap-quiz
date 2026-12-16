import { baseLanguageOf, questionKindOf, QUIZ_LANGUAGES, type Question, type Quiz, type QuestionKind, type QuizLanguage } from '../domain';
import type { Locale, TranslationKey } from '../i18n';
import { describeRules } from '../rulesSummary';
import { ROOM_PRESET_IDS, ROOM_PRESET_LABELS, ROOM_PRESETS } from '../rulePresets';
import { QuizAppearancePicker } from '../components/QuizAppearancePicker';
import type { QuizColorKey, QuizIconKey } from '../quizIconCatalog';
import { Icon } from '../ui/Icon';
import { Select } from '../ui/Select';
import type { EditorText } from './editorText';
import { languageName, type TranslationText } from './translationText';
import { totalSeconds } from './questionOps';
import './details.css';

type Translate = (key: TranslationKey, values?: Record<string, string | number>) => string;
type Props = {
  quiz: Quiz;
  icon: QuizIconKey;
  color: QuizColorKey;
  locale: Locale;
  t: Translate;
  tx: EditorText;
  tl: TranslationText;
  onChange: (update: (quiz: Quiz) => Quiz) => void;
  onBaseLanguage: (language: QuizLanguage) => void;
};

const KIND_LABEL: Record<QuestionKind, TranslationKey> = { CHOICE: 'kindChoice', TRUE_FALSE: 'kindTrueFalse', ORDERING: 'kindOrdering', SLIDER: 'kindSlider', TEXT: 'kindText', ORAL: 'kindOral' };
const hasMedia = (question: Question) => Boolean(question.imageUrl || question.audioSourceType);

/** The quiz-level page of the editor: description, language, the rules the quiz suggests, icon and colour, and what is in it. */
export function DetailsForm({ quiz, icon, color, locale, t, tx, tl, onChange, onBaseLanguage }: Props) {
  const baseLanguage = baseLanguageOf(quiz);
  const suggested = quiz.suggestedRules;
  const setRules = (value: typeof suggested) => onChange((current) => {
    const { suggestedRules: _old, ...rest } = current;
    return value ? { ...rest, suggestedRules: value } : rest;
  });

  const kinds = new Map<QuestionKind, number>();
  for (const question of quiz.questions) kinds.set(questionKindOf(question), (kinds.get(questionKindOf(question)) ?? 0) + 1);
  const count = (predicate: (question: Question) => boolean) => quiz.questions.filter(predicate).length;
  const rows: Array<[string, string | number]> = [
    ...[...kinds].map(([kind, n]): [string, number] => [t(KIND_LABEL[kind]), n]),
    [tx('overviewMedia'), count(hasMedia)],
    [tx('deliveryBuzzer'), count((q) => q.delivery === 'buzzer')],
    [tx('deliverySingle'), count((q) => q.delivery === 'single')],
  ];
  const minutes = Math.max(1, Math.ceil(totalSeconds(quiz.questions) / 60));

  return (
    <div className="question-editor details-editor">
      <header className="editor-head"><div><p className="eyebrow">{tx('details')}</p><h2>{tx('detailsTitle')}</h2></div></header>
      <section className="editor-card" aria-label={t('shortDescription')}>
        <label>{t('shortDescription')}
          <textarea value={quiz.description} maxLength={180} onChange={(event) => onChange((current) => ({ ...current, description: event.target.value }))} placeholder={t('descriptionPlaceholder')} rows={3} />
          <small className="char-counter">{quiz.description.length} / 180</small>
        </label>
        <div className="base-language-field">
          <label id="base-language-label">{tl('baseLanguage')}</label>
          <Select labelledBy="base-language-label" value={baseLanguage} options={QUIZ_LANGUAGES.map((language) => ({ value: language, label: languageName(language, locale) }))} onChange={onBaseLanguage} />
          <small className="field-hint">{tl('baseLanguageHint')}</small>
        </div>
      </section>

      <section className="editor-card" aria-label={tx('rulesTitle')}>
        <h3><Icon name="tune" /> {t('suggestedRules')}</h3>
        <div className="chip-row" role="group" aria-label={t('suggestedRules')}>
          <button type="button" aria-pressed={!suggested} onClick={() => setRules(undefined)}>{t('suggestedRulesNone')}</button>
          {ROOM_PRESET_IDS.map((id) => <button key={id} type="button" aria-pressed={suggested === id} onClick={() => setRules(id)}>{t(ROOM_PRESET_LABELS[id])}</button>)}
        </div>
        <small className="field-hint rules-summary" aria-live="polite">{suggested ? describeRules(ROOM_PRESETS[suggested], t) : t('suggestedRulesHint')}</small>
        {suggested && <small className="field-hint">{t('suggestedRulesHint')}</small>}
      </section>

      <section className="editor-card"><QuizAppearancePicker icon={icon} color={color} locale={locale} t={t} onIcon={(next) => onChange((current) => ({ ...current, icon: next }))} onColor={(next) => onChange((current) => ({ ...current, color: next }))} /></section>

      <section className="editor-card" aria-label={tx('overviewTitle')}>
        <h3><Icon name="list" /> {tx('overviewTitle')}</h3>
        <dl className="quiz-overview">
          {rows.filter(([, value]) => value !== 0).map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
          <div><dt>{tx('overviewTime')}</dt><dd>{tx('overviewMinutes', { minutes })}</dd></div>
        </dl>
      </section>
    </div>
  );
}
