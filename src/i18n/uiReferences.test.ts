/**
 * Copy that names a button, a screen or a setting must name one that exists. These checks read every “quoted” label in
 * the interface copy and every **bold** label in the user guides and compare them with the real label tables, so a
 * renamed button cannot leave a stale instruction behind ("use “Leave Room”" on a screen that says "Close Room").
 */
import { describe, expect, it } from 'vitest';
import { BACK_EXIT_BUTTON, GUARDED } from '../app/useBackButton';
import { editorDictionaries } from '../editor/editorText';
import { translationDictionaries } from '../editor/translationText';
import { en } from './en';
import { pl } from './pl';
import type { Locale } from './index';

const LOCALES: Locale[] = ['en', 'pl'];

const dictionaries: Record<Locale, Record<string, string>> = {
  en: { ...en, ...editorDictionaries.en, ...translationDictionaries.en },
  pl: { ...pl, ...editorDictionaries.pl, ...translationDictionaries.pl }
};

/** Lower case, without list numbers, plus signs or trailing punctuation: "＋ Add question" and "add question." compare equal. */
const normalise = (text: string) => text.toLowerCase().replace(/[＋+]/g, ' ').replace(/^\d+\.\s*/, '').replace(/[\s:.…!?,;]+$/g, '').replace(/\s+/g, ' ').trim();

/** A label with {placeholders} matches any text in their place ("Retry {count} missed" matches "Retry 3 missed" and "Retry N missed"). */
function labelMatcher(locale: Locale) {
  const exact = new Set<string>();
  const patterns: RegExp[] = [];
  for (const value of Object.values(dictionaries[locale])) {
    // "Fixed — 1,000 points per correct answer": the part before the dash is the name the guides use.
    if (value.includes(' — ')) exact.add(normalise(value.split(' — ')[0]));
    const label = normalise(value);
    if (!label.includes('{')) { exact.add(label); continue; }
    const escaped = label.replace(/[.*+?^$()|[\]\\]/g, '\\$&').replace(/\{\w+\}/g, '\\S+');
    patterns.push(new RegExp(`^${escaped}$`));
  }
  return (text: string) => exact.has(normalise(text)) || patterns.some((pattern) => pattern.test(normalise(text)));
}

/** Quoted or bold words that are not button labels: keys, words of the browser or the phone, and plain emphasis. */
const NOT_LABELS: Record<Locale, string[]> = {
  en: ['−', '?', '+', '-', '0', 'f', 'r', 'm', 'esc', 'space', '←/→', 'ctrl/⌘ + wheel',
    'host', 'player', 'players', 'library', 'qr code', 'podium', 'team game',
    'more actions', // the accessible name of the three-dots menu on a quiz card ("More actions for {name}")
    'add to home screen', 'share'], // the browser's own install menu
  pl: ['−', '?', '+', '-', '0', 'f', 'r', 'm', 'esc', 'spacja', '←/→', 'ctrl/⌘ + kółkiem',
    'host', 'gracz', 'gracze', 'biblioteka', 'kod qr', 'podium', 'grze drużynowej',
    'więcej akcji',
    'dodaj do ekranu głównego', 'dodaj do ekranu początkowego', 'udostępnij']
};

const guides = import.meta.glob('../../docs/{en,pl}/**/*.md', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;

/** Guides that describe the app screen by screen. Architecture, deployment and marketing pages use bold for emphasis. */
const SKIPPED_GUIDES = /^(concepts\/|assets\/|deployment\.md|features\.md|index\.md|ai\/format\.md)/;

const guidesFor = (locale: Locale) => Object.entries(guides)
  .map(([path, text]) => [path.split(`/docs/${locale}/`)[1], text] as const)
  .filter(([relative]) => relative !== undefined && !SKIPPED_GUIDES.test(relative));

describe('copy that names a control', () => {
  for (const locale of LOCALES) {
    const isLabel = labelMatcher(locale);
    const ignored = new Set(NOT_LABELS[locale].map(normalise));

    it(`quotes only existing labels in the ${locale} interface text`, () => {
      const unknown: string[] = [];
      for (const [key, value] of Object.entries(dictionaries[locale])) {
        for (const match of value.matchAll(/[“„]([^”“]+)”/g)) {
          const quoted = match[1];
          if (quoted.includes('{') || ignored.has(normalise(quoted)) || isLabel(quoted)) continue;
          unknown.push(`${locale}.${key} quotes “${quoted}”, which is not a label anywhere in the app`);
        }
      }
      expect(unknown).toEqual([]);
    });

    it(`marks only existing labels (bold or italic) in the ${locale} guides`, () => {
      const unknown: string[] = [];
      for (const [file, text] of guidesFor(locale)) {
        for (const match of text.matchAll(/(?<![*\w])\*{1,2}([^*\n`]+)\*{1,2}(?![*\w])/g)) {
          const parts = match[1].split(/\s*(?:>|→|\/)\s*/);
          if (match[1].trim().endsWith(':') || match[1].trim().endsWith('.')) continue; // a run-in heading, not a button
          if (ignored.has(normalise(match[1])) || parts.every((part) => ignored.has(normalise(part)) || isLabel(part))) continue;
          unknown.push(`docs/${locale}/${file}: ${match[0]} is not a label in the app`);
        }
      }
      expect(unknown).toEqual([]);
    });
  }
});

describe('the Back button hint', () => {
  it('names a button for every guarded screen, or says when leaving is possible', () => {
    const editorHandlesItself = 'editor';
    const guarded = [...GUARDED].filter((screen) => screen !== editorHandlesItself);
    expect(Object.keys(BACK_EXIT_BUTTON).sort()).toEqual(guarded.sort());
  });

  it('points at buttons whose labels exist in both languages', () => {
    for (const locale of LOCALES) {
      for (const key of Object.values(BACK_EXIT_BUTTON)) {
        if (key) expect(dictionaries[locale][key], `${locale}.${key}`).toBeTruthy();
      }
    }
  });
});
