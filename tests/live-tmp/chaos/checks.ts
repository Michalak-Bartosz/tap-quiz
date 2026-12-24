/** What must hold after every question, whatever the bots did. */
import { rankPlayers } from '../../../src/game/scoring';
import type { HostState, RoundRecord, RoundReview } from '../../../src/game/roomSchema';

export type Session = { hostState: HostState; history?: RoundRecord[]; review?: RoundReview; pausedAt?: number; finalPodium?: unknown; buzz?: { attempts?: Array<{ playerId: string }> }; target?: string; options?: { lives?: number } };

/** Problems in the Host's saved Room. `fresh` right after scoring, before anybody is moved, removed or corrected. */
export function roomProblems(session: Session, fresh: boolean): string[] {
  const { hostState: state, history = [], review } = session;
  const players = Object.values(state.players);
  const problems: string[] = [];
  const questions = history.map((record) => record.questionIndex);
  if (new Set(questions).size !== questions.length) problems.push(`history holds a question twice: ${questions}`);
  const ranks = new Map(rankPlayers(players).map((person) => [person.id, person.rank]));
  const record = history.find((entry) => entry.questionIndex === state.currentQuestionIndex);
  for (const person of players) {
    const earned = history.reduce((sum, entry) => sum + (entry.results.find((result) => result.playerId === person.id)?.points ?? 0) + (entry.adjustments?.[person.id] ?? 0), 0);
    if (person.score !== earned) problems.push(`${person.nickname}: score ${person.score}, but the questions add up to ${earned}`);
    if (!Number.isInteger(person.score) || person.score < 0) problems.push(`${person.nickname}: score ${person.score}`);
    if (person.lives !== undefined && (person.lives < 0 || person.lives > 3)) problems.push(`${person.nickname}: ${person.lives} lives`);
    if (history.length && fresh && person.rank !== ranks.get(person.id)) problems.push(`${person.nickname}: rank ${person.rank}, expected ${ranks.get(person.id)}`);
    const result = record?.results.find((entry) => entry.playerId === person.id);
    if (result && result.points !== (person.roundScore ?? 0)) problems.push(`${person.nickname}: round score ${person.roundScore}, history says ${result.points}`);
  }
  const lives = session.options?.lives ?? 0;
  if (lives && state.roomConfig.gameMode === 'TEAMS') {
    // A team plays on shared lives, however its members came to it.
    for (const team of state.roomConfig.teams) {
      const shared = new Set(players.flatMap((person) => person.teamId === team.id && person.lives !== undefined ? [person.lives] : []));
      if (shared.size > 1) problems.push(`team ${team.name}: its members have different lives (${[...shared]})`);
    }
  }
  if (!fresh || !review || review.questionIndex !== state.currentQuestionIndex) return problems;
  if (lives && state.roomConfig.gameMode !== 'TEAMS') {
    // Somebody new who joined while the question was open got what the weakest still in the game had, and lost nothing for not answering it.
    const stillIn = Object.values(review.before).flatMap((before) => before.lives ? [before.lives] : []);
    const given = stillIn.length ? Math.min(...stillIn) : lives;
    for (const person of players) {
      const before = review.before[person.id];
      const played = state.roundAnswers[person.token] !== undefined || session.target === person.id || session.buzz?.attempts?.some((attempt) => attempt.playerId === person.id);
      if (before && before.lives === undefined && !played && person.returningLives === undefined && person.lives !== given) problems.push(`${person.nickname} joined during the question and has ${person.lives} lives instead of ${given}`);
    }
  }
  if (state.roomConfig.gameMode !== 'TEAMS') return problems;
  for (const team of state.roomConfig.teams) {
    const members = players.filter((person) => person.teamId === team.id && review.before[person.id]);
    const gained = members.reduce((sum, person) => sum + (person.teamPoints ?? 0) - (review.before[person.id].teamPoints ?? 0), 0);
    // Who played: everybody asked, or on the buzzer only those who took the floor.
    const played = members.filter((person) => person.lastCorrect !== undefined);
    const expected = (played.length ? played.reduce((sum, person) => sum + (person.roundScore ?? 0), 0) / played.length : 0)
      + members.reduce((sum, person) => sum + (record?.adjustments?.[person.id] ?? 0), 0);
    if (Math.abs(gained - expected) > 0.01) problems.push(`team ${team.name}: gained ${gained}, the members' average says ${expected}`);
  }
  return problems;
}
