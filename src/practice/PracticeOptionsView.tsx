import { useId } from 'react';
import { formatQuestionCount, type Locale } from '../i18n';
import { baseLanguageOf, hasTranslations, playableLanguages, type Quiz } from '../domain';
import type { AppModel } from '../app/useAppModel';
import { languageName } from '../editor/translationText';
import { PENALTY_CHOICES, TARGET_SCORE_CHOICES, TIME_LIMIT_CHOICES } from '../game/roomOptions';
import { ROOM_PRESET_LABELS } from '../game/rulePresets';
import { BackLink } from '../ui/BackLink';
import { Icon } from '../ui/Icon';
import { Select } from '../ui/Select';
import { CheckRow } from '../ui/CheckRow';
import { describePracticeRules } from './practiceFormat';
import { matchingPracticePreset, PRACTICE_PRESET_IDS, PRACTICE_PRESETS, type PracticeOptions } from './practiceRules';
import './practice-rules.css';
import { LabelWithTip } from '../ui/InfoTip';

type T = AppModel['t'];

const TOGGLES = [
  { key: 'shuffleQuestions', label: 'practiceShuffleQuestions', hint: 'practiceShuffleQuestionsHint' },
  { key: 'shuffleAnswers', label: 'practiceShuffleOptions', hint: 'practiceShuffleOptionsHint' },
  { key: 'timed', label: 'practiceTimed', hint: 'practiceTimedHint' },
] as const;

/** Before a practice run: the Room rules that make sense for one Player, as presets, switches and a few choices. */
export function PracticeOptionsView({ quiz, locale, options, setOptions, suggestedName, onStart, onExit, t }: {
  quiz: Quiz; locale: Locale; options: PracticeOptions; setOptions: (options: PracticeOptions) => void;
  /** The preset the quiz itself suggests, named when its rules are the ones selected. */
  suggestedName: string | null; onStart: () => void; onExit: () => void; t: T;
}) {
  const id = useId();
  const preset = matchingPracticePreset(options);
  const set = <K extends keyof PracticeOptions>(key: K, value: PracticeOptions[K]) => setOptions({ ...options, [key]: value });
  const summary = describePracticeRules(options, t);
  const advancedUsed = options.lives > 0 || options.wrongPenalty > 0 || options.targetScore > 0 || (options.timed && options.timeLimitOverride !== null);
  return (
    <main className="page practice-page">
      <BackLink label={t('backToLibrary')} onClick={onExit} />
      <section className="panel practice-options">
        <p className="eyebrow">{t('practiceEyebrow')}</p>
        <h1>{quiz.title}</h1>
        <p className="lede">{t('practiceDescription')}</p>
        <p className="practice-meta">{formatQuestionCount(quiz.questions.length, locale)}</p>
        <div className="room-presets" role="group" aria-label={t('roomOptionsPresets')}>
          <span className="field-caption">{t('roomOptionsPresets')}</span>
          {PRACTICE_PRESET_IDS.map((presetId) => (
            <button key={presetId} type="button" className={`chip ${preset === presetId ? 'active' : ''}`} aria-pressed={preset === presetId}
              onClick={() => setOptions({ ...options, ...PRACTICE_PRESETS[presetId] })}>{t(ROOM_PRESET_LABELS[presetId])}</button>
          ))}
        </div>
        {suggestedName && <p className="small-note suggested-rules-note">{t('suggestedRulesNote', { name: suggestedName })}</p>}
        {summary && <p className="rules-summary" role="status">{summary}</p>}
        {TOGGLES.map(({ key, label, hint }) => (
          <CheckRow key={key} card checked={options[key]} onChange={(checked) => set(key, checked)} label={t(label)} tip={t(hint)} />
        ))}
        <details className="room-advanced" open={advancedUsed || undefined}>
          <summary>{t('practiceRulesMore')}</summary>
          <div className="room-advanced-body">
            {options.timed && (
              <div className="field-label"><LabelWithTip id={`${id}-time`} label={t('timePerQuestion')} tip={t('tipTimePerQuestion')} />
                <Select labelledBy={`${id}-time`} value={options.timeLimitOverride ?? 0} onChange={(value) => set('timeLimitOverride', value === 0 ? null : value)}
                  options={[{ value: 0, label: t('timePerQuestionOriginal') }, ...TIME_LIMIT_CHOICES.map((seconds) => ({ value: seconds as number, label: t('timePerQuestionValue', { seconds }) }))]} />
              </div>
            )}
            <div className="field-label"><LabelWithTip id={`${id}-lives`} label={t('practiceLives')} tip={t('practiceLivesHint')} />
              <Select labelledBy={`${id}-lives`} value={options.lives} onChange={(value) => set('lives', value)}
                options={[0, 1, 2, 3, 4, 5].map((count) => ({ value: count, label: count === 0 ? t('livesOff') : String(count) }))} />
            </div>
            <div className="field-label"><LabelWithTip id={`${id}-penalty`} label={t('optionPenalty')} tip={t('practicePenaltyHint')} />
              <Select labelledBy={`${id}-penalty`} value={options.wrongPenalty} onChange={(value) => set('wrongPenalty', value)}
                options={PENALTY_CHOICES.map((share) => ({ value: share as number, label: share === 0 ? t('penaltyNone') : t('penaltyValue', { percent: Math.round(share * 100) }) }))} />
            </div>
            <div className="field-label"><LabelWithTip id={`${id}-target`} label={t('optionTarget')} tip={t('practiceTargetHint')} />
              <Select labelledBy={`${id}-target`} value={options.targetScore} onChange={(value) => set('targetScore', value)}
                options={TARGET_SCORE_CHOICES.map((points) => ({ value: points as number, label: points === 0 ? t('targetNone') : t('targetValue', { points }) }))} />
            </div>
          </div>
        </details>
        {hasTranslations(quiz) && (
          <div className="field-label"><LabelWithTip id={`${id}-language`} label={t('practiceQuizLanguage')} tip={t('tipQuizLanguage')} />
            <Select labelledBy={`${id}-language`} value={options.language ?? baseLanguageOf(quiz)} onChange={(language) => set('language', language)}
              options={playableLanguages(quiz).map((language) => ({ value: language, label: languageName(language, locale) }))} />
          </div>
        )}
        <button className="button button-primary button-wide" onClick={onStart}>{t('practiceStart')} <Icon name="arrowForward" /></button>
      </section>
    </main>
  );
}
