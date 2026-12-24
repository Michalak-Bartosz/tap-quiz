import { describe, expect, it } from 'vitest';
import { DEFAULT_DEMO_QUIZ, type Player, type Question, type RoomSnapshot } from '../domain';
import { DEFAULT_ROOM_OPTIONS, type RoomOptions } from '../game/roomOptions';
import { roomSnapshotFromHostState, toPersistedHostState, toPlayerSnapshot } from '../game/roomSnapshots';
import { buildQuizStats } from '../quiz/quizStats';
import { armedBuzz, judgeFloor, takeFloor } from './buzzRound';
import { correctRound, correctRoundAll, outcomeOf, overturnWrong, verdictsOf, type Correction, type Verdict } from './correction';
import { toJudgeView } from './judgeView';
import { assignTeams } from '../app/teams';
import { joiningLives, withDepartedLives, withoutDepartedRecord } from './departedLives';
import { openQuestion } from './roundTransitions';
import { scoreRound } from './scoreRound';

const player = (id: string, extra: Partial<Player> = {}): Player =>
  ({ id, token: `t-${id}`, nickname: id, score: 0, connected: true, correctAnswers: 0, reactionMs: 0, ...extra });

const base: Question = { ...DEFAULT_DEMO_QUIZ.questions[0], options: ['yes', 'no'], correctOptionIndex: 0, timeLimit: 20, pointsWeight: 1 };
const typed: Question = { ...base, id: 'typed', kind: 'TEXT', options: [], acceptedAnswers: ['Warszawa'] };
const oral: Question = { ...base, id: 'oral', kind: 'ORAL', options: [], delivery: 'buzzer' };

function room(question: Question, extra: Partial<RoomSnapshot> = {}, options: Partial<RoomOptions> = {}): RoomSnapshot {
  return {
    phase: 'QUESTION_ACTIVE', quiz: { ...DEFAULT_DEMO_QUIZ, translations: undefined, questions: [question, { ...base, id: 'next' }] }, questionIndex: 0,
    players: [player('ann'), player('bob'), player('cy')], teams: [], teamMode: false, roundAnswers: 0,
    startTime: 1000, answerWindowStartTime: 1000, endsAt: 21_000, scoringMode: 'DYNAMIC', answers: {},
    options: { ...DEFAULT_ROOM_OPTIONS, ...options }, ...extra,
  };
}

const answered = (text: string, at = 5000) => ({ selectedOption: 0, text, timestamp: at, answeredDuringAudioClip: false });
const byId = (snapshot: RoomSnapshot) => Object.fromEntries(snapshot.players.map((person) => [person.id, person]));
const apply = (snapshot: RoomSnapshot, change: Correction) => {
  const scored = correctRound(snapshot, change);
  if (!scored) throw new Error('nothing to correct');
  return scored.next;
};
const turn = (snapshot: RoomSnapshot, pick: (verdict: Verdict) => boolean) => apply(snapshot, verdictsOf(snapshot).find(pick)!.change);

describe('accepting a rejected text', () => {
  const scored = () => scoreRound(room(typed, { answers: {
    't-ann': answered('Warszawa', 3000), 't-bob': answered('Warszwa'), 't-cy': answered(' warszwa '),
  } }, { wrongPenalty: 0.5 }), 21_000).next;

  it('lists the same rejected text once and scores it by its time, like any correct answer', () => {
    const before = scored();
    // Rejected ones come first; what the app accepted can be turned around too.
    expect(verdictsOf(before)).toEqual([
      expect.objectContaining({ names: ['bob', 'cy'], correct: false, said: 'Warszwa', spoken: false }),
      expect.objectContaining({ names: ['ann'], correct: true, said: 'Warszawa', spoken: false }),
    ]);
    const after = byId(turn(before, (verdict) => !verdict.correct));
    expect(after.bob).toMatchObject({ lastCorrect: true, score: 900, correctAnswers: 1, streak: 1, reactionMs: 4000 });
    expect(after.cy.score).toBe(900);
    expect(after.ann.score).toBe(byId(before).ann.score);
  });

  it('rejects a text the app accepted, and accepts it back', () => {
    const before = scored();
    const rejected = turn(before, (verdict) => verdict.correct);
    expect(byId(rejected).ann).toMatchObject({ lastCorrect: false, correctAnswers: 0 });
    const back = turn(rejected, (verdict) => verdict.names.includes('ann'));
    expect(back.players).toEqual(before.players);
    expect(back.answers).toEqual(before.answers);
  });

  it('applies several corrections in turn and tells whether anything is left different', () => {
    const before = scored();
    const [rejected] = verdictsOf(before);
    const accept = rejected.change;
    const after = correctRoundAll(before, [accept, { kind: 'points', playerId: 'ann', delta: 100 }])!.next;
    expect(byId(after).bob.score).toBe(900);
    expect(outcomeOf(after)).not.toBe(outcomeOf(before));
    const undone = correctRoundAll(before, [{ kind: 'void', voided: true }, { kind: 'void', voided: false }])!.next;
    expect(outcomeOf(undone)).toBe(outcomeOf(before));
    expect(correctRoundAll(before, [{ kind: 'void', voided: false }])).toBeNull();
  });

  it('can be taken back, ending exactly where it started', () => {
    const before = scored();
    const accepted = turn(before, (verdict) => !verdict.correct);
    const back = turn(accepted, (verdict) => verdict.correct && verdict.names.includes('bob'));
    expect(back.players).toEqual(before.players);
    expect(back.history).toEqual(before.history);
    expect(back.answers).toEqual(before.answers);
  });

  it('works after a Host reload, which keeps no question timing outside the review', () => {
    const before = scored();
    const restored = roomSnapshotFromHostState({ roomId: 'r', roomKey: '', ...toPersistedHostState(before, 1) })!;
    expect(byId(turn(restored, (verdict) => !verdict.correct)).bob.score).toBe(900);
  });

  it('leaves out whoever joined after the question and keeps a moved Player in the team they played in', () => {
    const before = scored();
    const later = { ...before, players: [...before.players, player('dee', { lives: undefined })] };
    const after = turn(later, (verdict) => !verdict.correct);
    expect(byId(after).dee.score).toBe(0);
    expect(byId(after).dee.lastCorrect).toBeUndefined();
    expect(after.history?.[0].results.map((result) => result.playerId)).not.toContain('dee');
  });

  it('leaves a Player moved between teams on the lives of the new team', () => {
    const teams = [{ id: 'red', name: 'Red', color: '#f00' }, { id: 'blue', name: 'Blue', color: '#00f' }];
    const before = scoreRound(room(typed, {
      teamMode: true, teams,
      players: [player('ann', { teamId: 'red', lives: 2 }), player('bob', { teamId: 'red', lives: 2 }), player('cy', { teamId: 'blue', lives: 1 })],
      answers: { 't-ann': answered('Warszawa'), 't-bob': answered('Warszawa'), 't-cy': answered('Krakow') },
    }, { lives: 2 }), 21_000).next;
    // Between rounds bob joins the eliminated team.
    const moved = { ...before, players: assignTeams(before, new Map([['bob', 'blue']]))! };
    const after = turn(moved, (verdict) => verdict.names.includes('ann'));
    expect([byId(after).bob.teamId, byId(after).bob.lives, byId(after).cy.lives]).toEqual(['blue', 0, 0]);
  });

  it('is gone once the next question opens', () => {
    const next = openQuestion({ ...scored(), questionIndex: 1 }, 30_000, false);
    expect(next.review).toBeUndefined();
  });
});

describe('cancelling a question', () => {
  const played = () => scoreRound(room(base, {
    players: [player('ann', { score: 500, streak: 2 }), player('bob', { score: 300 }), player('cy')],
    answers: { 't-ann': { selectedOption: 1, timestamp: 2000, answeredDuringAudioClip: false }, 't-bob': { selectedOption: 0, timestamp: 2000, answeredDuringAudioClip: false } },
  }, { lives: 2, wrongPenalty: 0.5 }), 21_000).next;

  it('takes back points, penalties, lives and streaks and drops the question from the statistics', () => {
    const before = scoreRound(room(base, {
      players: [player('ann', { score: 500, streak: 2, lives: 2 }), player('bob', { score: 300, lives: 2 })],
      answers: { 't-bob': { selectedOption: 0, timestamp: 2000, answeredDuringAudioClip: false } },
    }, { lives: 2 }), 21_000).next;
    const voided = apply(before, { kind: 'void', voided: true });
    expect(byId(voided).ann).toMatchObject({ score: 500, lives: 2, streak: 2, roundScore: 0, lastCorrect: undefined });
    expect(byId(voided).bob).toMatchObject({ score: 300, lives: 2, correctAnswers: 0, roundScore: 0 });
    expect(voided.history).toEqual([{ questionIndex: 0, voided: true, results: [] }]);
    expect(buildQuizStats(voided).questions).toEqual([]);
    expect(verdictsOf(voided)).toEqual([]);
    expect(toPlayerSnapshot(voided, 't-ann')).toMatchObject({ voided: true });
    expect(toPlayerSnapshot(voided, 't-ann')).not.toHaveProperty('review');
  });

  it('can be brought back', () => {
    const before = played();
    const back = apply(apply(before, { kind: 'void', voided: true }), { kind: 'void', voided: false });
    expect(back.players).toEqual(before.players);
    expect(back.history).toEqual(before.history);
    expect(toPlayerSnapshot(back, 't-ann')).not.toHaveProperty('voided');
  });

  it('can be brought back after a Host reload without counting the team points twice', () => {
    const before = scoreRound(room(base, {
      teamMode: true, teams: [{ id: 'red', name: 'Red', color: '#f00' }, { id: 'blue', name: 'Blue', color: '#00f' }],
      players: [player('ann', { teamId: 'red' }), player('bob', { teamId: 'red' })],
      answers: { 't-ann': { selectedOption: 0, timestamp: 2000, answeredDuringAudioClip: false } },
    }), 21_000).next;
    const saved: unknown = JSON.parse(JSON.stringify({ roomId: 'r', roomKey: '', ...toPersistedHostState(before, 1) }));
    const restored = roomSnapshotFromHostState(saved)!;
    const back = apply(apply(restored, { kind: 'void', voided: true }), { kind: 'void', voided: false });
    for (const id of ['ann', 'bob']) {
      expect(byId(back)[id].teamPoints).toBe(byId(before)[id].teamPoints);
      expect(byId(back)[id].streak).toBe(byId(before)[id].streak);
    }
  });

  it('refuses to cancel twice', () => {
    expect(correctRound(apply(played(), { kind: 'void', voided: true }), { kind: 'void', voided: true })).toBeNull();
  });
});

describe('turning a buzzer verdict', () => {
  const held = (snapshot: RoomSnapshot, id: string, at: number) => takeFloor(snapshot, id, at, at);
  const opened = () => room(oral, { buzz: armedBuzz(1000), players: ['ann', 'bob', 'cy'].map((id) => player(id, { lives: 3 })) }, { lives: 3, buzzerPenalty: 0.5 });
  const annWrongBobRight = () => {
    const wrong = judgeFloor(held(opened(), 'ann', 1500), 'wrong', 2000);
    return scoreRound(judgeFloor(held(wrong, 'bob', 2500), 'correct', 3000), 3000).next;
  };

  it('gives the question to the first one after all, and back again', () => {
    const before = { ...annWrongBobRight() };
    const annFixed = turn(before, (verdict) => verdict.names[0] === 'ann');
    expect(byId(annFixed).ann).toMatchObject({ score: 1000, lives: 3, lastCorrect: true, reactionMs: 500 });
    expect(byId(annFixed).bob).toMatchObject({ score: 0, lives: 3, lastCorrect: undefined });
    expect(annFixed.buzz?.attempts).toHaveLength(1);
    const back = turn(annFixed, (verdict) => verdict.names[0] === 'ann');
    expect(byId(back).bob).toMatchObject({ score: 1000, lastCorrect: true });
    expect(byId(back).ann).toMatchObject({ lives: 2, lastCorrect: false });
  });

  it('takes a win back, with the penalty and the life', () => {
    const after = turn(annWrongBobRight(), (verdict) => verdict.names[0] === 'bob');
    expect(byId(after).bob).toMatchObject({ score: 0, lives: 2, lastCorrect: false, correctAnswers: 0 });
  });

  it('ends an open question when the last wrong call is overturned', () => {
    const wrong = judgeFloor(held(opened(), 'ann', 1500), 'wrong', 2000);
    const [verdict] = verdictsOf(wrong);
    const after = scoreRound(overturnWrong(wrong, verdict.change)!, 2500).next;
    expect(byId(after).ann).toMatchObject({ score: 1000, lives: 3, lastCorrect: true });
    expect(overturnWrong(after, verdict.change)).toBeNull();
  });

  it('offers no turn on a tapped tile, only on what somebody judged', () => {
    const tile = room({ ...base, delivery: 'buzzer' }, { buzz: armedBuzz(1000) });
    const wrong = judgeFloor(held(tile, 'ann', 1500), 'wrong', 2000, { option: 1 });
    expect(verdictsOf(wrong)).toEqual([]);
    expect(verdictsOf(judgeFloor(held(tile, 'ann', 1500), 'wrong', 2000))).toHaveLength(1);
  });

  it('shows the judge the spoken verdicts', () => {
    expect(toJudgeView(annWrongBobRight()).fixes).toEqual([
      { key: 'attempt:0', name: 'ann', correct: false }, { key: 'attempt:1', name: 'bob', correct: true },
    ]);
  });

  it('can end the game early, or reopen it', () => {
    const before = scoreRound(room(oral, {
      players: [player('ann', { lives: 1 }), player('bob', { lives: 3 })],
      buzz: judgeFloor(held(opened(), 'ann', 1500), 'correct', 2000).buzz,
    }, { lives: 3 }), 2000).next;
    expect(before.finalPodium).toBeUndefined();
    const ended = turn(before, () => true);
    expect(ended.finalPodium?.finalStandings.map((standing) => standing.playerId)).toEqual(['bob', 'ann']);
    expect(turn(ended, () => true).finalPodium).toBeUndefined();
  });
});

describe('turning a spoken answer of one Player', () => {
  const asked = (correct: boolean) => scoreRound(room({ ...base, delivery: 'single' }, {
    players: [player('ann', { noPhone: true }), player('bob')], target: 'ann',
    answers: { 't-ann': { ...(correct ? { selectedOption: 0 } : { selectedOption: 1 }), timestamp: 2000, answeredDuringAudioClip: false, aloud: correct } },
  }), 21_000).next;

  it('moves the tile with the verdict', () => {
    const after = turn(asked(false), () => true);
    expect(byId(after).ann).toMatchObject({ lastCorrect: true, score: 1000, lastAnswer: 0 });
    expect(after.answers?.['t-ann']).toMatchObject({ aloud: true, selectedOption: 0 });
  });
});

describe('the Host\'s own points', () => {
  const scored = (extra: Partial<RoomSnapshot> = {}) => scoreRound(room(base, { scoringMode: 'FIXED', answers: {
    't-ann': { selectedOption: 0, timestamp: 3000, answeredDuringAudioClip: false },
  }, ...extra }), 21_000).next;
  const give = (snapshot: RoomSnapshot, playerId: string, delta: number) => apply(snapshot, { kind: 'points', playerId, delta });

  it('adds up on top of the question, ranks again and is remembered in the record', () => {
    const after = give(give(scored(), 'bob', 100), 'bob', 100);
    expect(byId(after).bob).toMatchObject({ score: 200, roundScore: 0, roundBonus: 200, rank: 2, lastCorrect: false });
    expect(byId(after).ann.score).toBe(1000);
    expect(after.history?.[0].adjustments).toEqual({ bob: 200 });
    expect(after.history?.[0].results.find((entry) => entry.playerId === 'bob')?.points).toBe(0);
  });

  it('never takes a Player below zero, and taking it all back leaves no trace', () => {
    const before = scored();
    expect(correctRound(before, { kind: 'points', playerId: 'bob', delta: -100 })).toBeNull();
    const taken = give(before, 'ann', -100);
    expect(byId(taken).ann).toMatchObject({ score: 900, roundBonus: -100 });
    const back = give(taken, 'ann', 100);
    expect(back.players).toEqual(before.players);
    expect(back.review).toEqual(before.review);
    expect(back.history).toEqual(before.history);
  });

  it('survives a cancelled question, clamped to what the Player then has', () => {
    const given = give(give(scored(), 'bob', 100), 'ann', -200);
    const voided = apply(given, { kind: 'void', voided: true });
    expect(byId(voided).bob.score).toBe(100);
    expect(byId(voided).ann).toMatchObject({ score: 0, roundBonus: undefined });
    // The wish is kept: restoring the question gives the points to take back to.
    expect(byId(apply(voided, { kind: 'void', voided: false })).ann.score).toBe(800);
    expect(byId(give(voided, 'bob', 100)).bob.score).toBe(200);
  });

  it('counts in full for the team and can reach the target score', () => {
    const teams = [{ id: 'red', name: 'Red', color: '#f00' }, { id: 'blue', name: 'Blue', color: '#00f' }];
    const before = scored({
      teamMode: true, teams, options: { ...DEFAULT_ROOM_OPTIONS, targetScore: 1100 },
      players: [player('ann', { teamId: 'red' }), player('bob', { teamId: 'blue' }), player('cy', { teamId: 'blue' })],
    });
    expect(before.finalPodium).toBeUndefined();
    const after = give(before, 'ann', 100);
    expect(byId(after).ann.teamPoints).toBe(1100);
    expect(after.finalPodium?.teamStandings?.[0]).toMatchObject({ team: { id: 'red' }, score: 1100 });
    expect(give(after, 'ann', -100).finalPodium).toBeUndefined();
  });

  it('stays through a reload and never reaches the other phones as somebody\'s bonus', () => {
    const given = give(scored(), 'bob', 100);
    const restored = roomSnapshotFromHostState({ roomId: 'r', roomKey: '', ...toPersistedHostState(given, 1) })!;
    expect(give(restored, 'bob', 100).players.find((person) => person.id === 'bob')?.score).toBe(200);
    const phone = toPlayerSnapshot(given, 't-bob')!;
    expect(phone.self.roundBonus).toBe(100);
    expect(phone.players.every((person) => !('roundBonus' in person))).toBe(true);
  });
});

describe('a finished game that somebody has left since', () => {
  const miss = { selectedOption: 1, timestamp: 2000, answeredDuringAudioClip: false };
  const hit = { selectedOption: 0, timestamp: 2000, answeredDuringAudioClip: false };
  const finished = (extra: Partial<RoomSnapshot>) => scoreRound(room(base, extra, { lives: 1 }), 21_000).next;

  it.each([{ kind: 'points', playerId: 'ann', delta: 100 }, { kind: 'void', voided: true }] as Correction[])('stays finished after a $kind correction', (change) => {
    const over = finished({ players: [player('ann', { lives: 1 }), player('bob', { lives: 1 })], answers: { 't-ann': hit, 't-bob': miss } });
    expect(over.finalPodium).toBeDefined();
    const alone = { ...over, players: over.players.filter((person) => person.id === 'ann') };
    expect(apply(alone, change).finalPodium).toBeDefined();
  });

  it('stays finished when the whole other team is gone', () => {
    const teams = [{ id: 'a', name: 'A', color: 'red' }, { id: 'b', name: 'B', color: 'blue' }];
    const over = finished({ teamMode: true, teams, players: [player('ann', { lives: 1, teamId: 'a' }), player('cy', { lives: 1, teamId: 'a' }), player('bob', { lives: 1, teamId: 'b' })], answers: { 't-ann': hit, 't-cy': hit, 't-bob': miss } });
    expect(over.finalPodium).toBeDefined();
    const alone = { ...over, players: over.players.filter((person) => person.teamId === 'a') };
    expect(apply(alone, { kind: 'points', playerId: 'ann', delta: 100 }).finalPodium).toBeDefined();
  });

  it('drops whoever left at the podium when a correction reopens the game', () => {
    const over = finished({ players: [player('ann', { lives: 1 }), player('bob', { lives: 1 }), player('cy', { lives: 1 })], answers: { 't-ann': hit, 't-bob': miss, 't-cy': miss } });
    const gone = { ...over, players: over.players.map((person) => person.id === 'cy' ? { ...person, left: true, connected: false } : person) };
    const reopened = apply(gone, { kind: 'void', voided: true });
    expect(reopened.finalPodium).toBeUndefined();
    expect(reopened.players.map((person) => person.id).sort()).toEqual(['ann', 'bob']);
    // Cy can come back to the reopened game, with no more lives than they left with.
    expect(joiningLives(reopened, { nickname: 'cy' }).returningLives).toBe(1);
  });
});

describe('cancelling a question after somebody who missed it has left', () => {
  const missed = () => scoreRound(room(base, { answers: {
    't-ann': { ...answered('', 3000), selectedOption: 1 }, 't-bob': answered(''), 't-cy': answered(''),
  } }, { lives: 3 }), 21_000).next;

  // As the Host does it: the Player is gone, and takes along what a cancellation would make of their lives.
  const leave = (before: RoomSnapshot, id: string) => withDepartedLives(
    before, { ...before, players: before.players.filter((person) => person.id !== id) }, id,
    correctRound(before, { kind: 'void', voided: before.review?.voided !== true })?.next.players);
  const cancel = (snapshot: RoomSnapshot, voided = true) => apply(snapshot, { kind: 'void', voided });
  const comeBack = (snapshot: RoomSnapshot) => {
    const joined = player('back', { nickname: 'ann', ...joiningLives(snapshot, { nickname: 'ann' }) });
    return withoutDepartedRecord({ ...snapshot, players: [...snapshot.players, joined] }, joined);
  };
  const livesOnReturn = (snapshot: RoomSnapshot) => joiningLives(snapshot, { nickname: 'ann' }).returningLives;

  it('gives the life back to them, and takes it again when the question is restored', () => {
    const left = leave(missed(), 'ann');
    expect(livesOnReturn(left)).toBe(2);
    expect(livesOnReturn(cancel(left))).toBe(3);
    expect(livesOnReturn(cancel(cancel(left), false))).toBe(2);
  });

  it('counts for somebody who left while it was already cancelled', () => {
    const left = leave(cancel(missed()), 'ann');
    expect(livesOnReturn(left)).toBe(3);
    expect(livesOnReturn(cancel(left, false))).toBe(2);
  });

  it('follows somebody who is back already', () => {
    const back = comeBack(leave(missed(), 'ann'));
    expect(byId(back).back.returningLives).toBe(2);
    expect(byId(cancel(back)).back.returningLives).toBe(3);
    expect(byId(cancel(cancel(back), false)).back.returningLives).toBe(2);
  });

  it('brings back somebody who had run out', () => {
    const last = scoreRound(room(base, { players: [player('ann', { lives: 1 }), player('bob', { lives: 1 }), player('cy', { lives: 1 })],
      answers: { 't-ann': { ...answered('', 3000), selectedOption: 1 }, 't-bob': answered(''), 't-cy': answered('') } }, { lives: 1 }), 21_000).next;
    const back = comeBack(leave(last, 'ann'));
    expect(byId(back).back.lives).toBe(0);
    expect(byId(cancel(back)).back).toMatchObject({ returningLives: 1 });
    expect(byId(cancel(back)).back.lives).toBeUndefined();
  });

  it('keeps the lives of a team that everybody left in step too', () => {
    const teams = [{ id: 'red', name: 'Red', color: '#f00' }, { id: 'blue', name: 'Blue', color: '#00f' }];
    const scored = scoreRound(room(base, {
      teamMode: true, teams, players: [player('ann', { teamId: 'red' }), player('bob', { teamId: 'blue' })],
      answers: { 't-ann': { ...answered('', 3000), selectedOption: 1 }, 't-bob': answered('') },
    }, { lives: 3 }), 21_000).next;
    const left = leave(scored, 'ann');
    expect(joiningLives(left, { nickname: 'new', teamId: 'red' }).returningLives).toBe(2);
    expect(joiningLives(cancel(left), { nickname: 'new', teamId: 'red' }).returningLives).toBe(3);
  });
});
