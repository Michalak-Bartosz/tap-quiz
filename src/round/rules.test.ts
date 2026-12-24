import { describe, expect, it } from 'vitest';
import { DEFAULT_DEMO_QUIZ, type RoomSnapshot } from '../domain';
import { DEFAULT_ROOM_OPTIONS, TURNS, type RoomOptions } from '../game/roomOptions';
import { armedBuzz } from './buzzRound';
import { currentDelivery, deliveryAt } from './rules';

const question = (kind: string, delivery?: string) => ({ ...DEFAULT_DEMO_QUIZ.questions[0], id: kind, kind, ...(delivery ? { delivery } : {}) });
const room = (kind: string, options: Partial<RoomOptions>, delivery?: string, lives = 3) => ({
  quiz: { ...DEFAULT_DEMO_QUIZ, questions: [question(kind, delivery)] }, questionIndex: 0, options: { ...DEFAULT_ROOM_OPTIONS, ...options },
  players: ['a', 'b', 'c', 'd'].map((id) => ({ id, token: id, nickname: id, score: 0, connected: true, correctAnswers: 0, reactionMs: 0, ...(options.lives ? { lives } : {}) })),
}) as unknown as RoomSnapshot;

describe('how a question is answered', () => {
  it('follows the question when the Room does not override it', () => {
    expect(currentDelivery(room('CHOICE', {}))).toBe('all');
    expect(currentDelivery(room('CHOICE', {}, 'single'))).toBe('single');
    expect(currentDelivery(room('TEXT', {}, 'buzzer'))).toBe('buzzer');
  });
  it('lets the Room override the question, except that a spoken answer always buzzes', () => {
    expect(currentDelivery(room('CHOICE', { turn: 'all' }, 'buzzer'))).toBe('all');
    expect(currentDelivery(room('CHOICE', { turn: 'single' }, 'buzzer'))).toBe('single');
    expect(currentDelivery(room('CHOICE', { turn: 'buzzer' }))).toBe('buzzer');
    for (const turn of TURNS) expect(currentDelivery(room('ORAL', { turn }, 'buzzer'))).toBe('buzzer');
  });
  it('sends kinds that cannot buzz to one Player at a time under the buzzer rule', () => {
    expect(currentDelivery(room('ORDERING', { turn: 'buzzer' }))).toBe('single');
    expect(currentDelivery(room('SLIDER', { turn: 'buzzer' }))).toBe('single');
  });
  it('keeps the way an open question was opened when the number of Players changes under it', () => {
    const finale = { turn: 'single' as const, lives: 3, buzzerFrom: 4 };
    const open = { ...room('CHOICE', finale), phase: 'QUESTION_ACTIVE' as const };
    // Opened on the buzzer, then somebody joined: it stays a buzzer question.
    const buzzed = { ...open, buzz: armedBuzz(0), players: [...open.players, { ...open.players[0], id: 'e', token: 'e' }] };
    expect(currentDelivery(buzzed)).toBe('buzzer');
    // Asked of one Player, then somebody was removed: that Player still answers.
    const asked = { ...open, target: 'a', players: open.players.slice(0, 3), options: { ...open.options!, buzzerFrom: 3 } };
    expect(currentDelivery(asked)).toBe('single');
    // The same on its result, when the lives it cost bring the finale: that starts with the next question.
    const scored = { ...asked, phase: 'ROUND_SUMMARY' as const, review: { questionIndex: 0, scoredAt: 0, before: {} } };
    expect(currentDelivery(scored)).toBe('single');
    expect(currentDelivery({ ...scored, questionIndex: 1, quiz: { ...scored.quiz, questions: [scored.quiz.questions[0], scored.quiz.questions[0]] } })).toBe('buzzer');
  });
  it('moves the last few Players to the buzzer when lives are on', () => {
    const lives = { turn: 'single' as const, lives: 3, buzzerFrom: 4 };
    expect(currentDelivery(room('CHOICE', lives))).toBe('buzzer');
    expect(currentDelivery(room('CHOICE', { ...lives, buzzerFrom: 3 }))).toBe('single');
    expect(currentDelivery(room('ORDERING', lives))).toBe('single');
    expect(deliveryAt(room('CHOICE', lives), 5)).toBe('all');
  });
});
