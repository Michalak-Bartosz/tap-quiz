import type { Question } from '../domain';
import type { Locale, TranslationKey } from '../i18n';
import { correctOptions, questionKindOf } from '../quiz/questionTypes';
import { formatNumberText } from '../i18n/format';

/** The correct answer of a finished question on the Host screen, in the shape its type needs; null when there is nothing to show. */
export function CorrectAnswer({ question, locale, t }: { question: Question; locale: Locale; t: (key: TranslationKey, values?: Record<string, string | number>) => string }) {
  switch (questionKindOf(question)) {
    case 'ORDERING':
      return <ol className="host-order-list" aria-label={t('correctOrderLabel')}>{question.options.map((option, index) => <li key={index}>{option}</li>)}</ol>;
    case 'MULTI':
      return <ul className="host-multi-list">{correctOptions(question).map((index) => <li key={index}><b>{String.fromCharCode(65 + index)}</b> <span>{question.options[index]}</span></li>)}</ul>;
    case 'ORAL':
      return question.parts?.length ? <ul className="buzzer-parts">{question.parts.map((part) => <li key={part.id}><small>{part.label}</small> {part.value}</li>)}</ul> : null;
    case 'SLIDER': {
      const value = formatNumberText(question.slider?.correct, locale);
      const tolerance = question.slider?.tolerance ?? 0;
      return <strong>{tolerance > 0 ? t('sliderCorrectRange', { value, tolerance: formatNumberText(tolerance, locale) }) : value}</strong>;
    }
    case 'TEXT':
      return <strong>{(question.acceptedAnswers ?? []).join(' / ')}</strong>;
    default:
      return <strong>{question.options[question.correctOptionIndex]}</strong>;
  }
}
