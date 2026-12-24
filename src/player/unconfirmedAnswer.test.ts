import { beforeEach, describe, expect, it } from 'vitest';
import { answerAfterPause, answerToResend, clearUnconfirmedAnswer, rememberUnconfirmedAnswer } from './unconfirmedAnswer';

const snapshot = (overrides: Record<string, unknown> = {}, self: Record<string, unknown> = {}) =>
  ({ phase: 'QUESTION_ACTIVE', questionIndex: 2, self: { id: 'ola', ...self }, ...overrides }) as Parameters<typeof answerToResend>[0];

describe('unconfirmed answer', () => {
  beforeEach(() => clearUnconfirmedAnswer());

  it('holds the answer while the question is paused and hands it out once on resume', () => {
    rememberUnconfirmedAnswer({ playerId: 'ola', questionIndex: 2, option: 1 });
    expect(answerToResend(snapshot({ pausedAt: 5 }))).toBeNull();
    expect(answerAfterPause(snapshot({ pausedAt: 5 }))).toBeNull();
    expect(answerAfterPause(snapshot())).toEqual({ playerId: 'ola', questionIndex: 2, option: 1 });
    expect(answerAfterPause(snapshot())).toBeNull();
  });

  it('holds the answer while the clip waits to play again, as after the Host reloads', () => {
    rememberUnconfirmedAnswer({ playerId: 'ola', questionIndex: 2, option: 1 });
    expect(answerToResend(snapshot({ clipPending: true }))).toBeNull();
    expect(answerAfterPause(snapshot({ clipPending: true }))).toBeNull();
    expect(answerAfterPause(snapshot({ audioClipActive: true }))).toEqual({ playerId: 'ola', questionIndex: 2, option: 1 });
  });

  it('sends nothing on a running question for an answer that was just tapped', () => {
    rememberUnconfirmedAnswer({ playerId: 'ola', questionIndex: 2, option: 1 });
    expect(answerAfterPause(snapshot())).toBeNull();
  });

  it('has nothing to resend without a remembered answer', () => {
    expect(answerToResend(snapshot())).toBeNull();
  });

  it('resends an answer the Host does not have', () => {
    rememberUnconfirmedAnswer({ playerId: 'ola', questionIndex: 2, option: 1 });
    expect(answerToResend(snapshot())).toEqual({ playerId: 'ola', questionIndex: 2, option: 1 });
  });

  it('resends when the Host holds an older, different answer', () => {
    rememberUnconfirmedAnswer({ playerId: 'ola', questionIndex: 2, option: 1 });
    expect(answerToResend(snapshot({}, { lastAnswer: 0 }))).toEqual({ playerId: 'ola', questionIndex: 2, option: 1 });
  });

  it('does not resend once the Host confirms it', () => {
    rememberUnconfirmedAnswer({ playerId: 'ola', questionIndex: 2, option: 1 });
    expect(answerToResend(snapshot({}, { lastAnswer: 1 }))).toBeNull();
    expect(answerToResend(snapshot())).toBeNull();
  });

  it('compares a text answer too', () => {
    rememberUnconfirmedAnswer({ playerId: 'ola', questionIndex: 2, option: 0, text: 'Paris' });
    expect(answerToResend(snapshot({}, { lastAnswer: 0, lastAnswerText: 'Pari' }))).not.toBeNull();
    expect(answerToResend(snapshot({}, { lastAnswer: 0, lastAnswerText: 'Paris' }))).toBeNull();
  });

  it('drops it when the question moved on', () => {
    rememberUnconfirmedAnswer({ playerId: 'ola', questionIndex: 2, option: 1 });
    expect(answerToResend(snapshot({ questionIndex: 3 }))).toBeNull();
    expect(answerToResend(snapshot())).toBeNull();
  });

  it('drops it when another game reached the same question number', () => {
    rememberUnconfirmedAnswer({ playerId: 'ola', questionIndex: 2, option: 1 });
    expect(answerToResend(snapshot({ game: 1 }))).toBeNull();
    rememberUnconfirmedAnswer({ playerId: 'ola', game: 1, questionIndex: 2, option: 1 });
    expect(answerToResend(snapshot({ game: 1 }))).not.toBeNull();
  });

  it('does not overwrite a locked first answer', () => {
    rememberUnconfirmedAnswer({ playerId: 'ola', questionIndex: 2, option: 1 });
    expect(answerToResend(snapshot({ answerLocked: true }, { lastAnswer: 0 }))).toBeNull();
  });

  it('does not answer for whoever joined as somebody new', () => {
    rememberUnconfirmedAnswer({ playerId: 'ola', questionIndex: 2, option: 1 });
    expect(answerToResend(snapshot({}, { id: 'ola-again' }))).toBeNull();
  });
});
