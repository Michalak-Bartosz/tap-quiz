import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_DEMO_QUIZ } from '../domain';
import { clearPlayerSession, persistHostSession, readSavedHostSession, persistPlayerSnapshot, readLastNickname, readSavedPlayer, rememberNickname, writePlayerSession } from './storage';

afterEach(() => vi.unstubAllGlobals());

const session = {
  roomId: '123e4567-e89b-42d3-a456-426614174000',
  roomKey: 'k',
  lastActiveTimestamp: Date.now(),
  snapshot: {
    phase: 'LOBBY' as const, quiz: DEFAULT_DEMO_QUIZ, questionIndex: 0, players: [], teams: [], teamMode: false,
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
  it('keeps the judge link token across a saved Host session', () => {
    const store = new Map<string, string>();
    vi.stubGlobal('localStorage', { setItem: (k: string, v: string) => store.set(k, v), getItem: (k: string) => store.get(k) ?? null, removeItem: (k: string) => store.delete(k) });
    expect(persistHostSession({ ...session, judgeToken: 'judge-1' })).toBe(true);
    expect(readSavedHostSession()?.judgeToken).toBe('judge-1');
  });
  it('swallows a refused Player snapshot write', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const saved = JSON.stringify({ roomId: 'r', token: 't' });
    vi.stubGlobal('sessionStorage', { getItem: () => saved, setItem: () => { throw new Error('full'); } });
    expect(() => persistPlayerSnapshot({} as never)).not.toThrow();
    warn.mockRestore();
  });
});

describe('Player session survives a closed tab', () => {
  const makeStore = () => {
    const map = new Map<string, string>();
    return {
      getItem: (k: string) => map.get(k) ?? null,
      setItem: (k: string, v: string) => void map.set(k, v),
      removeItem: (k: string) => void map.delete(k),
      key: (i: number) => [...map.keys()][i] ?? null,
      get length() { return map.size; },
    };
  };
  beforeEach(() => {
    vi.stubGlobal('localStorage', makeStore());
    vi.stubGlobal('sessionStorage', makeStore());
    vi.stubGlobal('window', { location: { search: '' }, setInterval: () => 1, addEventListener: () => undefined });
  });
  afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });
  const playerSession = { roomId: '123e4567-e89b-42d3-a456-426614174000', token: 'tok', sessionKey: 'k', nickname: 'Ala' };

  it('restores the session in a fresh tab without keeping snapshots', () => {
    writePlayerSession({ ...playerSession, playerSnapshot: { big: true } as never });
    sessionStorage.removeItem('tapquiz_player_session_v1');
    const restored = readSavedPlayer();
    expect(restored).toMatchObject(playerSession);
    expect(restored?.playerSnapshot).toBeUndefined();
  });
  it('expires after the TTL and prunes the entry', () => {
    vi.useFakeTimers();
    writePlayerSession(playerSession);
    sessionStorage.removeItem('tapquiz_player_session_v1');
    vi.setSystemTime(Date.now() + 13 * 60 * 60 * 1000);
    expect(readSavedPlayer()).toBeNull();
    expect(localStorage.length).toBe(0);
  });
  it('keeps rooms apart and forgets only the room that ended', () => {
    writePlayerSession(playerSession);
    writePlayerSession({ ...playerSession, roomId: '223e4567-e89b-42d3-a456-426614174001', token: 'tok2' });
    clearPlayerSession('223e4567-e89b-42d3-a456-426614174001');
    sessionStorage.removeItem('tapquiz_player_session_v1');
    expect(readSavedPlayer()?.roomId).toBe('123e4567-e89b-42d3-a456-426614174000');
  });
  it('picks the room from the link', () => {
    writePlayerSession(playerSession);
    writePlayerSession({ ...playerSession, roomId: '223e4567-e89b-42d3-a456-426614174001', token: 'tok2' });
    sessionStorage.removeItem('tapquiz_player_session_v1');
    vi.stubGlobal('window', { location: { search: '?join=123E4567-E89B-42D3-A456-426614174000' } });
    expect(readSavedPlayer()?.token).toBe('tok');
  });
  it('drops the copy when the game ends', () => {
    writePlayerSession(playerSession);
    persistPlayerSnapshot({} as never, true);
    expect(localStorage.length).toBe(0);
  });
  it('does not take over a Player another open tab still holds', () => {
    const put = (beat: number) => localStorage.setItem('tapquiz_player_session_v2:123e4567-e89b-42d3-a456-426614174000',
      JSON.stringify({ expiresAt: Date.now() + 1000, owner: 'other-tab', beat, session: playerSession }));
    put(Date.now());
    expect(readSavedPlayer()).toBeNull();
    put(0);
    expect(readSavedPlayer()?.token).toBe('tok');
  });
  it('does not count taking over a closed tab as playing, so an old game is only offered', () => {
    const key = 'tapquiz_player_session_v2:123e4567-e89b-42d3-a456-426614174000';
    const seenAt = Date.now() - 600_000;
    localStorage.setItem(key, JSON.stringify({ expiresAt: Date.now() + 1000, owner: 'closed-tab', beat: 0, seenAt, session: playerSession }));
    expect(readSavedPlayer()?.token).toBe('tok');
    expect(JSON.parse(localStorage.getItem(key)!).seenAt).toBe(seenAt);
    // Going back into the game counts again.
    writePlayerSession(playerSession);
    expect(JSON.parse(localStorage.getItem(key)!).seenAt).toBeGreaterThan(seenAt);
  });
  it('remembers the last nickname', () => {
    rememberNickname('  Ola ');
    expect(readLastNickname()).toBe('Ola');
  });
});
