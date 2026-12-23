import { correctAnswerCode, correctAnswerText, decodeChoices, decodeSequence, playerOptions, questionKindOf, sliderValueAt, type Question } from '../domain';
import type { TranslationKey } from '../i18n';
import type { PracticeAnswer } from './practiceEngine';
import type { PracticeRules } from './practiceRules';

/** An answer as readable text, in the same coordinates the Player controller uses. */
export function formatPracticeAnswer(question: Question, answer: PracticeAnswer, empty: string, oral?: { knew: string; missed: string }): string {
  if (answer === null) return empty;
  const kind = questionKindOf(question);
  // A spoken answer is judged by the Player themselves after seeing it.
  if (kind === 'ORAL') return answer.code === 1 ? oral?.knew ?? '✓' : oral?.missed ?? '✗';
  if (kind === 'TEXT') return answer.text || empty;
  if (kind === 'SLIDER' && question.slider) return String(sliderValueAt(question.slider, answer.code));
  if (kind === 'MULTI') return decodeChoices(answer.code).map((index) => question.options[index]).join(' + ') || empty;
  if (kind === 'ORDERING') {
    const display = playerOptions(question);
    return decodeSequence(answer.code, display.length).map((index) => display[index]).join(' → ');
  }
  return question.options[answer.code] ?? empty;
}

type Translate = (key: TranslationKey, values?: Record<string, string | number>) => string;

export function formatCorrectAnswer(question: Question, t: Translate): string {
  if (questionKindOf(question) === 'ORAL') return (question.parts ?? []).map((part) => `${part.label}: ${part.value}`).join(' · ') || t('practiceNoAnswer');
  const text = correctAnswerText(question);
  if (text !== null && question.slider && question.slider.tolerance > 0) return t('sliderCorrectRange', { value: text, tolerance: question.slider.tolerance });
  return text ?? formatPracticeAnswer(question, { code: correctAnswerCode(question) }, t('practiceNoAnswer'));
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
