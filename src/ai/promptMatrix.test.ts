/** Every combination of the choices that change what the prompt asks for: none of them may contradict itself. */
import { describe, expect, it } from 'vitest';
import { ROOM_PRESET_IDS } from '../game/rulePresetIds';
import type { Locale } from '../i18n';
import { buildPrompt } from './buildPrompt';
import { PROMPT_KINDS, PROMPT_MEDIA, type PromptKind, type PromptRules } from './promptHints';
import { PROMPT_ANSWERING, allowedKinds, defaultSettings, settingsToOptions, type PromptSettings, type PromptTarget } from './promptSettings';

const RULES: PromptRules[] = ['auto', 'none', ...ROOM_PRESET_IDS];
const KIND_SETS: PromptKind[][] = [...PROMPT_KINDS.map((kind) => [kind]), [...PROMPT_KINDS], ['CHOICE', 'TRUE_FALSE', 'TEXT']];
const TARGET: PromptTarget = { title: 'Mine', language: 'en', translations: [], questions: ['Old?'] };
const LINK = 'https://example.com/song.mp3';
const WORDS = {
  en: { everyone: 'Everybody answers every question at once', search: 'Search the web for the pictures', own: 'Use ONLY links I supplied', none: 'Text questions only', songs: '\nSongs\n', quality: 'Make it a polished quiz', oral: 'make most questions "kind":"ORAL"', kinds: 'Where the question types above allow it' },
  pl: { everyone: 'Wszyscy odpowiadają na każde pytanie jednocześnie', search: 'Wyszukaj w sieci zdjęcia', own: 'Używaj WYŁĄCZNIE linków podanych', none: 'Tylko pytania tekstowe', songs: '\nPiosenki\n', quality: 'Zrób dopracowany quiz', oral: 'większość pytań to "kind":"ORAL"', kinds: 'Jeśli pozwalają na to typy pytań' },
};

function* everyChoice(locale: Locale): Generator<{ settings: PromptSettings; adding: boolean }> {
  for (const rules of RULES) for (const answering of PROMPT_ANSWERING) for (const media of PROMPT_MEDIA)
    for (const musicClips of [false, true]) for (const linked of [false, true]) for (const adding of [false, true])
      for (const set of KIND_SETS) {
        const kinds = set.filter((kind) => allowedKinds(answering).includes(kind));
        if (!kinds.length) continue;
        yield {
          adding,
          settings: { ...defaultSettings(locale), rules, answering, deliveries: answering === 'mix' ? ['buzzer', 'single'] : [], media, musicClips, kinds, links: linked ? [{ url: LINK, note: '' }] : [], includeFormat: false },
        };
      }
}

describe('every combination of prompt choices', () => {
  it.each(['en', 'pl'] as const)('asks for one consistent thing (%s)', (locale) => {
    const words = WORDS[locale];
    const wrong = new Set<string>();
    let count = 0;
    for (const { settings, adding } of everyChoice(locale)) {
      const { rules, answering, media, musicClips, kinds, links } = settings;
      const prompt = buildPrompt(settingsToOptions(settings, locale, { docsUrl: 'https://x/', formatText: '', icons: [], colors: [], ...(adding ? { target: TARGET } : {}) }));
      const has = (text: string) => prompt.includes(text);
      // Song clips turn "no media" back into searching.
      const source = musicClips && media === 'none' ? 'find' : media;
      const check = (holds: boolean, what: string) => { if (!holds) wrong.add(`${what} [${rules}, ${answering}, ${media}, music ${musicClips}, adding ${adding}, ${kinds.join('+')}]`); };
      count += 1;
      check(!has('undefined') && !has('[object'), 'leaks a value');
      check(has(words.quality), 'no quality rules');
      check(has(words.search) === (source === 'find'), 'search block');
      check(has(words.own) === (source === 'mine'), 'own links block');
      check(has(words.none) === (source === 'none'), 'text-only block');
      check(has(words.songs) === (source === 'find' || musicClips), 'song rules');
      check(has(LINK) === (source !== 'none' && links.length > 0), 'the link given');
      const presetAnswers = !adding && ['MELODY', 'DUEL', 'ELIMINATION'].includes(rules);
      check(has(words.everyone) === (answering === 'everyone' && !presetAnswers), '"everybody at once"');
      // A preset never orders a question type that was not chosen.
      check(!has(words.oral) || has(words.kinds), 'orders spoken questions');
      for (const kind of PROMPT_KINDS) check(has(`\n- ${kind}: `) === kinds.includes(kind), `type ${kind}`);
    }
    expect(count).toBeGreaterThan(5000);
    expect([...wrong].slice(0, 10)).toEqual([]);
  });
});
