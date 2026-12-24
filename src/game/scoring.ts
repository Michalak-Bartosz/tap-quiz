import type { FinalPodium, Phase, Player, ScoringMode, Team, TeamStanding } from '../domain';

import { READY_TOLERANCE_MS } from '../round/getReady';

const DEFAULT_BASE_POINTS = 1000;

/**
 * Points for an answer. `credit` is true for a correct one, or the share (0 to 1, see `answerCredit`) of what a correct
 * answer given at the same moment would earn.
 */
export function scoreAnswer(
  credit: boolean | number,
  elapsedMs: number,
  timeLimitSeconds: number,
  mode: ScoringMode = 'DYNAMIC',
  pointsWeight = 1,
  answeredDuringAudioClip = false,
): number {
  const share = Number(credit);
  if (!(share > 0)) return 0;
  // A broken time limit or clock must never produce NaN scores: treat it as the slowest valid answer.
  if (!(timeLimitSeconds > 0) || !Number.isFinite(elapsedMs)) {
    return Math.round(Math.round(Math.round(DEFAULT_BASE_POINTS * 0.5) * pointsWeight) * share);
  }
  if (mode === 'FIXED') return Math.round(Math.round(DEFAULT_BASE_POINTS * pointsWeight) * share);
  const timeRemaining = answeredDuringAudioClip
    ? timeLimitSeconds
    : Math.max(0, Math.min(timeLimitSeconds, timeLimitSeconds - elapsedMs / 1000));
  const score = Math.round(DEFAULT_BASE_POINTS * (0.5 + 0.5 * (timeRemaining / timeLimitSeconds)));
  return Math.round(Math.round(score * pointsWeight) * share);
}

/** Points a wrong answer takes away: `share` of the question's base points (never below zero, taken from a score that has it). */
export function wrongAnswerPenalty(pointsWeight: number, share: number): number {
  return Math.round(Math.round(DEFAULT_BASE_POINTS * pointsWeight) * share);
}

/** Points above the guaranteed base that were earned purely for answering fast. */
export function speedBonusFor(pointsGained: number, mode: ScoringMode = 'DYNAMIC', pointsWeight = 1): number {
  if (mode === 'FIXED' || pointsGained <= 0) return 0;
  return Math.max(0, pointsGained - Math.round(Math.round(DEFAULT_BASE_POINTS * 0.5) * pointsWeight));
}

export type AnswerSubmissionRejection =
  | 'inactive-round'
  | 'stale-question'
  | 'answer-window-closed'
  | 'paused'
  | 'not-started'
  | 'invalid-option';

export function getAnswerSubmissionRejection(input: {
  phase: Phase;
  questionIndex: number;
  submittedQuestionIndex: unknown;
  selectedOption: unknown;
  optionCount: number;
  now: number;
  endsAt?: number;
  audioClipActive?: boolean;
  /** The Host has paused the question: nothing is accepted until it resumes. */
  paused?: boolean;
  /** Extra ms after `endsAt` in which this Player's answer still counts (measured latency). */
  graceMs?: number;
  /** When the question opens for answers (after the "get ready" countdown); earlier answers are refused. */
  startTime?: number;
}): AnswerSubmissionRejection | null {
  if (input.phase !== 'QUESTION_ACTIVE') return 'inactive-round';
  if (input.submittedQuestionIndex !== input.questionIndex) return 'stale-question';
  if (input.paused) return 'paused';
  if (input.startTime !== undefined && input.now < input.startTime - READY_TOLERANCE_MS && !input.audioClipActive) return 'not-started';
  // While the clip plays the window is open, whatever the forecast end of a question answered from the clip's start says.
  const answerWindowOpen = input.audioClipActive === true || (input.endsAt !== undefined &&
    input.now <= input.endsAt + Math.max(0, input.graceMs ?? 0));
  if (!answerWindowOpen) return 'answer-window-closed';
  if (typeof input.selectedOption !== 'number' ||
    !Number.isInteger(input.selectedOption) ||
    input.selectedOption < 0 ||
    input.selectedOption >= input.optionCount) return 'invalid-option';
  return null;
}

function normalizedName(value: string): string {
  return value.trim().toLowerCase();
}

function compareNames(left: string, right: string): number {
  const a = normalizedName(left);
  const b = normalizedName(right);
  return a < b ? -1 : a > b ? 1 : 0;
}

/**
 * Average time to a correct answer, the tie-break between Players with equal scores (lower is better).
 * A Player with no correct answers has nothing to average and sorts after everyone who has.
 */
function averageCorrectMs(player: Pick<Player, 'correctAnswers' | 'reactionMs'>): number {
  return player.correctAnswers > 0 ? player.reactionMs / player.correctAnswers : Number.POSITIVE_INFINITY;
}

function compareTieBreak(a: Pick<Player, 'nickname' | 'correctAnswers' | 'reactionMs'>, b: Pick<Player, 'nickname' | 'correctAnswers' | 'reactionMs'>): number {
  const left = averageCorrectMs(a);
  const right = averageCorrectMs(b);
  // Subtraction would give NaN for two infinities, so compare explicitly.
  return (left === right ? 0 : left < right ? -1 : 1) || compareNames(a.nickname, b.nickname);
}

/** Players ordered by score; equal scores go to whoever answers correctly faster on average. Tied scores share a rank. */
export function rankPlayers<T extends Omit<Player, 'token'> & { token?: string }>(players: T[]): Array<T & { rank: number }> {
  // With lives, the Player with more lives left stands higher, then points decide.
  const sorted = [...players].sort((a, b) =>
    (b.lives ?? 0) - (a.lives ?? 0) || b.score - a.score || compareTieBreak(a, b));
  let rank = 0;
  let previousScore: string | undefined;
  return sorted.map((player, index) => {
    const standing = `${player.lives ?? ''}:${player.score}`;
    if (standing !== previousScore) rank = index + 1;
    previousScore = standing;
    return { ...player, rank };
  });
}

/**
 * Adds one finished question to what each Player brought to their team. A team takes the average of the members who played
 * the question (`lastCorrect` says who did), so neither its size nor questions asked one Player at a time cost it points.
 */
export function withTeamPoints<T extends Pick<Player, 'teamId' | 'lastCorrect' | 'roundScore' | 'teamPoints'>>(players: T[]): T[] {
  return players.map((person) => {
    if (!person.teamId || person.lastCorrect === undefined) return person;
    const played = players.filter((member) => member.teamId === person.teamId && member.lastCorrect !== undefined).length;
    return { ...person, teamPoints: (person.teamPoints ?? 0) + (person.roundScore ?? 0) / played };
  });
}

/**
 * Teams by their score (see `withTeamPoints`), rounded and never below zero. Teams that show the same score share a place and
 * are listed by name. A team with no Players scores 0 and ranks last.
 */
export function rankTeams(teams: Team[], players: Array<Pick<Player, 'teamId' | 'score' | 'teamPoints'> & { lives?: number }>): TeamStanding[] {
  const standings = teams.map((team) => {
    const members = players.filter((player) => player.teamId === team.id);
    const totalScore = members.reduce((total, player) => total + player.score, 0);
    // Shares such as thirds do not add up to whole numbers: the noise of adding them must not move a half across the rounding.
    const shares = Math.round(members.reduce((total, player) => total + (player.teamPoints ?? 0), 0) * 1000) / 1000;
    // With lives a team that still has some stands above one that is out.
    const lives = Math.max(0, ...members.map((player) => player.lives ?? 0));
    return {
      lives,
      team,
      totalScore,
      score: Math.max(0, Math.round(shares)),
      membersCount: members.length,
      rank: 0,
    };
  }).sort((a, b) => Number(b.membersCount > 0) - Number(a.membersCount > 0) || b.lives - a.lives || b.score - a.score || compareNames(a.team.name, b.team.name));
  let rank = 0;
  let previousKey: string | undefined;
  return standings.map(({ lives, ...standing }, index) => {
    // Empty teams never tie with teams that have Players, even at 0 points.
    const key = `${standing.membersCount > 0}:${lives}:${standing.score}`;
    if (key !== previousKey) rank = index + 1;
    previousKey = key;
    return { ...standing, rank };
  });
}

/** The teams to rank on screen and in exports: one nobody joined has no place to show. Every team when none has anybody. */
export function playedTeams(teams: Team[], players: Array<Pick<Player, 'teamId'>>): Team[] {
  const played = teams.filter((team) => players.some((person) => person.teamId === team.id));
  return played.length ? played : teams;
}

export function selectMvp(players: Player[]): Player | null {
  if (!players.length || players.every((player) => player.score === 0)) return null;
  return [...players].sort((a, b) =>
    b.score - a.score || compareTieBreak(a, b))[0] ?? null;
}

/**
 * The final podium without a Player the Host removed after the last question was scored.
 * Ranks, team standings and the team MVP are recomputed from the Players that remain.
 */
export function removePlayerFromPodium(
  podium: FinalPodium,
  playerId: string,
  remainingPlayers: Player[],
  teams: Team[],
): FinalPodium {
  if (!podium.finalStandings.some((standing) => standing.playerId === playerId)) return podium;
  const kept = podium.finalStandings.filter((standing) => standing.playerId !== playerId);
  // The standings carry no lives, so the places come from the Players, by the same rule that made them.
  const keptIds = new Set(kept.map((standing) => standing.playerId));
  const ranks = new Map(rankPlayers(remainingPlayers.filter((player) => keptIds.has(player.id))).map((player) => [player.id, player.rank]));
  const finalStandings = kept.map((standing) => ({ ...standing, rank: ranks.get(standing.playerId) ?? standing.rank }));
  const mvp = podium.mvp?.playerId === playerId
    ? (() => {
      const winner = selectMvp(remainingPlayers);
      return winner ? { playerId: winner.id, nickname: winner.nickname } : null;
    })()
    : podium.mvp;
  return {
    finalStandings,
    ...(podium.teamStandings ? { teamStandings: rankTeams(teams, remainingPlayers) } : {}),
    mvp,
  };
}
