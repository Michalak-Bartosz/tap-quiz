import type { RoomPeer } from '../net/p2p';
import { playerRoomSnapshotSchema, type PlayerRoomSnapshot, type Team } from '../domain';
import { sendSecure } from '../net/transport';
import { gameIsOver, screenForPlayerPhase } from '../app/screens';
import { clearPlayerSession, persistPlayerSnapshot, readSavedFinalSnapshot, readSavedPlayer, rememberNickname, writePlayerSession } from '../app/storage';
import { clearRoomAccessFromUrl } from '../app/roomUrl';
import { addClockSample, clockOffsetOf } from './hostClock';
import { answerAfterPause, answerInFlight, answerToResend, clearUnconfirmedAnswer, type UnconfirmedAnswer } from './unconfirmedAnswer';
import type { PlayerRuntime, SavedPlayerSession, WireMessage } from '../app/types';
import type { AppState } from '../app/useAppState';

/** The connection-specific values a Player message handler needs on top of the app state. */
export type PlayerMessageContext = Pick<AppState, 'clearRejectedPlayerSession' | 'setPlayerConnectionState' | 'setSnapshot' | 'playerRef' | 'setPlayerBusy' | 'setScreen' | 'setJoinError' | 'teamChangeTimerRef' | 'setSelectedTeamId' | 'setSavedPlayerAtStart' | 'setJoinTeams' | 'clockOffsetRef' | 'setSelectedOption' | 'setPlayerError' | 'setJoinTeamCounts' | 'playerReconnectEnabledRef' | 'setTeamChangeError' | 'setTeamChangeBusy' | 'setSelectedText' | 'setPlayerToken' | 'setJoinPending' | 'reconnectAttemptsRef' | 'setNotice' | 't'> & {
  existingSession: SavedPlayerSession | null;
  connection: PlayerRuntime['connection'];
  peer: RoomPeer;
  runtime: PlayerRuntime;
  key: CryptoKey | null;
  keyText: string;
  id: string;
  retryPlayerConnection: () => void;
  clearHandshakeTimer: () => void;
};

const atPodium = (state: PlayerRoomSnapshot): PlayerRoomSnapshot => ({ ...state, phase: 'FINAL_PODIUM', uiPhase: 'FINAL_PODIUM' });

/** Handles one decoded wire message the Host sent to this Player. */
export function handlePlayerMessage(ctx: PlayerMessageContext, message: WireMessage): void {
  const { clearRejectedPlayerSession, setPlayerConnectionState, setSnapshot, playerRef, setPlayerBusy, setScreen, setJoinError, teamChangeTimerRef, setSelectedTeamId, setSavedPlayerAtStart, setJoinTeams, clockOffsetRef, setSelectedOption, setPlayerError, setJoinTeamCounts, playerReconnectEnabledRef, setTeamChangeError, setTeamChangeBusy, setSelectedText, setPlayerToken, setJoinPending, reconnectAttemptsRef, setNotice, t, existingSession, connection, peer, runtime, key, keyText, id, retryPlayerConnection, clearHandshakeTimer } = ctx;
  const resend = (owed: UnconfirmedAnswer) => void sendSecure(connection, {
    type: 'SUBMIT_ANSWER',
    questionIndex: owed.questionIndex,
    selectedOption: owed.option,
    ...(owed.text !== undefined ? { text: owed.text } : {}),
    clientTimestamp: Date.now(),
  }, key, peer.id);
  // Every message that carries the Host's time keeps the phone's countdowns on the Host's clock. Read before the message
  // itself, so that a state is never shown with a clock that is off.
  const hostTime = message.type === 'PING' ? message.timestamp : message.sentAt;
  if (typeof hostTime === 'number' && Number.isFinite(hostTime)) {
    runtime.clockSamples = addClockSample(runtime.clockSamples ?? [], hostTime, Date.now());
    clockOffsetRef.current = clockOffsetOf(runtime.clockSamples);
  }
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
    // game keeps its podium.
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
    setSnapshot(received);
    setPlayerConnectionState('connected');
    const target = screenForPlayerPhase(received.phase);
    setScreen(target);
    setPlayerBusy(false);
    // An answer tapped while the old connection was already dead never reached the Host: send it again.
    const owed = answerToResend(received);
    if (owed) resend(owed);
    setSelectedOption(owed ? owed.option : received.self.lastAnswer ?? null);
    setSelectedText(owed ? owed.text ?? '' : received.self.lastAnswerText ?? '');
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
    }
    const openedPodium = Boolean(savedSession?.finalPodiumSnapshot);
    if (openedPodium) next = atPodium(next);
    persistPlayerSnapshot(next, openedPodium);
    setSnapshot(next);
    const owed = answerAfterPause(next);
    if (owed) resend(owed);
    const picked = owed ?? answerInFlight(next);
    setSelectedOption(picked ? picked.option : next.self.lastAnswer ?? null);
    setSelectedText(picked ? picked.text ?? '' : next.self.lastAnswerText ?? '');
    setScreen(screenForPlayerPhase(next.phase));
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
  if (message.type === 'ANSWER_REJECTED') {
    // Not from the app state: this handler sees it as it was when the connection was opened.
    if (message.questionIndex === readSavedPlayer()?.playerSnapshot?.questionIndex) {
      clearUnconfirmedAnswer();
      setSelectedOption(null);
      setSelectedText('');
      setNotice(t('answerTooLate'), 'error');
    }
    return;
  }
  if (message.type === 'PING') {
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
      // Saved as the podium even when the phone still showed the last result, so a reload comes back to it.
      const podium = atPodium(finished);
      const saved = readSavedPlayer();
      const preserved = saved ? { ...saved, token: '', finalPodiumSnapshot: podium } : null;
      if (preserved) writePlayerSession(preserved);
      setSavedPlayerAtStart(preserved);
      setPlayerToken('');
      setPlayerConnectionState('disconnected');
      playerReconnectEnabledRef.current = false;
      const activeRuntime = playerRef.current;
      playerRef.current = null;
      activeRuntime?.peer.destroy();
      setSnapshot(podium);
      setScreen('playerPodium');
      return;
    }
    clearPlayerSession();
    setSavedPlayerAtStart(null);
    setPlayerError({ kind: 'protocol', code: 'HOST_ENDED_EARLY' });
    // A phone that was still choosing a team has nothing left to choose from.
    setJoinTeams([]);
    setSelectedTeamId('');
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
    // A request that still waited for the Host has no seat to come back to: the Join screen says where it went.
    if (!readSavedPlayer()?.token) {
      setAwaitingHost(false);
      setJoinError({ kind: 'copy', key: 'joinMovedTabs' });
    }
    setPlayerConnectionState('replaced');
    setPlayerBusy(false);
    playerRef.current = null;
    connection.close();
    peer?.destroy();
    return;
  }
  if (message.type === 'KICK') {
    clearPlayerSession();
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
