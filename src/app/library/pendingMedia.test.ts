import { describe, expect, it } from 'vitest';
import { matchPendingFiles } from './pendingMedia';

const pending = [
  { questionId: 'a', questionIndex: 0, expectedName: 'intro.mp3' },
  { questionId: 'b', questionIndex: 1, expectedName: 'bell.mp3' },
  { questionId: 'c', questionIndex: 2, expectedName: 'intro.mp3' },
];
const match = (...names: string[]) => {
  const { matches, unused } = matchPendingFiles(names.map((name) => ({ name })), pending);
  return { filled: Object.fromEntries([...matches].map(([file, ids]) => [file.name, ids])), unused };
};

describe('files picked for the clips a quiz still misses', () => {
  it('takes the expected name in any letter case, for every question that expects it', () => {
    expect(match('Bell.MP3', 'intro.mp3')).toEqual({ filled: { 'Bell.MP3': ['b'], 'intro.mp3': ['a', 'c'] }, unused: [] });
  });
  it('falls back to a question number in the name', () => {
    expect(match('q2-new.mp3', 'question 3.ogg', 'faq1.mp3', 'q9.mp3')).toEqual({ filled: { 'q2-new.mp3': ['b'], 'question 3.ogg': ['c'] }, unused: ['faq1.mp3', 'q9.mp3'] });
  });
  it('lets the expected name win over a number, and fills each question once', () => {
    expect(match('q1-other.mp3', 'intro.mp3')).toEqual({ filled: { 'intro.mp3': ['a', 'c'] }, unused: ['q1-other.mp3'] });
  });
  it('gives a lone file to a lone gap whatever its name', () => {
    expect(matchPendingFiles([{ name: 'x.mp3' }], pending.slice(1, 2)).unused).toEqual([]);
    expect(match('x.mp3').unused).toEqual(['x.mp3']);
  });
});
