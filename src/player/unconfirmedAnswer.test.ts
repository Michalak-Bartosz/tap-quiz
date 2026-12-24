import { beforeEach, describe, expect, it } from 'vitest';
import { answerToResend, clearUnconfirmedAnswer, rememberUnconfirmedAnswer } from './unconfirmedAnswer';

const snapshot = (overrides: Record<string, unknown> = {}, self: Record<string, unknown> = {}) =>
  ({ phase: 'QUESTION_ACTIVE', questionIndex: 2, self, ...overrides }) as Parameters<typeof answerToResend>[0];

describe('unconfirmed answer', () => {
  beforeEach(() => clearUnconfirmedAnswer());

  it('has nothing to resend without a remembered answer', () => {
    expect(answerToResend(snapshot())).toBeNull();
  });

  it('resends an answer the Host does not have', () => {
    rememberUnconfirmedAnswer({ questionIndex: 2, option: 1 });
    expect(answerToResend(snapshot())).toEqual({ questionIndex: 2, option: 1 });
  });

  it('resends when the Host holds an older, different answer', () => {
    rememberUnconfirmedAnswer({ questionIndex: 2, option: 1 });
    expect(answerToResend(snapshot({}, { lastAnswer: 0 }))).toEqual({ questionIndex: 2, option: 1 });
  });

  it('does not resend once the Host confirms it', () => {
    rememberUnconfirmedAnswer({ questionIndex: 2, option: 1 });
    expect(answerToResend(snapshot({}, { lastAnswer: 1 }))).toBeNull();
    expect(answerToResend(snapshot())).toBeNull();
  });

  it('compares a text answer too', () => {
    rememberUnconfirmedAnswer({ questionIndex: 2, option: 0, text: 'Paris' });
    expect(answerToResend(snapshot({}, { lastAnswer: 0, lastAnswerText: 'Pari' }))).not.toBeNull();
    expect(answerToResend(snapshot({}, { lastAnswer: 0, lastAnswerText: 'Paris' }))).toBeNull();
  });

  it('drops it when the question moved on', () => {
    rememberUnconfirmedAnswer({ questionIndex: 2, option: 1 });
    expect(answerToResend(snapshot({ questionIndex: 3 }))).toBeNull();
    expect(answerToResend(snapshot())).toBeNull();
  });

  it('drops it when another game reached the same question number', () => {
    rememberUnconfirmedAnswer({ questionIndex: 2, option: 1 });
    expect(answerToResend(snapshot({ game: 1 }))).toBeNull();
    rememberUnconfirmedAnswer({ game: 1, questionIndex: 2, option: 1 });
    expect(answerToResend(snapshot({ game: 1 }))).not.toBeNull();
  });

  it('does not overwrite a locked first answer', () => {
    rememberUnconfirmedAnswer({ questionIndex: 2, option: 1 });
    expect(answerToResend(snapshot({ answerLocked: true }, { lastAnswer: 0 }))).toBeNull();
  });
});
