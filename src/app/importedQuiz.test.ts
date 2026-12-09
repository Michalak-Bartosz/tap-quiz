import { describe, expect, it } from 'vitest';
import { validateQuiz } from '../domain';
import { normalizedMimeType } from '../media';
import { ownEntry, withoutForeignUploads } from './importedQuiz';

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
