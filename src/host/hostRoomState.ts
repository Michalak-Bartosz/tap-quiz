import { localizeQuiz, removePlayerFromPodium, resolveQuizLanguage, type RoomSnapshot } from '../domain';
import { countRoundAnswers } from '../game/roomSnapshots';
import { applyRoomOptionsToQuiz } from '../game/roomOptions';
import { makeTeams } from '../app/teams';
import type { SavedHostSession } from '../app/types';
import { pauseForRestore } from '../round/pauseRound';

type NewRoomSettings = Pick<RoomSnapshot, 'teamMode' | 'teamAssignment' | 'scoringMode' | 'options' | 'playerLanguage'> & {
  quiz: RoomSnapshot['quiz'];
  roomLanguage: Parameters<typeof resolveQuizLanguage>[1];
  teamCount: number;
};

const offline = (players: RoomSnapshot['players']) => players.map((person) => ({ ...person, connected: false }));

/** The Room as the Host opens it: a fresh lobby, or the saved one with every Player offline, an interrupted clip pending and a running clock paused. */
export function initialHostSnapshot(restored: SavedHostSession | undefined, settings: NewRoomSettings, now = Date.now()): RoomSnapshot {
  if (restored) {
    // Requests to join belong to connections that are gone: the phones ask again by themselves, under the same names.
    const snapshot: RoomSnapshot = { ...restored.snapshot, ...(restored.snapshot.pendingJoins ? { pendingJoins: [] } : {}) };
    if (snapshot.phase !== 'QUESTION_ACTIVE') return { ...snapshot, players: offline(snapshot.players) };
    // A clip cut off by the reload has to be played again, and the clock waits for it.
    const clipWaits = snapshot.audioClipActive === true || snapshot.clipPending === true;
    const room = { ...snapshot, players: offline(snapshot.players), ...(clipWaits ? { audioClipActive: false, clipPending: true, endsAt: undefined } : {}) };
    return pauseForRestore(room, Math.min(restored.lastActiveTimestamp, now), now);
  }
  const { quiz, roomLanguage, teamCount, ...rest } = settings;
  return {
    phase: 'LOBBY',
    quiz: applyRoomOptionsToQuiz(localizeQuiz(quiz, resolveQuizLanguage(quiz, roomLanguage)), rest.options!),
    questionIndex: 0,
    players: [],
    teams: rest.teamMode ? makeTeams(teamCount) : [],
    ...rest,
    roundAnswers: 0,
  };
}

/**
 * The Room set up for another game with the same Players: back in the lobby, scores, lives and answers cleared, the
 * questions reshuffled the way the Room's rules ask. Teams and who sits in them stay; whoever left is gone.
 */
export function rematchSnapshot(snapshot: RoomSnapshot, random: () => number = Math.random): RoomSnapshot {
  const {
    finalPodium: _podium, correctOptionIndex: _correct, endsAt: _endsAt, startTime: _start, answerWindowStartTime: _window,
    audioClipActive: _clip, clipPending: _pending, buzz: _buzz, target: _target, nextTarget: _next, review: _review,
    departed: _departed, ...kept
  } = snapshot;
  return {
    ...kept,
    quiz: snapshot.options ? applyRoomOptionsToQuiz(snapshot.quiz, snapshot.options, random) : snapshot.quiz,
    phase: 'LOBBY',
    questionIndex: 0,
    game: (snapshot.game ?? 0) + 1,
    roundAnswers: 0,
    answers: {},
    history: [],
    podiumReadyEmitted: false,
    players: snapshot.players.filter((person) => !person.left).map(({ lastAnswer: _a, lastAnswerText: _t, lastCorrect: _c, roundScore: _s, roundReactionMs: _r, roundBonus: _b, rank: _k,
      lives: _l, returningLives: _rl, streak: _st, prevRank: _p, teamPoints: _tp, ...person }) => ({ ...person, score: 0, correctAnswers: 0, reactionMs: 0 })),
  };
}

/** The Room without a kicked Player: their answer is gone and so is their place on a final podium. */
export function snapshotWithoutPlayer(snapshot: RoomSnapshot, playerId: string): RoomSnapshot {
  const removed = snapshot.players.find((person) => person.id === playerId);
  const answers = { ...snapshot.answers };
  if (removed) delete answers[removed.token];
  const players = snapshot.players.filter((person) => person.id !== playerId);
  return {
    ...snapshot,
    players,
    answers,
    roundAnswers: countRoundAnswers(players, answers),
    ...(snapshot.finalPodium
      ? { finalPodium: removePlayerFromPodium(snapshot.finalPodium, playerId, players, snapshot.teams) }
      : {}),
  };
}

/** Closing a lobby nobody is in loses nothing; any other Room is closed only after the Host confirms. */
export const closesWithoutAsking = (snapshot: Pick<RoomSnapshot, 'phase' | 'players'>) => snapshot.phase === 'LOBBY' && snapshot.players.length === 0;

/** The screen that shows a Room in this phase (used when the Host reopens a saved Room). */
export function screenForPhase(phase: RoomSnapshot['phase']): 'lobby' | 'podium' | 'summary' | 'question' {
  return phase === 'LOBBY' ? 'lobby' : phase === 'FINAL_PODIUM' ? 'podium' : phase === 'ROUND_SUMMARY' ? 'summary' : 'question';
}
