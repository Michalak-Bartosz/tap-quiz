import { describe, expect, it } from 'vitest';
import { DEFAULT_DEMO_QUIZ, type Player, type Question, type RoomSnapshot } from '../domain';
import { DEFAULT_ROOM_OPTIONS } from '../game/roomOptions';
import { bidSecondsToPlay, claimRefusal, closeBidding, judgeFloor, placeBid, takeFloor } from './buzzRound';
import { endsRound, releaseDeparted } from './departure';
import { clipStarted, openQuestion } from './roundTransitions';
import { resumeRound, secondsLeft } from './pauseRound';

const player = (id: string): Player => ({ id, token: `t-${id}`, nickname: id, score: 0, connected: true, correctAnswers: 0, reactionMs: 0 });

function open(question: Partial<Question>, hasClip = false): RoomSnapshot {
  const base = { ...DEFAULT_DEMO_QUIZ.questions[0], id: 'q', timeLimit: 20, ...question };
  return openQuestion({
    phase: 'LOBBY', quiz: { ...DEFAULT_DEMO_QUIZ, questions: [base] }, questionIndex: 0, players: [player('ann'), player('bob')],
    teams: [], teamMode: false, roundAnswers: 0, scoringMode: 'DYNAMIC', options: { ...DEFAULT_ROOM_OPTIONS, getReady: false },
  }, 1000, hasClip);
}
/** The Room as the Host has it after `id` was removed from the roster. */
const without = (snapshot: RoomSnapshot, id: string, now = 5000) =>
  releaseDeparted({ ...snapshot, players: snapshot.players.filter((person) => person.id !== id) }, id, now);

const spoken = { kind: 'ORAL' as const, options: [], delivery: 'buzzer' as const };
const clip = { audioSourceType: 'url' as const, audioUrl: 'https://example.com/a.mp3', audioDurationSec: 10 };

describe('a Player leaves the open question', () => {
  it('arms the buzzer again when they had the floor, holding nothing against anybody', () => {
    const next = without(takeFloor(open(spoken), 'ann', 2000, 2000), 'ann');
    expect(next.buzz).toMatchObject({ step: 'ARMED', attempt: 1, blocked: [], attempts: [] });
    expect(next.buzz?.holder).toBeUndefined();
    expect(next.endsAt).toBe(5000 + 19_000);
    expect(claimRefusal(next, 'bob', 6000)).toBeNull();
  });

  it('drops their winning bid: others bid again, or the whole clip plays for everybody', () => {
    const bidding = placeBid(open({ ...spoken, ...clip, buzzer: { bid: true } }, true), 'ann', 3, 2000);
    const stillOpen = without(bidding, 'ann');
    expect(stillOpen.buzz?.bid).toMatchObject({ endsAt: 9000 });
    expect(stillOpen.buzz?.bid?.best).toBeUndefined();

    const playing = clipStarted(closeBidding(bidding), 6000, 3)!;
    const next = without(playing, 'ann', 7000);
    expect(bidSecondsToPlay(next.buzz)).toBeUndefined();
    expect(next).toMatchObject({ clipPending: true, audioClipActive: false });
  });

  it('asks somebody else, with the whole time limit, when they were the one asked', () => {
    const asked = open({ delivery: 'single' });
    expect(asked.target).toBe('ann');
    const next = without(asked, 'ann');
    expect(next).toMatchObject({ target: 'bob', endsAt: 25_000, answerWindowStartTime: 5000 });
    expect(without({ ...asked, pausedAt: 4000 }, 'ann').endsAt).toBe(24_000);
  });

  it('gives back exactly the time that was left when the question is paused', () => {
    // The Host came back to a paused question (paused at 4 s) and removes a Player much later: the clock stands at the pause.
    const floor = { ...takeFloor(open(spoken), 'ann', 2000, 2000), pausedAt: 4000 };
    const released = without(floor, 'ann', 60_000);
    expect(secondsLeft(released, 60_000)).toBe(19);
    expect(secondsLeft(resumeRound(released, 70_000), 70_000)).toBe(19);
    const bidding = { ...placeBid(open({ ...spoken, ...clip, buzzer: { bid: true } }, true), 'ann', 3, 2000), pausedAt: 4000 };
    expect(resumeRound(without(bidding, 'ann', 60_000), 70_000).buzz?.bid?.endsAt).toBe(74_000);
  });

  it('ends the round when nobody is left who may buzz in', () => {
    const annOut = judgeFloor(takeFloor(open(spoken), 'ann', 2000, 2000), 'wrong', 2500);
    // Bob was the only one left to try, whether he waited or already had the floor.
    expect(endsRound(annOut, without(annOut, 'bob'))).toBe(true);
    const bobHolds = takeFloor(annOut, 'bob', 3000, 3000);
    expect(endsRound(bobHolds, without(bobHolds, 'bob'))).toBe(true);
    // Somebody can still try: Ann leaving changes nothing for Bob, and a released floor is open to Ann.
    expect(endsRound(annOut, without(annOut, 'ann'))).toBe(false);
    const annHolds = takeFloor(open(spoken), 'ann', 2000, 2000);
    expect(endsRound(annHolds, without(annHolds, 'ann'))).toBe(false);
  });

  it('changes nothing when somebody else leaves', () => {
    const held = takeFloor(open(spoken), 'ann', 2000, 2000);
    expect(without(held, 'bob').buzz).toBe(held.buzz);
    const asked = open({ delivery: 'single' });
    expect(without(asked, 'bob').target).toBe('ann');
  });
});
