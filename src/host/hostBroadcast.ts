import { questionSlotCount, rankPlayers, rankTeams, type RoomSnapshot } from '../domain';
import { roundSpeedBonus, toPlayerSnapshot } from '../game/roomSnapshots';
import { toJudgeView } from '../round/judgeView';
import type { scoreRound } from '../round/scoreRound';
import { sendSecure } from '../net/transport';
import { teamCountsOf } from './hostJoin';
import type { HostSync } from './hostSync';
import type { HostRuntime } from '../app/types';

/** Everything the Host sends to Players and judges, kept out of the React hook so the hook only decides when to send. */

const send = (runtime: HostRuntime, connection: Parameters<typeof sendSecure>[0], message: unknown) =>
  sendSecure(connection, message, runtime.key, runtime.peer.id);

/** The judge's phone gets what it needs to hear the answer and decide; it is not a Player and receives no Player snapshot. */
export function pushJudgeState(runtime: HostRuntime): void {
  if (runtime.judges.size === 0) return;
  const view = toJudgeView(runtime.snapshot);
  for (const connection of runtime.judges) {
    if (connection.open) void send(runtime, connection, { type: 'JUDGE_STATE', view });
  }
}

/** Sends each connected Player their own snapshot, skipping Players whose view did not change. */
export function broadcastPlayerStates(runtime: HostRuntime, sync: HostSync): void {
  const previous = sync.base ?? runtime.snapshot;
  sync.base = undefined;
  const next = runtime.snapshot;
  pushJudgeState(runtime);
  for (const [playerId, connection] of runtime.connections) {
    const connectedPlayer = next.players.find((person) => person.id === playerId);
    const playerSnapshot = connectedPlayer ? toPlayerSnapshot(next, connectedPlayer.token) : null;
    if (!connectedPlayer || !playerSnapshot) continue;
    const serialized = JSON.stringify(playerSnapshot);
    if (sync.lastSent.get(playerId) !== serialized) {
      sync.lastSent.set(playerId, serialized);
      void send(runtime, connection, { type: 'STATE', snapshot: playerSnapshot });
    }
    const oldPlayer = previous.players.find((person) => person.id === playerId);
    const oldTeam = previous.teams.find((team) => team.id === oldPlayer?.teamId);
    const newTeam = next.teams.find((team) => team.id === connectedPlayer.teamId);
    if (next.teamMode && connectedPlayer.teamId && newTeam &&
      (oldPlayer?.teamId !== connectedPlayer.teamId || oldTeam?.name !== newTeam.name || oldTeam?.color !== newTeam.color)) {
      const standing = rankTeams(next.teams, next.players).find((item) => item.team.id === newTeam.id);
      void send(runtime, connection, {
        type: 'TEAM_ASSIGNMENT_UPDATE',
        teamId: newTeam.id,
        teamName: newTeam.name,
        teamColor: newTeam.color,
        ...(standing ? { teamScore: standing.score, teamRank: standing.rank } : {}),
      });
    }
  }
  if (runtime.teamWatchers?.size) {
    const counts = teamCountsOf(next);
    const serialized = JSON.stringify(counts);
    for (const [connection, last] of runtime.teamWatchers) {
      if (last === serialized) continue;
      runtime.teamWatchers.set(connection, serialized);
      void send(runtime, connection, { type: 'TEAM_COUNTS', teams: next.teams, teamCounts: counts });
    }
  }
}

/** After a round is scored: each Player hears the answer, their own result and, after the last question, the podium. */
export function sendRoundResults(runtime: HostRuntime, scored: ReturnType<typeof scoreRound>): void {
  const { correctOptionIndex, correctText, finalPodium, next } = scored;
  const rankedUpdatedPlayers = rankPlayers(next.players);
  for (const [playerId, connection] of runtime.connections) {
    const person = rankedUpdatedPlayers.find((candidate) => candidate.id === playerId);
    if (!person) continue;
    void send(runtime, connection, {
      type: 'TIME_UP',
      correctOption: correctOptionIndex,
      ...(correctText !== null ? { correctText } : {}),
    });
    const teamStanding = runtime.snapshot.teamMode
      ? rankTeams(runtime.snapshot.teams, rankedUpdatedPlayers).find((standing) => standing.team.id === person.teamId)
      : undefined;
    void send(runtime, connection, {
      type: 'SCORE_UPDATE',
      phase: 'ROUND_SUMMARY',
      currentScore: person.score,
      rank: person.rank,
      ...(teamStanding ? { teamScore: teamStanding.score, teamRank: teamStanding.rank } : {}),
      isCorrect: person.lastCorrect === true,
      // Somebody else was asked, or this Player never buzzed in: neither right nor wrong.
      ...(person.lastCorrect === undefined ? { tookPart: false } : {}),
      scoreGained: person.roundScore ?? 0,
      ...(person.roundBonus ? { bonus: person.roundBonus } : {}),
      ...(person.lastCorrect === true && (person.roundReactionMs ?? 0) > 0 ? { answerTimeMs: person.roundReactionMs } : {}),
      ...(person.lastCorrect === true ? { speedBonus: roundSpeedBonus(runtime.snapshot, person) } : {}),
      correctAnswersCount: person.correctAnswers,
      totalQuestions: runtime.snapshot.quiz.questions.length,
      ...(person.streak !== undefined ? { streak: person.streak } : {}),
      ...(person.prevRank !== undefined ? { prevRank: person.prevRank } : {}),
    });
    if (finalPodium) void send(runtime, connection, { type: 'PODIUM_READY', ...finalPodium });
  }
}

export function sendQuestionStart(runtime: HostRuntime, questionIndex: number, startTime: number, hasAudioClip: boolean): void {
  const question = runtime.snapshot.quiz.questions[questionIndex];
  for (const connection of runtime.connections.values()) {
    void send(runtime, connection, {
      type: 'QUESTION_START',
      questionIndex,
      timeLimit: question.timeLimit,
      optionsCount: questionSlotCount(question),
      startTime,
      ...(hasAudioClip ? { audioClipDurationSec: question.audioDurationSec ??
        (question.audioEndSec !== undefined ? question.audioEndSec - question.audioStartSec : undefined) } : {}),
    });
  }
}

export function sendAudioClipEnded(runtime: HostRuntime, next: RoomSnapshot): void {
  const question = next.quiz.questions[next.questionIndex];
  for (const connection of runtime.connections.values()) {
    void send(runtime, connection, {
      type: 'AUDIO_CLIP_ENDED',
      questionIndex: next.questionIndex,
      answerWindowStartTime: next.answerWindowStartTime,
      timeLimit: question.timeLimit,
      endsAt: next.endsAt,
    });
  }
}

/** Tells everyone, including judges and Players still waiting for approval, that the Host ended the room. Resolves once all sends settled. */
export function announceRoomEnded(runtime: HostRuntime): Promise<unknown> {
  const waiting = [...runtime.pendingJoins.values()].map((entry) => entry.connection);
  return Promise.allSettled([...runtime.connections.values(), ...waiting, ...runtime.judges].map((connection) =>
    send(runtime, connection, { type: 'SESSION_ENDED', reason: 'HOST_ENDED_EARLY' })));
}

export function sendReplaced(runtime: HostRuntime, connection: Parameters<typeof sendSecure>[0]): Promise<void> {
  return send(runtime, connection, { type: 'SESSION_REPLACED' });
}

export function sendKick(runtime: HostRuntime, connection: Parameters<typeof sendSecure>[0]): Promise<void> {
  return send(runtime, connection, { type: 'KICK' });
}
