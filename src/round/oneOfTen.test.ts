import { describe, expect, it } from 'vitest';
import { demoQuiz, rankPlayers, type Player, type RoomSnapshot } from '../domain';
import { isGameOver, nextAskedPlayer, withStartingLives } from './oneOfTen';
import { openQuestion } from './roundTransitions';
import { scoreRound } from './scoreRound';
import { DEFAULT_ROOM_OPTIONS } from '../roomOptions';

const person = (id: string, extra: Partial<Player> = {}): Player => ({ id, token: `t-${id}`, nickname: id, score: 0, connected: true, correctAnswers: 0, reactionMs: 0, ...extra });
const room = (players: Player[], extra: Partial<RoomSnapshot> = {}): RoomSnapshot => ({
  phase: 'LOBBY', quiz: demoQuiz, questionIndex: 0, players, teams: [], teamMode: false, roundAnswers: 0,
  options: { ...DEFAULT_ROOM_OPTIONS, format: 'oneOfTen', lives: 2 }, ...extra,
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
