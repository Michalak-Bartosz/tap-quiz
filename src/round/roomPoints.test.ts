import { describe, expect, it } from 'vitest';
import { DEFAULT_DEMO_QUIZ, type Player, type RoomSnapshot } from '../domain';
import { DEFAULT_ROOM_OPTIONS, type RoomOptions } from '../game/roomOptions';
import { openQuestion } from './roundTransitions';
import { scoreRound } from './scoreRound';

const person = (id: string, score = 0): Player => ({ id, token: `t-${id}`, nickname: id, score, connected: true, correctAnswers: 0, reactionMs: 0 });
const open = (options: Partial<RoomOptions>, players: Player[]) => openQuestion({
  phase: 'LOBBY', quiz: DEFAULT_DEMO_QUIZ, questionIndex: 0, players, teams: [], teamMode: false, roundAnswers: 0, options: { ...DEFAULT_ROOM_OPTIONS, ...options },
} as unknown as RoomSnapshot, 1000, false);
const wrong = (question: number) => (question + 1) % 4;

describe('points rules of a Room', () => {
  it('takes a share of the base points for a wrong answer, never below zero', () => {
    const room = open({ wrongPenalty: 0.25 }, [person('a', 100), person('b', 2000)]);
    const answered = { ...room, answers: { 't-a': { selectedOption: wrong(DEFAULT_DEMO_QUIZ.questions[0].correctOptionIndex), timestamp: 1500 }, 't-b': { selectedOption: wrong(DEFAULT_DEMO_QUIZ.questions[0].correctOptionIndex), timestamp: 1500 } } } as unknown as RoomSnapshot;
    const scored = scoreRound(answered, 2000).next.players;
    const score = (id: string) => scored.find((entry) => entry.id === id)?.score;
    expect([score('a'), score('b')]).toEqual([0, 2000 - Math.round(1000 * DEFAULT_DEMO_QUIZ.questions[0].pointsWeight * 0.25)]);
  });
  it('ends the game as soon as somebody reaches the target score', () => {
    const correct = DEFAULT_DEMO_QUIZ.questions[0].correctOptionIndex;
    const room = open({ targetScore: 500 }, [person('a'), person('b')]);
    const answered = { ...room, answers: { 't-a': { selectedOption: correct, timestamp: 1100 } } } as unknown as RoomSnapshot;
    expect(scoreRound(answered, 2000).next.finalPodium).toBeDefined();
    const none = { ...open({ targetScore: 100000 }, [person('a'), person('b')]), answers: {} } as unknown as RoomSnapshot;
    expect(scoreRound(none, 2000).next.finalPodium).toBeUndefined();
  });
});
