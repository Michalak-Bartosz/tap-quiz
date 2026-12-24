import { describe, expect, it } from 'vitest';
import { validateQuiz } from '../domain';
import { linkFixRequest, mediaLinks } from './mediaLinks';
import { normalizeAiQuiz } from './normalizeAiQuiz';

const question = (id: string, extra: object) => ({ id, text: `Question ${id}?`, options: ['a', 'b'], correctOptionIndex: 0, ...extra });
const quizOf = (...questions: object[]) => {
  const result = validateQuiz(normalizeAiQuiz({ title: 'T', language: 'en', questions }));
  if (!result.quiz) throw new Error(result.error);
  return result.quiz;
};

describe('the links of a pasted quiz', () => {
  it('lists the picture and the clip of each question, also when the chat made Markdown of the address', () => {
    const quiz = quizOf(
      question('q1', { imageUrl: '[Tower](https://pictures.test/a_(1).jpg)' }),
      question('q2', { youtubeVideoId: '<https://youtu.be/dQw4w9WgXcQ>' }),
      question('q3', { audioUrl: 'https://sounds.test/a.mp3', imageUrl: 'https://pictures.test/b.jpg' }),
      question('q4', {}),
    );
    expect(mediaLinks([quiz]).map((link) => [link.question, link.kind, link.target])).toEqual([
      [1, 'image', 'https://pictures.test/a_(1).jpg'],
      [2, 'youtube', 'dQw4w9WgXcQ'],
      [3, 'image', 'https://pictures.test/b.jpg'],
      [3, 'clip', 'https://sounds.test/a.mp3'],
    ]);
  });

  it('asks for new links by question, with the reason', () => {
    const [link] = mediaLinks([quizOf(question('q1', { youtubeVideoId: 'dQw4w9WgXcQ' }))]);
    const request = linkFixRequest([{ ...link, reason: 'blocked' }]);
    expect(request).toContain('- question q1 ("Question q1?"): https://www.youtube.com/watch?v=dQw4w9WgXcQ (its owner does not allow playing it on other sites)');
    expect(request).toContain('single ```json code block');
  });
});
