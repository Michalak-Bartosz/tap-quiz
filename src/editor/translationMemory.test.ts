import { describe, expect, it } from 'vitest';
import { translationsAfterKindChange, withoutRemovedParts, type OptionTranslationMemory } from './translationMemory';

describe('translationsAfterKindChange', () => {
  it('keeps translated answers through a change of type and brings them back with their list', () => {
    const memory: OptionTranslationMemory = new Map();
    const translated = { pl: { title: '', description: '', questions: { q: { text: 'P', options: ['jeden', 'dwa', 'trzy'] } } } };
    const options = (translations: ReturnType<typeof translationsAfterKindChange>) => translations.pl?.questions.q.options;
    const list = ['one', 'two', 'three'];
    expect(options(translationsAfterKindChange(translated, 'q', list, list, memory))).toEqual(['jeden', 'dwa', 'trzy']);
    expect(options(translationsAfterKindChange(translated, 'q', list, ['one', 'two'], memory))).toEqual(['jeden', 'dwa']);
    const tiles = translationsAfterKindChange(translated, 'q', list, ['True', 'False'], memory);
    expect(options(tiles)).toEqual(['', '']);
    const slider = translationsAfterKindChange(tiles, 'q', ['True', 'False'], [], memory);
    expect(options(slider)).toEqual([]);
    expect(options(translationsAfterKindChange(slider, 'q', [], list, memory))).toEqual(['jeden', 'dwa', 'trzy']);
  });
});

describe('withoutRemovedParts', () => {
  const part = (id: string) => ({ id, label: id, value: id });
  const translated = { pl: { title: '', description: '', questions: { q: { text: 'P', options: [], parts: { artist: { label: 'Wykonawca', value: 'Królowa' }, title: { label: 'Tytuł', value: '' } } } } } };

  it('forgets the translation of a removed part, so one added again starts empty', () => {
    const next = withoutRemovedParts(translated, 'q', [part('artist'), part('title')], [part('title')]);
    expect(next.pl?.questions.q.parts).toEqual({ title: { label: 'Tytuł', value: '' } });
  });
  it('leaves the translations alone when no part was removed', () => {
    expect(withoutRemovedParts(translated, 'q', [part('artist')], [part('artist'), part('title')])).toBe(translated);
  });
});
