import { describe, expect, it } from 'vitest';
import { validateQuiz } from '../../domain';
import { exportFileStem, mediaErrorMessage, portableQuiz } from './quizExport';
import { MediaError } from '../../media/media';

const t = (key: string) => key;

describe('exportFileStem', () => {
  it('transliterates Polish letters instead of dropping them', () => {
    expect(exportFileStem('Łódzki quiz: żółw!')).toBe('lodzki-quiz-zolw');
  });
  it('falls back to a default name when nothing usable is left', () => {
    expect(exportFileStem('???')).toBe('tapquiz');
  });
});

describe('portableQuiz', () => {
  it('references uploaded clips by name only', () => {
    const { quiz } = validateQuiz({
      title: 'T',
      questions: [
        { id: 'a', text: 'Listen', options: ['x', 'y'], correctOptionIndex: 0, audioSourceType: 'upload', uploadedMediaId: 'media-1', uploadedMediaName: 'clip.mp3', uploadedMediaMimeType: 'audio/mpeg' },
        { id: 'b', text: 'Plain', options: ['x', 'y'], correctOptionIndex: 1 },
      ],
    });
    const portable = portableQuiz(quiz!);
    expect(portable.questions[0]).not.toHaveProperty('uploadedMediaId');
    expect(portable.questions[0]).toMatchObject({ uploadedMediaName: 'clip.mp3' });
    expect(portable.questions[1]).toMatchObject({ id: 'b' });
  });
});

describe('mediaErrorMessage', () => {
  it('names the media problem, and falls back for other errors', () => {
    expect(mediaErrorMessage(new MediaError('storage', 'full'), t as never)).toBe('mediaErr_storage');
    expect(mediaErrorMessage(new Error('boom'), t as never)).toBe('cannotSaveMedia');
  });
});
