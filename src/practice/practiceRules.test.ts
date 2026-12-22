import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ROOM_PRESET_IDS } from '../game/rulePresets';
import {
  DEFAULT_PRACTICE_RULES,
  matchingPracticePreset,
  PRACTICE_PRESET_IDS,
  PRACTICE_PRESETS,
  readPracticeRules,
  suggestedPracticeRules,
  writePracticeRules,
} from './practiceRules';

describe('practice rules', () => {
  beforeEach(() => {
    const data = new Map<string, string>();
    vi.stubGlobal('localStorage', { getItem: (key: string) => data.get(key) ?? null, setItem: (key: string, value: string) => void data.set(key, value), removeItem: (key: string) => void data.delete(key) });
  });

  it('only offers presets that also exist for a Room, each one recognised by its own rules', () => {
    for (const id of PRACTICE_PRESET_IDS) {
      expect(ROOM_PRESET_IDS).toContain(id);
      expect(matchingPracticePreset(PRACTICE_PRESETS[id])).toBe(id);
    }
    expect(matchingPracticePreset(DEFAULT_PRACTICE_RULES)).toBeNull();
  });

  it('keeps only what makes sense alone from a Room preset', () => {
    expect(PRACTICE_PRESETS.ELIMINATION).toMatchObject({ lives: 3, shuffleAnswers: true, timed: true });
    expect(PRACTICE_PRESETS.SPRINT).toMatchObject({ timeLimitOverride: 10, shuffleQuestions: true });
    expect(Object.keys(PRACTICE_PRESETS.LESSON).sort()).toEqual(['lives', 'shuffleAnswers', 'shuffleQuestions', 'targetScore', 'timeLimitOverride', 'timed', 'wrongPenalty']);
  });

  it('follows the rules a quiz suggests, also those without a practice preset', () => {
    expect(suggestedPracticeRules({})).toBeNull();
    expect(suggestedPracticeRules({ suggestedRules: 'MELODY' })).toMatchObject({ lives: 0, wrongPenalty: 0 });
    expect(suggestedPracticeRules({ suggestedRules: 'DUEL' })).toMatchObject({ lives: 1 });
  });

  it('remembers the last rules and falls back to the defaults for damaged data', () => {
    expect(readPracticeRules()).toEqual(DEFAULT_PRACTICE_RULES);
    writePracticeRules({ ...DEFAULT_PRACTICE_RULES, lives: 4, timed: false });
    expect(readPracticeRules()).toMatchObject({ lives: 4, timed: false });
    localStorage.setItem('tapquiz_practice_rules_v1', '{"lives":99}');
    expect(readPracticeRules()).toEqual(DEFAULT_PRACTICE_RULES);
    localStorage.setItem('tapquiz_practice_rules_v1', 'nonsense');
    expect(readPracticeRules()).toEqual(DEFAULT_PRACTICE_RULES);
  });
});
