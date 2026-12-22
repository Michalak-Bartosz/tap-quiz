/**
 * Post-game summary of the Players and Teams, derived purely from the Host's
 * round history (same source as quizStats). No I/O, no React.
 */
import { rankPlayers, rankTeams, type Player, type RoomSnapshot, type Team } from '../domain';

export type PlayerSummary = {
  id: string;
  nickname: string;
  teamId?: string;
  rank: number;
  score: number;
  /** Questions this Player was part of. */
  played: number;
  correct: number;
  /** Share of played questions answered correctly, 0..1. */
  accuracy: number;
  /** Mean seconds to a correct answer; null without a timed correct answer. */
  avgCorrectTimeSec: number | null;
  fastestSec: number | null;
  /** Longest run of correct answers, in question order. */
  bestStreak: number;
};

export type TeamSummary = {
  id: string;
  rank: number;
  averageScore: number;
  totalScore: number;
  members: number;
  correct: number;
  played: number;
  accuracy: number;
  avgCorrectTimeSec: number | null;
};

export type PlayerHighlights = {
  /** Quickest on average among those with at least two timed correct answers. */
  fastest: PlayerSummary | null;
  mostAccurate: PlayerSummary | null;
  longestStreak: PlayerSummary | null;
};

export type PlayerStats = { players: PlayerSummary[]; teams: TeamSummary[]; highlights: PlayerHighlights };

const MIN_STREAK_TO_MENTION = 3;
const round1 = (value: number) => Math.round(value * 10) / 10;
const round3 = (value: number) => Math.round(value * 1000) / 1000;
const mean = (values: number[]) => (values.length ? round1(values.reduce((a, b) => a + b, 0) / values.length / 1000) : null);

export function buildPlayerStats(snapshot: Pick<RoomSnapshot, 'players' | 'teams' | 'teamMode' | 'history'>): PlayerStats {
  // On the buzzer only the Players who took the floor played the question: the others neither missed it nor broke their streak.
  const history = [...(snapshot.history ?? [])].sort((a, b) => a.questionIndex - b.questionIndex)
    .map((record) => record.attempts ? { ...record, results: record.results.filter((item) => item.answered) } : record);
  const players: PlayerSummary[] = rankPlayers(snapshot.players as Player[]).map((person) => {
    const results = history.flatMap((record) => record.results.filter((item) => item.playerId === person.id));
    const correctTimes = results.flatMap((item) => (item.correct && item.elapsedMs !== undefined ? [item.elapsedMs] : []));
    let run = 0;
    let bestStreak = 0;
    for (const item of results) {
      run = item.correct ? run + 1 : 0;
      bestStreak = Math.max(bestStreak, run);
    }
    const correct = results.filter((item) => item.correct).length;
    return {
      id: person.id,
      nickname: person.nickname,
      ...(person.teamId ? { teamId: person.teamId } : {}),
      rank: person.rank ?? 0,
      score: person.score,
      played: results.length,
      correct,
      accuracy: results.length ? round3(correct / results.length) : 0,
      avgCorrectTimeSec: mean(correctTimes),
      fastestSec: correctTimes.length ? round1(Math.min(...correctTimes) / 1000) : null,
      bestStreak,
    };
  });

  const teams: TeamSummary[] = snapshot.teamMode
    ? rankTeams(snapshot.teams as Team[], snapshot.players)
      .filter((standing) => standing.membersCount > 0)
      .map((standing) => {
        const ids = new Set(snapshot.players.filter((person) => person.teamId === standing.team.id).map((person) => person.id));
        const results = history.flatMap((record) => record.results.filter((item) => ids.has(item.playerId)));
        const correct = results.filter((item) => item.correct).length;
        return {
          id: standing.team.id,
          rank: standing.rank,
          averageScore: standing.averageScore,
          totalScore: standing.totalScore,
          members: standing.membersCount,
          correct,
          played: results.length,
          accuracy: results.length ? round3(correct / results.length) : 0,
          avgCorrectTimeSec: mean(results.flatMap((item) => (item.correct && item.elapsedMs !== undefined ? [item.elapsedMs] : []))),
        };
      })
    : [];

  // A highlight is only worth showing when it singles somebody out.
  const unique = <T extends number>(pool: PlayerSummary[], pick: (p: PlayerSummary) => T, best: 'min' | 'max'): PlayerSummary | null => {
    if (pool.length < 2) return null;
    const top = pool.reduce((a, b) => ((best === 'max' ? pick(b) > pick(a) : pick(b) < pick(a)) ? b : a));
    return pool.filter((p) => pick(p) === pick(top)).length === 1 ? top : null;
  };
  const timed = players.filter((p) => p.avgCorrectTimeSec !== null && p.correct >= 2);
  return {
    players,
    teams,
    highlights: {
      fastest: unique(timed, (p) => p.avgCorrectTimeSec as number, 'min'),
      mostAccurate: unique(players.filter((p) => p.played > 0), (p) => p.accuracy, 'max'),
      longestStreak: (() => {
        const top = unique(players, (p) => p.bestStreak, 'max');
        return top && top.bestStreak >= MIN_STREAK_TO_MENTION ? top : null;
      })(),
    },
  };
}
