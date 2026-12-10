import { QUIZ_LANGUAGES, baseLanguageOf, quizLanguages, translationProgress, type Quiz, type QuizLanguage } from '../domain';
import type { Locale } from '../i18n';
import { Icon } from '../ui/Icon';
import { languageName, type TranslationText } from './translationText';

type Props = {
  quiz: Quiz;
  active: QuizLanguage;
  locale: Locale;
  tl: TranslationText;
  onSelect: (language: QuizLanguage) => void;
  onAdd: (language: QuizLanguage) => void;
  onRemove: (language: QuizLanguage) => void;
};

/** Language tabs of the editor: the base language, one tab per translation and an "add translation" action. */
export function LanguageBar({ quiz, active, locale, tl, onSelect, onAdd, onRemove }: Props) {
  const present = quizLanguages(quiz);
  const missing = QUIZ_LANGUAGES.filter((language) => !present.includes(language));
  const base = baseLanguageOf(quiz);
  const progress = translationProgress(quiz, active);
  return (
    <div className="language-bar">
      <div className="language-tabs" role="group" aria-label={tl('languageBarLabel')}>
        {present.map((language) => {
          const { done, total } = translationProgress(quiz, language);
          const complete = done === total;
          return (
            <button key={language} type="button" className="language-tab" aria-pressed={active === language} onClick={() => onSelect(language)}>
              <span className="language-code">{language.toUpperCase()}</span>
              <span>{languageName(language, locale)}</span>
              {language === base
                ? <small className="language-badge">{tl('baseBadge')}</small>
                : <small className={`language-badge${complete ? ' complete' : ''}`}>{complete ? <Icon name="check" size="1em" /> : `${done}/${total}`}</small>}
            </button>
          );
        })}
        {missing.map((language) => (
          <button key={language} type="button" className="language-tab language-add" onClick={() => onAdd(language)} title={`${tl('addTranslation')}: ${languageName(language, locale)}`} aria-label={`${tl('addTranslation')}: ${languageName(language, locale)} ${language.toUpperCase()}`}>
            <Icon name="add" size="1em" /> <span>{tl('addTranslation')}: {languageName(language, locale)}</span><span className="language-add-code">{language.toUpperCase()}</span>
          </button>
        ))}
      </div>
      {active !== base && (
        <div className="language-status">
          <span>{tl('translating', { language: languageName(active, locale) })} · {progress.done === progress.total ? tl('complete') : tl('progress', progress)}</span>
          <button type="button" className="text-button danger" onClick={() => onRemove(active)}>{tl('removeTranslation')}</button>
        </div>
      )}
    </div>
  );
}
