/**
 * The rules of a practice run. They are the part of the Room rules that mean something to one Player (order, time, lives,
 * the cost of a mistake, a target score), so a practice run and a game of the same quiz play by the same rules. The rest
 * (teams, who answers, joining, ranking) needs other Players and has no counterpart here.
 */
import { z } from '../quiz/zod';
import { DEFAULT_ROOM_OPTIONS, roomOptionsSchema, type RoomOptions } from '../game/roomOptions';
import { ROOM_PRESETS, type RoomPresetId } from '../game/rulePresets';
import type { Quiz, QuizLanguage } from '../domain';

const PRACTICE_KEYS = { shuffleQuestions: true, shuffleAnswers: true, timeLimitOverride: true, wrongPenalty: true, lives: true, targetScore: true } as const;

/** The Room rules practice shares, plus whether the clock runs (a flat score without it). */
export const practiceRulesSchema = z.extend(z.pick(roomOptionsSchema, PRACTICE_KEYS), {
  /** Timed practice counts down and awards the speed bonus; untimed practice scores a flat amount. */
  timed: z._default(z.boolean(), true),
});
export type PracticeRules = z.infer<typeof practiceRulesSchema>;
export type PracticeOptions = PracticeRules & { language?: QuizLanguage };

export const DEFAULT_PRACTICE_RULES: PracticeRules = practiceRulesSchema.parse({});

/** The practice rules inside a set of Room rules. */
export function practiceRulesOf(options: RoomOptions, timed = true): PracticeRules {
  return practiceRulesSchema.parse({ ...options, timed });
}

/** Ready-made sets that make sense alone; the Room's other sets are about rivals. */
export const PRACTICE_PRESET_IDS = ['LESSON', 'SPRINT', 'ELIMINATION'] as const satisfies readonly RoomPresetId[];
export type PracticePresetId = typeof PRACTICE_PRESET_IDS[number];

export const PRACTICE_PRESETS: Record<PracticePresetId, PracticeRules> = {
  LESSON: practiceRulesOf(ROOM_PRESETS.LESSON),
  SPRINT: practiceRulesOf(ROOM_PRESETS.SPRINT),
  ELIMINATION: practiceRulesOf(ROOM_PRESETS.ELIMINATION),
};

export function sameRules(left: PracticeRules, right: PracticeRules): boolean {
  return (Object.keys(PRACTICE_KEYS) as Array<keyof typeof PRACTICE_KEYS>).every((key) => left[key] === right[key]) && left.timed === right.timed;
}

export function matchingPracticePreset(rules: PracticeRules): PracticePresetId | null {
  return PRACTICE_PRESET_IDS.find((id) => sameRules(rules, PRACTICE_PRESETS[id])) ?? null;
}

/** The rules a quiz suggests for a Room, as far as they apply to one Player; null when it suggests none. */
export function suggestedPracticeRules(quiz: Pick<Quiz, 'suggestedRules'>): PracticeRules | null {
  return quiz.suggestedRules ? practiceRulesOf(ROOM_PRESETS[quiz.suggestedRules]) : null;
}

export const PRACTICE_RULES_KEY = 'tapquiz_practice_rules_v1';

/** The rules of the last practice run, so the next one starts the same way. */
export function readPracticeRules(): PracticeRules {
  try {
    const parsed = practiceRulesSchema.safeParse(JSON.parse(localStorage.getItem(PRACTICE_RULES_KEY) ?? 'null'));
    return parsed.success ? parsed.data : DEFAULT_PRACTICE_RULES;
  } catch {
    return DEFAULT_PRACTICE_RULES;
  }
}

export function writePracticeRules(rules: PracticeRules): void {
  try { localStorage.setItem(PRACTICE_RULES_KEY, JSON.stringify(rules)); } catch { /* storage is blocked or full: the rules are simply not remembered */ }
}

/** The room rules of a practice run, for the code that shuffles and re-times a quiz. */
export function asRoomOptions(rules: PracticeRules): RoomOptions {
  const { timed: _timed, ...shared } = rules;
  return { ...DEFAULT_ROOM_OPTIONS, ...shared };
}
