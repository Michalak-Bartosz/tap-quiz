/**
 * Pure logic of the single-player practice mode. It reuses the Room's own scoring and answer
 * checking (`scoreAnswer`, `isAnswerCorrect`, ...) so a practice run scores exactly like a live game.
 */
import { practiceLimitSeconds } from '../clipAnswerWindow';
import {
  isAnswerCorrect,
  localizeQuiz,
  questionKindOf,
  resolveQuizLanguage,
  scoreAnswer,
  speedBonusFor,
  withAllAcceptedAnswers,
  type Question,
  type Quiz,
  type QuizLanguage,
  type ScoringMode,
} from '../domain';

export type PracticeOptions = {
  shuffleQuestions: boolean;
  shuffleOptions: boolean;
  /** Timed practice counts down and awards the speed bonus; untimed practice scores a flat amount. */
  timed: boolean;
  language?: QuizLanguage;
};

export const DEFAULT_PRACTICE_OPTIONS: PracticeOptions = { shuffleQuestions: false, shuffleOptions: false, timed: true };

export type PracticeAnswer = { code: number; text?: string } | null;

export type PracticeResult = {
  question: Question;
  answer: PracticeAnswer;
  correct: boolean;
  points: number;
  speedBonus: number;
  elapsedMs: number;
  timedOut: boolean;
};

export type Rng = () => number;

export function shuffled<T>(items: readonly T[], rng: Rng = Math.random): T[] {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

/** Shuffles the answers of a plain choice question and keeps `correctOptionIndex` pointing at the right one. */
export function shuffleChoiceOptions(question: Question, rng: Rng = Math.random): Question {
  if (questionKindOf(question) !== 'CHOICE') return question;
  const order = shuffled(question.options.map((_, index) => index), rng);
  return {
    ...question,
    options: order.map((index) => question.options[index]),
    correctOptionIndex: order.indexOf(question.correctOptionIndex),
  };
}

/** The questions of one practice round: translated, optionally shuffled. */
export function buildPracticeQuestions(quiz: Quiz, options: PracticeOptions, rng: Rng = Math.random): Question[] {
  const language = resolveQuizLanguage(quiz, options.language);
  const localized = localizeQuiz(quiz, language);
  // Like in a live Room, a short text answer is judged against the accepted answers of every language.
  const questions = localized.questions.map((question) => withAllAcceptedAnswers(localized, question));
  const ordered = options.shuffleQuestions ? shuffled(questions, rng) : questions;
  return options.shuffleOptions ? ordered.map((question) => shuffleChoiceOptions(question, rng)) : ordered;
}

function practiceScoringMode(options: PracticeOptions): ScoringMode {
  return options.timed ? 'DYNAMIC' : 'FIXED';
}

export function evaluatePracticeAnswer(
  question: Question,
  answer: PracticeAnswer,
  elapsedMs: number,
  options: PracticeOptions,
): PracticeResult {
  // A spoken answer has no key to compare with: the Player says whether they knew it (code 1) after seeing the answer.
  const correct = answer !== null && (questionKindOf(question) === 'ORAL' ? answer.code === 1 : isAnswerCorrect(question, answer.code, answer.text));
  const mode = practiceScoringMode(options);
  const points = scoreAnswer(correct, elapsedMs, practiceLimitSeconds(question), mode, question.pointsWeight);
  return {
    question,
    answer,
    correct,
    points,
    speedBonus: speedBonusFor(points, mode, question.pointsWeight),
    elapsedMs,
    timedOut: answer === null,
  };
}

export type PracticeSummary = {
  score: number;
  maxScore: number;
  correctCount: number;
  total: number;
  accuracy: number;
  mistakes: PracticeResult[];
  averageMs: number;
  /** Questions that got an answer before time ran out; the average time is meaningless without any. */
  answeredCount: number;
};

export function summarizePractice(results: PracticeResult[], options: PracticeOptions): PracticeSummary {
  const mode = practiceScoringMode(options);
  const answered = results.filter((result) => result.answer !== null);
  const correctCount = results.filter((result) => result.correct).length;
  return {
    score: results.reduce((total, result) => total + result.points, 0),
    maxScore: results.reduce((total, result) => total + scoreAnswer(true, 0, practiceLimitSeconds(result.question), mode, result.question.pointsWeight), 0),
    correctCount,
    total: results.length,
    accuracy: results.length ? Math.round((correctCount / results.length) * 100) : 0,
    mistakes: results.filter((result) => !result.correct),
    answeredCount: answered.length,
    averageMs: answered.length ? Math.round(answered.reduce((total, result) => total + result.elapsedMs, 0) / answered.length) : 0,
  };
}

/** Whether the question can be answered by tapping one option, which submits immediately. */
export function isInstantAnswerKind(question: Pick<Question, 'kind'>): boolean {
  const kind = questionKindOf(question);
  return kind === 'CHOICE' || kind === 'TRUE_FALSE';
}

