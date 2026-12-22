import type { RoomConnection } from '../net/p2p';
import {
  answerCount,
  cleanSubmittedText,
  getAnswerSubmissionRejection,
  isAnswerCorrect,
  questionKindOf,
  type BuzzAnswer,
  type Player,
  type RoomSnapshot,
} from '../domain';
import { addRttSample, answerGraceMs } from '../game/answerGrace';
import { isAlive, hasLives, nominationChoices } from '../round/lives';
import { mayNominate } from '../round/rules';
import { addClaim, halfRttMs, openBuzzRound, parseBuzzClaim, settleAt, BUZZ_CLAIM } from '../game/buzzer';
import { answerTimeoutAt, bidRefusal, claimRefusal, isAutoJudgedIn, markFalseStart, placeBid } from '../round/buzzRound';
import { withAllAcceptedAnswers } from '../quiz/translations';
import { removeRoomPlayer } from '../game/roomSnapshots';
import { toJudgeView } from '../round/judgeView';
import { admitReaction, isReactionEmoji, newReactionLimiter, reactionsOpen, type ReactionEmoji } from '../game/reactions';
import { sendSecure } from '../net/transport';
import { admitPlayer, withPlayerAnswer } from './hostJoin';
import type { HostRuntime, WireMessage } from '../app/types';

/** What the Host's message handler needs from the surrounding hook. */
export type HostMessageContext = {
  runtime: HostRuntime;
  key: CryptoKey | null;
  saveSnapshot: (runtime: HostRuntime, next: RoomSnapshot, deferred?: boolean) => void;
  updatePlayerConnections: (runtime: HostRuntime, players: Player[]) => void;
  sendJoinFailure: (connection: RoomConnection, errorCode: string, errorMessage: string, closeAfterSend?: boolean) => void;
  queueJoin: (connection: RoomConnection, message: WireMessage, player: Player) => void;
  completeJoin: (connection: RoomConnection, joined: Player, reconnect: boolean) => void;
  /** Settles the collected buzzer claims `delayMs` from now (the Host hook owns the timer). */
  scheduleBuzzSettle: (runtime: HostRuntime, delayMs: number) => void;
  /** Applies the judge's verdict on the Player who holds the floor (ignored unless it is still current). */
  judgeBuzz: (verdict: 'correct' | 'wrong', answer?: BuzzAnswer) => void;
  /** Shows an accepted reaction on the Host screen. */
  showReaction?: (playerId: string, emoji: ReactionEmoji) => void;
};

/** The id of the Player this connection belongs to, if it has been linked to one. */
function linkedPlayerId(runtime: HostRuntime, connection: RoomConnection): string | undefined {
  for (const [id, linked] of runtime.connections) if (linked === connection) return id;
  return undefined;
}

/** Handles one decoded wire message from a Player's connection to the Host. */
export function handleHostMessage(context: HostMessageContext, connection: RoomConnection, message: WireMessage): void {
  const { runtime, key, saveSnapshot, updatePlayerConnections, sendJoinFailure, queueJoin, completeJoin, scheduleBuzzSettle, judgeBuzz, showReaction } = context;
  if (message.type === 'JUDGE_JOIN') {
    if (typeof message.judgeToken !== 'string' || message.judgeToken !== runtime.judgeToken) {
      sendJoinFailure(connection, 'INVALID_JUDGE', 'This judge link is not valid for the room.', true);
      return;
    }
    runtime.judges.add(connection);
    connection.on('close', () => runtime.judges.delete(connection));
    void sendSecure(connection, { type: 'JUDGE_STATE', view: toJudgeView(runtime.snapshot) }, key, runtime.peer.id);
    return;
  }
  if (message.type === 'JUDGE_VERDICT') {
    const buzz = runtime.snapshot.buzz;
    // Only a connection that joined as the judge, and only for the attempt it was looking at.
    if (!runtime.judges.has(connection) || !buzz || buzz.step !== 'HELD') return;
    if (message.questionIndex !== runtime.snapshot.questionIndex || message.attempt !== buzz.attempt) return;
    if (message.verdict === 'correct' || message.verdict === 'wrong') judgeBuzz(message.verdict);
    return;
  }
  if (message.type === 'JOIN' || message.type === 'RECONNECT') {
    // One connection is one Player: a repeated JOIN/RECONNECT (double tap, retry on a slow link) must not create a
    // second Player or a second pending request that share this connection.
    const linkedId = linkedPlayerId(runtime, connection);
    const isPending = [...runtime.pendingJoins.values()].some((entry) => entry.connection === connection);
    if (isPending || linkedId !== undefined || runtime.judges.has(connection)) return;
    const decision = admitPlayer(runtime.snapshot, message);
    if (!decision.ok) {
      sendJoinFailure(connection, decision.errorCode, decision.errorMessage, decision.closeAfterSend);
      return;
    }
    const alreadyApproved = runtime.approvedJoins?.has(connection) === true;
    if (message.type === 'JOIN' && runtime.snapshot.options?.manualApproval && !alreadyApproved) {
      queueJoin(connection, message, decision.player);
      return;
    }
    runtime.approvedJoins?.delete(connection);
    completeJoin(connection, decision.player, message.type === 'RECONNECT');
    return;
  }
  if (message.type === 'PONG') {
    const playerId = linkedPlayerId(runtime, connection);
    if (playerId === undefined) return;
    const receivedAt = Date.now();
    runtime.lastPong.set(playerId, receivedAt);
    // The Player echoes the Host's own timestamp, so the round trip is measured on the Host's clock alone.
    if (typeof message.timestamp === 'number') {
      runtime.rttSamples ??= new Map();
      runtime.rttSamples.set(playerId, addRttSample(runtime.rttSamples.get(playerId), receivedAt - message.timestamp));
    }
    const player = runtime.snapshot.players.find((person) => person.id === playerId);
    if (player && !player.connected) {
      updatePlayerConnections(runtime, runtime.snapshot.players.map((person) =>
        person.id === playerId ? { ...person, connected: true } : person));
    }
    return;
  }
  if (message.type === 'TEAM_CHANGE') {
    const playerId = linkedPlayerId(runtime, connection);
    if (playerId === undefined) return;
    const player = runtime.snapshot.players.find((person) =>
      person.id === playerId && person.token === message.sessionToken);
    const targetTeam = runtime.snapshot.teams.find((team) => team.id === message.teamId);
    if (runtime.snapshot.phase !== 'LOBBY') {
      void sendSecure(connection, {
        type: 'TEAM_CHANGE_ACK',
        success: false,
        errorCode: 'LOBBY_LOCKED',
      }, key, runtime.peer.id);
      return;
    }
    if (!runtime.snapshot.teamMode || !player || !targetTeam) {
      void sendSecure(connection, {
        type: 'TEAM_CHANGE_ACK',
        success: false,
        errorCode: 'INVALID_TEAM',
      }, key, runtime.peer.id);
      return;
    }
    if (player.teamId !== targetTeam.id) {
      saveSnapshot(runtime, {
        ...runtime.snapshot,
        players: runtime.snapshot.players.map((person) =>
          person.id === player.id ? { ...person, teamId: targetTeam.id } : person),
      });
    }
    void sendSecure(connection, {
      type: 'TEAM_CHANGE_ACK',
      success: true,
    }, key, runtime.peer.id);
    return;
  }
  if (message.type === 'SUBMIT_ANSWER' && runtime.snapshot.buzz) {
    // On a buzzer question only the Player who holds the floor answers, and the app judges it at once.
    const playerId = linkedPlayerId(runtime, connection);
    const { snapshot: current } = runtime;
    const question = current.quiz.questions[current.questionIndex];
    const buzz = current.buzz;
    if (playerId === undefined || !buzz || buzz.step !== 'HELD' || buzz.holder !== playerId || !question || !isAutoJudgedIn(current)) return;
    if (message.questionIndex !== current.questionIndex || typeof message.selectedOption !== 'number') return;
    const isText = questionKindOf(question) === 'TEXT';
    const text = isText ? cleanSubmittedText(message.text) : null;
    if (isText ? text === null : !Number.isInteger(message.selectedOption) || message.selectedOption < 0 || message.selectedOption >= answerCount(question)) return;
    const correct = isAnswerCorrect(withAllAcceptedAnswers(current.quiz, question), message.selectedOption, text ?? undefined);
    // The Host's timer closes a late answer; this catches one that arrives while a throttled tab has not run it yet.
    const timeout = answerTimeoutAt(current, answerGraceMs(runtime.rttSamples?.get(playerId)));
    const late = timeout !== null && Date.now() > timeout;
    judgeBuzz(correct && !late ? 'correct' : 'wrong', { option: message.selectedOption, ...(text !== null ? { text } : {}) });
    return;
  }
  if (message.type === 'SUBMIT_ANSWER') {
    const playerId = linkedPlayerId(runtime, connection);
    // Single delivery: only the picked Player answers.
    if (runtime.snapshot.target && playerId !== runtime.snapshot.target) return;
    // With lives, a Player who is out only watches.
    if (hasLives(runtime.snapshot) && !isAlive(runtime.snapshot.players.find((person) => person.id === playerId) ?? { lives: 0 })) return;
    const q = runtime.snapshot.quiz.questions[runtime.snapshot.questionIndex];
    if (playerId === undefined) return;
    const rejection = getAnswerSubmissionRejection({
      phase: runtime.snapshot.phase,
      questionIndex: runtime.snapshot.questionIndex,
      submittedQuestionIndex: message.questionIndex,
      selectedOption: message.selectedOption,
      optionCount: answerCount(q),
      now: Date.now(),
      endsAt: runtime.snapshot.endsAt,
      audioClipActive: runtime.snapshot.audioClipActive,
      paused: runtime.snapshot.pausedAt !== undefined,
      startTime: runtime.snapshot.startTime,
      graceMs: answerGraceMs(runtime.rttSamples?.get(playerId)),
    });
    const closedForThisQuestion = rejection === 'answer-window-closed' ||
      (rejection === 'inactive-round' && runtime.snapshot.phase === 'ROUND_SUMMARY' &&
        message.questionIndex === runtime.snapshot.questionIndex);
    if (closedForThisQuestion) {
      // Tell the phone, otherwise a too-late tap looks like it was sent.
      void sendSecure(connection, { type: 'ANSWER_REJECTED', questionIndex: message.questionIndex, reason: 'TOO_LATE' }, key, runtime.peer.id);
      return;
    }
    if (rejection === 'stale-question') {
      console.warn('Ignored an answer for a stale question.');
      return;
    }
    if (rejection === 'invalid-option') {
      console.warn('Ignored an answer with an invalid option index.');
      return;
    }
    if (rejection) return;
    const option = message.selectedOption;
    if (typeof option !== 'number') return;
    const isTextQuestion = questionKindOf(q) === 'TEXT';
    const text = isTextQuestion ? cleanSubmittedText(message.text) : null;
    if (isTextQuestion && text === null) {
      console.warn('Ignored a text answer that is empty or too long.');
      return;
    }
    const linkedPerson = runtime.snapshot.players.find((person) => person.id === playerId);
    if (!linkedPerson) return;
    const previous = runtime.snapshot.answers?.[linkedPerson.token];
    // The Host may allow only the first answer to count: later ones are ignored.
    if (previous && runtime.snapshot.options?.lockAnswerAfterFirstChoice) return;
    if (previous?.selectedOption === option && previous.text === (text ?? undefined)) return;
    const next = withPlayerAnswer(runtime.snapshot, linkedPerson, option,
      // The time used for scoring never goes past the question's limit, however much grace the Player got.
      runtime.snapshot.endsAt === undefined || runtime.snapshot.audioClipActive ? Date.now() : Math.min(Date.now(), runtime.snapshot.endsAt), text ?? undefined);
    saveSnapshot(runtime, next, true);
  }
  if (message.type === 'BID') {
    const playerId = linkedPlayerId(runtime, connection);
    const snapshot = runtime.snapshot;
    const seconds = message.seconds;
    if (playerId === undefined || typeof seconds !== 'number' || message.questionIndex !== snapshot.questionIndex) return;
    if (bidRefusal(snapshot, playerId, seconds, Date.now()) !== null) return;
    saveSnapshot(runtime, placeBid(snapshot, playerId, seconds, Date.now()), true);
    return;
  }
  if (message.type === 'REACT') {
    const playerId = linkedPlayerId(runtime, connection);
    if (playerId === undefined || !isReactionEmoji(message.emoji) || !reactionsOpen(runtime.snapshot)) return;
    runtime.reactionLimiter ??= newReactionLimiter();
    if (admitReaction(runtime.reactionLimiter, playerId, Date.now())) showReaction?.(playerId, message.emoji);
    return;
  }
  if (message.type === 'NOMINATE') {
    const playerId = linkedPlayerId(runtime, connection);
    const snapshot = runtime.snapshot;
    if (playerId === undefined || message.questionIndex !== snapshot.questionIndex || !mayNominate(snapshot, playerId)) return;
    const chosen = message.targetId;
    if (typeof chosen !== 'string' || !nominationChoices(snapshot.players, playerId).some((person) => person.id === chosen)) return;
    saveSnapshot(runtime, { ...snapshot, nextTarget: chosen }, true);
    return;
  }
  if (message.type === BUZZ_CLAIM) {
    const playerId = linkedPlayerId(runtime, connection);
    const claim = parseBuzzClaim(message);
    const snapshot = runtime.snapshot;
    if (playerId === undefined || !claim || claim.questionIndex !== snapshot.questionIndex || !snapshot.buzz) return;
    if (claim.attempt !== snapshot.buzz.attempt) return;
    const receivedAt = Date.now();
    const refusal = claimRefusal(snapshot, playerId, receivedAt, answerGraceMs(runtime.rttSamples?.get(playerId)));
    if (refusal === 'reading') saveSnapshot(runtime, markFalseStart(snapshot, playerId, receivedAt), true);
    if (refusal !== null) return;
    const person = snapshot.players.find((candidate) => candidate.id === playerId);
    if (!person) return;
    const round = runtime.buzzRound?.attempt === snapshot.buzz.attempt && runtime.buzzRound.questionIndex === snapshot.questionIndex
      ? runtime.buzzRound
      : { ...openBuzzRound(snapshot.buzz.attempt, snapshot.buzz.blocked), questionIndex: snapshot.questionIndex };
    const added = addClaim(round, {
      playerId, attempt: claim.attempt, receivedAt, travelMs: halfRttMs(runtime.rttSamples?.get(playerId)), score: person.score,
    });
    if ('refused' in added) return;
    runtime.buzzRound = { ...added.round, questionIndex: snapshot.questionIndex };
    const at = settleAt(runtime.buzzRound);
    if (at !== null) scheduleBuzzSettle(runtime, Math.max(0, at - receivedAt));
    return;
  }
  if (message.type === 'LEAVE') {
    const playerId = linkedPlayerId(runtime, connection);
    if (playerId === undefined) return;
    const activePlayer = runtime.snapshot.players.find((person) => person.id === playerId);
    if (!activePlayer || message.sessionToken !== activePlayer.token) return;
    runtime.connections.delete(playerId);
    runtime.lastPong.delete(playerId);
    saveSnapshot(runtime, removeRoomPlayer(runtime.snapshot, playerId), true);
    connection.close();
  }
}
