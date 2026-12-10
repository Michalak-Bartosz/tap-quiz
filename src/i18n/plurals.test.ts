import { describe, expect, it } from 'vitest';
import { formatImportedQuizzes, formatMediaFilesAdded, formatPlayerCount, formatTeamCount, localizeError } from './index';

describe('import sentences', () => {
  it('uses the right English plural', () => {
    expect(formatImportedQuizzes(1, 'en')).toBe('1 quiz imported.');
    expect(formatImportedQuizzes(3, 'en')).toBe('3 quizzes imported.');
    expect(formatMediaFilesAdded(1, 'en')).toBe('1 missing media file added.');
  });
  it('uses the three Polish forms', () => {
    expect(formatImportedQuizzes(1, 'pl')).toBe('Zaimportowano 1 quiz.');
    expect(formatImportedQuizzes(3, 'pl')).toBe('Zaimportowano 3 quizy.');
    expect(formatImportedQuizzes(12, 'pl')).toBe('Zaimportowano 12 quizów.');
    expect(formatImportedQuizzes(22, 'pl')).toBe('Zaimportowano 22 quizy.');
    expect(formatMediaFilesAdded(2, 'pl')).toBe('Dodano 2 brakujące pliki.');
    expect(formatMediaFilesAdded(5, 'pl')).toBe('Dodano 5 brakujących plików.');
  });
});

describe('counts and delays', () => {
  it('uses three Polish forms for players and teams', () => {
    expect([1, 2, 5, 22, 25].map((n) => formatPlayerCount(n, 'pl'))).toEqual(['1 gracz', '2 gracze', '5 graczy', '22 gracze', '25 graczy']);
    expect([1, 3, 6].map((n) => formatTeamCount(n, 'pl'))).toEqual(['1 drużyna', '3 drużyny', '6 drużyn']);
  });
  it('declines "seconds" in the reconnect message', () => {
    const retry = (s: number) => localizeError('pl', { kind: 'retry', delayMs: s * 1000 });
    expect(retry(1)).toContain('za 1 sekundę');
    expect(retry(2)).toContain('za 2 sekundy');
    expect(retry(5)).toContain('za 5 sekund…');
    expect(localizeError('en', { kind: 'retry', delayMs: 5000 })).toContain('5 seconds');
  });
});
