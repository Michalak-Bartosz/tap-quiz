import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_DEMO_QUIZ } from '../domain';
import { DEFAULT_ROOM_OPTIONS } from '../game/roomOptions';
import {
  getInitialTheme, persistHostSession, playerSessionRecentlyActive, readRoomOptions, readSavedFinalSnapshot, readSavedHostSession, readSelectedQuizId,
  readSettings, rememberSelectedQuizId, writePlayerSession, writeRoomOptions,
} from './storage';
import { PLAYER_SESSION_LOCAL_PREFIX } from './constants';

const makeStore = () => {
  const map = new Map<string, string>();
  return {
    map,
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => void map.set(k, v),
    removeItem: (k: string) => void map.delete(k),
    key: (i: number) => [...map.keys()][i] ?? null,
    get length() { return map.size; },
  };
};

let local: ReturnType<typeof makeStore>;
beforeEach(() => {
  local = makeStore();
  vi.stubGlobal('localStorage', local);
  vi.stubGlobal('sessionStorage', makeStore());
  vi.stubGlobal('window', { location: { search: '' }, setInterval: () => 1, addEventListener: () => undefined });
});
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

describe('readSettings', () => {
  it('keeps only the known, well-typed settings', () => {
    local.setItem('tapquiz_settings_v1', JSON.stringify({ theme: 'dark', locale: 'pl', hapticsEnabled: false, soundEnabled: false, projectorMode: true, extra: 1 }));
    expect(readSettings()).toEqual({ theme: 'dark', locale: 'pl', hapticsEnabled: false, soundEnabled: false, projectorMode: true });
  });
  it('drops values of the wrong type or outside the allowed set', () => {
    local.setItem('tapquiz_settings_v1', JSON.stringify({ theme: 'blue', locale: 'de', hapticsEnabled: 'yes', soundEnabled: 1, projectorMode: null }));
    expect(readSettings()).toEqual({});
  });
  it('survives corrupt JSON and non-object values', () => {
    local.setItem('tapquiz_settings_v1', '{nope');
    expect(readSettings()).toEqual({});
    local.setItem('tapquiz_settings_v1', 'null');
    expect(readSettings()).toEqual({});
  });
});

describe('getInitialTheme', () => {
  it('uses the saved theme first', () => {
    local.setItem('tapquiz_settings_v1', JSON.stringify({ theme: 'light' }));
    vi.stubGlobal('window', { matchMedia: () => ({ matches: true }) });
    expect(getInitialTheme()).toBe('light');
  });
  it('follows the system preference when nothing is saved', () => {
    vi.stubGlobal('window', { matchMedia: (query: string) => ({ matches: query.includes('dark') }) });
    expect(getInitialTheme()).toBe('dark');
    vi.stubGlobal('window', { matchMedia: () => ({ matches: false }) });
    expect(getInitialTheme()).toBe('light');
  });
  it('falls back to light without a window', () => {
    vi.stubGlobal('window', undefined);
    expect(getInitialTheme()).toBe('light');
  });
});

describe('Room options', () => {
  it('round-trips the last used rules', () => {
    writeRoomOptions({ ...DEFAULT_ROOM_OPTIONS, lives: 3, autoEndWhenAllAnswered: false });
    expect(readRoomOptions()).toMatchObject({ lives: 3, autoEndWhenAllAnswered: false });
  });
  it('falls back to the defaults for corrupt data', () => {
    local.setItem('tapquiz_room_options_v1', '{broken');
    expect(readRoomOptions()).toEqual(DEFAULT_ROOM_OPTIONS);
  });
  it('does not throw when the write is refused', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    vi.stubGlobal('localStorage', { setItem: () => { throw new Error('full'); }, getItem: () => null });
    expect(() => writeRoomOptions(DEFAULT_ROOM_OPTIONS)).not.toThrow();
    expect(warn).toHaveBeenCalled();
  });
});

describe('selected quiz', () => {
  it('remembers the selection', () => {
    expect(readSelectedQuizId()).toBeNull();
    rememberSelectedQuizId('quiz-1');
    expect(readSelectedQuizId()).toBe('quiz-1');
  });
});

describe('playerSessionRecentlyActive', () => {
  it('is true for a session seen a moment ago and false for an old, missing or broken one', () => {
    local.setItem(`${PLAYER_SESSION_LOCAL_PREFIX}fresh`, JSON.stringify({ seenAt: Date.now() - 1000 }));
    local.setItem(`${PLAYER_SESSION_LOCAL_PREFIX}stale`, JSON.stringify({ seenAt: Date.now() - 10 * 60_000 }));
    local.setItem(`${PLAYER_SESSION_LOCAL_PREFIX}broken`, '{x');
    expect(playerSessionRecentlyActive('fresh')).toBe(true);
    expect(playerSessionRecentlyActive('stale')).toBe(false);
    expect(playerSessionRecentlyActive('broken')).toBe(false);
    expect(playerSessionRecentlyActive('missing')).toBe(false);
  });
});

describe('saved final podium', () => {
  it('is null without a room or without any saved player', () => {
    expect(readSavedFinalSnapshot(null)).toBeNull();
    expect(readSavedFinalSnapshot('123e4567-e89b-42d3-a456-426614174000')).toBeNull();
  });
  it('ignores a saved session of another room', () => {
    writePlayerSession({ roomId: '123e4567-e89b-42d3-a456-426614174000', token: 't', nickname: 'Ada' } as never);
    expect(readSavedFinalSnapshot('00000000-0000-4000-8000-000000000000')).toBeNull();
  });
});

describe('saved Host session expiry', () => {
  const base = {
    roomId: '123e4567-e89b-42d3-a456-426614174000', roomKey: 'k', lastActiveTimestamp: Date.now(),
    snapshot: {
      phase: 'LOBBY' as const, quiz: DEFAULT_DEMO_QUIZ, questionIndex: 0, players: [], teams: [], teamMode: false,
      teamAssignment: 'AUTO' as const, scoringMode: 'DYNAMIC' as const, roundAnswers: 0,
    },
  };
  it('restores a recent session', () => {
    persistHostSession(base);
    expect(readSavedHostSession()?.roomId).toBe(base.roomId);
  });
  it('forgets a session older than a day', () => {
    persistHostSession({ ...base, lastActiveTimestamp: Date.now() - 25 * 60 * 60 * 1000 });
    expect(readSavedHostSession()).toBeNull();
    expect(local.map.size).toBe(0);
  });
  it('forgets a session stamped in the future', () => {
    persistHostSession({ ...base, lastActiveTimestamp: Date.now() + 60 * 60 * 1000 });
    expect(readSavedHostSession()).toBeNull();
  });
  it('removes an unreadable session and warns', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    local.setItem('tapquiz_host_session_v1', '{"not":"a session"}');
    expect(readSavedHostSession()).toBeNull();
    expect(warn).toHaveBeenCalled();
    expect(local.map.has('tapquiz_host_session_v1')).toBe(false);
  });
});
