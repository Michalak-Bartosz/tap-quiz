import { useCallback, useEffect, useMemo, type FormEvent } from 'react';
import type Peer from 'peerjs';
import { applyFinalPodiumToPlayerSnapshot, playerRoomSnapshotSchema, finalPodiumSchema, sanitizeNickname, type Player, type PlayerRoomSnapshot, type Team } from '../domain';
import { connectToRoom, createPlayerPeerReady, decodeMessage, importRoomKey, insecureNoKeyAllowed, isValidRoomId, payloadEncryptionEnabled, reconnectDisconnectedPeer, sendSecure } from '../transport';
import { nextReconnectRetry, roomErrorForPeerError } from '../reconnect';
import { WireMessage, PlayerRuntime, SavedPlayerSession, RoomInviteInfo } from '../app/types';
import { PLAYER_SESSION_KEY } from '../app/constants';
import { readSavedPlayer, persistPlayerSnapshot } from '../app/storage';
import { clearRoomAccessFromUrl, parseRoomAccessCode } from '../app/roomUrl';
import { screenForPlayerPhase } from '../app/screens';
import type { AppState } from './useAppState';
import type { HostRoomApi } from './useHostRoom';

export function usePlayerRoom(state: AppState, host: HostRoomApi) {
  const { joinRoomId, initialInviteInfo, setSavedPlayerAtStart, screen, setScreen, hapticsEnabled, hostRef, playerRef, reconnectAttemptsRef, reconnectTimerRef, playerReconnectEnabledRef, teamChangeTimerRef, clockOffsetRef, pendingRoundRef, snapshot, setSnapshot, roomId, peerRateLimitUntilRef, playerBusy, setPlayerBusy, setPlayerConnectionState, nickname, roomCodeInput, setRoomCodeInput, setShowRoomCodeInput, setJoinError, joinTeams, setJoinTeams, setJoinTeamCounts, selectedTeamId, setSelectedTeamId, playerToken, setPlayerToken, setTeamChangeBusy, setTeamChangeError, selectedOption, setSelectedOption, setPlayerError, activatePeerRateLimit, clearRejectedPlayerSession, player, currentQuestion } = state;
  const commitPendingRound = useCallback(() => {
    const pending = pendingRoundRef.current;
    if (!pending || pending.timeUp === undefined || !pending.scoreUpdate || !pending.snapshot) return;
    const scoreUpdate = pending.scoreUpdate;
    const updatedSelf = {
      ...pending.snapshot.self,
      lastCorrect: scoreUpdate.isCorrect === true,
      roundScore: Number(scoreUpdate.scoreGained),
      score: Number(scoreUpdate.currentScore),
      correctAnswers: Number(scoreUpdate.correctAnswersCount),
      ...(Number.isInteger(scoreUpdate.rank) ? { rank: Number(scoreUpdate.rank) } : {}),
    };
    const teamScore = Number.isFinite(scoreUpdate.teamScore) ? Number(scoreUpdate.teamScore) : undefined;
    const teamRank = Number.isInteger(scoreUpdate.teamRank) ? Number(scoreUpdate.teamRank) : undefined;
    const teamInfo = pending.snapshot.teamInfo
      ? {
        ...pending.snapshot.teamInfo,
        ...(teamScore !== undefined ? { teamScore } : {}),
        ...(teamRank !== undefined ? { teamRank } : {}),
      }
      : undefined;
    const currentRank = Number.isInteger(scoreUpdate.rank)
      ? Number(scoreUpdate.rank)
      : updatedSelf.rank ?? 0;
    const next: PlayerRoomSnapshot = {
      ...pending.snapshot,
      lastCorrectOption: pending.timeUp,
      uiPhase: 'ROUND_RESULT',
      lastRoundResult: {
        isCorrect: scoreUpdate.isCorrect === true,
        scoreGained: Number(scoreUpdate.scoreGained),
        currentScore: Number(scoreUpdate.currentScore),
        currentRank,
        correctAnswersCount: Number(scoreUpdate.correctAnswersCount),
        totalQuestions: Number(scoreUpdate.totalQuestions ?? pending.snapshot.quiz.questions.length),
        ...(Number.isFinite(scoreUpdate.answerTimeMs) ? { answerTimeMs: Number(scoreUpdate.answerTimeMs) } : {}),
        ...(Number.isFinite(scoreUpdate.speedBonus) ? { speedBonus: Number(scoreUpdate.speedBonus) } : {}),
        ...(teamScore !== undefined ? { teamScore } : {}),
        ...(teamRank !== undefined ? { teamRank } : {}),
      },
      ...(teamScore !== undefined ? { teamScore } : {}),
      ...(teamRank !== undefined ? { teamRank } : {}),
      ...(teamInfo ? { teamInfo } : {}),
      self: updatedSelf,
      players: pending.snapshot.players.map((person) =>
        person.id === updatedSelf.id ? { ...person, score: updatedSelf.score, rank: updatedSelf.rank } : person),
    };
    pendingRoundRef.current = null;
    persistPlayerSnapshot(next);
    setSnapshot(next);
    setSelectedOption(updatedSelf.lastAnswer ?? null);
    setScreen('playerResult');
  }, []);

  useEffect(() => {
    const onVisibilityChange = () => {
      const hostPeer = hostRef.current?.peer;
      if (hostPeer && hostPeer.disconnected && !hostPeer.destroyed) {
        try {
          reconnectDisconnectedPeer(hostPeer);
        } catch (error) {
          console.warn('Could not reconnect the Host to the PeerJS signaling server.', error);
        }
      }
      if (!playerReconnectEnabledRef.current || document.visibilityState !== 'visible' ||
        screen === 'playerPodium' || playerBusy) return;
      const saved = readSavedPlayer();
      if (!saved) return;
      const runtime = playerRef.current;
      if (!runtime?.connection.open) {
        if (reconnectTimerRef.current === null) retryPlayerConnection();
      } else {
        void sendSecure(runtime.connection, { type: 'PING', timestamp: Date.now() }, runtime.key, runtime.peer.id);
      }
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    window.addEventListener('online', onVisibilityChange);
    return () => {
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.removeEventListener('online', onVisibilityChange);
    };
  }, [screen, playerBusy]);

  useEffect(() => {
    if (!['playerLobby', 'answering', 'playerResult', 'playerPodium'].includes(screen)) return;
    type WakeLockController = {
      request: (type: 'screen') => Promise<{ release: () => Promise<void> }>;
    };
    const wakeLock = (navigator as Navigator & { wakeLock?: WakeLockController }).wakeLock;
    if (!wakeLock) return;
    let active = true;
    let sentinel: { release: () => Promise<void> } | null = null;
    const request = async () => {
      if (!active || document.visibilityState !== 'visible' || sentinel) return;
      try {
        sentinel = await wakeLock.request('screen');
      } catch (error) {
        console.warn('Could not keep the player screen awake.', error);
      }
    };
    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') void request();
      else sentinel = null;
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    void request();
    return () => {
      active = false;
      document.removeEventListener('visibilitychange', onVisibilityChange);
      if (sentinel) void sentinel.release();
    };
  }, [screen]);

  const connectPlayer = async (event?: FormEvent, roomAccess?: { roomId: string; key: string }) => {
    event?.preventDefault();
    if (peerRateLimitUntilRef.current !== null && peerRateLimitUntilRef.current > Date.now()) {
      setPlayerBusy(false);
      setPlayerConnectionState('disconnected');
      setJoinError(null);
      return;
    }
    if (event) {
      reconnectAttemptsRef.current = 0;
      if (reconnectTimerRef.current !== null) window.clearTimeout(reconnectTimerRef.current);
    }
    const saved = readSavedPlayer();
    const id = roomAccess?.roomId ??
      new URLSearchParams(window.location.search).get('join') ?? joinRoomId ?? saved?.roomId ?? '';
    if (!isValidRoomId(id)) {
      setJoinError({ kind: 'protocol', code: 'INVALID_ROOM' });
      return;
    }
    const roomSession = saved?.roomId === id ? saved : null;
    const existingSession = roomSession && roomSession.token ? roomSession : null;
    let activePlayerToken = existingSession?.token ?? '';
    const hashKey = new URLSearchParams(window.location.hash.slice(1)).get('key') ?? '';
    const keyText = payloadEncryptionEnabled
      ? roomAccess?.key ?? roomSession?.sessionKey ?? hashKey
      : '';
    const cleanName = sanitizeNickname(nickname || roomSession?.nickname || '');
    if (!existingSession && (!cleanName || cleanName.length < 2 || cleanName.length > 20)) {
      setJoinError({ kind: 'protocol', code: 'INVALID_NICKNAME' });
      return;
    }
    if (payloadEncryptionEnabled && !keyText) {
      setJoinError({ kind: 'protocol', code: 'MISSING_OR_INVALID_KEY' });
      return;
    }
    if (!payloadEncryptionEnabled && !insecureNoKeyAllowed) {
      setJoinError({ kind: 'copy', key: 'unencryptedDisabled' });
      return;
    }
    const activeRuntime = playerRef.current;
    if (joinTeams.length && activeRuntime?.roomId === id && activeRuntime.connection.open) {
      playerReconnectEnabledRef.current = true;
      setPlayerBusy(true);
      setJoinError(null);
      void sendSecure(activeRuntime.connection, {
        type: 'JOIN',
        nickname: cleanName,
        selectedTeamId,
      }, activeRuntime.key, activeRuntime.peer.id);
      return;
    }
    playerReconnectEnabledRef.current = true;
    setPlayerBusy(true);
    setPlayerConnectionState(existingSession ? 'reconnecting' : 'connecting');
    setJoinError(null);
    setPlayerError(null);
    let peer: Peer | null = null;
    let keyValidated = false;
    let peerStartupAttempted = false;
    try {
      const key = payloadEncryptionEnabled ? await importRoomKey(keyText ?? '') : null;
      keyValidated = true;
      if (saved && saved.roomId !== id) {
        sessionStorage.removeItem(PLAYER_SESSION_KEY);
        sessionStorage.removeItem('tapquiz_final_podium_snapshot');
      }
      const pendingSession: SavedPlayerSession = {
        roomId: id,
        token: existingSession?.token ?? '',
        sessionKey: keyText || null,
        nickname: cleanName || existingSession?.nickname,
        pendingJoin: !existingSession,
        ...(existingSession?.playerSnapshot ? { playerSnapshot: existingSession.playerSnapshot } : {}),
        ...(existingSession?.finalPodiumSnapshot ? { finalPodiumSnapshot: existingSession.finalPodiumSnapshot } : {}),
      };
      sessionStorage.setItem(PLAYER_SESSION_KEY, JSON.stringify(pendingSession));
      setSavedPlayerAtStart(pendingSession);
      if (roomAccess) setRoomCodeInput('');
      clearRoomAccessFromUrl();
      peerStartupAttempted = true;
      peer = await createPlayerPeerReady();
      const connection = connectToRoom(peer, id);
      const runtime: PlayerRuntime = { peer, connection, key, roomId: id };
      playerRef.current = runtime;
      setJoinTeams([]);
      setJoinTeamCounts({});
      setSelectedTeamId('');
      const handshakeTimer = window.setTimeout(() => {
        if (playerRef.current === runtime) playerRef.current = null;
        connection.close();
        peer?.destroy();
        void (async () => {
          if (await activatePeerRateLimit('network')) {
            setJoinError(null);
            setPlayerBusy(false);
            setPlayerConnectionState('disconnected');
            return;
          }
          retryPlayerConnection();
        })();
      }, 5000);
      let roomUnavailableHandled = false;
      let peerRateLimitCheck: Promise<boolean> | null = null;
      let peerRateLimitHandled = false;
      const handleRoomUnavailable = () => {
        if (roomUnavailableHandled) return;
        roomUnavailableHandled = true;
        window.clearTimeout(handshakeTimer);
        if (reconnectTimerRef.current !== null) window.clearTimeout(reconnectTimerRef.current);
        reconnectTimerRef.current = null;
        reconnectAttemptsRef.current = 0;
        playerReconnectEnabledRef.current = false;
        const savedSession = readSavedPlayer();
        clearRejectedPlayerSession('ROOM_NOT_FOUND');
        setJoinError({ kind: 'protocol', code: 'ROOM_NOT_FOUND' });
        setPlayerBusy(false);
        setPlayerConnectionState('disconnected');
        setJoinTeams([]);
        setSelectedTeamId('');
        playerRef.current = null;
        connection.close();
        peer?.destroy();
        if (!savedSession?.finalPodiumSnapshot) {
          setSnapshot(null);
          setPlayerToken('');
          setShowRoomCodeInput(true);
          setScreen('join');
        }
      };
      const handlePeerRateLimit = (errorType: string): Promise<boolean> => {
        if (peerRateLimitHandled) return Promise.resolve(true);
        if (peerRateLimitCheck) return peerRateLimitCheck;
        const check = (async () => {
          if (!await activatePeerRateLimit(errorType)) return false;
          peerRateLimitHandled = true;
          window.clearTimeout(handshakeTimer);
          if (playerRef.current === runtime) playerRef.current = null;
          setJoinError(null);
          setPlayerBusy(false);
          setPlayerConnectionState('disconnected');
          connection.close();
          peer?.destroy();
          return true;
        })();
        peerRateLimitCheck = check;
        void check.then((rateLimited) => {
          if (!rateLimited && peerRateLimitCheck === check) peerRateLimitCheck = null;
        });
        return check;
      };
      connection.on('open', () => {
        const message = existingSession
        ? { type: 'RECONNECT', sessionToken: existingSession.token }
        : { type: 'JOIN', nickname: cleanName, ...(selectedTeamId ? { selectedTeamId } : {}) };
        void sendSecure(connection, message, key, runtime.peer.id);
      });
      connection.on('data', (data) => {
        void decodeMessage<WireMessage>(data, key, id).then((message) => {
          if (message.type === 'JOIN_ACK' && message.success === false) {
            window.clearTimeout(handshakeTimer);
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
            if (errorCode === 'TEAM_SELECTION_REQUIRED' && teams.length > 0) {
              setJoinError(null);
              setJoinTeams(teams);
              setJoinTeamCounts(teamCounts);
              setSelectedTeamId('');
              setPlayerBusy(false);
              setPlayerConnectionState('disconnected');
              return;
            }
            setJoinError({ kind: 'protocol', code: errorCode });
            if (errorCode === 'INVALID_TEAM' && teams.length > 0) {
              setJoinTeams(teams);
              setJoinTeamCounts(teamCounts);
              const minimum = Math.min(...teams.map((team) => teamCounts[team.id] ?? 0));
              setSelectedTeamId((current) =>
                teams.some((team) => team.id === current && (teamCounts[team.id] ?? 0) === minimum)
                  ? current
                  : '');
              setPlayerBusy(false);
              setPlayerConnectionState('disconnected');
              return;
            }
            setPlayerBusy(false);
            setPlayerConnectionState('disconnected');
            clearRejectedPlayerSession(errorCode, message.retryable === true);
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
            window.clearTimeout(handshakeTimer);
            reconnectAttemptsRef.current = 0;
            const token = String(message.sessionToken ?? existingSession?.token ?? '');
            activePlayerToken = token;
            const session: SavedPlayerSession = {
              roomId: id,
              token,
              sessionKey: keyText || null,
              nickname: cleanName || existingSession?.nickname || '',
              pendingJoin: false,
              playerSnapshot: parsedSnapshot.data,
              ...(existingSession?.finalPodiumSnapshot ? { finalPodiumSnapshot: existingSession.finalPodiumSnapshot } : {}),
            };
            sessionStorage.setItem(PLAYER_SESSION_KEY, JSON.stringify(session));
            setSavedPlayerAtStart(session);
            clearRoomAccessFromUrl();
            setPlayerToken(token);
            let next = parsedSnapshot.data;
            if (next.phase === 'FINAL_PODIUM' && existingSession?.playerSnapshot?.finalPodium &&
              existingSession.playerSnapshot.uiPhase !== 'FINAL_PODIUM' && !existingSession.finalPodiumSnapshot) {
              next = { ...next, phase: 'ROUND_SUMMARY', uiPhase: 'ROUND_RESULT' };
            }
            setSnapshot(next);
            setPlayerConnectionState('connected');
            pendingRoundRef.current = null;
            const target = screenForPlayerPhase(next.phase, next.self.lastAnswer);
            setScreen(target);
            setPlayerBusy(false);
            setSelectedOption(next.self.lastAnswer ?? null);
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
            const savedSession = readSavedPlayer();
            const keepFinalResult = next.phase === 'FINAL_PODIUM' && screen === 'playerResult' &&
              !savedSession?.finalPodiumSnapshot && Boolean(savedSession?.playerSnapshot?.finalPodium);
            if (keepFinalResult) next = { ...next, phase: 'ROUND_SUMMARY', uiPhase: 'ROUND_RESULT' };
            persistPlayerSnapshot(next);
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
            setScreen(screenForPlayerPhase(next.phase, next.self.lastAnswer));
            return;
          }
          if (message.type === 'QUESTION_START' && Number.isInteger(message.questionIndex) &&
            Number.isFinite(message.timeLimit) && Number(message.timeLimit) > 0 &&
            Number.isFinite(message.startTime) && Number.isInteger(message.optionsCount) &&
            Number(message.optionsCount) > 0) {
            const currentSnapshot = readSavedPlayer()?.playerSnapshot;
            if (!currentSnapshot || currentSnapshot.phase !== 'QUESTION_ACTIVE' ||
              currentSnapshot.questionIndex !== message.questionIndex) return;
            if (currentSnapshot.quiz.questions[currentSnapshot.questionIndex]?.options.length !== message.optionsCount) {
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
              endsAt: answerWindowStartTime + Number(message.timeLimit) * 1000,
              currentQuestion: {
                ...(currentSnapshot.currentQuestion ?? {
                  questionIndex: currentSnapshot.questionIndex,
                  startTime: currentSnapshot.startTime ?? answerWindowStartTime,
                  timeLimit: currentSnapshot.quiz.questions[currentSnapshot.questionIndex].timeLimit,
                  optionsCount: currentSnapshot.quiz.questions[currentSnapshot.questionIndex].options.length,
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
            window.clearTimeout(handshakeTimer);
            const errorCode = String(message.code ?? '');
            setJoinError({ kind: 'protocol', code: errorCode });
            if (message.code === 'INVALID_TEAM' && Array.isArray(message.teams)) {
              const validTeams = message.teams.filter((team): team is Team =>
                Boolean(team && typeof team === 'object' && 'id' in team && typeof team.id === 'string' &&
                  'name' in team && typeof team.name === 'string' && 'color' in team && typeof team.color === 'string'));
              setJoinTeams(validTeams);
              setSelectedTeamId(validTeams[0]?.id ?? '');
              setPlayerBusy(false);
              setPlayerConnectionState('disconnected');
              return;
            }
            clearRejectedPlayerSession(errorCode);
            playerRef.current = null;
            connection.close();
            peer?.destroy();
            setPlayerBusy(false);
            setPlayerConnectionState('disconnected');
            return;
          }
          if (message.type === 'SESSION_ENDED' && message.reason === 'HOST_ENDED_EARLY') {
            sessionStorage.removeItem(PLAYER_SESSION_KEY);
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
          if (message.type === 'KICK') {
            sessionStorage.removeItem(PLAYER_SESSION_KEY);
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
        }).catch((error: unknown) => {
          console.warn('Ignored an invalid room message.', error);
        });
      });
      connection.on('error', (error) => {
        window.clearTimeout(handshakeTimer);
        const errorType = error.type || 'network';
        if (playerRef.current === runtime && roomErrorForPeerError(errorType)) {
          handleRoomUnavailable();
          return;
        }
        void (async () => {
          if (await handlePeerRateLimit(errorType)) return;
          setJoinError({ kind: 'peer', code: errorType });
          if (playerRef.current === runtime) {
            playerRef.current = null;
            setPlayerConnectionState('reconnecting');
            peer?.destroy();
            retryPlayerConnection();
          } else if (reconnectTimerRef.current === null) {
            setPlayerBusy(false);
            if (!playerRef.current) setPlayerConnectionState('disconnected');
          }
        })();
      });
      connection.on('close', () => {
        if (playerRef.current === runtime && readSavedPlayer()) {
          playerRef.current = null;
          setPlayerConnectionState('reconnecting');
          retryPlayerConnection();
        } else if (reconnectTimerRef.current === null) {
          setPlayerBusy(false);
          if (!playerRef.current) setPlayerConnectionState('disconnected');
        }
      });
      peer.on('error', (error) => {
        window.clearTimeout(handshakeTimer);
        const errorType = error.type || 'network';
        if (playerRef.current === runtime && roomErrorForPeerError(errorType)) {
          handleRoomUnavailable();
          return;
        }
        void (async () => {
          if (await handlePeerRateLimit(errorType)) return;
          setJoinError({ kind: 'peer', code: errorType });
          if (playerRef.current === runtime) {
            playerRef.current = null;
            setPlayerConnectionState('reconnecting');
            peer?.destroy();
            retryPlayerConnection();
          } else if (reconnectTimerRef.current === null) {
            setPlayerBusy(false);
            if (!playerRef.current) setPlayerConnectionState('disconnected');
          }
        })();
      });
      peer.on('disconnected', () => {
        void (async () => {
          if (await handlePeerRateLimit('socket-closed')) return;
          if (playerRef.current !== runtime) return;
          try {
            if (reconnectDisconnectedPeer(runtime.peer)) {
              setPlayerConnectionState('reconnecting');
              return;
            }
          } catch (error) {
            console.warn('Could not reconnect the Player to the PeerJS signaling server.', error);
          }
        })();
      });
      peer.on('open', () => {
        if (playerRef.current === runtime && runtime.connection.open && readSavedPlayer()?.token) {
          setPlayerConnectionState('connected');
        }
      });
    } catch (error) {
      peer?.destroy();
      const code = error && typeof error === 'object' && 'type' in error && typeof error.type === 'string'
        ? error.type
        : '';
      if (keyValidated && peerStartupAttempted &&
        await activatePeerRateLimit(code || 'network')) {
        setPlayerBusy(false);
        setPlayerConnectionState('disconnected');
        setJoinError(null);
        return;
      }
      setJoinError(!keyValidated && payloadEncryptionEnabled
        ? { kind: 'protocol', code: 'MISSING_OR_INVALID_KEY' }
        : code ? { kind: 'peer', code } : { kind: 'protocol', code: 'INVALID_ROOM' });
      if (keyValidated) retryPlayerConnection();
      else {
        setPlayerBusy(false);
        setPlayerConnectionState('disconnected');
      }
    }
  };

  const joinInfo = useMemo<RoomInviteInfo>(
    () => parseRoomAccessCode(roomCodeInput)?.info ?? (joinRoomId ? initialInviteInfo : {}),
    [roomCodeInput, initialInviteInfo, joinRoomId]);

  const connectWithRoomCode = () => {
    const parsed = parseRoomAccessCode(roomCodeInput);
    if (!parsed) {
      setJoinError({ kind: 'copy', key: 'invalidRoomCode' });
      return;
    }
    reconnectAttemptsRef.current = 0;
    if (reconnectTimerRef.current !== null) window.clearTimeout(reconnectTimerRef.current);
    setJoinError(null);
    void connectPlayer(undefined, parsed);
  };

  const submitJoin = (event: FormEvent) => {
    event.preventDefault();
    reconnectAttemptsRef.current = 0;
    if (roomCodeInput.trim()) {
      void connectWithRoomCode();
      return;
    }
    void connectPlayer(event);
  };

  const retryPlayerConnection = () => {
    if (peerRateLimitUntilRef.current !== null && peerRateLimitUntilRef.current > Date.now()) {
      setPlayerBusy(false);
      setPlayerConnectionState('disconnected');
      setJoinError(null);
      return;
    }
    const retry = nextReconnectRetry(reconnectAttemptsRef.current);
    if (!retry) {
      setJoinError({ kind: 'protocol', code: 'HANDSHAKE_TIMEOUT' });
      setPlayerBusy(false);
      setPlayerConnectionState('disconnected');
      return;
    }
    reconnectAttemptsRef.current = retry.retriesUsed;
    setPlayerConnectionState(readSavedPlayer()?.token ? 'reconnecting' : 'connecting');
    setJoinError({ kind: 'retry', delayMs: retry.delayMs });
    setPlayerBusy(true);
    reconnectTimerRef.current = window.setTimeout(() => {
      reconnectTimerRef.current = null;
      void connectPlayer();
    }, retry.delayMs);
  };

  const retryPlayerConnectionManually = () => {
    reconnectAttemptsRef.current = 0;
    if (reconnectTimerRef.current !== null) window.clearTimeout(reconnectTimerRef.current);
    reconnectTimerRef.current = null;
    setJoinError(null);
    void connectPlayer();
  };

  const submitAnswer = (option: number) => {
    const runtime = playerRef.current;
    if (!runtime || !snapshot || !('self' in snapshot) || snapshot.phase !== 'QUESTION_ACTIVE' ||
      (snapshot.audioClipActive !== true &&
        (snapshot.endsAt === undefined || Date.now() + clockOffsetRef.current >= snapshot.endsAt))) return;
    setSelectedOption(option);
    const message = { type: 'SUBMIT_ANSWER', questionIndex: snapshot.questionIndex, selectedOption: option, clientTimestamp: Date.now() };
    void sendSecure(runtime.connection, message, runtime.key, runtime.peer.id);
    if (hapticsEnabled && 'vibrate' in navigator) navigator.vibrate?.(16);
  };

  const leaveRoom = () => {
    const runtime = playerRef.current;
    if (reconnectTimerRef.current !== null) window.clearTimeout(reconnectTimerRef.current);
    reconnectTimerRef.current = null;
    if (teamChangeTimerRef.current !== null) window.clearTimeout(teamChangeTimerRef.current);
    teamChangeTimerRef.current = null;
    setTeamChangeBusy(false);
    setTeamChangeError(null);
    reconnectAttemptsRef.current = 0;
    playerReconnectEnabledRef.current = false;
    setPlayerConnectionState('disconnected');
    if (runtime) {
      void sendSecure(runtime.connection, { type: 'LEAVE', sessionToken: playerToken }, runtime.key, runtime.peer.id)
        .finally(() => runtime.peer.destroy());
    }
    playerRef.current = null;
    sessionStorage.removeItem(PLAYER_SESSION_KEY);
    sessionStorage.removeItem('tapquiz_final_podium_snapshot');
    setSavedPlayerAtStart(null);
    setSnapshot(null);
    setPlayerToken('');
    setSelectedOption(null);
    setScreen('join');
  };

  const changePlayerTeam = (teamId: string) => {
    const runtime = playerRef.current;
    if (!runtime || !snapshot || !('self' in snapshot) || snapshot.phase !== 'LOBBY' ||
      !snapshot.teamMode || !playerToken || teamId === snapshot.self.teamId) return;
    if (teamChangeTimerRef.current !== null) window.clearTimeout(teamChangeTimerRef.current);
    setTeamChangeBusy(true);
    setTeamChangeError(null);
    teamChangeTimerRef.current = window.setTimeout(() => {
      teamChangeTimerRef.current = null;
      setTeamChangeBusy(false);
      setTeamChangeError({ kind: 'copy', key: 'teamAssignmentUnavailable' });
    }, 5000);
    void sendSecure(runtime.connection, {
      type: 'TEAM_CHANGE',
      sessionToken: playerToken,
      teamId,
    }, runtime.key, runtime.peer.id).catch((error: unknown) => {
      if (teamChangeTimerRef.current !== null) window.clearTimeout(teamChangeTimerRef.current);
      teamChangeTimerRef.current = null;
      setTeamChangeBusy(false);
      const code = error && typeof error === 'object' && 'type' in error && typeof error.type === 'string'
        ? error.type
        : '';
      setTeamChangeError(code
        ? { kind: 'peer', code }
        : { kind: 'copy', key: 'teamAssignmentUnavailable' });
    });
  };


  return { connectPlayer, joinInfo, submitJoin, retryPlayerConnectionManually, submitAnswer, leaveRoom, changePlayerTeam };
}

export type PlayerRoomApi = ReturnType<typeof usePlayerRoom>;
