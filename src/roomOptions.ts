import { z } from './zod';
import { questionKindOf } from './questionTypes';
import type { Quiz } from './domain';

export const MAX_ROOM_PLAYERS = 60;
const MIN_ROOM_PLAYERS = 2;
export const TIME_LIMIT_CHOICES = [10, 15, 20, 30, 45, 60, 90] as const;
export const PLAYER_LIMIT_CHOICES = [10, 20, 30, 40, 50, MAX_ROOM_PLAYERS] as const;

/** Host-chosen rules for one Room, beyond solo/teams and scoring. */
export const roomOptionsSchema = z.object({
  /** Largest number of Players the Room accepts. */
  maxPlayers: z.number().int().min(MIN_ROOM_PLAYERS).max(MAX_ROOM_PLAYERS).default(MAX_ROOM_PLAYERS),
  /** When true, nobody can join once the first question starts. */
  lockJoinAfterStart: z.boolean().default(true),
  /** End a question as soon as every connected Player has answered. */
  autoEndWhenAllAnswered: z.boolean().default(true),
  /** The first answer a Player sends stands; changing it is not allowed. */
  lockAnswerAfterFirstChoice: z.boolean().default(false),
  shuffleQuestions: z.boolean().default(false),
  shuffleAnswers: z.boolean().default(false),
  /** Seconds applied to every question, or null to keep each question's own limit. */
  timeLimitOverride: z.number().int().min(5).max(120).nullable().default(null),
  showRoundRanking: z.boolean().default(true),
  uniqueNicknames: z.boolean().default(true),
  profanityFilter: z.boolean().default(false),
  /** The Host must accept each Player before they enter the Room. */
  manualApproval: z.boolean().default(false),
  /** How the game runs: every question for everybody (classic), or the "1 z 10" knockout with lives. */
  format: z.enum(['classic', 'oneOfTen']).default('classic'),
  /** "1 z 10": lives each Player starts with. */
  lives: z.number().int().min(1).max(5).default(3),
  /** "1 z 10": whoever answers correctly picks who is asked next (otherwise the turn simply rotates). */
  nominate: z.boolean().default(true),
  /** "1 z 10": once this many Players or fewer are left, the questions are fought out on the buzzer (0 = never). */
  buzzerFrom: z.number().int().min(0).max(5).default(3),
});
export type RoomOptions = z.infer<typeof roomOptionsSchema>;

export const DEFAULT_ROOM_OPTIONS: RoomOptions = roomOptionsSchema.parse({});

export type RoomPresetId = 'LESSON' | 'PARTY';
export const ROOM_PRESETS: Record<RoomPresetId, RoomOptions> = {
  LESSON: {
    ...DEFAULT_ROOM_OPTIONS,
    lockJoinAfterStart: true,
    lockAnswerAfterFirstChoice: false,
    showRoundRanking: false,
    uniqueNicknames: true,
    profanityFilter: true,
    manualApproval: false,
    shuffleQuestions: false,
    shuffleAnswers: true,
  },
  PARTY: {
    ...DEFAULT_ROOM_OPTIONS,
    lockJoinAfterStart: false,
    lockAnswerAfterFirstChoice: true,
    showRoundRanking: true,
    uniqueNicknames: true,
    profanityFilter: false,
    shuffleQuestions: true,
    shuffleAnswers: true,
  },
};

export function parseRoomOptions(value: unknown): RoomOptions {
  const parsed = roomOptionsSchema.safeParse(value);
  return parsed.success ? parsed.data : DEFAULT_ROOM_OPTIONS;
}

function sameRoomOptions(left: RoomOptions, right: RoomOptions): boolean {
  return (Object.keys(DEFAULT_ROOM_OPTIONS) as (keyof RoomOptions)[]).every((key) => left[key] === right[key]);
}

export function matchingPreset(options: RoomOptions): RoomPresetId | null {
  return (Object.keys(ROOM_PRESETS) as RoomPresetId[]).find((id) => sameRoomOptions(options, ROOM_PRESETS[id])) ?? null;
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
  // "1 z 10" has no way to judge a spoken answer, so those questions are left out of the game (unless nothing else is left).
  const playable = options.format === 'oneOfTen' ? quiz.questions.filter((question) => questionKindOf(question) !== 'ORAL') : quiz.questions;
  let questions = (playable.length > 0 ? playable : quiz.questions).map((question) => {
    let next = question;
    if (options.shuffleAnswers && questionKindOf(question) === 'CHOICE' && question.options.length > 1) {
      const order = shuffled(question.options.map((_, index) => index), random);
      next = {
        ...next,
        options: order.map((index) => question.options[index]),
        correctOptionIndex: order.indexOf(question.correctOptionIndex),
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
