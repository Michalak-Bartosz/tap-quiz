import { beforeEach, describe, expect, it, vi } from 'vitest';
import { validateQuiz } from '../domain';
import { DEFAULT_ROOM_OPTIONS } from '../game/roomOptions';
import { deleteSavedPreset, readSavedPresets, savePreset } from './customPresets';

describe('saved rule sets', () => {
  beforeEach(() => {
    const data = new Map<string, string>();
    vi.stubGlobal('localStorage', { getItem: (key: string) => data.get(key) ?? null, setItem: (key: string, value: string) => void data.set(key, value), removeItem: (key: string) => void data.delete(key) });
  });
  it('are kept under a name, replaced by the same name and deleted', () => {
    savePreset('Friday', { ...DEFAULT_ROOM_OPTIONS, lives: 2 });
    savePreset('friday', { ...DEFAULT_ROOM_OPTIONS, lives: 4 });
    const saved = readSavedPresets();
    expect(saved.map((entry) => [entry.name, entry.options.lives])).toEqual([['friday', 4]]);
    expect(deleteSavedPreset(saved[0].id)).toEqual([]);
    expect(readSavedPresets()).toEqual([]);
  });
  it('saved or deleted here leave what another tab saved meanwhile', () => {
    const [mine] = savePreset('Mine', DEFAULT_ROOM_OPTIONS);
    // Another tab writes its own set; this one still shows only "Mine".
    savePreset('Theirs', DEFAULT_ROOM_OPTIONS);
    expect(savePreset('Also mine', DEFAULT_ROOM_OPTIONS).map((entry) => entry.name)).toEqual(['Mine', 'Theirs', 'Also mine']);
    expect(deleteSavedPreset(mine.id).map((entry) => entry.name)).toEqual(['Theirs', 'Also mine']);
  });
  it('ignore unreadable storage', () => {
    localStorage.setItem('tapquiz_rule_presets_v1', '{not json');
    expect(readSavedPresets()).toEqual([]);
    expect(savePreset('  ', DEFAULT_ROOM_OPTIONS)).toEqual([]);
  });
});

describe('a quiz that suggests rules', () => {
  const quiz = (suggestedRules: unknown) => ({ title: 'Q', language: 'en', suggestedRules, questions: [{ id: 'q1', text: 'What is it?', options: ['a', 'b'], correctOptionIndex: 0, timeLimit: 20, pointsWeight: 1 }] });
  it('is accepted with a known set and refused with an unknown one', () => {
    expect(validateQuiz(quiz('MELODY')).quiz?.suggestedRules).toBe('MELODY');
    expect(validateQuiz(quiz('NOPE')).quiz).toBeUndefined();
  });
});
