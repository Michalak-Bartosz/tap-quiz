import { describe, expect, it } from 'vitest';
import { DEFAULT_DEMO_QUIZ, type Player, type Question, type RoomSnapshot } from '../domain';
import { DEFAULT_ROOM_OPTIONS } from '../game/roomOptions';
import { buttonRound, closedButtonPress, nextButtonChangeAt } from './buttonRound';
import { judgeFloor, markFalseStart, readingMs, takeFloor } from './buzzRound';
import { correctRound, overturnWrong } from './correction';
import { openQuestion } from './roundTransitions';
import { scoreRound } from './scoreRound';

const player = (id: string, extra: Partial<Player> = {}): Player =>
  ({ id, token: `t-${id}`, nickname: id, score: 0, connected: true, correctAnswers: 0, reactionMs: 0, ...extra });

const question: Question = { ...DEFAULT_DEMO_QUIZ.questions[0], id: 'q', kind: undefined, options: ['Apple', 'Chair'], correctOptionIndex: 0, timeLimit: 20, delivery: 'buzzer' };
const read = readingMs(question);

function open(getReady = false): RoomSnapshot {
  const room: RoomSnapshot = {
    phase: 'LOBBY', quiz: { ...DEFAULT_DEMO_QUIZ, questions: [question] }, questionIndex: 0,
    players: [player('ann', { button: 'AA' }), player('bob', { button: 'BB', noPhone: true }), player('cy')],
    teams: [], teamMode: false, roundAnswers: 0, options: { ...DEFAULT_ROOM_OPTIONS, getReady },
  };
  return openQuestion(room, 1000, false);
}

describe('buttonRound', () => {
  it('stays off while the question is read, then opens for the buttons in the game', () => {
    const snapshot = open();
    expect(buttonRound(snapshot, 1000)).toEqual({ kind: 'off' });
    expect(nextButtonChangeAt(snapshot, 1000)).toBe(1000 + read);
    expect(buttonRound(snapshot, 1000 + read)).toEqual({ kind: 'open', macs: ['AA', 'BB'] });
  });

  it('counts down with the screen during the get-ready countdown, then waits for the reading', () => {
    const snapshot = open(true);
    expect([1000, 2000, 3000].map((now) => buttonRound(snapshot, now))).toEqual([3, 2, 1].map((left) => ({ kind: 'count', left })));
    // The screen shows the question a moment early; the buttons go idle with it.
    expect(buttonRound(snapshot, 3600)).toEqual({ kind: 'off' });
    expect([1000, 2000, 3000, 3600].map((now) => nextButtonChangeAt(snapshot, now))).toEqual([2000, 3000, 3600, 4000]);
    expect(buttonRound({ ...snapshot, players: [player('cy')] }, 2000)).toEqual({ kind: 'off' });
    expect(closedButtonPress(snapshot, 'ann', 2000)).toBeNull();
  });

  it('counts a press during reading as a false start and keeps that button out for a while', () => {
    const snapshot = open();
    expect(closedButtonPress(snapshot, 'ann', 1500)).toBe('false-start');
    // Within the tolerance before the buzzer opens the press is taken, as a phone tap would be.
    expect(closedButtonPress(snapshot, 'ann', 1000 + read - 100)).toBe('claim');
    const marked = markFalseStart(snapshot, 'ann', 1500);
    expect(closedButtonPress(marked, 'ann', 1600)).toBeNull();
    expect(buttonRound(marked, 1000 + read)).toEqual({ kind: 'open', macs: ['BB'] });
    expect(nextButtonChangeAt(marked, 1000 + read)).toBe(3500);
    expect(buttonRound(marked, 3500)).toEqual({ kind: 'open', macs: ['AA', 'BB'] });
  });

  it('lights the holder, opens again without them after a wrong answer, and closes at the deadline', () => {
    const at = 1000 + read;
    const held = takeFloor(open(), 'bob', at, at);
    expect(buttonRound(held, at)).toEqual({ kind: 'lock', mac: 'BB' });
    expect(nextButtonChangeAt(held, at)).toBeNull();
    const again = judgeFloor(held, 'wrong', at + 100);
    expect(buttonRound(again, at + 100)).toEqual({ kind: 'open', macs: ['AA'] });
    expect(nextButtonChangeAt(again, at + 100)).toBe(again.endsAt! + 1);
    expect(buttonRound(again, again.endsAt! + 1)).toEqual({ kind: 'off' });
  });

  it('lights whoever won the question once it is over, also after the Host turns the verdicts around', () => {
    const at = 1000 + read;
    const annWrong = judgeFloor(takeFloor(open(), 'ann', at, at), 'wrong', at + 100);
    const bobHolds = takeFloor(annWrong, 'bob', at + 200, at + 200);
    // "Actually correct" for Ann while Bob has the floor: the question is Ann's.
    const overturned = scoreRound(overturnWrong(bobHolds, { kind: 'attempt', attempt: 0, correct: true })!, at + 300).next;
    expect(buttonRound(overturned, at + 300)).toEqual({ kind: 'lock', mac: 'AA' });
    const wrongAfterAll = correctRound(overturned, { kind: 'attempt', attempt: 0, correct: false })!.next;
    expect(buttonRound(wrongAfterAll, at + 400)).toEqual({ kind: 'off' });
    expect(buttonRound(correctRound(overturned, { kind: 'void', voided: true })!.next, at + 400)).toEqual({ kind: 'off' });
    // Ended by the Host before a verdict: nobody won.
    expect(buttonRound(scoreRound(bobHolds, at + 300).next, at + 300)).toEqual({ kind: 'off' });
  });

  it('closes the buttons when the holder has only a phone, and is off without a buzzer question', () => {
    const at = 1000 + read;
    expect(buttonRound(takeFloor(open(), 'cy', at, at), at)).toEqual({ kind: 'off' });
    expect(buttonRound({ ...open(), buzz: undefined }, at)).toEqual({ kind: 'off' });
  });
});
