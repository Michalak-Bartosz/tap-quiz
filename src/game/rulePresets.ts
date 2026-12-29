/**
 * Ready-made sets of Room rules. A preset is only data: values for the options, chosen so that the rules fit together; the
 * Host can change any option afterwards and the panel then calls the set "Custom".
 */
import type { TranslationKey } from '../i18n';
import { DEFAULT_ROOM_OPTIONS, type RoomOptions } from './roomOptions';
import { ROOM_PRESET_IDS, type RoomPresetId } from './rulePresetIds';

export { ROOM_PRESET_IDS, type RoomPresetId };

export const ROOM_PRESET_LABELS: Record<RoomPresetId, TranslationKey> = { LESSON: 'presetLesson', PARTY: 'presetParty', MELODY: 'presetMelody', ELIMINATION: 'presetElimination', DUEL: 'presetDuel', SPRINT: 'presetSprint' };

const preset = (overrides: Partial<RoomOptions>): RoomOptions => ({ ...DEFAULT_ROOM_OPTIONS, ...overrides });

export const ROOM_PRESETS: Record<RoomPresetId, RoomOptions> = {
  LESSON: preset({ profanityFilter: true, shuffleAnswers: true, showRoundRanking: false }),
  PARTY: preset({ lockJoinAfterStart: false, lockAnswerAfterFirstChoice: true, shuffleQuestions: true, shuffleAnswers: true }),
  // Whoever buzzes in first answers; a wrong answer shuts them out of that question and costs half of the points (the default on the buzzer).
  MELODY: preset({ turn: 'buzzer', lockJoinAfterStart: false }),
  // Inspired by "1 z 10": one Player at a time, lives, the last few fight it out on the buzzer.
  ELIMINATION: preset({ turn: 'single', lives: 3, nominate: true, buzzerFrom: 3, shuffleAnswers: true }),
  DUEL: preset({ turn: 'buzzer', lives: 1 }),
  SPRINT: preset({ turn: 'all', timeLimitOverride: 10, shuffleQuestions: true, shuffleAnswers: true, showRoundRanking: false }),
};
function sameRoomOptions(left: RoomOptions, right: RoomOptions): boolean {
  return (Object.keys(DEFAULT_ROOM_OPTIONS) as (keyof RoomOptions)[]).every((key) => left[key] === right[key]);
}

/**
 * The rules with the Room's own say on who gets in: the Player limit and the Host's approval are not part of a game's rules,
 * so a ready-made set (picked by the Host or suggested by a quiz) leaves them as they are.
 */
export const keepingAccess = (rules: RoomOptions, { maxPlayers, manualApproval }: Pick<RoomOptions, 'maxPlayers' | 'manualApproval'>): RoomOptions =>
  ({ ...rules, maxPlayers, manualApproval });

/** The ready-made set these rules are, whoever may join the Room. */
export function matchingPreset(options: RoomOptions): RoomPresetId | null {
  return ROOM_PRESET_IDS.find((id) => sameRoomOptions(keepingAccess(options, ROOM_PRESETS[id]), ROOM_PRESETS[id])) ?? null;
}
