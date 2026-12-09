import { afterEach, describe, expect, it, vi } from 'vitest';
import { demoQuiz } from '../domain';
import { persistHostSession, persistPlayerSnapshot } from './storage';

afterEach(() => vi.unstubAllGlobals());

const session = {
  roomId: '123e4567-e89b-42d3-a456-426614174000',
  roomKey: 'k',
  lastActiveTimestamp: Date.now(),
  snapshot: {
    phase: 'LOBBY' as const, quiz: demoQuiz, questionIndex: 0, players: [], teams: [], teamMode: false,
    teamAssignment: 'AUTO' as const, scoringMode: 'DYNAMIC' as const, roundAnswers: 0,
  },
};

describe('persistence never aborts the game', () => {
  it('reports a refused Host session write instead of throwing (quota exceeded)', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const setItem = vi.fn(() => { throw new DOMException('full', 'QuotaExceededError'); });
    vi.stubGlobal('localStorage', { setItem, getItem: () => null, removeItem: () => undefined });
    expect(persistHostSession(session)).toBe(false);
    expect(setItem).toHaveBeenCalled();
    warn.mockRestore();
  });
  it('stores the Host session when storage works', () => {
    const setItem = vi.fn();
    vi.stubGlobal('localStorage', { setItem, getItem: () => null, removeItem: () => undefined });
    expect(persistHostSession(session)).toBe(true);
  });
  it('swallows a refused Player snapshot write', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const saved = JSON.stringify({ roomId: 'r', token: 't' });
    vi.stubGlobal('sessionStorage', { getItem: () => saved, setItem: () => { throw new Error('full'); } });
    expect(() => persistPlayerSnapshot({} as never)).not.toThrow();
    warn.mockRestore();
  });
});
