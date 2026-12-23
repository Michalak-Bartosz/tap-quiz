import { describe, expect, it } from 'vitest';
import { DEFAULT_DEMO_QUIZ, type Player, type Question, type RoomSnapshot } from '../domain';
import { DEFAULT_ROOM_OPTIONS } from '../game/roomOptions';
import { answerTimeoutAt, eligibleBuzzers, takeFloor } from './buzzRound';
import { toJudgeView } from './judgeView';
import { deadlineCloseAt } from './roundClock';
import { openQuestion } from './roundTransitions';
import { scoreRound } from './scoreRound';
import { isSpokenCorrect, spokenHolder, spokenTarget, withSpokenAnswer } from './spoken';

const player = (id: string, extra: Partial<Player> = {}): Player =>
  ({ id, token: `t-${id}`, nickname: id, score: 0, connected: true, correctAnswers: 0, reactionMs: 0, ...extra });
const granny = player('granny', { noPhone: true, button: 'AA' });

const choice: Question = { ...DEFAULT_DEMO_QUIZ.questions[0], id: 'c', kind: undefined, options: ['Apple', 'Chair'], correctOptionIndex: 0, timeLimit: 20 };
const typed: Question = { ...choice, id: 't', kind: 'TEXT', options: [], acceptedAnswers: ['Warsaw'] };

function open(question: Question, extra: Partial<Question> = {}, lives = 0): RoomSnapshot {
  const room: RoomSnapshot = {
    phase: 'LOBBY', quiz: { ...DEFAULT_DEMO_QUIZ, questions: [{ ...question, ...extra }, choice] }, questionIndex: 0,
    players: [granny, player('ann')], teams: [], teamMode: false, roundAnswers: 0, scoringMode: 'DYNAMIC',
    options: { ...DEFAULT_ROOM_OPTIONS, getReady: false, lives },
  };
  return openQuestion(room, 1000, false);
}

const byId = (snapshot: RoomSnapshot) => Object.fromEntries(snapshot.players.map((person) => [person.id, person]));

describe('a Player without a phone on the buzzer', () => {
  const held = takeFloor(open(choice, { delivery: 'buzzer' }), 'granny', 5000, 5000, 2);

  it('says the answer: no answer is due from a phone, the Host decides', () => {
    expect(spokenHolder(held)?.id).toBe('granny');
    expect(answerTimeoutAt(held)).toBeNull();
    expect(isSpokenCorrect(held, { option: 0 })).toBe(true);
    expect(isSpokenCorrect(held, { option: 1 })).toBe(false);
  });

  it('gives the judge the expected answer and the verdict buttons', () => {
    expect(toJudgeView(held)).toMatchObject({ manual: true, parts: [{ value: 'Apple' }] });
  });

  it('leaves a phone holder as before', () => {
    const phone = takeFloor(open(choice, { delivery: 'buzzer' }), 'ann', 5000, 5000, 2);
    expect(spokenHolder(phone)).toBeUndefined();
    expect(answerTimeoutAt(phone)).toBe(7000);
    expect(toJudgeView(phone)).toMatchObject({ manual: false, parts: [] });
  });
});

describe('a Player without a phone asked alone', () => {
  const asked = () => ({ ...open(choice, { delivery: 'single' }), target: 'granny' });

  it('keeps the question open past its time until the Host decides', () => {
    expect(spokenTarget(asked())?.id).toBe('granny');
    expect(deadlineCloseAt(asked(), 0)).toBeNull();
    expect(deadlineCloseAt({ ...asked(), target: 'ann' }, 0)).toBe(21_000);
  });

  it('scores a right tile with the flat base, however late the Host taps it', () => {
    const answered = withSpokenAnswer(asked(), { option: 0 }, 60_000)!;
    const { next } = scoreRound(answered, 60_000);
    expect(byId(next).granny).toMatchObject({ score: 1000 * choice.pointsWeight, lastCorrect: true, correctAnswers: 1 });
    expect(next.history?.[0].results).toEqual([expect.objectContaining({ playerId: 'granny', correct: true, selectedOption: 0, speedBonus: 0 })]);
  });

  it('judges a wrong tile and a bare verdict', () => {
    expect(byId(scoreRound(withSpokenAnswer(asked(), { option: 1 }, 2000)!, 2000).next).granny).toMatchObject({ score: 0, lastCorrect: false });
    const text = { ...open(typed, { delivery: 'single' }), target: 'granny' };
    const right = withSpokenAnswer(text, { correct: true }, 2000)!;
    expect(right.answers?.['t-granny']).not.toHaveProperty('selectedOption');
    expect(byId(scoreRound(right, 2000).next).granny).toMatchObject({ score: 1000 * typed.pointsWeight, lastCorrect: true });
  });

  it('records nothing for anybody with a phone', () => {
    expect(withSpokenAnswer({ ...asked(), target: 'ann' }, { option: 0 }, 2000)).toBeNull();
  });
});

describe('a question for everybody', () => {
  it('passes a Player without a phone by: no lost life, no record', () => {
    const { next } = scoreRound(open(choice, {}, 3), 30_000);
    expect(byId(next).granny).toMatchObject({ lives: 3, lastCorrect: undefined });
    expect(byId(next).ann).toMatchObject({ lives: 2, lastCorrect: false });
    expect(next.history?.[0].results.map((entry) => entry.playerId)).toEqual(['ann']);
  });
});

describe('who can still buzz in', () => {
  it('counts a button of a Player whose phone is away, not a Player who is only a button that is offline', () => {
    const players = [player('ann', { connected: false, button: 'BB' }), { ...granny, connected: false }, player('cy', { connected: false })];
    expect(eligibleBuzzers({ players }).map((person) => person.id)).toEqual(['ann']);
  });
});
