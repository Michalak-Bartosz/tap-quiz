import { describe, expect, it } from 'vitest';
import { demoQuiz, rankPlayers, type Player, type RoomSnapshot } from '../domain';
import { inBuzzPhase, isGameOver, mayNominate, nominationChoices, nextAskedPlayer, withStartingLives } from './oneOfTen';
import { openQuestion } from './roundTransitions';
import { scoreRound } from './scoreRound';
import { DEFAULT_ROOM_OPTIONS } from '../roomOptions';

const person = (id: string, extra: Partial<Player> = {}): Player => ({ id, token: `t-${id}`, nickname: id, score: 0, connected: true, correctAnswers: 0, reactionMs: 0, ...extra });
const room = (players: Player[], extra: Partial<RoomSnapshot> = {}): RoomSnapshot => ({
  phase: 'LOBBY', quiz: demoQuiz, questionIndex: 0, players, teams: [], teamMode: false, roundAnswers: 0,
  options: { ...DEFAULT_ROOM_OPTIONS, format: 'oneOfTen', lives: 2, buzzerFrom: 0 }, ...extra,
}) as unknown as RoomSnapshot;

describe('1 z 10 rules', () => {
  it('gives everybody the starting lives once and asks Players in turn, skipping the out ones', () => {
    const players = withStartingLives([person('a'), person('b', { lives: 0 }), person('c')], 3);
    expect(players.map((entry) => entry.lives)).toEqual([3, 0, 3]);
    expect(nextAskedPlayer({ players })).toBe('a');
    expect(nextAskedPlayer({ players, target: 'a' })).toBe('c');
    expect(nextAskedPlayer({ players, target: 'c' })).toBe('a');
  });
  it('is over when one of two or more Players is left', () => {
    expect(isGameOver([{ lives: 1 }, { lives: 0 }])).toBe(true);
    expect(isGameOver([{ lives: 1 }, { lives: 2 }])).toBe(false);
    expect(isGameOver([{ lives: 1 }])).toBe(false);
  });
  it('ranks by lives first, then points', () => {
    const ranked = rankPlayers([person('a', { lives: 1, score: 900 }), person('b', { lives: 3, score: 100 }), person('c', { lives: 3, score: 100 })]);
    expect(ranked.map((entry) => [entry.id, entry.rank])).toEqual([['b', 1], ['c', 1], ['a', 3]]);
  });
  it('opens a question for one Player, and a wrong answer costs them a life', () => {
    const opened = openQuestion(room([person('a'), person('b')]), 1000, false);
    expect(opened.target).toBe('a');
    expect(opened.players.map((entry) => entry.lives)).toEqual([2, 2]);
    const { next } = scoreRound({ ...opened, endsAt: 21_000 }, 21_000);
    expect(next.players.find((entry) => entry.id === 'a')?.lives).toBe(1);
    expect(next.players.find((entry) => entry.id === 'b')?.lives).toBe(2);
    expect(next.finalPodium).toBeUndefined();
  });
  it('ends the game early when the asked Player loses their last life', () => {
    const opened = openQuestion(room([person('a', { lives: 1 }), person('b', { lives: 2 })]), 1000, false);
    const { next, finalPodium } = scoreRound({ ...opened, endsAt: 21_000 }, 21_000);
    expect(next.players.find((entry) => entry.id === 'a')?.lives).toBe(0);
    expect(finalPodium?.finalStandings[0].playerId).toBe('b');
  });
});

describe('1 z 10 nominating', () => {
  const players = [person('a', { lives: 2, lastCorrect: true }), person('b', { lives: 2 }), person('c', { lives: 0 }), person('d', { lives: 2, connected: false })];
  const summary = room(players, { phase: 'ROUND_SUMMARY', target: 'a' });
  it('lets only a correct answerer of the finished question pick, among others still in the game and here', () => {
    expect(mayNominate(summary, 'a')).toBe(true);
    expect(mayNominate(summary, 'b')).toBe(false);
    expect(mayNominate({ ...summary, options: { ...summary.options!, nominate: false } }, 'a')).toBe(false);
    expect(mayNominate({ ...summary, phase: 'QUESTION_ACTIVE' }, 'a')).toBe(false);
    expect(nominationChoices(players, 'a').map((entry) => entry.id)).toEqual(['b']);
  });
  it('asks the picked Player next, and the rotation when the pick is out or gone', () => {
    const open = (nextTarget: string) => openQuestion({ ...summary, nextTarget }, 1000, false);
    expect(open('b').target).toBe('b');
    expect(open('b').nextTarget).toBeUndefined();
    expect(open('c').target).toBe('b');
  });
});

describe('1 z 10 buzzer phase', () => {
  const alive = (count: number, lives = 2) => Array.from({ length: count }, (_, index) => person(`p${index}`, { lives }));
  it('starts when few enough Players are left and not before', () => {
    const on = { options: { ...DEFAULT_ROOM_OPTIONS, format: 'oneOfTen' as const, buzzerFrom: 3 } };
    expect(inBuzzPhase(room(alive(5), on))).toBe(false);
    expect(inBuzzPhase(room(alive(3), on))).toBe(true);
    expect(inBuzzPhase(room([...alive(3), person('out', { lives: 0 })], on))).toBe(true);
    expect(inBuzzPhase(room(alive(1), on))).toBe(false);
    expect(inBuzzPhase(room(alive(3), { options: { ...DEFAULT_ROOM_OPTIONS, format: 'oneOfTen', buzzerFrom: 0 } }))).toBe(false);
  });
  it('opens an armed buzzer without a single target, and a wrong buzz costs a life', () => {
    const open = openQuestion(room(alive(3), { options: { ...DEFAULT_ROOM_OPTIONS, format: 'oneOfTen', lives: 2, buzzerFrom: 3 } }), 1000, false);
    expect(open.target).toBeUndefined();
    expect(open.buzz?.step).toBe('ARMED');
    const held = { ...open, buzz: { ...open.buzz!, attempts: [{ attempt: 0, playerId: 'p0', claimedAt: 1100, verdict: 'wrong' as const }, { attempt: 1, playerId: 'p1', claimedAt: 1300, verdict: 'correct' as const }] } };
    const scored = scoreRound(held, 2000).next.players;
    const by = (id: string) => scored.find((entry) => entry.id === id)!;
    expect([by('p0').lives, by('p1').lives, by('p2').lives]).toEqual([1, 2, 2]);
    expect(by('p1').score).toBeGreaterThan(0);
  });
});
