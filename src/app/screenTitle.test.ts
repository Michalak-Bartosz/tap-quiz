import { describe, expect, it } from 'vitest';
import { SCREEN_TITLE_KEY, titleKeyFor } from './screenTitle';

describe('titleKeyFor', () => {
  it('names the round result when the Host screen is in the round summary phase', () => {
    expect(titleKeyFor('question', 'ROUND_SUMMARY')).toBe('pageTitle_summary');
  });
  it('keeps the question title while a question is open', () => {
    expect(titleKeyFor('question', 'QUESTION_ACTIVE')).toBe('pageTitle_question');
  });
  it('falls back to the screen title otherwise', () => {
    expect(titleKeyFor('lobby', 'LOBBY')).toBe(SCREEN_TITLE_KEY.lobby);
    expect(titleKeyFor('library', undefined)).toBe(SCREEN_TITLE_KEY.library);
    expect(titleKeyFor('playerResult', 'ROUND_SUMMARY')).toBe(SCREEN_TITLE_KEY.playerResult);
  });
});
