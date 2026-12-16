import { describe, expect, it } from 'vitest';
import { validateQuiz } from '../domain';
import { normalizedMimeType } from '../media/media';
import { uniqueQuizTitle, findArchiveEntry, findQuizPath, looksLikeZip, ownEntry, parseJsonText, withoutForeignUploads } from './importedQuiz';

describe('imported quiz hygiene', () => {
  it('drops foreign upload references', () => {
    const { quiz } = validateQuiz({
      title: 'T',
      pendingMediaUploads: [{ questionId: 'a', questionIndex: 0, expectedName: 'x.mp3' }],
      questions: [{ id: 'a', text: 'abc', options: ['a', 'b'], correctOptionIndex: 0, audioSourceType: 'url', audioUrl: 'https://e.com/a.mp3', uploadedMediaId: 'foreign' }],
    });
    const cleaned = withoutForeignUploads(quiz!);
    expect(cleaned.questions[0].uploadedMediaId).toBeUndefined();
    expect(cleaned.pendingMediaUploads).toBeUndefined();
  });
  it('only reads own archive entries', () => {
    expect(ownEntry({ a: 1 }, 'constructor')).toBeUndefined();
    expect(ownEntry({ a: 1 }, 'a')).toBe(1);
  });
});

describe('normalizedMimeType', () => {
  it('keeps video/webm and handles names without extension', () => {
    expect(normalizedMimeType({ name: 'clip.webm', type: 'video/webm' })).toBe('video/webm');
    expect(normalizedMimeType({ name: 'mp3', type: '' })).toBe('');
    expect(normalizedMimeType({ name: 'a.WAV', type: 'audio/x-wav' })).toBe('audio/wav');
  });
});

describe('findArchiveEntry', () => {
  const files = { 'pack/quiz.json': 1, 'pack/media/q1.mp3': 2, 'media/q2.mp3': 3 };
  it('finds media next to a nested quiz.json', () => {
    expect(findArchiveEntry(files, 'pack/quiz.json', 'media/q1.mp3')).toBe(2);
  });
  it('prefers the exact path and tolerates ./ and backslashes', () => {
    expect(findArchiveEntry(files, 'pack/quiz.json', 'media/q2.mp3')).toBe(3);
    expect(findArchiveEntry(files, 'pack/quiz.json', '.\\media\\q1.mp3')).toBe(2);
  });
  it('returns nothing for unknown or prototype keys', () => {
    expect(findArchiveEntry(files, 'quiz.json', 'media/q9.mp3')).toBeUndefined();
    expect(findArchiveEntry(files, 'pack/quiz.json', 'constructor')).toBeUndefined();
  });
});

describe('import file sniffing', () => {
  it('recognises ZIP bytes regardless of the file name', () => {
    expect(looksLikeZip(new Uint8Array([0x50, 0x4b, 3, 4, 0]))).toBe(true);
    expect(looksLikeZip(new Uint8Array([0x50, 0x4b, 5, 6]))).toBe(true);
    expect(looksLikeZip(new TextEncoder().encode('{"title":"x"}'))).toBe(false);
    expect(looksLikeZip(new Uint8Array([0x50]))).toBe(false);
  });
  it('parses JSON that starts with a byte-order mark', () => {
    expect(parseJsonText('\uFEFF{"a":1}')).toEqual({ a: 1 });
    expect(() => parseJsonText('nope')).toThrow();
  });
});

describe('findQuizPath', () => {
  it('prefers quiz.json at any depth over manifest.json and other files', () => {
    expect(findQuizPath(['manifest.json', 'quiz.json'])).toBe('quiz.json');
    expect(findQuizPath(['my-quiz/manifest.json', 'my-quiz/media/q1.mp3', 'my-quiz/quiz.json'])).toBe('my-quiz/quiz.json');
  });
  it('ignores macOS resource forks and hidden files', () => {
    expect(findQuizPath(['__MACOSX/my-quiz/._quiz.json', 'my-quiz/quiz.json'])).toBe('my-quiz/quiz.json');
    expect(findQuizPath(['__MACOSX/._other.json', '.hidden.json', 'other.json'])).toBe('other.json');
  });
  it('falls back to another json file and returns undefined when there is none', () => {
    expect(findQuizPath(['manifest.json', 'geography.json'])).toBe('geography.json');
    expect(findQuizPath(['manifest.json', 'media/q1.mp3'])).toBeUndefined();
  });
});

describe('uniqueQuizTitle', () => {
  it('keeps a free title and numbers a taken one', () => {
    expect(uniqueQuizTitle('Space', ['Other'])).toBe('Space');
    expect(uniqueQuizTitle('Space', ['space '])).toBe('Space (2)');
    expect(uniqueQuizTitle('Space', ['Space', 'Space (2)'])).toBe('Space (3)');
  });
  it('stays within the title limit', () => {
    const long = 'x'.repeat(70);
    const result = uniqueQuizTitle(long, [long]);
    expect(result).toBe(`${'x'.repeat(66)} (2)`);
    expect([...result].length).toBeLessThanOrEqual(70);
  });
});
