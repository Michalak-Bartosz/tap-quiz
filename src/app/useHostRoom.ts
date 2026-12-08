import { useCallback, useEffect } from 'react';
import type { RoomConnection, RoomPeer } from '../p2p';
import { translate } from '../i18n';
import { buildRoundRecord } from '../gameResults';
import { localizeQuiz, resolveQuizLanguage, withAllAcceptedAnswers, answerCount, correctAnswerCode, correctAnswerText, isAnswerCorrect, questionSlotCount, questionKindOf, cleanSubmittedText, getAnswerSubmissionRejection, rankTeams, rankPlayers, speedBonusFor, selectMvp, scoreAnswer, type Phase, type PendingJoin, type Player, type RoomSnapshot } from '../domain';
import { countRoundAnswers, removeRoomPlayer, toPlayerSnapshot } from '../roomSnapshots';
import { decodeMessage, generateRoomKey, importRoomKey, payloadEncryptionEnabled, sendSecure } from '../transport';
import { WireMessage, HostRuntime, SavedHostSession } from '../app/types';
import { HOST_SESSION_KEY, PRESENCE_POLL_MS, PRESENCE_TIMEOUT_MS } from './constants';
import { readSavedHostSession, persistHostSession, writeRoomOptions } from '../app/storage';
import { makeTeams } from '../app/teams';
import { createCoalescer, disposeHostSync, flushHostSync, hostSyncFor, PERSIST_COALESCE_MS, STATE_COALESCE_MS, UI_COALESCE_MS } from './hostSync';
import { admitPlayer, withPlayerAnswer } from './hostJoin';
import { applyRoomOptionsToQuiz } from '../roomOptions';
import type { AppState } from './useAppState';

export function useHostRoom(state: AppState) {
  const { screen, setScreen, locale, setNotice, hostRuntime, setHostRuntime, hostRef, hostChannelRef, lastPresenceRef, playerRef, clockOffsetRef, snapshot, setSnapshot, setRoomKeyText, setRoomId, setPeerError, setPeerConnectionState, setHostBusy, savedHostSession, setSavedHostSession, setOtherTabActive, setCountdown, setCopyState, setRoomCodeCopyState, teamMode, teamCount, teamAssignment, scoringMode, roomOptions, roomLanguage, playerLanguage, t, selectedQuiz, roomUrl, secureRoomCode } = state;
  useEffect(() => {
    if (!snapshot?.endsAt || snapshot.phase !== 'QUESTION_ACTIVE') return;
    const update = () => {
      const remaining = Math.max(0, Math.ceil((snapshot.endsAt! - (Date.now() + clockOffsetRef.current)) / 1000));
      setCountdown(remaining);
      if (remaining === 0 && hostRef.current?.snapshot.phase === 'QUESTION_ACTIVE') {
        finishRound(hostRef.current);
      }
    };
    update();
    const interval = window.setInterval(update, 200);
    return () => window.clearInterval(interval);
  }, [snapshot?.endsAt, snapshot?.phase]);

  useEffect(() => {
    const runtime = hostRef.current;
    if (!runtime) return;
    const interval = window.setInterval(() => {
      if (runtime.snapshot.phase === 'QUESTION_ACTIVE' && runtime.snapshot.endsAt) {
        setCountdown(Math.max(0, Math.ceil((runtime.snapshot.endsAt - Date.now()) / 1000)));
      }
    }, 250);
    return () => window.clearInterval(interval);
  }, [hostRuntime]);

  useEffect(() => () => {
    hostRef.current?.peer.destroy();
    playerRef.current?.peer.destroy();
  }, []);

  useEffect(() => {
    if (!('BroadcastChannel' in window)) return;
    const channel = new BroadcastChannel('tapquiz_host_control_v1');
    hostChannelRef.current = channel;
    channel.onmessage = (event: MessageEvent<{ type?: string; roomId?: string }>) => {
      const activeHost = hostRef.current;
      if (event.data?.type === 'PRESENCE_ACTIVE') {
        lastPresenceRef.current = Date.now();
        setOtherTabActive(true);
        return;
      }
      if (activeHost && event.data?.type === 'PRESENCE_QUERY') {
        channel.postMessage({ type: 'PRESENCE_ACTIVE', roomId: activeHost.roomId });
        return;
      }
      if (!activeHost || event.data?.type !== 'TAKEOVER' || activeHost.roomId !== event.data.roomId) return;
      activeHost.peer.destroy();
      disposeHostSync(activeHost);
      hostRef.current = null;
      setHostRuntime(null);
      setSnapshot(null);
      setRoomId('');
      setRoomKeyText('');
      setScreen('library');
      setNotice(translate(locale, 'hostMovedTabs'), 'warning');
    };
    return () => {
      channel.close();
      hostChannelRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (!savedHostSession || hostRuntime) {
      setOtherTabActive(false);
      return;
    }
    const poll = () => {
      if (Date.now() - lastPresenceRef.current > PRESENCE_TIMEOUT_MS) setOtherTabActive(false);
      hostChannelRef.current?.postMessage({ type: 'PRESENCE_QUERY' });
    };
    poll();
    const interval = window.setInterval(poll, PRESENCE_POLL_MS);
    return () => window.clearInterval(interval);
  }, [savedHostSession, hostRuntime]);

  useEffect(() => {
    const onStorage = (event: StorageEvent) => {
      if (event.key === HOST_SESSION_KEY || event.key === null) {
        setSavedHostSession(readSavedHostSession());
      }
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  const persistNow = useCallback((runtime: HostRuntime) => {
    const persisted = {
      roomId: runtime.roomId,
      roomKey: runtime.keyText,
      snapshot: runtime.snapshot,
      lastActiveTimestamp: Date.now(),
    };
    persistHostSession(persisted);
    setSavedHostSession(persisted);
  }, []);

  /** Sends each connected Player their own snapshot, skipping Players whose view did not change. */
  const broadcastState = useCallback((runtime: HostRuntime) => {
    if (hostRef.current !== runtime) return;
    const sync = syncOf(runtime);
    const previous = sync.base ?? runtime.snapshot;
    sync.base = undefined;
    const next = runtime.snapshot;
    for (const [playerId, connection] of runtime.connections) {
      const connectedPlayer = next.players.find((person) => person.id === playerId);
      const playerSnapshot = connectedPlayer ? toPlayerSnapshot(next, connectedPlayer.token) : null;
      if (!connectedPlayer || !playerSnapshot) continue;
      const serialized = JSON.stringify(playerSnapshot);
      if (sync.lastSent.get(playerId) !== serialized) {
        sync.lastSent.set(playerId, serialized);
        void sendSecure(connection, { type: 'STATE', snapshot: playerSnapshot }, runtime.key, runtime.peer.id);
      }
      const oldPlayer = previous.players.find((person) => person.id === playerId);
      const oldTeam = previous.teams.find((team) => team.id === oldPlayer?.teamId);
      const newTeam = next.teams.find((team) => team.id === connectedPlayer.teamId);
      if (next.teamMode && connectedPlayer.teamId && newTeam &&
        (oldPlayer?.teamId !== connectedPlayer.teamId || oldTeam?.name !== newTeam.name || oldTeam?.color !== newTeam.color)) {
        const standing = rankTeams(next.teams, next.players).find((item) => item.team.id === newTeam.id);
        void sendSecure(connection, {
          type: 'TEAM_ASSIGNMENT_UPDATE',
          teamId: newTeam.id,
          teamName: newTeam.name,
          teamColor: newTeam.color,
          ...(standing ? { teamScore: standing.totalScore, teamRank: standing.rank } : {}),
        }, runtime.key, runtime.peer.id);
      }
    }
  }, []);

  function syncOf(runtime: HostRuntime) {
    return hostSyncFor(runtime, () => ({
      lastSent: new Map(),
      ui: createCoalescer(() => { if (hostRef.current === runtime) setSnapshot(runtime.snapshot); }, UI_COALESCE_MS),
      persist: createCoalescer(() => { if (hostRef.current === runtime) persistNow(runtime); }, PERSIST_COALESCE_MS),
      broadcast: createCoalescer(() => broadcastState(runtime), STATE_COALESCE_MS),
    }));
  }

  /**
   * Applies a new Room snapshot. Phase changes are applied at once; high-frequency changes (answers, joins,
   * presence) pass `deferred` so a burst is rendered, persisted and broadcast once instead of once per event.
   */
  const saveSnapshot = useCallback((runtime: HostRuntime, next: RoomSnapshot, deferred = false) => {
    const sync = syncOf(runtime);
    sync.base ??= runtime.snapshot;
    runtime.snapshot = next;
    if (deferred) {
      sync.ui.schedule();
      sync.persist.schedule();
      sync.broadcast.schedule();
      return;
    }
    sync.ui.cancel();
    sync.persist.cancel();
    sync.broadcast.cancel();
    setSnapshot(next);
    persistNow(runtime);
    broadcastState(runtime);
  }, []);

  useEffect(() => {
    // Do not lose the coalesced state when the tab goes away.
    const flush = () => flushHostSync(hostRef.current);
    window.addEventListener('pagehide', flush);
    document.addEventListener('visibilitychange', flush);
    return () => {
      window.removeEventListener('pagehide', flush);
      document.removeEventListener('visibilitychange', flush);
    };
  }, []);

  const finishRound = useCallback((runtime: HostRuntime) => {
    if (runtime.snapshot.phase !== 'QUESTION_ACTIVE') return;
    const questionIndex = runtime.snapshot.questionIndex;
    const question = runtime.snapshot.quiz.questions[questionIndex];
    const correctOptionIndex = correctAnswerCode(question);
    const correctText = correctAnswerText(question);
    const isFinalQuestion = questionIndex === runtime.snapshot.quiz.questions.length - 1;
    const answers = runtime.snapshot.answers ?? {};
    const scoredPlayers = runtime.snapshot.players.map((person) => {
      const answer = answers[person.token];
      const isCorrect = Boolean(answer && isAnswerCorrect(withAllAcceptedAnswers(runtime.snapshot.quiz, question), answer.selectedOption, answer.text));
      const reactionMs = answer && isCorrect && !answer.answeredDuringAudioClip
        ? Math.max(0, answer.timestamp - (runtime.snapshot.answerWindowStartTime ?? runtime.snapshot.startTime ?? answer.timestamp))
        : 0;
      const elapsedMs = answer
        ? Math.max(0, answer.timestamp - (runtime.snapshot.answerWindowStartTime ?? runtime.snapshot.startTime ?? answer.timestamp))
        : 0;
      const pointsGained = answer
        ? scoreAnswer(
          isCorrect,
          elapsedMs,
          question.timeLimit,
          runtime.snapshot.scoringMode ?? 'DYNAMIC',
          question.pointsWeight,
          answer.answeredDuringAudioClip,
        )
        : 0;
      return {
        ...person,
        score: person.score + pointsGained,
        correctAnswers: person.correctAnswers + Number(isCorrect),
        reactionMs: person.reactionMs + reactionMs,
        roundScore: pointsGained,
        roundReactionMs: reactionMs,
        lastCorrect: isCorrect,
      };
    });
    const rankedPlayers = rankPlayers(scoredPlayers);
    const finalPodium = isFinalQuestion ? {
      finalStandings: rankedPlayers.map((person) => ({
        playerId: person.id,
        nickname: person.nickname,
        score: person.score,
        rank: person.rank,
        correctAnswersCount: person.correctAnswers,
        totalQuestions: runtime.snapshot.quiz.questions.length,
        ...(person.teamId ? { teamId: person.teamId } : {}),
      })),
      ...(runtime.snapshot.teamMode ? { teamStandings: rankTeams(runtime.snapshot.teams, scoredPlayers) } : {}),
      mvp: runtime.snapshot.teamMode
        ? (() => {
          const winner = selectMvp(scoredPlayers);
          return winner ? { playerId: winner.id, nickname: winner.nickname } : null;
        })()
        : null,
    } : undefined;
    const next: RoomSnapshot = {
      ...runtime.snapshot,
      phase: 'ROUND_SUMMARY',
      endsAt: undefined,
      correctOptionIndex,
      podiumReadyEmitted: isFinalQuestion,
      roundAnswers: countRoundAnswers(runtime.snapshot.players, answers),
      ...(finalPodium ? { finalPodium } : {}),
      history: [
        ...(runtime.snapshot.history ?? []).filter((record) => record.questionIndex !== questionIndex),
        buildRoundRecord({
          questionIndex, question, players: rankedPlayers, answers,
          answerWindowStart: runtime.snapshot.answerWindowStartTime ?? runtime.snapshot.startTime,
          scoringMode: runtime.snapshot.scoringMode ?? 'DYNAMIC',
        }),
      ],
      players: rankedPlayers,
    };
    saveSnapshot(runtime, next);
    const rankedUpdatedPlayers = rankPlayers(next.players);
    for (const [playerId, connection] of runtime.connections) {
      const person = rankedUpdatedPlayers.find((candidate) => candidate.id === playerId);
      if (!person) continue;
      void sendSecure(connection, {
        type: 'TIME_UP',
        correctOption: correctOptionIndex,
        ...(correctText !== null ? { correctText } : {}),
      }, runtime.key, runtime.peer.id);
      const teamStanding = runtime.snapshot.teamMode
        ? rankTeams(runtime.snapshot.teams, rankedUpdatedPlayers).find((standing) => standing.team.id === person.teamId)
        : undefined;
      void sendSecure(connection, {
        type: 'SCORE_UPDATE',
        phase: 'ROUND_SUMMARY',
        currentScore: person.score,
        rank: person.rank,
        ...(teamStanding ? { teamScore: teamStanding.totalScore, teamRank: teamStanding.rank } : {}),
        isCorrect: person.lastCorrect === true,
        scoreGained: person.roundScore ?? 0,
        ...(person.lastCorrect === true && (person.roundReactionMs ?? 0) > 0 ? { answerTimeMs: person.roundReactionMs } : {}),
        ...(person.lastCorrect === true ? { speedBonus: speedBonusFor(person.roundScore ?? 0, runtime.snapshot.scoringMode ?? 'DYNAMIC', question.pointsWeight) } : {}),
        correctAnswersCount: person.correctAnswers,
        totalQuestions: runtime.snapshot.quiz.questions.length,
      }, runtime.key, runtime.peer.id);
      if (finalPodium) {
        void sendSecure(connection, { type: 'PODIUM_READY', ...finalPodium }, runtime.key, runtime.peer.id);
      }
    }
  }, [saveSnapshot]);

  const updatePlayerConnections = useCallback((runtime: HostRuntime, nextPlayers: Player[]) => {
    const roundAnswers = countRoundAnswers(nextPlayers, runtime.snapshot.answers);
    saveSnapshot(runtime, { ...runtime.snapshot, players: nextPlayers, roundAnswers }, true);
  }, [saveSnapshot]);

  useEffect(() => {
    const runtime = hostRef.current;
    if (!runtime) return;
    const interval = window.setInterval(() => {
      const now = Date.now();
      for (const [playerId, connection] of runtime.connections) {
        if (!connection.open) continue;
        const lastPong = runtime.lastPong.get(playerId) ?? 0;
        const player = runtime.snapshot.players.find((person) => person.id === playerId);
        if (player?.connected && now - lastPong >= 10_000) {
          updatePlayerConnections(runtime, runtime.snapshot.players.map((person) =>
            person.id === playerId ? { ...person, connected: false } : person));
        }
        void sendSecure(connection, { type: 'PING', timestamp: now }, runtime.key, runtime.peer.id);
      }
    }, 5_000);
    return () => window.clearInterval(interval);
  }, [hostRuntime, updatePlayerConnections]);

  const beginHostRoom = async (restored?: SavedHostSession) => {
    setHostBusy(true);
    setPeerConnectionState('connecting');
    setPeerError(null);
    let peer: RoomPeer | null = null;
    try {
      if (restored) {
        const currentSession = readSavedHostSession();
        if (!currentSession || currentSession.roomId !== restored.roomId) {
          setSavedHostSession(null);
          setNotice(t('savedRoomUnavailable'), 'error');
          setHostBusy(false);
          return;
        }
        restored = currentSession;
      }
      if (!restored) {
        const activeRoom = readSavedHostSession();
        if (activeRoom) {
          setSavedHostSession(activeRoom);
          setNotice(t('activeRoomCannotStart'), 'warning');
          setHostBusy(false);
          setScreen('library');
          return;
        }
      }
      if (!restored) writeRoomOptions(roomOptions);
      const id = restored?.roomId ?? crypto.randomUUID();
      const keyText = payloadEncryptionEnabled
        ? restored?.roomKey || await generateRoomKey()
        : '';
      const key = payloadEncryptionEnabled ? await importRoomKey(keyText) : null;
      hostChannelRef.current?.postMessage({ type: 'TAKEOVER', roomId: id });
      peer = await (await import('../p2p')).createHostPeerReady(id, keyText);
      setPeerConnectionState('connected');
      setHostBusy(false);
      const initialSnapshot: RoomSnapshot = restored
        ? {
          ...restored.snapshot,
          ...(restored.snapshot.phase === 'QUESTION_ACTIVE' && restored.snapshot.audioClipActive
            ? { audioClipActive: false, clipPending: true }
            : {}),
          players: restored.snapshot.players.map((person) => ({ ...person, connected: false })),
        }
        : {
          phase: 'LOBBY',
          quiz: applyRoomOptionsToQuiz(localizeQuiz(selectedQuiz, resolveQuizLanguage(selectedQuiz, roomLanguage)), roomOptions),
          questionIndex: 0,
          players: [],
          teams: teamMode ? makeTeams(teamCount) : [],
          teamMode,
          teamAssignment,
          scoringMode,
          options: roomOptions,
          playerLanguage,
          roundAnswers: 0,
        };
      const runtime: HostRuntime = {
        peer,
        roomId: id,
        key,
        keyText,
        connections: new Map(),
        lastPong: new Map(),
        snapshot: initialSnapshot,
        suppressAutoplay: Boolean(restored && initialSnapshot.phase === 'QUESTION_ACTIVE'),
        pendingJoins: new Map(),
        approveJoin: () => undefined,
        rejectJoin: () => undefined,
      };
      hostRef.current = runtime;
      setHostRuntime(runtime);
      setRoomId(id);
      setRoomKeyText(keyText);
      setSnapshot(runtime.snapshot);
      setScreen(runtime.snapshot.phase === 'LOBBY' ? 'lobby' : runtime.snapshot.phase === 'FINAL_PODIUM' ? 'podium' : runtime.snapshot.phase === 'ROUND_SUMMARY' ? 'summary' : 'question');
      const persistedSession = {
        roomId: id,
        roomKey: keyText,
        snapshot: runtime.snapshot,
        lastActiveTimestamp: Date.now(),
      };
      persistHostSession(persistedSession);
      setSavedHostSession(persistedSession);

      const sendJoinFailure = (
        connection: RoomConnection,
        errorCode: string,
        errorMessage: string,
        closeAfterSend = true,
        retryable = false,
      ) => {
        const response = sendSecure(connection, {
          type: 'JOIN_ACK',
          success: false,
          errorCode,
          errorMessage,
          ...(retryable ? { retryable: true } : {}),
          roomConfig: {
            gameMode: runtime.snapshot.teamMode ? 'TEAMS' : 'SOLO',
            teams: runtime.snapshot.teams,
            teamAssignment: runtime.snapshot.teamAssignment,
            teamCounts: runtime.snapshot.teams.map((team) => ({
              teamId: team.id,
              count: runtime.snapshot.players.filter((person) => person.teamId === team.id).length,
            })),
          },
        }, key, runtime.peer.id);
        if (closeAfterSend) void response.finally(() => connection.close());
      };
      const completeJoin = (connection: RoomConnection, joined: Player, reconnect: boolean) => {
        const players = reconnect
          ? runtime.snapshot.players.map((person) => person.id === joined.id ? joined : person)
          : [...runtime.snapshot.players, joined];
        const previousConnection = runtime.connections.get(joined.id);
        runtime.connections.set(joined.id, connection);
        runtime.lastPong.set(joined.id, Date.now());
        connection.on('close', () => {
          if (runtime.connections.get(joined.id) !== connection) return;
          runtime.connections.delete(joined.id);
          runtime.lastPong.delete(joined.id);
          updatePlayerConnections(runtime, runtime.snapshot.players.map((person) =>
            person.id === joined.id ? { ...person, connected: false } : person));
        });
        if (previousConnection && previousConnection !== connection) previousConnection.close();
        const next = { ...runtime.snapshot, players };
        const playerSnapshot = toPlayerSnapshot(next, joined.token);
        // Everyone else learns about the new Player through one coalesced broadcast instead of one STATE each.
        saveSnapshot(runtime, next, true);
        if (!playerSnapshot) return;
        syncOf(runtime).lastSent.set(joined.id, JSON.stringify(playerSnapshot));
        sendSecure(connection, {
          type: 'JOIN_ACK',
          success: true,
          sessionToken: joined.token,
          roomConfig: {
            gameMode: next.teamMode ? 'TEAMS' : 'SOLO',
            teams: next.teams,
            teamAssignment: next.teamAssignment,
          },
          playerSnapshot,
        }, key, runtime.peer.id);
      };
      const setPendingJoins = (pendingJoins: PendingJoin[]) => {
        saveSnapshot(runtime, { ...runtime.snapshot, pendingJoins });
      };
      runtime.approveJoin = (id) => {
        const entry = runtime.pendingJoins.get(id);
        if (!entry) return;
        runtime.pendingJoins.delete(id);
        const rest = (runtime.snapshot.pendingJoins ?? []).filter((person) => person.id !== id);
        runtime.snapshot = { ...runtime.snapshot, pendingJoins: rest };
        const decision = admitPlayer(runtime.snapshot, entry.message);
        if (!decision.ok) {
          setPendingJoins(rest);
          sendJoinFailure(entry.connection, decision.errorCode, decision.errorMessage, true);
          return;
        }
        completeJoin(entry.connection, decision.player, false);
      };
      runtime.rejectJoin = (id) => {
        const entry = runtime.pendingJoins.get(id);
        if (!entry) return;
        runtime.pendingJoins.delete(id);
        setPendingJoins((runtime.snapshot.pendingJoins ?? []).filter((person) => person.id !== id));
        sendJoinFailure(entry.connection, 'JOIN_REJECTED', 'The Host declined your request to join.', true);
      };
      const queueJoin = (connection: RoomConnection, message: WireMessage, player: Player) => {
        const entry = { id: player.id, nickname: player.nickname, ...(player.teamId ? { teamId: player.teamId } : {}) };
        runtime.pendingJoins.set(entry.id, { connection, message });
        connection.on('close', () => {
          if (!runtime.pendingJoins.delete(entry.id)) return;
          setPendingJoins((runtime.snapshot.pendingJoins ?? []).filter((person) => person.id !== entry.id));
        });
        setPendingJoins([...(runtime.snapshot.pendingJoins ?? []), entry]);
        void sendSecure(connection, { type: 'JOIN_PENDING' }, key, runtime.peer.id);
      };

      peer.on('connection', (connection) => {
        connection.on('data', (data) => {
          void decodeMessage<WireMessage>(data, key, connection.peer).then((message) => {
            if (message.type === 'JOIN' || message.type === 'RECONNECT') {
              const decision = admitPlayer(runtime.snapshot, message);
              if (!decision.ok) {
                sendJoinFailure(connection, decision.errorCode, decision.errorMessage, decision.closeAfterSend);
                return;
              }
              if (message.type === 'JOIN' && runtime.snapshot.options?.manualApproval) {
                queueJoin(connection, message, decision.player);
                return;
              }
              completeJoin(connection, decision.player, message.type === 'RECONNECT');
              return;
            }
            if (message.type === 'PONG') {
              const entry = [...runtime.connections.entries()].find(([, linked]) => linked === connection);
              if (!entry) return;
              runtime.lastPong.set(entry[0], Date.now());
              const player = runtime.snapshot.players.find((person) => person.id === entry[0]);
              if (player && !player.connected) {
                updatePlayerConnections(runtime, runtime.snapshot.players.map((person) =>
                  person.id === entry[0] ? { ...person, connected: true } : person));
              }
              return;
            }
            if (message.type === 'TEAM_CHANGE') {
              const entry = [...runtime.connections.entries()].find(([, linked]) => linked === connection);
              if (!entry) return;
              const player = runtime.snapshot.players.find((person) =>
                person.id === entry[0] && person.token === message.sessionToken);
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
            if (message.type === 'SUBMIT_ANSWER') {
              const linkedPlayer = [...runtime.connections.entries()].find(([, linked]) => linked === connection);
              const q = runtime.snapshot.quiz.questions[runtime.snapshot.questionIndex];
              if (!linkedPlayer) return;
              const rejection = getAnswerSubmissionRejection({
                phase: runtime.snapshot.phase,
                questionIndex: runtime.snapshot.questionIndex,
                submittedQuestionIndex: message.questionIndex,
                selectedOption: message.selectedOption,
                optionCount: answerCount(q),
                now: Date.now(),
                endsAt: runtime.snapshot.endsAt,
                audioClipActive: runtime.snapshot.audioClipActive,
              });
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
              const [playerId] = linkedPlayer;
              const linkedPerson = runtime.snapshot.players.find((person) => person.id === playerId);
              if (!linkedPerson) return;
              const previous = runtime.snapshot.answers?.[linkedPerson.token];
              if (previous?.selectedOption === option && previous.text === (text ?? undefined)) return;
              const next = withPlayerAnswer(runtime.snapshot, linkedPerson, option, Date.now(), text ?? undefined);
              saveSnapshot(runtime, next, true);
            }
            if (message.type === 'LEAVE') {
              const entry = [...runtime.connections.entries()].find(([, linked]) => linked === connection);
              if (!entry) return;
              const activePlayer = runtime.snapshot.players.find((person) => person.id === entry[0]);
              if (!activePlayer || message.sessionToken !== activePlayer.token) return;
              runtime.connections.delete(entry[0]);
              runtime.lastPong.delete(entry[0]);
              saveSnapshot(runtime, removeRoomPlayer(runtime.snapshot, entry[0]), true);
              connection.close();
            }
          }).catch((error: unknown) => {
            console.warn('Ignored an invalid room message.', error);
          });
        });
      });
      peer.on('error', (error) => {
        setPeerConnectionState('error');
        setPeerError({ kind: 'peer', code: (error as { type?: string }).type || 'network' });
        setHostBusy(false);
      });
    } catch (error) {
      peer?.destroy();
      const code = error && typeof error === 'object' && 'type' in error && typeof error.type === 'string'
        ? error.type
        : '';
      setPeerConnectionState('error');
      setPeerError(code ? { kind: 'peer', code } : { kind: 'copy', key: 'cannotStartRoom' });
      setHostBusy(false);
    }
  };

  const markAudioClipStarted = useCallback(() => {
    const runtime = hostRef.current;
    if (!runtime || runtime.snapshot.phase !== 'QUESTION_ACTIVE' || !runtime.snapshot.clipPending) return;
    saveSnapshot(runtime, { ...runtime.snapshot, audioClipActive: true, clipPending: false });
  }, [saveSnapshot]);

  const endAudioClip = useCallback(() => {
    const runtime = hostRef.current;
    if (!runtime || runtime.snapshot.phase !== 'QUESTION_ACTIVE' ||
      (!runtime.snapshot.clipPending && !runtime.snapshot.audioClipActive)) return;
    const answerWindowStartTime = Date.now();
    const question = runtime.snapshot.quiz.questions[runtime.snapshot.questionIndex];
    const next = {
      ...runtime.snapshot,
      audioClipActive: false,
      clipPending: false,
      answerWindowStartTime,
      endsAt: answerWindowStartTime + question.timeLimit * 1000,
    };
    saveSnapshot(runtime, next);
    for (const connection of runtime.connections.values()) {
      void sendSecure(connection, {
        type: 'AUDIO_CLIP_ENDED',
        questionIndex: runtime.snapshot.questionIndex,
        answerWindowStartTime,
        timeLimit: question.timeLimit,
      }, runtime.key, runtime.peer.id);
    }
  }, [saveSnapshot]);

  const startQuestion = (skipMissingMedia = false) => {
    if (!hostRef.current) return;
    const runtime = hostRef.current;
    runtime.suppressAutoplay = false;
    const questionIndex = runtime.snapshot.questionIndex;
    const question = runtime.snapshot.quiz.questions[questionIndex];
    const missingUpload = question.audioSourceType === 'upload' && !question.uploadedMediaId;
    if (missingUpload && !skipMissingMedia) {
      setNotice(t('missingQuestionUpload', { number: questionIndex + 1 }), 'error');
      return;
    }
    const startTime = Date.now();
    const hasAudioClip = Boolean(question.audioSourceType && !missingUpload);
    const next: RoomSnapshot = {
      ...runtime.snapshot,
      phase: 'QUESTION_ACTIVE',
      startTime,
      answerWindowStartTime: hasAudioClip ? undefined : startTime,
      endsAt: hasAudioClip ? undefined : startTime + question.timeLimit * 1000,
      audioClipActive: false,
      clipPending: hasAudioClip,
      answers: {},
      roundAnswers: 0,
      correctOptionIndex: undefined,
      players: runtime.snapshot.players.map((person) => ({
        ...person,
        lastAnswer: undefined,
        lastAnswerText: undefined,
        lastCorrect: undefined,
        roundScore: undefined,
        roundReactionMs: undefined,
      })),
    };
    saveSnapshot(runtime, next);
    setCountdown(0);
    for (const connection of runtime.connections.values()) {
      void sendSecure(connection, {
        type: 'QUESTION_START',
        questionIndex,
        timeLimit: question.timeLimit,
        optionsCount: questionSlotCount(question),
        startTime,
        ...(hasAudioClip ? { audioClipDurationSec: question.audioDurationSec ??
          (question.audioEndSec !== undefined ? question.audioEndSec - question.audioStartSec : undefined) } : {}),
      }, runtime.key, runtime.peer.id);
    }
    setScreen('question');
  };

  const advanceHost = (skipMissingMedia = false) => {
    if (!hostRef.current) return;
    const runtime = hostRef.current;
    if (runtime.snapshot.questionIndex + 1 >= runtime.snapshot.quiz.questions.length) {
      const next = { ...runtime.snapshot, phase: 'FINAL_PODIUM' as Phase, endsAt: undefined };
      saveSnapshot(runtime, next);
      setScreen('podium');
    } else {
      const questionIndex = runtime.snapshot.questionIndex + 1;
      const question = runtime.snapshot.quiz.questions[questionIndex];
      if (question.audioSourceType === 'upload' && !question.uploadedMediaId && !skipMissingMedia) {
        setNotice(t('missingQuestionUpload', { number: questionIndex + 1 }), 'error');
        return;
      }
      // Not persisted yet: the previous round's answers do not fit this question (an ordering code can exceed its
      // option count), so startQuestion saves the snapshot once they are cleared.
      runtime.snapshot = { ...runtime.snapshot, questionIndex };
      startQuestion(skipMissingMedia);
    }
  };

  const endHostRoom = (announce = true, preserveSession = false) => {
    const runtime = hostRef.current;
    if (runtime && announce) {
      const notifications = [...runtime.connections.values()].map((connection) =>
        sendSecure(connection, {
          type: 'SESSION_ENDED',
          reason: 'HOST_ENDED_EARLY',
        }, runtime.key, runtime.peer.id));
      void Promise.allSettled(notifications).finally(() => runtime.peer.destroy());
    } else {
      runtime?.peer.destroy();
    }
    if (runtime) disposeHostSync(runtime);
    hostRef.current = null;
    setHostRuntime(null);
    setPeerConnectionState('disconnected');
    setSnapshot(null);
    setRoomId('');
    setRoomKeyText('');
    setScreen('library');
    setHostBusy(false);
    if (!preserveSession) {
      localStorage.removeItem(HOST_SESSION_KEY);
      setSavedHostSession(null);
    }
  };

  const retryHosting = () => {
    const saved = readSavedHostSession();
    endHostRoom(false, true);
    if (saved) void beginHostRoom(saved);
    else setScreen('setup');
  };

  const closeSavedHostRoom = () => {
    const returnToSetup = screen === 'setup';
    endHostRoom(true);
    setPeerError(null);
    if (returnToSetup) setScreen('setup');
  };

  const kickPlayer = (id: string) => {
    const runtime = hostRef.current;
    if (!runtime) return;
    const connection = runtime.connections.get(id);
    runtime.connections.delete(id);
    runtime.lastPong.delete(id);
    const removedPlayer = runtime.snapshot.players.find((person) => person.id === id);
    const answers = { ...runtime.snapshot.answers };
    if (removedPlayer) delete answers[removedPlayer.token];
    const players = runtime.snapshot.players.filter((person) => person.id !== id);
    saveSnapshot(runtime, {
      ...runtime.snapshot,
      players,
      answers,
      roundAnswers: countRoundAnswers(players, answers),
    });
    if (connection) {
      void sendSecure(connection, { type: 'KICK' }, runtime.key, runtime.peer.id).finally(() => connection.close());
    }
  };

  const applyTeamAssignments = (assignments: Map<string, string>) => {
    const runtime = hostRef.current;
    if (!runtime || !runtime.snapshot.teamMode ||
      (runtime.snapshot.phase !== 'LOBBY' && runtime.snapshot.phase !== 'ROUND_SUMMARY')) return false;
    const previousPlayers = runtime.snapshot.players;
    const players = previousPlayers.map((person) => {
      const teamId = assignments.get(person.id);
      return teamId && runtime.snapshot.teams.some((team) => team.id === teamId)
        ? { ...person, teamId }
        : person;
    });
    const changed = players.filter((person, index) => person.teamId !== previousPlayers[index].teamId);
    if (!changed.length) return false;
    saveSnapshot(runtime, { ...runtime.snapshot, players });
    return true;
  };

  const movePlayerToTeam = (playerId: string, teamId: string) => {
    const runtime = hostRef.current;
    const person = runtime?.snapshot.players.find((player) => player.id === playerId);
    const team = runtime?.snapshot.teams.find((candidate) => candidate.id === teamId);
    if (!person || !team || person.teamId === teamId) return;
    const moved = applyTeamAssignments(new Map([[playerId, teamId]]));
    setNotice(moved ? t('playerMovedToTeam', { name: person.nickname, team: team.name }) : t('teamAssignmentUnavailable'), moved ? 'success' : 'error');
  };

  const balanceTeams = (shuffle = false) => {
    const runtime = hostRef.current;
    if (!runtime || !runtime.snapshot.teamMode ||
      (runtime.snapshot.phase !== 'LOBBY' && runtime.snapshot.phase !== 'ROUND_SUMMARY')) return;
    const players = [...runtime.snapshot.players];
    if (shuffle) {
      for (let index = players.length - 1; index > 0; index -= 1) {
        const random = new Uint32Array(1);
        crypto.getRandomValues(random);
        const swapIndex = random[0] % (index + 1);
        [players[index], players[swapIndex]] = [players[swapIndex], players[index]];
      }
    } else {
      players.sort((left, right) => left.nickname.localeCompare(right.nickname));
    }
    const assignments = new Map(players.map((person, index) =>
      [person.id, runtime.snapshot.teams[index % runtime.snapshot.teams.length].id]));
    applyTeamAssignments(assignments);
  };

  const copyRoomLink = async () => {
    try {
      await navigator.clipboard.writeText(roomUrl);
      setCopyState('copied');
      window.setTimeout(() => setCopyState('copy'), 1800);
    } catch {
      setCopyState('select');
    }
  };

  const copyRoomCode = async () => {
    try {
      await navigator.clipboard.writeText(secureRoomCode);
      setRoomCodeCopyState('copied');
      window.setTimeout(() => setRoomCodeCopyState('copy'), 1800);
    } catch {
      setRoomCodeCopyState('select');
    }
  };


  const approveJoin = (id: string) => hostRef.current?.approveJoin(id);
  const rejectJoin = (id: string) => hostRef.current?.rejectJoin(id);

  return { approveJoin, rejectJoin, finishRound, beginHostRoom, markAudioClipStarted, endAudioClip, startQuestion, advanceHost, endHostRoom, retryHosting, closeSavedHostRoom, kickPlayer, movePlayerToTeam, balanceTeams, copyRoomLink, copyRoomCode };
}

export type HostRoomApi = ReturnType<typeof useHostRoom>;
