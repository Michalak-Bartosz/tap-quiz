import { correctAnswerCode, correctAnswerText, decodeSequence, playerOptions, questionKindOf, sliderValueAt, type Question } from '../domain';
import type { PracticeAnswer } from './practiceEngine';

/** An answer as readable text, in the same coordinates the Player controller uses. */
export function formatPracticeAnswer(question: Question, answer: PracticeAnswer, empty: string): string {
  if (answer === null) return empty;
  const kind = questionKindOf(question);
  if (kind === 'TEXT') return answer.text || empty;
  if (kind === 'SLIDER' && question.slider) return String(sliderValueAt(question.slider, answer.code));
  if (kind === 'ORDERING') {
    const display = playerOptions(question);
    return decodeSequence(answer.code, display.length).map((index) => display[index]).join(' → ');
  }
  return question.options[answer.code] ?? empty;
}

export function formatCorrectAnswer(question: Question, empty: string): string {
  const text = correctAnswerText(question);
  if (text !== null) return text;
  return formatPracticeAnswer(question, { code: correctAnswerCode(question) }, empty);
}
