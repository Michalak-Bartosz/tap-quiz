import { z } from '../quiz/zod';
import { correctOptions, questionKindOf } from '../quiz/questionTypes';
import type { Quiz } from '../domain';

export const MAX_ROOM_PLAYERS = 60;
const MIN_ROOM_PLAYERS = 2;
export const TIME_LIMIT_CHOICES = [10, 15, 20, 30, 45, 60, 90] as const;
export const PENALTY_CHOICES = [0, 0.25, 0.5, 1] as const;
export const TARGET_SCORE_CHOICES = [0, 3000, 5000, 10000] as const;
export const PLAYER_LIMIT_CHOICES = [10, 20, 30, 40, 50, MAX_ROOM_PLAYERS] as const;

export const TURNS = ['quiz', 'all', 'single', 'buzzer'] as const;

/** Host-chosen rules for one Room, beyond solo/teams and scoring. */
export const roomOptionsSchema = z.object({
  /** Largest number of Players the Room accepts. */
  maxPlayers: z._default(z.int().check(z.gte(MIN_ROOM_PLAYERS)).check(z.lte(MAX_ROOM_PLAYERS)), MAX_ROOM_PLAYERS),
  /** When true, nobody can join once the first question starts. */
  lockJoinAfterStart: z._default(z.boolean(), true),
  /** A "get ready" countdown (3-2-1) before each question opens. */
  getReady: z._default(z.boolean(), import.meta.env?.VITE_E2E_GET_READY !== 'off'),
  /** End a question as soon as every connected Player has answered. */
  autoEndWhenAllAnswered: z._default(z.boolean(), true),
  /** The first answer a Player sends stands; changing it is not allowed. */
  lockAnswerAfterFirstChoice: z._default(z.boolean(), false),
  shuffleQuestions: z._default(z.boolean(), false),
  shuffleAnswers: z._default(z.boolean(), false),
  /** Seconds applied to every question, or null to keep each question's own limit. */
  timeLimitOverride: z._default(z.nullable(z.int().check(z.gte(5)).check(z.lte(120))), null),
  showRoundRanking: z._default(z.boolean(), true),
  uniqueNicknames: z._default(z.boolean(), true),
  profanityFilter: z._default(z.boolean(), false),
  /** The Host must accept each Player before they enter the Room. */
  manualApproval: z._default(z.boolean(), false),
  /** Players may send emoji reactions that float over the Host screen in the lobby, on round results and on the podium. */
  reactions: z._default(z.boolean(), true),
  /** Who answers: as each question says (`quiz`), everybody (`all`), one Player at a time (`single`) or whoever buzzes in first (`buzzer`). */
  turn: z._default(z.enum(TURNS), 'quiz'),
  /** Share of a question's base points a wrong answer on the buzzer takes away, unless the question sets its own. */
  buzzerPenalty: z._default(z.number().check(z.gte(0)).check(z.lte(1)), 0.5),
  /** The same for questions everybody answers. */
  wrongPenalty: z._default(z.number().check(z.gte(0)).check(z.lte(1)), 0),
  /** The game ends as soon as somebody reaches this many points; 0 plays to the last question. */
  targetScore: z._default(z.int().check(z.gte(0)).check(z.lte(100000)), 0),
  /** Lives each Player starts with; 0 plays without lives. A Player without lives watches, and the game ends when one is left. */
  lives: z._default(z.int().check(z.gte(0)).check(z.lte(5)), 0),
  /** One Player at a time: whoever answers correctly picks who is asked next (otherwise the turn simply rotates). */
  nominate: z._default(z.boolean(), false),
  /** One Player at a time with lives: once this many Players or fewer are left, the questions are fought out on the buzzer (0 = never). */
  buzzerFrom: z._default(z.int().check(z.gte(0)).check(z.lte(5)), 0),
});
export type RoomOptions = z.infer<typeof roomOptionsSchema>;

export const DEFAULT_ROOM_OPTIONS: RoomOptions = roomOptionsSchema.parse({});

export function parseRoomOptions(value: unknown): RoomOptions {
  const parsed = roomOptionsSchema.safeParse(value);
  return parsed.success ? parsed.data : DEFAULT_ROOM_OPTIONS;
}

function shuffled<T>(items: readonly T[], random: () => number): T[] {
  const result = [...items];
  for (let index = result.length - 1; index > 0; index -= 1) {
    const other = Math.floor(random() * (index + 1));
    [result[index], result[other]] = [result[other], result[index]];
  }
  return result;
}

/**
 * Returns the quiz as it will be played: questions and answer options in the Host's chosen order, and the
 * time limit override applied. Only choice questions get their answers shuffled; true/false, ordering,
 * slider and text questions keep a meaningful fixed order.
 */
export function applyRoomOptionsToQuiz(quiz: Quiz, options: RoomOptions, random: () => number = Math.random): Quiz {
  let questions = quiz.questions.map((question) => {
    let next = question;
    const kind = questionKindOf(question);
    if (options.shuffleAnswers && (kind === 'CHOICE' || kind === 'MULTI') && question.options.length > 1) {
      const order = shuffled(question.options.map((_, index) => index), random);
      next = {
        ...next,
        options: order.map((index) => question.options[index]),
        ...(kind === 'MULTI'
          ? { correctOptionIndexes: correctOptions(question).map((index) => order.indexOf(index)).sort((a, b) => a - b) }
          : { correctOptionIndex: order.indexOf(question.correctOptionIndex) }),
      };
    }
    if (options.timeLimitOverride !== null) next = { ...next, timeLimit: options.timeLimitOverride };
    return next;
  });
  if (options.shuffleQuestions) questions = shuffled(questions, random);
  const translations = quiz.translations && options.shuffleAnswers
    ? permuteTranslations(quiz, questions)
    : quiz.translations;
  return { ...quiz, questions, ...(translations ? { translations } : {}) };
}

/** Keeps translated answer lists in step with shuffled options by matching on the translated base answers. */
function permuteTranslations(original: Quiz, shuffledQuestions: Quiz['questions']): Quiz['translations'] {
  const byId = new Map(original.questions.map((question) => [question.id, question]));
  const result: NonNullable<Quiz['translations']> = {};
  for (const [language, translation] of Object.entries(original.translations ?? {})) {
    const questions = { ...translation.questions };
    for (const question of shuffledQuestions) {
      const base = byId.get(question.id);
      const entry = questions[question.id];
      if (!base || !entry || entry.options.length !== base.options.length || entry.options.length === 0) continue;
      const used = new Set<number>();
      const order = question.options.map((option) => {
        const index = base.options.findIndex((candidate, at) => candidate === option && !used.has(at));
        used.add(index);
        return index;
      });
      if (order.some((index) => index < 0)) continue;
      questions[question.id] = { ...entry, options: order.map((index) => entry.options[index]) };
    }
    result[language as keyof typeof result] = { ...translation, questions };
  }
  return result;
}

export { containsProfanity } from './nicknameFilter';
