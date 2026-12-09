import { describe, expect, it } from 'vitest';
import { formatImportedQuizzes, formatMediaFilesAdded } from './index';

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
