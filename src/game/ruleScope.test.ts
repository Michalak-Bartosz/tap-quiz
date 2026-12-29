import { describe, expect, it } from 'vitest';
import { DEFAULT_ROOM_OPTIONS } from './roomOptions';
import { ROOM_PRESETS } from './rulePresets';
import { applyRulesIn, matchingPresetIn, presetIdsFor, sameRulesIn, SOLO_PRESET_IDS } from './ruleScope';

describe('rule scope', () => {
  it('offers every preset to a Host and only the solo-friendly ones to practice', () => {
    expect(presetIdsFor('host')).toHaveLength(6);
    expect(presetIdsFor('solo')).toEqual(SOLO_PRESET_IDS);
  });

  it('ignores rules a mode does not use when comparing', () => {
    const buzzerLesson = { ...ROOM_PRESETS.LESSON, turn: 'buzzer' as const, maxPlayers: 4 };
    expect(sameRulesIn('host', buzzerLesson, ROOM_PRESETS.LESSON)).toBe(false);
    expect(sameRulesIn('solo', buzzerLesson, ROOM_PRESETS.LESSON)).toBe(true);
    expect(matchingPresetIn('solo', buzzerLesson)).toBe('LESSON');
    expect(matchingPresetIn('host', buzzerLesson)).toBeNull();
  });

  it('keeps a ready-made set its name whoever may join', () => {
    expect(matchingPresetIn('host', { ...ROOM_PRESETS.LESSON, maxPlayers: 20, manualApproval: true })).toBe('LESSON');
  });

  it('does not call a run without the countdown a preset', () => {
    expect(matchingPresetIn('solo', ROOM_PRESETS.SPRINT, true)).toBe('SPRINT');
    expect(matchingPresetIn('solo', ROOM_PRESETS.SPRINT, false)).toBeNull();
  });

  it('gives practice only the solo rules of a chosen set', () => {
    const chosen = { ...ROOM_PRESETS.ELIMINATION, maxPlayers: 4 };
    const next = applyRulesIn('solo', DEFAULT_ROOM_OPTIONS, chosen);
    expect(next).toMatchObject({ lives: 3, shuffleAnswers: true });
    expect(next.turn).toBe(DEFAULT_ROOM_OPTIONS.turn);
    expect(next.maxPlayers).toBe(DEFAULT_ROOM_OPTIONS.maxPlayers);
    expect(applyRulesIn('host', DEFAULT_ROOM_OPTIONS, chosen)).toBe(chosen);
  });
});
