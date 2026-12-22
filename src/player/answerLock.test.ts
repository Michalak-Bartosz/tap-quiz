import { describe, expect, it } from 'vitest';
import { answerLockKey } from './answerLock';

describe('answerLockKey', () => {
  it('leaves answers open only while connected', () => {
    expect(answerLockKey('connected')).toBeNull();
    expect(answerLockKey('connecting')).toBe('answersLockedReconnecting');
    expect(answerLockKey('reconnecting')).toBe('answersLockedReconnecting');
    expect(answerLockKey('disconnected')).toBe('answersLockedOffline');
  });
});
