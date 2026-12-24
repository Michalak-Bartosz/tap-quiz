import { correctAnswerCode, correctAnswerText, decodeChoices, decodeSequence, playerOptions, questionKindOf, sliderValueAt, type Question } from '../domain';
import type { Locale, TranslationKey } from '../i18n';
import { formatNumberText } from '../i18n/format';
import type { PracticeAnswer } from './practiceEngine';
import type { PracticeRules } from './practiceRules';

/** An answer as readable text, in the same coordinates the Player controller uses. */
export function formatPracticeAnswer(question: Question, answer: PracticeAnswer, empty: string, locale: Locale, oral?: { knew: string; missed: string }): string {
  if (answer === null) return empty;
  const kind = questionKindOf(question);
  // A spoken answer is judged by the Player themselves after seeing it.
  if (kind === 'ORAL') return answer.code === 1 ? oral?.knew ?? '✓' : oral?.missed ?? '✗';
  if (kind === 'TEXT') return answer.text || empty;
  if (kind === 'SLIDER' && question.slider) return formatNumberText(sliderValueAt(question.slider, answer.code), locale);
  if (kind === 'MULTI') return decodeChoices(answer.code).map((index) => question.options[index]).join(' + ') || empty;
  if (kind === 'ORDERING') {
    const display = playerOptions(question);
    return decodeSequence(answer.code, display.length).map((index) => display[index]).join(' → ');
  }
  return question.options[answer.code] ?? empty;
}

type Translate = (key: TranslationKey, values?: Record<string, string | number>) => string;

export function formatCorrectAnswer(question: Question, t: Translate, locale: Locale): string {
  if (questionKindOf(question) === 'ORAL') return (question.parts ?? []).map((part) => `${part.label}: ${part.value}`).join(' · ') || t('practiceNoAnswer');
  if (questionKindOf(question) === 'SLIDER' && question.slider) {
    const value = formatNumberText(question.slider.correct, locale);
    return question.slider.tolerance > 0 ? t('sliderCorrectRange', { value, tolerance: formatNumberText(question.slider.tolerance, locale) }) : value;
  }
  return correctAnswerText(question) ?? formatPracticeAnswer(question, { code: correctAnswerCode(question) }, t('practiceNoAnswer'), locale);
}

/** The rules of a run as one short sentence, or null when it plays by the defaults. */
export function describePracticeRules(rules: PracticeRules, t: Translate): string | null {
  const parts: string[] = [];
  if (rules.timed && rules.timeLimitOverride !== null) parts.push(t('practiceSumTime', { seconds: rules.timeLimitOverride }));
  if (rules.lives > 0) parts.push(t('practiceSumLives', { count: rules.lives }));
  if (rules.wrongPenalty > 0) parts.push(t('practiceSumPenalty', { percent: Math.round(rules.wrongPenalty * 100) }));
  if (rules.targetScore > 0) parts.push(t('practiceSumTarget', { points: rules.targetScore }));
  return parts.length ? `${parts.join('; ')}.` : null;
}
