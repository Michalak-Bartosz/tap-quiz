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
});
