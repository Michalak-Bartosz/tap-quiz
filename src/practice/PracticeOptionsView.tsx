import { useId } from 'react';
import { formatQuestionCount, type Locale } from '../i18n';
import { baseLanguageOf, hasTranslations, playableLanguages, type Quiz } from '../domain';
import type { AppModel } from '../app/useAppModel';
import { languageName } from '../editor/translationText';
import { RulesPanel } from '../components/rules/RulesPanel';
import { BackLink } from '../ui/BackLink';
import { Icon } from '../ui/Icon';
import { Select } from '../ui/Select';
import { LabelWithTip } from '../ui/InfoTip';
import { asRoomOptions, practiceRulesOf, type PracticeOptions } from './practiceRules';

type T = AppModel['t'];

/** Before a practice run: the shared rules panel in solo mode, the quiz language and the start button. */
export function PracticeOptionsView({ quiz, locale, options, setOptions, suggestedName, onStart, onExit, t }: {
  quiz: Quiz; locale: Locale; options: PracticeOptions; setOptions: (options: PracticeOptions) => void;
  /** The preset the quiz itself suggests, named when its rules are the ones selected. */
  suggestedName: string | null; onStart: () => void; onExit: () => void; t: T;
}) {
  const id = useId();
  return (
    <main className="page practice-page">
      <BackLink label={t('backToLibrary')} onClick={onExit} />
      <section className="panel practice-options">
        <p className="eyebrow">{t('practiceEyebrow')}</p>
        <h1>{quiz.title}</h1>
        <p className="lede">{t('practiceDescription')}</p>
        <p className="practice-meta">{formatQuestionCount(quiz.questions.length, locale)}</p>
        <RulesPanel mode="solo" options={asRoomOptions(options)} timed={options.timed} t={t}
          note={suggestedName ? t('suggestedRulesNote', { name: suggestedName }) : null}
          onChange={(next, timed) => setOptions({ ...options, ...practiceRulesOf(next, timed ?? options.timed) })} />
        {hasTranslations(quiz) && (
          <div className="field-label"><LabelWithTip id={`${id}-language`} label={t('practiceQuizLanguage')} tip={t('tipQuizLanguage')} />
            <Select labelledBy={`${id}-language`} value={options.language ?? baseLanguageOf(quiz)} onChange={(language) => setOptions({ ...options, language })}
              options={playableLanguages(quiz).map((language) => ({ value: language, label: languageName(language, locale) }))} />
          </div>
        )}
        <div className="start-bar">
          <button className="button button-primary button-wide" onClick={onStart}>{t('practiceStart')} <Icon name="arrowForward" /></button>
        </div>
      </section>
    </main>
  );
}
