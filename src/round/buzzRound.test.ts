import { describe, expect, it } from 'vitest';
import { DEFAULT_DEMO_QUIZ, type Player, type Question, type RoomSnapshot } from '../domain';
import { answerTimeoutAt, renewAnswerTime, FALSE_START_MS, markFalseStart, readingMs, bidMultiplier, bidRefusal, bidSecondsToPlay, closeBidding, placeBid, claimRefusal, eligibleBuzzers, isAutoJudgedIn, isBuzzRoundDecided, judgeFloor, takeFloor, winningAttempt } from './buzzRound';
import { deadlineCloseAt, autoEndCloseAt } from './roundClock';
import { clipEnded, clipStarted, openQuestion } from './roundTransitions';
import { secondsLeft, stoppedSeconds } from './pauseRound';
import { DEFAULT_ROOM_OPTIONS } from '../game/roomOptions';
import { scoreRound } from './scoreRound';

const player = (id: string, extra: Partial<Player> = {}): Player =>
  ({ id, token: `t-${id}`, nickname: id, score: 0, connected: true, correctAnswers: 0, reactionMs: 0, ...extra });

function room(question: Partial<Question> = {}, extra: Partial<RoomSnapshot> = {}): RoomSnapshot {
  const oral = { ...DEFAULT_DEMO_QUIZ.questions[0], id: 'o', kind: 'ORAL' as const, options: [], correctOptionIndex: 0, delivery: 'buzzer' as const, timeLimit: 20, ...question };
  return {
    phase: 'LOBBY', quiz: { ...DEFAULT_DEMO_QUIZ, questions: [oral] }, questionIndex: 0,
    players: [player('ann'), player('bob', { score: 500 })], teams: [], teamMode: false, roundAnswers: 0, scoringMode: 'DYNAMIC', options: { ...DEFAULT_ROOM_OPTIONS, getReady: false }, ...extra,
  };
}
const open = (question: Partial<Question> = {}, hasClip = false) => openQuestion(room(question), 1000, hasClip);

describe('buzzer round', () => {
  it('opens armed for a buzzer question and without a buzzer otherwise', () => {
    expect(open().buzz).toMatchObject({ attempt: 0, step: 'ARMED', armedAt: 1000, blocked: [], attempts: [] });
    expect(openQuestion(room({ delivery: undefined, kind: undefined, options: ['a', 'b'] }), 1000, false).buzz).toBeUndefined();
  });

  it('lets a Player buzz in only while armed, not shut out, and the window is open', () => {
    const snapshot = open();
    expect(claimRefusal(snapshot, 'ann', 2000)).toBeNull();
    expect(claimRefusal({ ...snapshot, buzz: { ...snapshot.buzz!, blocked: ['ann'] } }, 'ann', 2000)).toBe('blocked');
    expect(claimRefusal(takeFloor(snapshot, 'bob', 1500, 1500), 'ann', 2000)).toBe('not-armed');
    expect(claimRefusal(snapshot, 'ann', 1000 + 20_000 + 5000)).toBe('closed');
    expect(claimRefusal(snapshot, 'ann', 1000 + 20_000 + 100, 300)).toBeNull();
    expect(claimRefusal(room({}, { phase: 'LOBBY' }), 'ann', 2000)).toBe('no-buzzer');
  });

  it('refuses claims before the clip plays and accepts them while it plays', () => {
    const waiting = open({ audioSourceType: 'url', audioUrl: 'https://example.com/a.mp3' }, true);
    expect(claimRefusal(waiting, 'ann', 2000)).toBe('not-playing');
    const playing = clipStarted(waiting, 3000, 8)!;
    expect(playing.buzz?.armedAt).toBe(3000);
    expect(claimRefusal(playing, 'ann', 4000)).toBeNull();
  });

  it('holds the floor and keeps the question from running out under the speaker', () => {
    const held = takeFloor(open(), 'ann', 1500, 1600, 10);
    expect(held.buzz).toMatchObject({ step: 'HELD', holder: 'ann', claimedAt: 1500, answerBy: 11_600, pausedMs: 20_000 + 1000 - 1600 });
    expect(deadlineCloseAt(held, 0)).toBeNull();
    expect(autoEndCloseAt({ ...held, answers: {} }, 2000)).toBeNull();
  });

  it('shuts a Player out after a wrong answer and arms again, keeping the time that was left', () => {
    const held = takeFloor(open(), 'ann', 1500, 1600);
    const again = judgeFloor(held, 'wrong', 5000);
    expect(again.buzz).toMatchObject({ attempt: 1, step: 'ARMED', armedAt: 5000, blocked: ['ann'] });
    expect(again.buzz?.holder).toBeUndefined();
    expect(again.buzz?.attempts).toEqual([{ attempt: 0, playerId: 'ann', claimedAt: 1500, verdict: 'wrong', armedAt: 1000 }]);
    expect(again.endsAt).toBe(5000 + 20_000 + 1000 - 1600);
    expect(eligibleBuzzers(again).map((person) => person.id)).toEqual(['bob']);
    expect(judgeFloor(again, 'wrong', 6000)).toBe(again);
  });

  it('stops the question clock while somebody has the floor', () => {
    const held = takeFloor(open(), 'ann', 6000, 6000);
    expect(secondsLeft(held, 6000)).toBe(15);
    expect(secondsLeft(held, 60_000)).toBe(15);
    const again = judgeFloor(held, 'wrong', 60_000);
    expect(stoppedSeconds(again)).toBeUndefined();
    expect(again.endsAt).toBe(75_000);
  });

  it('leaves the others a few seconds when almost nothing was left', () => {
    expect(judgeFloor(takeFloor(open(), 'ann', 20_500, 20_500), 'wrong', 30_000).endsAt).toBe(35_000);
  });

  it('keeps the time left across a restarted clip when the question clock was already running', () => {
    const clip = { audioSourceType: 'url' as const, audioUrl: 'https://example.com/a.mp3' };
    const listening = clipEnded(clipStarted(open(clip, true), 2000, 8)!, 10_000)!;
    const restarted = judgeFloor(takeFloor(listening, 'ann', 22_000, 22_000), 'wrong', 40_000);
    expect(restarted.endsAt).toBeUndefined();
    expect(stoppedSeconds(restarted)).toBe(8);
    const ended = clipEnded(clipStarted(restarted, 41_000, 8)!, 49_000)!;
    expect(ended.endsAt).toBe(57_000);
    expect(ended.buzz?.pausedMs).toBeUndefined();
  });

  it('counts the clip in front of the time left when answers run from the clip start', () => {
    const clip = { audioSourceType: 'url' as const, audioUrl: 'https://example.com/a.mp3', answerFromClipStart: true };
    const listening = clipEnded(clipStarted(open(clip, true), 2000, 8)!, 10_000)!;
    const restarted = judgeFloor(takeFloor(listening, 'ann', 22_000, 22_000), 'wrong', 40_000);
    expect(clipStarted(restarted, 41_000, 8)!.endsAt).toBe(41_000 + 8000 + 8000);
  });

  it('gives the whole limit after a restart when the buzz came during the first play', () => {
    const clip = { audioSourceType: 'url' as const, audioUrl: 'https://example.com/a.mp3', answerFromClipStart: true };
    const restarted = judgeFloor(takeFloor(clipStarted(open(clip, true), 2000, 8)!, 'ann', 2500, 2500), 'wrong', 4000);
    expect(restarted.buzz?.pausedMs).toBeUndefined();
    expect(clipEnded(clipStarted(restarted, 5000, 8)!, 13_000)!.endsAt).toBe(33_000);
  });

  it('keeps the clock stopped when the Host skips the clip under the Player who has the floor', () => {
    const clip = { audioSourceType: 'url' as const, audioUrl: 'https://example.com/a.mp3' };
    const skipped = clipEnded(takeFloor(clipStarted(open(clip, true), 2000, 8)!, 'ann', 2500, 2500), 4000)!;
    expect(secondsLeft(skipped, 90_000)).toBe(20);
  });

  it('starts a clip over after a wrong answer by default and goes on when the question says so', () => {
    const clip = { audioSourceType: 'url' as const, audioUrl: 'https://example.com/a.mp3' };
    const playing = clipStarted(open(clip, true), 2000, 8)!;
    const restarted = judgeFloor(takeFloor(playing, 'ann', 2500, 2600), 'wrong', 4000);
    expect(restarted).toMatchObject({ clipPending: true, audioClipActive: false });
    expect(restarted.endsAt).toBeUndefined();
    const resumed = judgeFloor(takeFloor(clipStarted(open({ ...clip, buzzer: { afterWrong: 'resume' } }, true), 2000, 8)!, 'ann', 2500, 2600), 'wrong', 4000);
    expect(resumed).toMatchObject({ audioClipActive: true });
    expect(resumed.clipPending).toBeFalsy();
  });

  it('scores the winner a flat share, charges wrong answers and never goes below zero', () => {
    let snapshot = open({ buzzer: { wrongPenalty: 0.5 }, pointsWeight: 2 });
    snapshot = judgeFloor(takeFloor(snapshot, 'bob', 1500, 1500), 'wrong', 3000);
    snapshot = judgeFloor(takeFloor(snapshot, 'ann', 3400, 3500), 'correct', 4000);
    expect(winningAttempt(snapshot.buzz)?.playerId).toBe('ann');
    const { next } = scoreRound(snapshot, 5000);
    const byId = Object.fromEntries(next.players.map((person) => [person.id, person]));
    expect(byId.ann).toMatchObject({ score: 2000, lastCorrect: true, correctAnswers: 1, reactionMs: 3400 - 3000, rank: 1 });
    // bob had 500, loses 1000 but not more than he has
    expect(byId.bob).toMatchObject({ score: 0, lastCorrect: false, roundScore: -500 });
    expect(next.history?.[0].attempts).toHaveLength(2);
    expect(next.history?.[0].results.find((entry) => entry.playerId === 'bob')).toMatchObject({ answered: true, buzzes: 1, correct: false });
  });

  it('gives nobody points when nobody was right', () => {
    const { next } = scoreRound(open(), 25_000);
    expect(next.players.every((person) => person.lastCorrect === undefined)).toBe(true);
    expect(next.players.map((person) => person.score).sort()).toEqual([0, 500]);
  });
});

describe('auto-judged buzzer questions', () => {
  it('judges choice, true/false and text; leaves spoken answers to the judge', () => {
    const room = (kind: string, delivery = 'buzzer') => ({ quiz: { questions: [{ id: 'x', text: 'Q?', kind, options: [], correctOptionIndex: 0, timeLimit: 10, pointsWeight: 1, delivery }] }, questionIndex: 0, players: [] }) as never;
    expect(isAutoJudgedIn(room('CHOICE'))).toBe(true);
    expect(isAutoJudgedIn(room('TRUE_FALSE'))).toBe(true);
    expect(isAutoJudgedIn(room('TEXT'))).toBe(true);
    expect(isAutoJudgedIn(room('ORAL'))).toBe(false);
    expect(isAutoJudgedIn(room('CHOICE', 'all'))).toBe(false);
  });
});

describe('time to answer', () => {
  const choice = { kind: undefined, options: ['a', 'b'], buzzer: { answerSec: 4 } };
  it('is a limit for an answer the app judges, plus the grace, and only a signal for a spoken one', () => {
    expect(answerTimeoutAt(takeFloor(open(choice), 'ann', 5000, 5000, 4), 300)).toBe(9300);
    expect(answerTimeoutAt(takeFloor(open(), 'ann', 5000, 5000, 4), 300)).toBeNull();
    expect(answerTimeoutAt(open(choice))).toBeNull();
  });
  it('starts again after a Host reload', () => {
    expect(renewAnswerTime(takeFloor(open(choice), 'ann', 5000, 5000, 4), 60_000).buzz?.answerBy).toBe(64_000);
    const spoken = takeFloor(open(), 'ann', 5000, 5000, 4);
    expect(renewAnswerTime(spoken, 60_000)).toBe(spoken);
  });
});

describe('auction', () => {
  const clip = { audioSourceType: 'url' as const, audioUrl: 'https://example.com/a.mp3', audioStartSec: 10, audioEndSec: 20, buzzer: { bid: true } };
  const auction = () => open(clip, true);
  it('opens with bidding for a clip question that takes bids and scales the multiplier from x1 to x2.5', () => {
    expect(auction().buzz?.bid).toMatchObject({ length: 10, endsAt: 1000 + 6000 });
    expect(open({ ...clip, buzzer: {} }, true).buzz?.bid).toBeUndefined();
    expect(bidMultiplier(10, 1)).toBe(2.5);
    expect(bidMultiplier(10, 10)).toBe(1);
    expect(bidMultiplier(1, 1)).toBe(1);
  });
  it('accepts only lower bids within the clip while bidding is open', () => {
    const a = auction();
    expect(bidRefusal(a, 'ann', 11, 2000)).toBe('out-of-range');
    expect(bidRefusal(a, 'ann', 5, 2000)).toBeNull();
    const b = placeBid(a, 'ann', 5, 2000);
    expect(b.buzz?.bid?.endsAt).toBe(6000);
    expect(bidRefusal(b, 'bob', 5, 2100)).toBe('not-lower');
    expect(bidRefusal(b, 'bob', 4, 2100)).toBeNull();
    expect(bidRefusal(b, 'bob', 4, 7000)).toBe('closed');
    expect(claimRefusal({ ...b, clipPending: false, audioClipActive: true }, 'bob', 2100)).toBe('not-playing');
  });
  it('plays the winning seconds, then gives the floor to the bidder and pays the multiplier', () => {
    const closed = closeBidding(placeBid(auction(), 'bob', 2, 2000));
    expect(bidSecondsToPlay(closed.buzz)).toBe(2);
    const started = clipStarted(closed, 3000, 2)!;
    const ended = clipEnded(started, 5000)!;
    expect(ended.buzz).toMatchObject({ step: 'HELD', holder: 'bob' });
    const judged = judgeFloor(ended, 'correct', 6000);
    const scored = scoreRound(judged, 7000).next.players.find((entry) => entry.id === 'bob')!;
    // x2.5 for 2 of 10 s: 1 + 1.5 * 8 / 9
    expect(scored.roundScore).toBe(Math.round(1000 * bidMultiplier(10, 2)));
  });
  it('keeps the clip waiting while bids are open: it neither starts nor ends', () => {
    expect(clipStarted(auction(), 3000, 10)).toBeNull();
    expect(clipEnded(auction(), 3000)).toBeNull();
  });
  it('plays the whole clip and lets anybody buzz when nobody bid', () => {
    const closed = closeBidding(auction());
    expect(bidSecondsToPlay(closed.buzz)).toBeUndefined();
    const ended = clipEnded(clipStarted(closed, 3000, 10)!, 13000)!;
    expect(ended.buzz?.step).toBe('ARMED');
  });
});

describe('buzzer reading lock', () => {
  const tiles = (text: string) => openQuestion(room({ kind: 'CHOICE', text, options: ['a', 'b'], delivery: 'buzzer', timeLimit: 20 }), 1000, false);

  it('keeps a text question shut while it is read, longer for longer questions', () => {
    expect(readingMs({ text: 'x'.repeat(10) })).toBeLessThan(readingMs({ text: 'x'.repeat(100) }));
    expect(readingMs({ text: 'x'.repeat(1000) })).toBe(9000);
    expect(readingMs({ text: 'Name this tune', kind: 'ORAL' })).toBe(0);
    expect(readingMs({ text: 'Name this tune', audioSourceType: 'url' })).toBe(0);
  });

  it('refuses early claims, accepts them once open and gives the reading time on top of the limit', () => {
    const snapshot = tiles('A question that takes a while to read out loud');
    const opens = snapshot.buzz!.opensAt!;
    expect(opens).toBeGreaterThan(2000);
    expect(snapshot.buzz!.armedAt).toBe(opens);
    expect(snapshot.endsAt).toBe(1000 + 20_000 + (opens - 1000));
    expect(claimRefusal(snapshot, 'ann', opens - 1000)).toBe('reading');
    expect(claimRefusal(snapshot, 'ann', opens - 300, 400)).toBeNull();
    expect(claimRefusal(snapshot, 'ann', opens)).toBeNull();
  });

  it('shuts a Player out for a moment after a false start, and nobody else', () => {
    const snapshot = tiles('A question that takes a while to read out loud');
    const opens = snapshot.buzz!.opensAt!;
    const early = markFalseStart(snapshot, 'ann', opens - 500);
    expect(claimRefusal(early, 'ann', opens + 10)).toBe('false-start');
    expect(claimRefusal(early, 'bob', opens + 10)).toBeNull();
    expect(claimRefusal(early, 'ann', opens - 500 + FALSE_START_MS + 1)).toBeNull();
  });
});

describe('when a buzzer round is decided', () => {
  const lives = (left: number[], options = { ...DEFAULT_ROOM_OPTIONS, getReady: false, lives: 3 }) =>
    openQuestion(room({}, { options, players: left.map((count, index) => player(`p${index}`, { lives: count })) }), 1000, false);
  const wrong = (snapshot: RoomSnapshot, id: string) => judgeFloor(takeFloor(snapshot, id, 1500, 1500), 'wrong', 2000);
  it('goes on while somebody can still buzz in', () => {
    expect(isBuzzRoundDecided(wrong(open(), 'ann'))).toBe(false);
    expect(isBuzzRoundDecided(wrong(wrong(open(), 'ann'), 'bob'))).toBe(true);
  });
  it('ends when a wrong answer leaves one Player alive, who then wins without answering', () => {
    expect(isBuzzRoundDecided(wrong(lives([2, 1]), 'p0'))).toBe(false);
    const decided = wrong(lives([1, 1]), 'p0');
    expect(isBuzzRoundDecided(decided)).toBe(true);
    expect(scoreRound(decided, 3000).finalPodium?.finalStandings[0].playerId).toBe('p1');
  });
  it('keeps the streak of a Player who never took the floor', () => {
    const snapshot = open();
    const { next } = scoreRound({ ...wrong({ ...snapshot, players: snapshot.players.map((entry) => ({ ...entry, streak: 2 })) }, 'ann') }, 3000);
    expect(next.players.find((entry) => entry.id === 'bob')?.streak).toBe(2);
    expect(next.players.find((entry) => entry.id === 'ann')?.streak).toBe(0);
  });
});

describe('the cost of a wrong answer on the buzzer', () => {
  const scoreAfterMiss = (question: Partial<Question> = {}, options = {}, bidSeconds?: number) => {
    const opened = openQuestion(room(question, { players: [player('ann', { score: 5000 })], options: { ...DEFAULT_ROOM_OPTIONS, getReady: false, ...options } }), 1000, false);
    const bidding = bidSeconds === undefined ? opened : { ...opened, buzz: { ...opened.buzz!, bid: { length: 10, done: true, endsAt: 0, best: { playerId: 'ann', seconds: bidSeconds } } } } as RoomSnapshot;
    return scoreRound(judgeFloor(takeFloor(bidding, 'ann', 1500, 1500), 'wrong', 2000), 3000).next.players[0].score;
  };
  it('is half of the points by default, and the question overrides the Room', () => {
    expect(scoreAfterMiss()).toBe(4500);
    expect(scoreAfterMiss({}, { buzzerPenalty: 0 })).toBe(5000);
    expect(scoreAfterMiss({ buzzer: { wrongPenalty: 0 } })).toBe(5000);
    expect(scoreAfterMiss({ buzzer: { wrongPenalty: 1 } }, { buzzerPenalty: 0 })).toBe(4000);
  });
  it('grows with the multiplier of the bid that won the auction', () => {
    expect(scoreAfterMiss({}, {}, 1)).toBe(5000 - 1250);
    expect(scoreAfterMiss({}, {}, 10)).toBe(4500);
  });
});
