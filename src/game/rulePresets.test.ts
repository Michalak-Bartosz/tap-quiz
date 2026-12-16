import { describe, expect, it } from 'vitest';
import { en } from '../i18n/dictionaries';
import { parseRoomOptions } from './roomOptions';
import { matchingPreset, ROOM_PRESET_IDS, ROOM_PRESETS } from './rulePresets';
import { describeRules } from './rulesSummary';

const t = (key: keyof typeof en, values?: Record<string, string | number>) => String(en[key]).replace(/\{(\w+)\}/g, (_, name) => String(values?.[name]));

describe('rule presets', () => {
  it('are valid, distinct and recognised again', () => {
    for (const id of ROOM_PRESET_IDS) {
      expect(parseRoomOptions(ROOM_PRESETS[id])).toEqual(ROOM_PRESETS[id]);
      expect(matchingPreset(ROOM_PRESETS[id])).toBe(id);
    }
  });
  it('describe the elimination rules in one sentence', () => {
    expect(describeRules(ROOM_PRESETS.ELIMINATION, t)).toBe('One Player at a time; 3 lives each, the last Player standing wins; a correct answer picks the next Player; buzzer showdown from 3 Players left.');
    expect(describeRules(ROOM_PRESETS.PARTY, t)).toBe('Each question is answered the way its author set it.');
  });
});
