import type { RoomPeer } from '../net/p2p';
import { finalPodiumSchema, playerRoomSnapshotSchema, questionSlotCount, type PlayerRoomSnapshot, type Team } from '../domain';
import { applyFinalPodiumToPlayerSnapshot } from '../game/roomSnapshots';
import { sendSecure } from '../net/transport';
import { screenForPlayerPhase } from '../app/screens';
import { clearPlayerSession, persistPlayerSnapshot, readSavedFinalSnapshot, readSavedPlayer, rememberNickname, writePlayerSession } from '../app/storage';
import { clearRoomAccessFromUrl } from '../app/roomUrl';
import { answerToResend } from './unconfirmedAnswer';
import type { PlayerRuntime, SavedPlayerSession, WireMessage } from '../app/types';
import type { AppState } from '../app/useAppState';

/** The connection-specific values a Player message handler needs on top of the app state. */
export type PlayerMessageContext = Pick<AppState, 'screen' | 'clearRejectedPlayerSession' | 'pendingRoundRef' | 'setPlayerConnectionState' | 'setSnapshot' | 'playerRef' | 'setPlayerBusy' | 'setScreen' | 'setJoinError' | 'teamChangeTimerRef' | 'snapshot' | 'setSelectedTeamId' | 'setSavedPlayerAtStart' | 'setJoinTeams' | 'clockOffsetRef' | 'setSelectedOption' | 'setPlayerError' | 'setJoinTeamCounts' | 'playerReconnectEnabledRef' | 'setTeamChangeError' | 'setTeamChangeBusy' | 'setSelectedText' | 'setPlayerToken' | 'setJoinPending' | 'reconnectAttemptsRef' | 'setNotice' | 't'> & {
  existingSession: SavedPlayerSession | null;
  connection: PlayerRuntime['connection'];
  peer: RoomPeer;
  runtime: PlayerRuntime;
  key: CryptoKey | null;
  keyText: string;
  id: string;
  commitPendingRound: () => void;
  retryPlayerConnection: () => void;
  clearHandshakeTimer: () => void;
};

/** The podium, or the last result that already carries it. */
const gameIsOver = (state: PlayerRoomSnapshot) => state.phase === 'FINAL_PODIUM' || (state.phase === 'ROUND_SUMMARY' && Boolean(state.finalPodium));

const atPodium = (state: PlayerRoomSnapshot): PlayerRoomSnapshot => ({ ...state, phase: 'FINAL_PODIUM', uiPhase: 'FINAL_PODIUM' });

/** Handles one decoded wire message the Host sent to this Player. */
export function handlePlayerMessage(ctx: PlayerMessageContext, message: WireMessage): void {
  const { screen, clearRejectedPlayerSession, pendingRoundRef, setPlayerConnectionState, setSnapshot, playerRef, setPlayerBusy, setScreen, setJoinError, teamChangeTimerRef, snapshot, setSelectedTeamId, setSavedPlayerAtStart, setJoinTeams, clockOffsetRef, setSelectedOption, setPlayerError, setJoinTeamCounts, playerReconnectEnabledRef, setTeamChangeError, setTeamChangeBusy, setSelectedText, setPlayerToken, setJoinPending, reconnectAttemptsRef, setNotice, t, existingSession, connection, peer, runtime, key, keyText, id, commitPendingRound, retryPlayerConnection, clearHandshakeTimer } = ctx;
  // While the Host holds the request, a reload of this tab must not lose it.
  const setAwaitingHost = (awaitingHost: boolean) => {
    const saved = readSavedPlayer();
    if (saved && !saved.token && Boolean(saved.awaitingHost) !== awaitingHost) writePlayerSession({ ...saved, awaitingHost });
  };
  if (message.type === 'JOIN_PENDING') {
    clearHandshakeTimer();
    setAwaitingHost(true);
    setJoinPending(true);
    return;
  }
  if (message.type === 'JOIN_ACK' && message.success === false) {
    clearHandshakeTimer();
    const errorCode = typeof message.errorCode === 'string' ? message.errorCode : 'SESSION_NOT_FOUND';
    const teams = message.roomConfig && typeof message.roomConfig === 'object' &&
      'teams' in message.roomConfig && Array.isArray(message.roomConfig.teams)
      ? message.roomConfig.teams.filter((team): team is Team =>
        Boolean(team && typeof team === 'object' && 'id' in team && typeof team.id === 'string' &&
          'name' in team && typeof team.name === 'string' && 'color' in team && typeof team.color === 'string'))
      : [];
    const teamCounts: Record<string, number> = {};
    if (message.roomConfig && typeof message.roomConfig === 'object' &&
      'teamCounts' in message.roomConfig && Array.isArray(message.roomConfig.teamCounts)) {
      for (const entry of message.roomConfig.teamCounts) {
        if (entry && typeof entry === 'object' && 'teamId' in entry &&
          typeof entry.teamId === 'string' && 'count' in entry &&
          typeof entry.count === 'number' && Number.isInteger(entry.count) && entry.count >= 0) {
          teamCounts[entry.teamId] = entry.count;
        }
      }
    }
    if (message.retryable === true) {
      setJoinError({ kind: 'protocol', code: errorCode });
      playerRef.current = null;
      retryPlayerConnection();
      connection.close();
      peer?.destroy();
      return;
    }
    setAwaitingHost(errorCode === 'TEAM_SELECTION_REQUIRED');
    if (errorCode === 'TEAM_SELECTION_REQUIRED' && teams.length > 0) {
      setJoinPending(false);
      setJoinError(null);
      setJoinTeams(teams);
      setJoinTeamCounts(teamCounts);
      setSelectedTeamId('');
      setPlayerBusy(false);
      setPlayerConnectionState('disconnected');
      return;
    }
    setJoinError({ kind: 'protocol', code: errorCode });
    setPlayerBusy(false);
    setPlayerConnectionState('disconnected');
    const saved = readSavedPlayer();
    clearRejectedPlayerSession(errorCode, message.retryable === true);
    // The Host no longer knows this Player (removed while the phone was away): the game screens lead nowhere now. A finished
    // game keeps its podium. (`screen` here is the one the connection was opened on, so it cannot be asked.)
    if (errorCode === 'SESSION_NOT_FOUND' && !saved?.finalPodiumSnapshot && !saved?.playerSnapshot?.finalPodium) {
      playerReconnectEnabledRef.current = false;
      setPlayerToken('');
      setSnapshot(null);
      setScreen('join');
    }
    playerRef.current = null;
    connection.close();
    peer?.destroy();
    return;
  }
  if (message.type === 'JOIN_ACK' && message.success === true && message.playerSnapshot) {
    const parsedSnapshot = playerRoomSnapshotSchema.safeParse(message.playerSnapshot);
    if (!parsedSnapshot.success) {
      console.warn('Ignored an invalid player snapshot.', parsedSnapshot.error);
      return;
    }
    clearHandshakeTimer();
    reconnectAttemptsRef.current = 0;
    const token = String(message.sessionToken ?? existingSession?.token ?? '');
    // The Host stays on the last result after the game; a Player who has opened the podium stays on it.
    const openedPodium = Boolean(existingSession?.finalPodiumSnapshot) && gameIsOver(parsedSnapshot.data);
    const received = openedPodium ? atPodium(parsedSnapshot.data) : parsedSnapshot.data;
    const session: SavedPlayerSession = {
      roomId: id,
      token,
      sessionKey: keyText || null,
      // The Host's answer, not the name typed first: it can change while the Player picks a team on the same connection.
      nickname: parsedSnapshot.data.self.nickname,
      pendingJoin: false,
      playerSnapshot: received,
      ...(openedPodium ? { finalPodiumSnapshot: received } : {}),
    };
    writePlayerSession(session);
    rememberNickname(session.nickname ?? '');
    setSavedPlayerAtStart(session);
    clearRoomAccessFromUrl();
    setPlayerToken(token);
    let next = received;
    if (next.phase === 'FINAL_PODIUM' && existingSession?.playerSnapshot?.finalPodium &&
      existingSession.playerSnapshot.uiPhase !== 'FINAL_PODIUM' && !existingSession.finalPodiumSnapshot) {
      next = { ...next, phase: 'ROUND_SUMMARY', uiPhase: 'ROUND_RESULT' };
    }
    setSnapshot(next);
    setPlayerConnectionState('connected');
    pendingRoundRef.current = null;
    const target = screenForPlayerPhase(next.phase);
    setScreen(target);
    setPlayerBusy(false);
    // An answer tapped while the old connection was already dead never reached the Host: send it again.
    const owed = answerToResend(next);
    if (owed) {
      void sendSecure(connection, {
        type: 'SUBMIT_ANSWER',
        questionIndex: owed.questionIndex,
        selectedOption: owed.option,
        ...(owed.text !== undefined ? { text: owed.text } : {}),
        clientTimestamp: Date.now(),
      }, key, peer.id);
    }
    setSelectedOption(owed ? owed.option : next.self.lastAnswer ?? null);
    setSelectedText(owed ? owed.text ?? '' : next.self.lastAnswerText ?? '');
    return;
  }
  if (message.type === 'STATE' && message.snapshot) {
    const parsedSnapshot = playerRoomSnapshotSchema.safeParse(message.snapshot);
    if (!parsedSnapshot.success) {
      console.warn('Ignored an invalid player state snapshot.', parsedSnapshot.error);
      return;
    }
    let next = parsedSnapshot.data;
    setPlayerConnectionState(next.self.connected ? 'connected' : 'reconnecting');
    let savedSession = readSavedPlayer();
    // The Host started another game with the same Players, or a correction reopened this one: the podium saved earlier is no
    // longer this Player's place to return to.
    if (!gameIsOver(next) && savedSession?.finalPodiumSnapshot) {
      const { finalPodiumSnapshot: _finished, ...rest } = savedSession;
      savedSession = rest;
      writePlayerSession(rest);
      sessionStorage.removeItem('tapquiz_final_podium_snapshot');
      pendingRoundRef.current = null;
    }
    const keepFinalResult = next.phase === 'FINAL_PODIUM' && screen === 'playerResult' &&
      !savedSession?.finalPodiumSnapshot && Boolean(savedSession?.playerSnapshot?.finalPodium);
    if (keepFinalResult) next = { ...next, phase: 'ROUND_SUMMARY', uiPhase: 'ROUND_RESULT' };
    const openedPodium = Boolean(savedSession?.finalPodiumSnapshot);
    if (openedPodium) next = atPodium(next);
    persistPlayerSnapshot(next, openedPodium);
    if (keepFinalResult) {
      setSnapshot(next);
      setScreen('playerResult');
      return;
    }
    if (next.phase === 'QUESTION_ACTIVE' &&
      pendingRoundRef.current?.questionIndex !== next.questionIndex) {
      pendingRoundRef.current = null;
    }
    if (next.phase === 'ROUND_SUMMARY') {
      const pending = pendingRoundRef.current?.questionIndex === next.questionIndex
        ? pendingRoundRef.current
        : { questionIndex: next.questionIndex };
      pending.snapshot = next;
      pendingRoundRef.current = pending;
      commitPendingRound();
      return;
    }
    setSnapshot(next);
    setSelectedOption(next.self.lastAnswer ?? null);
    setScreen(screenForPlayerPhase(next.phase));
    return;
  }
  if (message.type === 'QUESTION_START' && Number.isInteger(message.questionIndex) &&
    Number.isFinite(message.timeLimit) && Number(message.timeLimit) > 0 &&
    Number.isFinite(message.startTime) && Number.isInteger(message.optionsCount) &&
    Number(message.optionsCount) > 0) {
    const currentSnapshot = readSavedPlayer()?.playerSnapshot;
    if (!currentSnapshot || currentSnapshot.phase !== 'QUESTION_ACTIVE' ||
      currentSnapshot.questionIndex !== message.questionIndex) return;
    const announced = currentSnapshot.quiz.questions[currentSnapshot.questionIndex];
    if (!announced || questionSlotCount(announced) !== message.optionsCount) {
      console.warn('Ignored question timing with a mismatched option count.');
      return;
    }
    if (currentSnapshot.clipPending || currentSnapshot.audioClipActive) return;
    const startTime = Number(message.startTime);
    const timeLimit = Number(message.timeLimit);
    const parsedSnapshot = playerRoomSnapshotSchema.safeParse({
      ...currentSnapshot,
      startTime,
      answerWindowStartTime: startTime,
      endsAt: startTime + timeLimit * 1000,
      currentQuestion: {
        questionIndex: currentSnapshot.questionIndex,
        startTime,
        timeLimit,
        optionsCount: Number(message.optionsCount),
        audioClipActive: false,
      },
    });
    if (!parsedSnapshot.success) {
      console.warn('Ignored invalid question timing.', parsedSnapshot.error);
      return;
    }
    persistPlayerSnapshot(parsedSnapshot.data);
    setSnapshot(parsedSnapshot.data);
    return;
  }
  if (message.type === 'AUDIO_CLIP_ENDED' && Number.isInteger(message.questionIndex) &&
    Number.isFinite(message.answerWindowStartTime) && Number.isFinite(message.timeLimit) &&
    Number(message.timeLimit) > 0) {
    const currentSnapshot = readSavedPlayer()?.playerSnapshot;
    if (!currentSnapshot || currentSnapshot.phase !== 'QUESTION_ACTIVE' ||
      currentSnapshot.questionIndex !== message.questionIndex) return;
    const answerWindowStartTime = Number(message.answerWindowStartTime);
    const parsedSnapshot = playerRoomSnapshotSchema.safeParse({
      ...currentSnapshot,
      audioClipActive: false,
      clipPending: false,
      answerWindowStartTime,
      // The Host sends the end of the window; when the clock ran from the start of the clip it is later than start + limit.
      endsAt: Number.isFinite(message.endsAt) ? Number(message.endsAt) : answerWindowStartTime + Number(message.timeLimit) * 1000,
      currentQuestion: {
        ...(currentSnapshot.currentQuestion ?? {
          questionIndex: currentSnapshot.questionIndex,
          startTime: currentSnapshot.startTime ?? answerWindowStartTime,
          timeLimit: currentSnapshot.quiz.questions[currentSnapshot.questionIndex].timeLimit,
          optionsCount: questionSlotCount(currentSnapshot.quiz.questions[currentSnapshot.questionIndex]),
        }),
        audioClipActive: false,
        answerWindowStartTime,
        timeLimit: Number(message.timeLimit),
      },
    });
    if (!parsedSnapshot.success) {
      console.warn('Ignored invalid audio clip timing.', parsedSnapshot.error);
      return;
    }
    persistPlayerSnapshot(parsedSnapshot.data);
    setSnapshot(parsedSnapshot.data);
    return;
  }
  if (message.type === 'TEAM_ASSIGNMENT_UPDATE' && typeof message.teamId === 'string' &&
    typeof message.teamName === 'string' && typeof message.teamColor === 'string') {
    const currentSnapshot = readSavedPlayer()?.playerSnapshot;
    if (!currentSnapshot) return;
    const nextTeam: Team = {
      id: message.teamId,
      name: message.teamName,
      color: message.teamColor,
    };
    const teamScore = Number.isFinite(message.teamScore) ? Number(message.teamScore) : currentSnapshot.teamScore;
    const teamRank = Number.isInteger(message.teamRank) ? Number(message.teamRank) : currentSnapshot.teamRank;
    const teams = currentSnapshot.teams.map((team) => team.id === nextTeam.id ? nextTeam : team);
    const self = { ...currentSnapshot.self, teamId: nextTeam.id };
    const players = currentSnapshot.players.map((person) =>
      person.id === self.id ? { ...person, teamId: nextTeam.id } : person);
    const parsedSnapshot = playerRoomSnapshotSchema.safeParse({
      ...currentSnapshot,
      teams,
      players,
      self,
      ...(teamScore !== undefined ? { teamScore } : {}),
      ...(teamRank !== undefined ? { teamRank } : {}),
      teamInfo: {
        teamId: nextTeam.id,
        teamName: nextTeam.name,
        teamColor: nextTeam.color,
        ...(teamScore !== undefined ? { teamScore } : {}),
        ...(teamRank !== undefined ? { teamRank } : {}),
      },
    });
    if (!parsedSnapshot.success) {
      console.warn('Ignored an invalid team update.', parsedSnapshot.error);
      return;
    }
    persistPlayerSnapshot(parsedSnapshot.data);
    setSnapshot(parsedSnapshot.data);
    return;
  }
  if (message.type === 'TEAM_COUNTS' && Array.isArray(message.teams) && Array.isArray(message.teamCounts)) {
    // The Host keeps this Player's connection open while they pick a team: refresh the counts they see.
    const teams = message.teams as Team[];
    const counts: Record<string, number> = {};
    for (const entry of message.teamCounts as Array<{ teamId: string; count: number }>) counts[entry.teamId] = entry.count;
    setJoinTeams(teams);
    setJoinTeamCounts(counts);
    // Teams may differ in size, so a choice stays for as long as its team exists.
    setSelectedTeamId((current) => teams.some((team) => team.id === current) ? current : '');
    return;
  }
  if (message.type === 'TEAM_CHANGE_ACK' && typeof message.success === 'boolean') {
    if (teamChangeTimerRef.current !== null) window.clearTimeout(teamChangeTimerRef.current);
    teamChangeTimerRef.current = null;
    setTeamChangeBusy(false);
    setTeamChangeError(message.success
      ? null
      : message.errorCode === 'LOBBY_LOCKED'
        ? { kind: 'protocol', code: 'LOBBY_LOCKED' }
        : { kind: 'copy', key: 'teamAssignmentUnavailable' });
    return;
  }
  if (message.type === 'TIME_UP' && Number.isInteger(message.correctOption)) {
    const resolvedQuestionIndex = Number.isInteger(message.questionIndex)
      ? Number(message.questionIndex)
      : (pendingRoundRef.current?.questionIndex ?? readSavedPlayer()?.playerSnapshot?.questionIndex);
    if (typeof resolvedQuestionIndex !== 'number' || !Number.isInteger(resolvedQuestionIndex)) return;
    const questionIndex = resolvedQuestionIndex;
    const pending: NonNullable<typeof pendingRoundRef.current> = pendingRoundRef.current?.questionIndex === questionIndex
      ? pendingRoundRef.current
      : { questionIndex };
    pending.timeUp = Number(message.correctOption);
    pending.correctText = typeof message.correctText === 'string' ? message.correctText : undefined;
    pendingRoundRef.current = pending;
    commitPendingRound();
    return;
  }
  if (message.type === 'SCORE_UPDATE' && message.phase === 'ROUND_SUMMARY' &&
    typeof message.isCorrect === 'boolean' && Number.isFinite(message.currentScore) &&
    Number.isInteger(message.rank) && Number.isFinite(message.scoreGained) &&
    Number.isInteger(message.correctAnswersCount) && Number.isInteger(message.totalQuestions)) {
    const resolvedQuestionIndex = Number.isInteger(message.questionIndex)
      ? Number(message.questionIndex)
      : (pendingRoundRef.current?.questionIndex ?? readSavedPlayer()?.playerSnapshot?.questionIndex);
    if (typeof resolvedQuestionIndex !== 'number' || !Number.isInteger(resolvedQuestionIndex)) return;
    const questionIndex = resolvedQuestionIndex;
    const pending: NonNullable<typeof pendingRoundRef.current> = pendingRoundRef.current?.questionIndex === questionIndex
      ? pendingRoundRef.current
      : { questionIndex };
    pending.scoreUpdate = message;
    pendingRoundRef.current = pending;
    commitPendingRound();
    return;
  }
  if (message.type === 'PODIUM_READY' && Array.isArray(message.finalStandings)) {
    const parsedFinalPodium = finalPodiumSchema.safeParse({
      finalStandings: message.finalStandings,
      teamStandings: message.teamStandings,
      mvp: message.mvp,
    });
    if (!parsedFinalPodium.success) {
      console.warn('Ignored an invalid final podium.', parsedFinalPodium.error);
      return;
    }
    const currentSnapshot = readSavedPlayer()?.playerSnapshot ??
      (snapshot && 'self' in snapshot ? snapshot : null);
    if (!currentSnapshot) return;
    const nextSnapshot = applyFinalPodiumToPlayerSnapshot(currentSnapshot, parsedFinalPodium.data);
    const parsedSnapshot = playerRoomSnapshotSchema.safeParse(nextSnapshot);
    if (!parsedSnapshot.success) {
      console.warn('Ignored an invalid final podium message.', parsedSnapshot.error);
      return;
    }
    persistPlayerSnapshot(parsedSnapshot.data);
    setSnapshot(parsedSnapshot.data);
    return;
  }
  if (message.type === 'ANSWER_REJECTED') {
    if (snapshot && 'self' in snapshot && message.questionIndex === snapshot.questionIndex) {
      setSelectedOption(null);
      setSelectedText('');
      setNotice(t('answerTooLate'), 'error');
    }
    return;
  }
  if (message.type === 'PING') {
    if (typeof message.timestamp === 'number' && Number.isFinite(message.timestamp)) {
      const measuredOffset = message.timestamp - Date.now();
      clockOffsetRef.current = clockOffsetRef.current === 0
        ? measuredOffset
        : Math.round(clockOffsetRef.current * 0.75 + measuredOffset * 0.25);
    }
    void sendSecure(connection, {
      type: 'PONG',
      timestamp: typeof message.timestamp === 'number' ? message.timestamp : Date.now(),
    }, key, runtime.peer.id);
    return;
  }
  if (message.type === 'ERROR') {
    clearHandshakeTimer();
    const errorCode = String(message.code ?? '');
    setJoinError({ kind: 'protocol', code: errorCode });
    clearRejectedPlayerSession(errorCode);
    playerRef.current = null;
    connection.close();
    peer?.destroy();
    setPlayerBusy(false);
    setPlayerConnectionState('disconnected');
    return;
  }
  if (message.type === 'SESSION_ENDED' && message.reason === 'HOST_ENDED_EARLY') {
    const finished = readSavedFinalSnapshot(id);
    if (finished) {
      // The game was over: the podium stays, only the Room is gone. Without the token nothing tries to reconnect.
      const saved = readSavedPlayer();
      const preserved = saved ? { ...saved, token: '', finalPodiumSnapshot: finished } : null;
      if (preserved) writePlayerSession(preserved);
      setSavedPlayerAtStart(preserved);
      setPlayerToken('');
      setPlayerConnectionState('disconnected');
      playerReconnectEnabledRef.current = false;
      const activeRuntime = playerRef.current;
      playerRef.current = null;
      activeRuntime?.peer.destroy();
      setSnapshot({ ...finished, phase: 'FINAL_PODIUM', uiPhase: 'FINAL_PODIUM' });
      setScreen('playerPodium');
      return;
    }
    clearPlayerSession();
    sessionStorage.removeItem('tapquiz_final_podium_snapshot');
    setSavedPlayerAtStart(null);
    setPlayerError({ kind: 'protocol', code: 'HOST_ENDED_EARLY' });
    setPlayerConnectionState('disconnected');
    playerReconnectEnabledRef.current = false;
    const activeRuntime = playerRef.current;
    playerRef.current = null;
    activeRuntime?.peer.destroy();
    setScreen('join');
  }
  if (message.type === 'SESSION_REPLACED') {
    // Reconnecting would take the seat back and start a tug of war with the other tab, so only the Player may ask for it.
    clearHandshakeTimer();
    playerReconnectEnabledRef.current = false;
    setPlayerConnectionState('replaced');
    setPlayerBusy(false);
    playerRef.current = null;
    connection.close();
    peer?.destroy();
    return;
  }
  if (message.type === 'KICK') {
    clearPlayerSession();
    sessionStorage.removeItem('tapquiz_final_podium_snapshot');
    setSavedPlayerAtStart(null);
    setPlayerError({ kind: 'protocol', code: 'PLAYER_KICKED' });
    setPlayerConnectionState('disconnected');
    playerReconnectEnabledRef.current = false;
    const activeRuntime = playerRef.current;
    playerRef.current = null;
    activeRuntime?.peer.destroy();
    setSnapshot(null);
    setScreen('join');
  }
}
