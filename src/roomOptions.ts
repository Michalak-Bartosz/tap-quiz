import { z } from 'zod';
import { questionKindOf } from './questionTypes';
import type { Quiz } from './domain';

export const MAX_ROOM_PLAYERS = 60;
export const MIN_ROOM_PLAYERS = 2;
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

export function sameRoomOptions(left: RoomOptions, right: RoomOptions): boolean {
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
  let questions = quiz.questions.map((question) => {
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

const PROFANITY_STEMS = [
  // Polish
  'kurw', 'chuj', 'huj', 'pierdol', 'pierdal', 'jebi', 'jeban', 'jebac', 'pizd', 'skurwy', 'spierdal', 'dupek', 'dziwk', 'szmat', 'pedal', 'ssij',
  // English
  'fuck', 'shit', 'bitch', 'cunt', 'dickhead', 'pussy', 'asshole', 'nigg', 'fag', 'whore', 'slut', 'nazi',
];

const LEET: Record<string, string> = { '0': 'o', '1': 'i', '3': 'e', '4': 'a', '5': 's', '7': 't', '@': 'a', '$': 's', '!': 'i' };

function foldNickname(value: string): string {
  return value
    .toLowerCase()
    .replace(/ł/g, 'l')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[013457@$!]/g, (char) => LEET[char] ?? char)
    .replace(/[^a-z]/g, '')
    .replace(/(.)\1+/g, '$1');
}

/** True when a nickname contains a blocked word, ignoring case, accents, digit/symbol substitutions and repeats. */
export function containsProfanity(nickname: string): boolean {
  const folded = foldNickname(nickname);
  return PROFANITY_STEMS.some((stem) => folded.includes(stem.replace(/(.)\1+/g, '$1')));
}
