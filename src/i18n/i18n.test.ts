import { describe, expect, it } from 'vitest';
import { en } from './en';
import { pl } from './pl';
import { peerErrors, protocolErrors } from './errors';

const placeholders = (text: string) => [...text.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();

/**
 * Strings that are legitimately identical in English and Polish (names, units, symbols, loanwords).
 * Everything else identical in both languages is treated as an untranslated string.
 */
const SAME_IN_BOTH_LANGUAGES = new Set<string>(['aiProblemQuiz', 'minutesUnit', 'statsTopWrongCount']);

describe('translation completeness', () => {
  const enKeys = Object.keys(en).sort();
  const plKeys = Object.keys(pl).sort();

  it('has the same keys in English and Polish', () => {
    expect(plKeys.filter((k) => !(k in en))).toEqual([]);
    expect(enKeys.filter((k) => !(k in pl))).toEqual([]);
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
});
