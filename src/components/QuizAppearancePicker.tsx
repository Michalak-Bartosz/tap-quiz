import { useState } from 'react';
import { QUIZ_COLOR_CATALOG, QUIZ_COLOR_IDS, QUIZ_ICON_CATALOG, QUIZ_ICON_CATEGORIES, QUIZ_ICON_CATEGORY_LABELS, QUIZ_ICON_IDS, quizColorLabel, quizIconLabel, type QuizColorKey, type QuizIconKey } from '../quizIconCatalog';
import type { Locale, TranslationKey } from '../i18n';
import { QuizArtworkIcon } from './QuizArtworkIcon';

type Props = {
  icon: QuizIconKey;
  color: QuizColorKey;
  locale: Locale;
  t: (key: TranslationKey) => string;
  onIcon: (icon: QuizIconKey) => void;
  onColor: (color: QuizColorKey) => void;
};

export function QuizAppearancePicker({ icon, color, locale, t, onIcon, onColor }: Props) {
  const [category, setCategory] = useState<'all' | typeof QUIZ_ICON_CATEGORIES[number]>('all');
  const icons = QUIZ_ICON_IDS.filter((id) => category === 'all' || QUIZ_ICON_CATALOG[id].category === category);
  const allLabel = locale === 'pl' ? 'Wszystkie' : 'All';
  return (
    <div className="quiz-appearance">
      <h3>{t('quizAppearance')}</h3>
      <div className="quiz-appearance-preview">
        <span className="quiz-art" data-color={color}><QuizArtworkIcon icon={icon} /></span>
        <div><small>{t('quizIcon')} · {t('quizColor')}</small><strong>{quizIconLabel(icon, locale)} · {quizColorLabel(color, locale)}</strong></div>
      </div>
      <fieldset className="quiz-appearance-group">
        <legend>{t('quizIcon')}</legend>
        <div className="icon-category-tabs">
          {(['all', ...QUIZ_ICON_CATEGORIES] as const).map((id) => (
            <button key={id} type="button" aria-pressed={category === id} onClick={() => setCategory(id)}>{id === 'all' ? allLabel : QUIZ_ICON_CATEGORY_LABELS[id][locale]}</button>
          ))}
        </div>
        <div className="quiz-icon-options">
          {icons.map((id) => (
            <button key={id} type="button" className="quiz-icon-option" aria-label={quizIconLabel(id, locale)} title={quizIconLabel(id, locale)} aria-pressed={icon === id} onClick={() => onIcon(id)}>
              <span className="quiz-art" data-color={color}><QuizArtworkIcon icon={id} /></span>
            </button>
          ))}
        </div>
      </fieldset>
      <fieldset className="quiz-appearance-group">
        <legend>{t('quizColor')}</legend>
        <div className="quiz-color-options">
          {QUIZ_COLOR_IDS.map((id) => (
            <button key={id} type="button" className="quiz-color-option" aria-label={quizColorLabel(id, locale)} title={QUIZ_COLOR_CATALOG[id][locale]} aria-pressed={color === id} onClick={() => onColor(id)}>
              <span className="quiz-color-swatch" data-color={id} />
            </button>
          ))}
        </div>
      </fieldset>
    </div>
  );
}
