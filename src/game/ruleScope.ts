/**
 * Where a set of Room rules is used. A Host plays a Room with every rule; a Player practising alone has no rivals, so only the
 * rules that mean something to one Player apply (order, time, lives, the cost of a mistake, a target score).
 */
import { DEFAULT_ROOM_OPTIONS, type RoomOptions } from './roomOptions';
import { keepingAccess, ROOM_PRESET_IDS, ROOM_PRESETS, type RoomPresetId } from './rulePresets';

export type RulesMode = 'host' | 'solo';

export const SOLO_RULE_KEYS = ['shuffleQuestions', 'shuffleAnswers', 'timeLimitOverride', 'wrongPenalty', 'lives', 'targetScore'] as const satisfies readonly (keyof RoomOptions)[];

/** The ready-made sets that make sense alone; the Room's other sets are about rivals. */
export const SOLO_PRESET_IDS = ['LESSON', 'SPRINT', 'ELIMINATION'] as const satisfies readonly RoomPresetId[];

export function presetIdsFor(mode: RulesMode): readonly RoomPresetId[] {
  return mode === 'solo' ? SOLO_PRESET_IDS : ROOM_PRESET_IDS;
}

function ruleKeysFor(mode: RulesMode): readonly (keyof RoomOptions)[] {
  return mode === 'solo' ? SOLO_RULE_KEYS : (Object.keys(DEFAULT_ROOM_OPTIONS) as (keyof RoomOptions)[]);
}

/** Whether two sets of rules play the same way in this mode (rules the mode does not use are ignored). */
export function sameRulesIn(mode: RulesMode, left: RoomOptions, right: RoomOptions): boolean {
  return ruleKeysFor(mode).every((key) => left[key] === right[key]);
}

/**
 * The preset the rules equal, if any. Practice also has a countdown timer that presets leave on, so a run without it is
 * not a preset any more.
 */
export function matchingPresetIn(mode: RulesMode, options: RoomOptions, timed = true): RoomPresetId | null {
  if (!timed) return null;
  return presetIdsFor(mode).find((id) => sameRulesIn(mode, keepingAccess(options, ROOM_PRESETS[id]), ROOM_PRESETS[id])) ?? null;
}

/** The rules after picking a preset or a saved set: a Host takes all of it, practice only the rules it uses. */
export function applyRulesIn(mode: RulesMode, current: RoomOptions, chosen: RoomOptions): RoomOptions {
  if (mode === 'host') return chosen;
  return SOLO_RULE_KEYS.reduce<RoomOptions>((next, key) => ({ ...next, [key]: chosen[key] }), current);
}
