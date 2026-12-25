import { describe, expect, it } from 'vitest';
import { DEFAULT_DEMO_QUIZ, type RoomSnapshot } from '../domain';
import { armedBuzz } from './buzzRound';
import { toJudgeView } from './judgeView';

const base = (): RoomSnapshot => ({
  phase: 'QUESTION_ACTIVE',
  quiz: { ...DEFAULT_DEMO_QUIZ, questions: [{ ...DEFAULT_DEMO_QUIZ.questions[0], id: 'o', kind: 'ORAL', options: [], correctOptionIndex: 0, delivery: 'buzzer',
    parts: [{ id: 'title', label: 'Title', value: 'Yesterday' }] }] },
  questionIndex: 0, teams: [], teamMode: false, roundAnswers: 0, startTime: 0, answerWindowStartTime: 0,
  players: [{ id: 'a', token: 't', nickname: 'Ann', score: 0, connected: true, correctAnswers: 0, reactionMs: 0 }],
  buzz: armedBuzz(0),
} as unknown as RoomSnapshot);

describe('toJudgeView', () => {
  it('shows the answer parts while a buzzer question is open', () => {
    const view = toJudgeView(base());
    expect(view.state).toBe('WAITING');
    expect(view.parts).toEqual([{ id: 'title', label: 'Title', value: 'Yesterday' }]);
  });
  it('names the Player who holds the floor', () => {
    const snapshot = base();
    snapshot.buzz = { ...snapshot.buzz!, step: 'HELD', holder: 'a', answerBy: 99 };
    expect(toJudgeView(snapshot, 40)).toMatchObject({ state: 'HELD', holder: 'Ann', answerLeftMs: 59 });
  });
  it('sends nothing to judge outside an open buzzer question', () => {
    const view = toJudgeView({ ...base(), phase: 'ROUND_SUMMARY' });
    expect(view).toMatchObject({ state: 'IDLE', parts: [] });
    expect(JSON.stringify(view)).not.toContain('Yesterday');
  });
  it('marks spoken questions as manual and automatically scored ones as not', () => {
    expect(toJudgeView(base()).manual).toBe(true);
    const auto = base();
    auto.quiz = { ...auto.quiz, questions: [{ ...auto.quiz.questions[0], kind: 'TEXT', acceptedAnswers: ['x'], parts: [] }] } as RoomSnapshot['quiz'];
    expect(toJudgeView(auto).manual).toBe(false);
  });
  it('tells the judge when the game is over', () => {
    expect(toJudgeView({ ...base(), phase: 'FINAL_PODIUM' }).state).toBe('DONE');
  });

  // A Player who is only a button, asked alone: the judge hears them and needs the answer the Host screen must not show.
  const asked = (question: Partial<RoomSnapshot['quiz']['questions'][number]>): RoomSnapshot => {
    const snapshot = base();
    return {
      ...snapshot, buzz: undefined, target: 'a', endsAt: 9_000,
      players: [{ ...snapshot.players[0], noPhone: true }],
      quiz: { ...snapshot.quiz, questions: [{ ...snapshot.quiz.questions[0], delivery: 'single', parts: undefined, ...question }] },
    } as RoomSnapshot;
  };

  it('shows the answer and asks for a verdict when a Player without a phone is asked alone', () => {
    const view = toJudgeView(asked({ kind: 'TEXT', acceptedAnswers: ['Warsaw', 'Warszawa'] }), 4_000);
    expect(view).toMatchObject({ state: 'HELD', manual: true, askedId: 'a', holder: 'Ann', answerLeftMs: 5_000 });
    expect(view.parts).toEqual([{ id: 'answer', label: '', value: 'Warsaw / Warszawa' }]);
  });

  it('asks for no verdict on the asked Player while the "get ready" countdown runs', () => {
    const snapshot = { ...asked({ kind: 'TEXT', acceptedAnswers: ['x'] }), startTime: 3_000 };
    expect(toJudgeView(snapshot, 1_000)).toMatchObject({ state: 'IDLE', parts: [] });
    expect(toJudgeView(snapshot, 3_000).state).toBe('HELD');
  });

  it('gives the slider value with its tolerance and the items in their correct order', () => {
    const slider = toJudgeView(asked({ kind: 'SLIDER', slider: { min: 0, max: 100, step: 1, correct: 40, tolerance: 5 } }));
    expect(slider.parts.map((part) => part.value)).toEqual(['40 (±5)']);
    const ordering = toJudgeView(asked({ kind: 'ORDERING', options: ['Egg', 'Larva', 'Adult'] }));
    expect(ordering.parts.map((part) => `${part.label} ${part.value}`)).toEqual(['1. Egg', '2. Larva', '3. Adult']);
  });

  it('leaves a choice to the Host, who taps the named tile, and a phone Player to the app', () => {
    expect(toJudgeView(asked({ kind: 'CHOICE', options: ['x', 'y'] })).state).toBe('IDLE');
    const phone = asked({ kind: 'TEXT', acceptedAnswers: ['x'] });
    phone.players = [{ ...phone.players[0], noPhone: false }];
    expect(toJudgeView(phone)).toMatchObject({ state: 'IDLE', parts: [] });
  });

  it('follows the Room rule that turns a plain question into a buzzer one', () => {
    const snapshot = base();
    snapshot.quiz = { ...snapshot.quiz, questions: [{ ...snapshot.quiz.questions[0], kind: 'TEXT', delivery: undefined, acceptedAnswers: ['x'], parts: undefined }] } as RoomSnapshot['quiz'];
    snapshot.options = { turn: 'buzzer' } as RoomSnapshot['options'];
    expect(toJudgeView(snapshot).state).toBe('WAITING');
  });
});
