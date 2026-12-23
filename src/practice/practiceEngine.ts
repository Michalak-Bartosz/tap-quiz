/**
 * Pure logic of the single-player practice mode. It reuses the Room's own scoring and answer
 * checking (`scoreAnswer`, `isAnswerCorrect`, ...) so a practice run scores exactly like a live game.
 */
import { practiceLimitSeconds } from '../media/clipAnswerWindow';
import {
  answerCredit,
  localizeQuiz,
  questionKindOf,
  resolveQuizLanguage,
  scoreAnswer,
  speedBonusFor,
  withAllAcceptedAnswers,
  wrongAnswerPenalty,
  type Question,
  type Quiz,
  type ScoringMode,
} from '../domain';
import { applyRoomOptionsToQuiz } from '../game/roomOptions';
import { asRoomOptions, DEFAULT_PRACTICE_RULES, type PracticeOptions } from './practiceRules';

export type { PracticeOptions };

export const DEFAULT_PRACTICE_OPTIONS: PracticeOptions = DEFAULT_PRACTICE_RULES;

export type PracticeAnswer = { code: number; text?: string } | null;

export type PracticeResult = {
  question: Question;
  answer: PracticeAnswer;
  correct: boolean;
  /** Points this question changed the score by: what it earned, less the penalty for a wrong answer. */
  points: number;
  speedBonus: number;
  /** Points a wrong answer cost (already part of `points`). */
  penalty: number;
  elapsedMs: number;
  timedOut: boolean;
};

export type Rng = () => number;

/** The questions of one practice run: translated, then put in order, re-timed and shuffled like the Room's rules say. */
export function buildPracticeQuestions(quiz: Quiz, options: PracticeOptions, rng: Rng = Math.random): Question[] {
  const language = resolveQuizLanguage(quiz, options.language);
  const localized = localizeQuiz(quiz, language);
  // Like in a live Room, a short text answer is judged against the accepted answers of every language.
  const questions = localized.questions.map((question) => withAllAcceptedAnswers(localized, question));
  return applyRoomOptionsToQuiz({ ...localized, questions }, asRoomOptions(options), rng).questions;
}

function practiceScoringMode(options: Pick<PracticeOptions, 'timed'>): ScoringMode {
  return options.timed ? 'DYNAMIC' : 'FIXED';
}

/** `scoreBefore` is the score so far: a penalty never takes it below zero. */
export function evaluatePracticeAnswer(
  question: Question,
  answer: PracticeAnswer,
  elapsedMs: number,
  options: PracticeOptions,
  scoreBefore = 0,
): PracticeResult {
  // A spoken answer has no key to compare with: the Player says whether they knew it (code 1) after seeing the answer.
  const credit = answer === null ? 0 : questionKindOf(question) === 'ORAL' ? Number(answer.code === 1) : answerCredit(question, answer.code, answer.text);
  const correct = credit === 1;
  const mode = practiceScoringMode(options);
  const earned = scoreAnswer(credit, elapsedMs, practiceLimitSeconds(question), mode, question.pointsWeight);
  // Like in a Room, only a wrong answer costs points: running out of time does not. The question's own penalty wins.
  const penalty = answer !== null && !correct && earned === 0
    ? Math.min(Math.max(0, scoreBefore), wrongAnswerPenalty(question.pointsWeight, question.buzzer?.wrongPenalty ?? options.wrongPenalty))
    : 0;
  return {
    question,
    answer,
    correct,
    points: earned - penalty,
    speedBonus: speedBonusFor(earned, mode, question.pointsWeight),
    penalty,
    elapsedMs,
    timedOut: answer === null,
  };
}

export type PracticeEnding = 'finished' | 'outOfLives' | 'targetReached';

/** Where a run stands after `results`: the score, the lives left (undefined without lives) and whether the rules end it here. */
export function practiceProgress(results: PracticeResult[], options: PracticeOptions): { score: number; lives?: number; ending: PracticeEnding | null } {
  const score = results.reduce((total, result) => total + result.points, 0);
  const lives = options.lives > 0 ? Math.max(0, options.lives - results.filter((result) => !result.correct).length) : undefined;
  const ending = lives === 0 ? 'outOfLives' : options.targetScore > 0 && score >= options.targetScore ? 'targetReached' : null;
  return { score, ...(lives === undefined ? {} : { lives }), ending };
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
  /** Questions the run was meant to ask; more than `total` when the rules ended it early. */
  planned: number;
  ending: PracticeEnding;
  /** Lives left at the end, undefined when the run had none. */
  lives?: number;
};

export function summarizePractice(results: PracticeResult[], options: PracticeOptions, planned = results.length): PracticeSummary {
  const mode = practiceScoringMode(options);
  const progress = practiceProgress(results, options);
  const answered = results.filter((result) => result.answer !== null);
  const correctCount = results.filter((result) => result.correct).length;
  return {
    score: progress.score,
    planned,
    ending: progress.ending ?? 'finished',
    ...(progress.lives === undefined ? {} : { lives: progress.lives }),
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

