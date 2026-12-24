import { describe, expect, it } from 'vitest';
import { DEFAULT_DEMO_QUIZ, rankPlayers, type Player, type RoomSnapshot } from '../domain';
import { isGameOver, nominationChoices, nextAskedPlayer, shareTeamLives, withStartingLives } from './lives';
import { inBuzzPhase, mayNominate } from './rules';
import { isBuzzRoundDecided } from './buzzRound';
import { openQuestion } from './roundTransitions';
import { scoreRound } from './scoreRound';
import { DEFAULT_ROOM_OPTIONS } from '../game/roomOptions';

const person = (id: string, extra: Partial<Player> = {}): Player => ({ id, token: `t-${id}`, nickname: id, score: 0, connected: true, correctAnswers: 0, reactionMs: 0, ...extra });
const room = (players: Player[], extra: Partial<RoomSnapshot> = {}): RoomSnapshot => ({
  phase: 'LOBBY', quiz: DEFAULT_DEMO_QUIZ, questionIndex: 0, players, teams: [], teamMode: false, roundAnswers: 0,
  options: { ...DEFAULT_ROOM_OPTIONS, turn: 'single', nominate: true, lives: 2, buzzerFrom: 0 }, ...extra,
}) as unknown as RoomSnapshot;

const asked = (...targets: string[]): RoomSnapshot['history'] => targets.map((target, questionIndex) => ({ questionIndex, target, results: [] }));

describe('lives and one-at-a-time rules', () => {
  it('gives everybody the starting lives once and asks Players in turn, skipping the out ones', () => {
    const players = withStartingLives([person('a'), person('b', { lives: 0 }), person('c')], 3);
    expect(players.map((entry) => entry.lives)).toEqual([3, 0, 3]);
    expect(nextAskedPlayer({ players })).toBe('a');
    expect(nextAskedPlayer({ players, history: asked('a') })).toBe('c');
    expect(nextAskedPlayer({ players, history: asked('a', 'c') })).toBe('a');
  });
  it('asks everybody equally often, however the ranking reorders the list', () => {
    let players = ['a', 'b', 'c'].map((id) => person(id));
    const targets: string[] = [];
    for (let round = 0; round < 9; round += 1) {
      const target = nextAskedPlayer({ players, history: asked(...targets) })!;
      targets.push(target);
      // The Player who just answered jumps to the top, as rankPlayers does after a good answer.
      players = [players.find((entry) => entry.id === target)!, ...players.filter((entry) => entry.id !== target)];
    }
    expect(['a', 'b', 'c'].map((id) => targets.filter((target) => target === id).length)).toEqual([3, 3, 3]);
  });
  it('is over when one of two or more Players is left', () => {
    expect(isGameOver([{ lives: 1 }, { lives: 0 }])).toBe(true);
    expect(isGameOver([{ lives: 1 }, { lives: 2 }])).toBe(false);
    expect(isGameOver([{ lives: 1 }])).toBe(false);
  });
  it('ranks by lives first, then points', () => {
    const ranked = rankPlayers([person('a', { lives: 1, score: 900 }), person('b', { lives: 3, score: 100 }), person('c', { lives: 3, score: 100 })]);
    expect(ranked.map((entry) => [entry.id, entry.rank])).toEqual([['b', 1], ['c', 1], ['a', 3]]);
  });
  it('opens a question for one Player, and a wrong answer costs them a life', () => {
    const opened = openQuestion(room([person('a'), person('b')]), 1000, false);
    expect(opened.target).toBe('a');
    expect(opened.players.map((entry) => entry.lives)).toEqual([2, 2]);
    const { next } = scoreRound({ ...opened, endsAt: 21_000 }, 21_000);
    expect(next.players.find((entry) => entry.id === 'a')?.lives).toBe(1);
    expect(next.players.find((entry) => entry.id === 'b')?.lives).toBe(2);
    expect(next.finalPodium).toBeUndefined();
  });
  it('ends the game early when the asked Player loses their last life', () => {
    const opened = openQuestion(room([person('a', { lives: 1 }), person('b', { lives: 2 })]), 1000, false);
    const { next, finalPodium } = scoreRound({ ...opened, endsAt: 21_000 }, 21_000);
    expect(next.players.find((entry) => entry.id === 'a')?.lives).toBe(0);
    expect(finalPodium?.finalStandings[0].playerId).toBe('b');
  });
});

describe('1 z 10 nominating', () => {
  const players = [person('a', { lives: 2, lastCorrect: true }), person('b', { lives: 2 }), person('c', { lives: 0 }), person('d', { lives: 2, connected: false })];
  const summary = room(players, { phase: 'ROUND_SUMMARY', target: 'a', history: asked('a') });
  it('lets only a correct answerer of the finished question pick, among others still in the game and here', () => {
    expect(mayNominate(summary, 'a')).toBe(true);
    expect(mayNominate(summary, 'b')).toBe(false);
    expect(mayNominate({ ...summary, options: { ...summary.options!, nominate: false } }, 'a')).toBe(false);
    expect(mayNominate({ ...summary, phase: 'QUESTION_ACTIVE' }, 'a')).toBe(false);
    expect(nominationChoices(players, 'a').map((entry) => entry.id)).toEqual(['b']);
  });
  it('lets a team pick only a Player of another team', () => {
    const teamed = [person('a', { teamId: 'x' }), person('b', { teamId: 'x' }), person('c', { teamId: 'y' })];
    expect(nominationChoices(teamed, 'a').map((entry) => entry.id)).toEqual(['c']);
    const own = { ...summary, players: teamed.map((entry) => entry.id === 'a' ? { ...entry, lives: 2, lastCorrect: true } : entry) };
    expect(mayNominate(own, 'a')).toBe(true);
    // Nobody left to pick: the turn just rotates.
    expect(mayNominate({ ...own, players: own.players.filter((entry) => entry.teamId === 'x') }, 'a')).toBe(false);
  });
  it('asks the picked Player next, and the rotation when the pick is out or gone', () => {
    const open = (nextTarget: string) => openQuestion({ ...summary, nextTarget }, 1000, false);
    expect(open('b').target).toBe('b');
    expect(open('b').nextTarget).toBeUndefined();
    expect(open('c').target).toBe('b');
  });
});

describe('last-few buzzer phase', () => {
  const alive = (count: number, lives = 2) => Array.from({ length: count }, (_, index) => person(`p${index}`, { lives }));
  it('starts when few enough Players are left and not before', () => {
    const on = { options: { ...DEFAULT_ROOM_OPTIONS, turn: 'single' as const, lives: 2, buzzerFrom: 3 } };
    expect(inBuzzPhase(room(alive(5), on))).toBe(false);
    expect(inBuzzPhase(room(alive(3), on))).toBe(true);
    expect(inBuzzPhase(room([...alive(3), person('out', { lives: 0 })], on))).toBe(true);
    expect(inBuzzPhase(room(alive(1), on))).toBe(false);
    expect(inBuzzPhase(room(alive(3), { options: { ...DEFAULT_ROOM_OPTIONS, turn: 'single', nominate: true, buzzerFrom: 0 } }))).toBe(false);
  });
  it('opens an armed buzzer without a single target, and a wrong buzz costs a life', () => {
    const open = openQuestion(room(alive(3), { options: { ...DEFAULT_ROOM_OPTIONS, turn: 'single', nominate: true, lives: 2, buzzerFrom: 3 } }), 1000, false);
    expect(open.target).toBeUndefined();
    expect(open.buzz?.step).toBe('ARMED');
    const held = { ...open, buzz: { ...open.buzz!, attempts: [{ attempt: 0, playerId: 'p0', claimedAt: 1100, verdict: 'wrong' as const }, { attempt: 1, playerId: 'p1', claimedAt: 1300, verdict: 'correct' as const }] } };
    const scored = scoreRound(held, 2000).next.players;
    const by = (id: string) => scored.find((entry) => entry.id === id)!;
    expect([by('p0').lives, by('p1').lives, by('p2').lives]).toEqual([1, 2, 2]);
    expect(by('p1').score).toBeGreaterThan(0);
  });
});

describe('lives with everybody answering at once', () => {
  it('costs a life for a wrong or missing answer and leaves Players who are out alone', () => {
    const options = { ...DEFAULT_ROOM_OPTIONS, lives: 2 };
    const open = openQuestion(room([person('a'), person('b'), person('c', { lives: 0 })], { options }), 1000, false);
    expect(open.target).toBeUndefined();
    const correct = DEFAULT_DEMO_QUIZ.questions[0].correctOptionIndex;
    const answered = { ...open, answers: { 't-a': { selectedOption: correct, timestamp: 1500 } } } as unknown as RoomSnapshot;
    const scored = scoreRound(answered, 2000).next.players;
    expect(scored.map((entry) => [entry.id, entry.lives])).toEqual([['a', 2], ['b', 1], ['c', 0]]);
  });
});

describe('teams on shared lives', () => {
  const member = (id: string, teamId: string, lives: number) => person(id, { teamId, lives });
  it('takes at most one life off the team for a question and gives every member what is left', () => {
    const before = [member('a', 'x', 3), member('b', 'x', 3), member('c', 'y', 3)];
    const after = [member('a', 'x', 2), member('b', 'x', 2), member('c', 'y', 3)];
    expect(shareTeamLives(before, after).map((entry) => entry.lives)).toEqual([2, 2, 3]);
    expect(shareTeamLives(before, [member('a', 'x', 1), member('b', 'x', 3), member('c', 'y', 3)]).map((entry) => entry.lives)).toEqual([2, 2, 3]);
  });
  it('is over when one team is left, and a late Player joins with the lives of the team', () => {
    expect(isGameOver([member('a', 'x', 1), member('b', 'x', 0), member('c', 'y', 0)], true)).toBe(true);
    expect(isGameOver([member('a', 'x', 1), member('b', 'x', 1), member('c', 'y', 2)], true)).toBe(false);
    const joined = withStartingLives([member('a', 'x', 1), person('d', { teamId: 'x' })], 3);
    expect(joined.map((entry) => entry.lives)).toEqual([1, 1]);
  });

  it('costs a bigger team its life only when more than half of those who played missed', () => {
    const played = (id: string, lastCorrect: boolean | undefined, lives = lastCorrect === false ? 2 : 3) => ({ ...member(id, 'x', lives), lastCorrect });
    const before = ['a', 'b', 'c', 'd'].map((id) => member(id, 'x', 3));
    const left = (after: ReturnType<typeof played>[]) => shareTeamLives(before, after, 'majority').map((entry) => entry.lives);
    expect(left([played('a', false), played('b', false), played('c', true), played('d', true)])).toEqual([3, 3, 3, 3]);
    expect(left([played('a', false), played('b', false), played('c', false), played('d', true)])).toEqual([2, 2, 2, 2]);
    // Asked alone, the one who played is the whole majority.
    expect(left([played('a', false), played('b', undefined), played('c', undefined), played('d', undefined)])).toEqual([2, 2, 2, 2]);
  });
  it('asks the teams in turn, whatever their sizes', () => {
    const players = [member('a', 'x', 3), member('b', 'x', 3), member('c', 'x', 3), member('d', 'y', 3)];
    const targets: string[] = [];
    for (let round = 0; round < 6; round += 1) targets.push(nextAskedPlayer({ players, teamMode: true, history: asked(...targets) })!);
    expect(targets).toEqual(['a', 'd', 'b', 'd', 'c', 'd']);
    // A team that is out, or has nobody here, is passed over.
    expect(nextAskedPlayer({ players: players.map((entry) => entry.teamId === 'y' ? { ...entry, lives: 0 } : entry), teamMode: true, history: asked('a', 'd') })).toBe('b');
  });
});

describe('joining a game with lives while a question is open', () => {
  const everybody = { options: { ...DEFAULT_ROOM_OPTIONS, turn: 'all' as const, lives: 2 } };
  const buzzer = { options: { ...DEFAULT_ROOM_OPTIONS, turn: 'buzzer' as const, lives: 1 } };
  /** The question as it opened, with `late` joining afterwards: no lives yet. */
  const withLateJoiner = (opened: RoomSnapshot, late = person('late')) => ({ ...opened, endsAt: 21_000, players: [...opened.players, late] });
  const livesOf = (snapshot: RoomSnapshot, id: string) => snapshot.players.find((entry) => entry.id === id)?.lives;

  it('costs the newcomer nothing when they did not answer', () => {
    const opened = openQuestion(room([person('a'), person('b')], everybody), 1000, false);
    const { next } = scoreRound(withLateJoiner(opened), 21_000);
    expect(livesOf(next, 'late')).toBe(2);
    expect(next.players.find((entry) => entry.id === 'late')?.lastCorrect).toBeUndefined();
  });

  it('costs one of the starting lives when the newcomer answered wrong', () => {
    const opened = openQuestion(room([person('a'), person('b')], everybody), 1000, false);
    const wrong = (opened.quiz.questions[0].correctOptionIndex + 1) % opened.quiz.questions[0].options.length;
    const { next } = scoreRound({ ...withLateJoiner(opened), answers: { 't-late': { selectedOption: wrong, timestamp: 2000, answeredDuringAudioClip: false } } }, 21_000);
    expect(livesOf(next, 'late')).toBe(1);
  });

  it('keeps the newcomer in the game after a buzzer question they never buzzed on', () => {
    const opened = openQuestion(room([person('a'), person('b')], buzzer), 1000, false);
    const { next, finalPodium } = scoreRound(withLateJoiner(opened), 21_000);
    expect(livesOf(next, 'late')).toBe(1);
    expect(finalPodium).toBeUndefined();
  });

  it('gives a newcomer only what the weakest Player still in the game has, so joining late cannot win by itself', () => {
    const opened = openQuestion(room([person('a', { lives: 2 }), person('b', { lives: 1 }), person('gone', { lives: 0 })], everybody), 1000, false);
    const { next } = scoreRound(withLateJoiner(opened), 21_000);
    // The one who is out is not the measure, and b, the weakest still in, is out after missing this question.
    expect([livesOf(next, 'a'), livesOf(next, 'b'), livesOf(next, 'late')]).toEqual([1, 0, 1]);
  });

  it('gives a newcomer of a team the lives the team has left', () => {
    const teams = { ...everybody, teamMode: true, teams: [{ id: 'x', name: 'X', color: '#111111' }, { id: 'y', name: 'Y', color: '#222222' }] };
    const opened = openQuestion(room([person('a', { teamId: 'x', lives: 1 }), person('b', { teamId: 'y' })], teams), 1000, false);
    const { next } = scoreRound(withLateJoiner(opened, person('late', { teamId: 'x' })), 21_000);
    // The team missed the question (a did not answer), so both its members are out.
    expect([livesOf(next, 'a'), livesOf(next, 'late')]).toEqual([0, 0]);
  });

  it('still counts the newcomer as somebody who can win the open buzzer question', () => {
    const opened = openQuestion(room([person('a'), person('b')], buzzer), 1000, false);
    const open = withLateJoiner(opened);
    const afterMiss = { ...open, buzz: { ...open.buzz!, blocked: ['a'], attempts: [{ attempt: 0, playerId: 'a', claimedAt: 2000, verdict: 'wrong' as const }] } };
    expect(isBuzzRoundDecided(afterMiss)).toBe(false);
  });
});
