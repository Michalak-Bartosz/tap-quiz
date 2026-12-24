import { describe, expect, it } from 'vitest';
import { copyModules, en, pl } from './dictionaries';
import { editorDictionaries } from '../editor/editorText';
import { translationDictionaries } from '../editor/translationText';
import { peerErrors, protocolErrors } from './copy/errors';

const placeholders = (text: string) => [...text.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();

/**
 * Strings that are legitimately identical in English and Polish (names, units, symbols, loanwords).
 * Everything else identical in both languages is treated as an untranslated string.
 */
const SAME_IN_BOTH_LANGUAGES = new Set<string>(['aiProblemQuiz', 'minutesUnit', 'statsTopWrongCount', 'sliderCorrectRange']);

describe('translation completeness', () => {
  const enKeys = Object.keys(en).sort();
  const plKeys = Object.keys(pl).sort();

  it('has the same keys in English and Polish', () => {
    expect(plKeys.filter((k) => !(k in en))).toEqual([]);
    expect(enKeys.filter((k) => !(k in pl))).toEqual([]);
  });

  it('keeps a number range on one line: a word joiner after its dash', () => {
    const tables: object[] = [en, pl, editorDictionaries, translationDictionaries, peerErrors, protocolErrors];
    expect(tables.flatMap((table) => JSON.stringify(table).match(/.{0,20}\d–\d.{0,20}/g) ?? [])).toEqual([]);
  });

  it('has no empty strings', () => {
    for (const [name, table] of Object.entries({ en, pl }) as Array<[string, Record<string, string>]>) {
      expect(Object.entries(table).filter(([, v]) => !v.trim()).map(([k]) => `${name}.${k}`)).toEqual([]);
    }
  });

  it('uses the same {placeholders} in both languages', () => {
    const mismatched = enKeys.filter((k) => JSON.stringify(placeholders((en as Record<string, string>)[k])) !== JSON.stringify(placeholders((pl as Record<string, string>)[k] ?? '')));
    expect(mismatched).toEqual([]);
  });

  it('does not leave English copy in the Polish table', () => {
    const e = en as Record<string, string>;
    const p = pl as Record<string, string>;
    const identical = enKeys.filter((k) => e[k] === p[k] && /[a-z]{3}/i.test(e[k]) && !SAME_IN_BOTH_LANGUAGES.has(k));
    expect(identical, 'Polish strings identical to English: translate them or add to SAME_IN_BOTH_LANGUAGES').toEqual([]);
  });

  it('has the same error codes in both languages', () => {
    expect(Object.keys(protocolErrors.pl).sort()).toEqual(Object.keys(protocolErrors.en).sort());
    expect(Object.keys(peerErrors.pl).sort()).toEqual(Object.keys(peerErrors.en).sort());
  });

  it('defines every key in exactly one copy module', () => {
    const seen = new Map<string, string>();
    const duplicates: string[] = [];
    for (const [name, module] of Object.entries(copyModules)) {
      for (const key of Object.keys(module.en)) {
        if (seen.has(key)) duplicates.push(`${key} (${seen.get(key)} and ${name})`);
        seen.set(key, name);
      }
    }
    expect(duplicates).toEqual([]);
  });

  it('keeps the editor and translation panels complete in both languages', () => {
    for (const [name, dictionaries] of Object.entries({ editor: editorDictionaries, translation: translationDictionaries })) {
      const e = dictionaries.en as Record<string, string>;
      const p = dictionaries.pl as Record<string, string>;
      expect(Object.keys(p).sort(), name).toEqual(Object.keys(e).sort());
      expect(Object.keys(e).filter((k) => !e[k].trim() || !p[k].trim()), name).toEqual([]);
      expect(Object.keys(e).filter((k) => JSON.stringify(placeholders(e[k])) !== JSON.stringify(placeholders(p[k]))), name).toEqual([]);
    }
  });

  it('uses the agreed Polish terminology', () => {
    const forbidden = /\b(lobby|nick(name)?s?|treningow\w*|sędzi\w*)\b/i;
    const all = { ...pl, ...editorDictionaries.pl, ...translationDictionaries.pl } as Record<string, string>;
    expect(Object.entries(all).filter(([, text]) => forbidden.test(text)).map(([key]) => key)).toEqual([]);
  });
});

/** Keys read by building the name at run time (`issue_${code}`), so a plain text search cannot see them. */
const DYNAMIC_PREFIXES = ['issue_', 'mediaErr_'];

const sources = import.meta.glob(['../**/*.{ts,tsx}', '!../**/*.test.{ts,tsx}', '!../i18n/copy/**', '!../i18n/dictionaries*.ts'], { query: '?raw', import: 'default', eager: true }) as Record<string, string>;

describe('translation usage', () => {
  const source = Object.values(sources).join('\n');
  const isUsed = (key: string) => DYNAMIC_PREFIXES.some((prefix) => key.startsWith(prefix)) || new RegExp(`['"\`]${key}['"\`]`).test(source);

  it('has no key that nothing in the app reads', () => {
    const unused = Object.keys({ ...en, ...editorDictionaries.en, ...translationDictionaries.en }).filter((key) => !isUsed(key));
    expect(unused, 'Delete these keys or use them').toEqual([]);
  });
});
