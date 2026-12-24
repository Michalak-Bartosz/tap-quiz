import { describe, expect, it } from 'vitest';
import { DEFAULT_DEMO_QUIZ, type Player, type Question, type RoomSnapshot } from '../domain';
import { canRetarget, pickTarget } from './singleRound';
import { openQuestion } from './roundTransitions';
import { everyActivePlayerAnswered } from '../game/roomSnapshots';
import { scoreRound } from './scoreRound';

const person = (id: string, connected = true): Player => ({ id, token: `t-${id}`, nickname: id, score: 100, connected, correctAnswers: 0, reactionMs: 0 });
const single = (id: string, pick?: 'host' | 'rotate' | 'random'): Question =>
  ({ ...DEFAULT_DEMO_QUIZ.questions[0], id, delivery: 'single', ...(pick ? { single: { pick } } : {}) }) as Question;
const asked = (...targets: string[]): Partial<RoomSnapshot> => ({ history: targets.map((target, questionIndex) => ({ questionIndex, target, results: [] })) });
const room = (questionIndex = 0, players = [person('ann'), person('bob'), person('cy')]): RoomSnapshot => ({
  phase: 'LOBBY', quiz: { ...DEFAULT_DEMO_QUIZ, questions: [single('a'), single('b'), single('c'), single('d')] }, questionIndex, players, teams: [], teamMode: false, roundAnswers: 0,
} as unknown as RoomSnapshot);

describe('single delivery', () => {
  it('rotates through the connected Players question by question', () => {
    const order = ['ann', 'bob', 'cy', 'ann'];
    expect(order.map((_, index) => pickTarget({ ...room(index), ...asked(...order.slice(0, index)) }))).toEqual(order);
  });
  it('continues after the previous target when someone left in between', () => {
    const afterBob = { ...room(2, [person('ann'), person('bob', false), person('cy')]), ...asked('ann', 'bob') };
    expect(pickTarget(afterBob)).toBe('cy');
    const afterCy = { ...room(3, [person('ann'), person('bob', false), person('cy')]), ...asked('ann', 'bob', 'cy') };
    expect(pickTarget(afterCy)).toBe('ann');
  });
  it('skips Players who are away and can pick at random', () => {
    expect(pickTarget(room(0, [person('ann', false), person('bob')]))).toBe('bob');
    const withRandom = { ...room(), quiz: { ...DEFAULT_DEMO_QUIZ, questions: [single('a', 'random')] } };
    expect(pickTarget(withRandom, () => 0.99)).toBe('cy');
  });
  it('opens the question with a target and ends it when only the target has answered', () => {
    const opened = openQuestion({ ...room(1), ...asked('ann') }, 1000, false);
    expect(opened.target).toBe('bob');
    const answered = { ...opened, answers: { 't-bob': { selectedOption: 0, timestamp: 1500, answeredDuringAudioClip: false } } };
    expect(everyActivePlayerAnswered(answered)).toBe(true);
    expect(everyActivePlayerAnswered({ ...opened, answers: { 't-ann': { selectedOption: 0, timestamp: 1500, answeredDuringAudioClip: false } } })).toBe(false);
  });
  it('lets the Host hand the question over only before anyone answered', () => {
    const opened = openQuestion(room(0), 1000, false);
    expect(canRetarget(opened, 'bob')).toBe(true);
    expect(canRetarget(opened, 'ann')).toBe(false);
    expect(canRetarget({ ...opened, answers: { 't-ann': { selectedOption: 0, timestamp: 1, answeredDuringAudioClip: false } } }, 'bob')).toBe(false);
  });
  it('does not offer a Player who has run out of lives', () => {
    const opened = openQuestion(room(0), 1000, false);
    const out = { ...opened, players: opened.players.map((entry) => entry.id === 'bob' ? { ...entry, lives: 0 } : entry) };
    expect(canRetarget(out, 'bob')).toBe(false);
  });
  it('scores only the target and leaves the others untouched', () => {
    const opened = openQuestion(room(0), 1000, false);
    const answers = { 't-ann': { selectedOption: opened.quiz.questions[0].correctOptionIndex, timestamp: 2000, answeredDuringAudioClip: false } };
    const { next } = scoreRound({ ...opened, answers, endsAt: 21_000 }, 21_000);
    const byId = Object.fromEntries(next.players.map((entry) => [entry.id, entry]));
    expect(byId.ann.score).toBeGreaterThan(100);
    expect(byId.bob.score).toBe(100);
    expect(byId.bob.lastCorrect).toBeUndefined();
    expect(next.history?.[0].results.map((result) => result.playerId)).toEqual(['ann']);
  });
});
