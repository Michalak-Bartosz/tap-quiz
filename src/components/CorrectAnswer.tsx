import type { Question } from '../domain';
import type { Locale, TranslationKey } from '../i18n';
import { correctOptions, questionKindOf } from '../quiz/questionTypes';
import { formatNumberText } from '../i18n/format';

/** Long answers are set smaller, as on the answer tiles. */
const isLong = (text: string) => text.length > 45 || undefined;
const Words = ({ text }: { text: string }) => <strong data-long={isLong(text)}>{text}</strong>;

/** The correct answer of a finished question on the Host screen, in the shape its type needs; null when there is nothing to show. */
export function CorrectAnswer({ question, locale, t }: { question: Question; locale: Locale; t: (key: TranslationKey, values?: Record<string, string | number>) => string }) {
  switch (questionKindOf(question)) {
    case 'ORDERING':
      return <ol className="host-order-list" aria-label={t('correctOrderLabel')}>{question.options.map((option, index) => <li key={index} data-long={option.length > 90 ? 'xl' : isLong(option)}>{option}</li>)}</ol>;
    case 'MULTI':
      return <ul className="host-multi-list">{correctOptions(question).map((index) => <li key={index} data-long={isLong(question.options[index])}><b>{String.fromCharCode(65 + index)}</b> <span>{question.options[index]}</span></li>)}</ul>;
    case 'ORAL':
      return question.parts?.length ? <ul className="buzzer-parts">{question.parts.map((part) => <li key={part.id}><small>{part.label}</small> {part.value}</li>)}</ul> : null;
    case 'SLIDER': {
      const value = formatNumberText(question.slider?.correct, locale);
      const tolerance = question.slider?.tolerance ?? 0;
      return <strong>{tolerance > 0 ? t('sliderCorrectRange', { value, tolerance: formatNumberText(tolerance, locale) }) : value}</strong>;
    }
    case 'TEXT':
      // The other accepted spellings are for marking answers; the screen shows the answer itself, as the phones do.
      return <Words text={question.acceptedAnswers?.[0] ?? ''} />;
    default:
      return <Words text={question.options[question.correctOptionIndex]} />;
  }
}
