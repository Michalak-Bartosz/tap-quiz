import { useCallback, useEffect, useState } from 'react';
import type { RoomConnection, RoomPeer } from '../p2p';
import { translate } from '../i18n';
import { teamLabel } from '../i18n/teamNames';
import { autoEndCloseAt, deadlineCloseAt } from '../round/roundClock';
import { clipEnded, clipStarted, openQuestion } from '../round/roundTransitions';
import { closeBidding, eligibleBuzzers, isBuzzerQuestion, judgeFloor, takeFloor } from '../round/buzzRound';
import { BUZZER_PING_INTERVAL_MS, pickWinner, tappedAt } from '../buzzer';
import { scoreRound } from '../round/scoreRound';
import { localizeQuiz, resolveQuizLanguage, questionSlotCount, rankTeams, rankPlayers, speedBonusFor, removePlayerFromPodium, type BuzzAnswer, type Phase, type PendingJoin, type Player, type RoomSnapshot } from '../domain';
import { countRoundAnswers, toPlayerSnapshot } from '../roomSnapshots';
import { createOrderedReceiver, generateRoomKey, importRoomKey, payloadEncryptionEnabled, sendSecure } from '../transport';
import { WireMessage, HostRuntime, SavedHostSession } from '../app/types';
import { HOST_SESSION_KEY, PRESENCE_POLL_MS, PRESENCE_TIMEOUT_MS } from './constants';
import { readSavedHostSession, persistHostSession, writeRoomOptions } from '../app/storage';
import { balancedTeamAssignments, makeTeams } from '../app/teams';
import { createCoalescer, disposeHostSync, flushHostSync, hostSyncFor, PERSIST_COALESCE_MS, STATE_COALESCE_MS, UI_COALESCE_MS } from './hostSync';
import { admitPlayer, teamCountsOf, withJoinedPlayer } from './hostJoin';
import { handleHostMessage } from './hostMessages';
import { toJudgeView } from '../round/judgeView';
import { canRetarget } from '../round/singleRound';
import { pendingGraceMs } from '../answerGrace';
import { applyRoomOptionsToQuiz } from '../roomOptions';
import type { AppState } from './useAppState';
import { useWakeLock } from './useWakeLock';

export function useHostRoom(state: AppState) {
  const { screen, setScreen, locale, setNotice, hostRuntime, setHostRuntime, hostRef, hostChannelRef, lastPresenceRef, playerRef, clockOffsetRef, snapshot, setSnapshot, setRoomKeyText, setRoomId, setPeerError, setPeerConnectionState, setHostBusy, savedHostSession, setSavedHostSession, setOtherTabActive, setCountdown, setCopyState, teamMode, teamCount, teamAssignment, scoringMode, roomOptions, roomLanguage, playerLanguage, t, selectedQuiz, roomUrl } = state;
  // The countdown shown on the Host; closing the question is the job of the round clock below.
  useEffect(() => {
    if (!snapshot?.endsAt || snapshot.phase !== 'QUESTION_ACTIVE') return;
    const update = () => setCountdown(Math.max(0, Math.ceil((snapshot.endsAt! - (Date.now() + clockOffsetRef.current)) / 1000)));
    update();
    const interval = window.setInterval(update, 200);
    return () => window.clearInterval(interval);
  }, [snapshot?.endsAt, snapshot?.phase, snapshot?.audioClipActive]);

  // Closing the open question: at its deadline plus the longest grace of a Player who has not answered yet (so a late-arriving
  // answer can still be recorded; each Player's own grace still decides whether theirs counts), or early, after a short visible
  // pause, once every connected Player has answered. Any change (a new answer, a Player joining) restarts the early-end pause,
  // so a changed answer cancels it. One timer, set for whichever of the two comes first; the grace is read again when it fires.
  const [autoEndMs, setAutoEndMs] = useState<number | null>(null);
  useEffect(() => {
    const runtime = hostRef.current;
    if (!runtime || runtime.snapshot.phase !== 'QUESTION_ACTIVE') {
      setAutoEndMs(null);
      return;
    }
    const autoEndAt = autoEndCloseAt(runtime.snapshot, Date.now() + clockOffsetRef.current);
    setAutoEndMs(autoEndAt === null ? null : Math.max(0, autoEndAt - (Date.now() + clockOffsetRef.current)));
    let timer: number | undefined;
    const tick = () => {
      if (hostRef.current !== runtime) return;
      const now = Date.now();
      const deadlineAt = deadlineCloseAt(runtime.snapshot, pendingGraceMs(runtime));
      const due = Math.min(deadlineAt ?? Infinity, autoEndAt === null ? Infinity : autoEndAt - clockOffsetRef.current);
      if (due === Infinity) return;
      if (now >= due) {
        setAutoEndMs(null);
        finishRound(runtime);
        return;
      }
      timer = window.setTimeout(tick, due - now);
    };
    tick();
    return () => window.clearTimeout(timer);
  }, [snapshot?.players, snapshot?.answers, snapshot?.phase, snapshot?.endsAt, snapshot?.audioClipActive, (snapshot as RoomSnapshot | null)?.clipPending]);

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

  /** The judge's phone gets what it needs to hear the answer and decide; it is not a Player and receives no Player snapshot. */
  const pushJudgeState = (runtime: HostRuntime) => {
    if (runtime.judges.size === 0) return;
    const view = toJudgeView(runtime.snapshot);
    for (const connection of runtime.judges) {
      if (connection.open) void sendSecure(connection, { type: 'JUDGE_STATE', view }, runtime.key, runtime.peer.id);
    }
  };

  /** Sends each connected Player their own snapshot, skipping Players whose view did not change. */
  const broadcastState = useCallback((runtime: HostRuntime) => {
    if (hostRef.current !== runtime) return;
    const sync = syncOf(runtime);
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
          ...(standing ? { teamScore: standing.averageScore, teamRank: standing.rank } : {}),
        }, runtime.key, runtime.peer.id);
      }
    }
    if (runtime.teamWatchers?.size) {
      const counts = teamCountsOf(next);
      const serialized = JSON.stringify(counts);
      for (const [connection, last] of runtime.teamWatchers) {
        if (last === serialized) continue;
        runtime.teamWatchers.set(connection, serialized);
        void sendSecure(connection, { type: 'TEAM_COUNTS', teams: next.teams, teamCounts: counts }, runtime.key, runtime.peer.id);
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
    if (runtime.buzzTimer !== undefined) window.clearTimeout(runtime.buzzTimer);
    runtime.buzzTimer = undefined;
    runtime.buzzRound = undefined;
    const { question, correctOptionIndex, correctText, finalPodium, next } = scoreRound(runtime.snapshot, Date.now());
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
        ...(teamStanding ? { teamScore: teamStanding.averageScore, teamRank: teamStanding.rank } : {}),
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
    // Checked every second; a Player is pinged every 5 s, every second while a buzzer question is open, so the round-trip
    // estimates that order the claims are fresh.
    let lastPing = 0;
    const interval = window.setInterval(() => {
      const now = Date.now();
      const buzzerOpen = runtime.snapshot.phase === 'QUESTION_ACTIVE' && isBuzzerQuestion(runtime.snapshot);
      const pingEvery = buzzerOpen ? BUZZER_PING_INTERVAL_MS : 5_000;
      if (now - lastPing < pingEvery - 100) return;
      lastPing = now;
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
      // Doubles as the judge's heartbeat: a phone that hears nothing for a while knows the link is dead.
      pushJudgeState(runtime);
    }, 1_000);
    // The auction ends on time, not on the next once-a-second check.
    const auction = window.setInterval(() => {
      const bid = runtime.snapshot.phase === 'QUESTION_ACTIVE' ? runtime.snapshot.buzz?.bid : undefined;
      if (bid && !bid.done && Date.now() >= bid.endsAt) saveSnapshot(runtime, closeBidding(runtime.snapshot));
    }, 250);
    return () => { window.clearInterval(interval); window.clearInterval(auction); };
  }, [hostRuntime, updatePlayerConnections]);

  const beginHostRoom = async (restored?: SavedHostSession) => {
    // The Host's clock is the reference: an offset left over from an earlier Player session would skew every timer.
    clockOffsetRef.current = 0;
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
        rttSamples: new Map(),
        judgeToken: crypto.randomUUID(),
        judges: new Set(),
        snapshot: initialSnapshot,
        suppressAutoplay: Boolean(restored && initialSnapshot.phase === 'QUESTION_ACTIVE'),
        pendingJoins: new Map(),
        approvedJoins: new WeakSet(),
        teamWatchers: new Map(),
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
            teamCounts: teamCountsOf(runtime.snapshot),
          },
        }, key, runtime.peer.id);
        if (closeAfterSend) void response.finally(() => connection.close());
        else if (runtime.snapshot.teamMode && runtime.teamWatchers) {
          // The Player stays connected while choosing a team: keep the counts they see up to date.
          runtime.teamWatchers.set(connection, JSON.stringify(teamCountsOf(runtime.snapshot)));
          connection.on('close', () => runtime.teamWatchers?.delete(connection));
        }
      };
      const completeJoin = (connection: RoomConnection, joined: Player, reconnect: boolean) => {
        const players = reconnect
          ? runtime.snapshot.players.map((person) => person.id === joined.id ? joined : person)
          : withJoinedPlayer(runtime.snapshot, joined);
        const previousConnection = runtime.connections.get(joined.id);
        runtime.teamWatchers?.delete(connection);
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
          // A team problem is recoverable: keep the connection and the Host's approval so the Player picks again.
          if (!decision.closeAfterSend) runtime.approvedJoins?.add(entry.connection);
          sendJoinFailure(entry.connection, decision.errorCode, decision.errorMessage, decision.closeAfterSend);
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
        const receive = createOrderedReceiver<WireMessage>(key, (message) => {
          handleHostMessage({ runtime, key, saveSnapshot, updatePlayerConnections, sendJoinFailure, queueJoin, completeJoin, scheduleBuzzSettle, judgeBuzz }, connection, message);
        }, (error) => console.warn('Ignored an invalid room message.', error));
        connection.on('data', (data) => receive(data, connection.peer));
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

  const markAudioClipStarted = useCallback((clipSeconds?: number) => {
    const runtime = hostRef.current;
    if (!runtime) return;
    const next = clipStarted(runtime.snapshot, Date.now(), clipSeconds);
    if (next) saveSnapshot(runtime, next);
  }, [saveSnapshot]);

  const endAudioClip = useCallback(() => {
    const runtime = hostRef.current;
    if (!runtime) return;
    const next = clipEnded(runtime.snapshot, Date.now());
    if (!next) return;
    saveSnapshot(runtime, next);
    const question = next.quiz.questions[next.questionIndex];
    for (const connection of runtime.connections.values()) {
      void sendSecure(connection, {
        type: 'AUDIO_CLIP_ENDED',
        questionIndex: next.questionIndex,
        answerWindowStartTime: next.answerWindowStartTime,
        timeLimit: question.timeLimit,
        endsAt: next.endsAt,
      }, runtime.key, runtime.peer.id);
    }
  }, [saveSnapshot]);

  // The collected claims of a buzzer attempt are settled a moment after the first one, so a tap that travelled slower but was
  // pressed first can still win; the arbiter orders them by corrected time.
  const settleBuzz = (runtime: HostRuntime) => {
    runtime.buzzTimer = undefined;
    const round = runtime.buzzRound;
    const current = runtime.snapshot;
    if (!round || !current.buzz || current.buzz.step !== 'ARMED' || round.attempt !== current.buzz.attempt ||
      round.questionIndex !== current.questionIndex) return;
    const winner = pickWinner(round);
    runtime.buzzRound = undefined;
    if (!winner) return;
    const question = current.quiz.questions[current.questionIndex];
    saveSnapshot(runtime, takeFloor(current, winner.playerId, tappedAt(winner), Date.now(), question.buzzer?.answerSec));
  };
  const scheduleBuzzSettle = (runtime: HostRuntime, delayMs: number) => {
    if (runtime.buzzTimer !== undefined) return;
    runtime.buzzTimer = window.setTimeout(() => settleBuzz(runtime), delayMs);
  };

  /** The Host's verdict on the answer of the Player who holds the floor. */
  const judgeBuzz = (verdict: 'correct' | 'wrong', answer?: BuzzAnswer) => {
    const runtime = hostRef.current;
    if (!runtime || runtime.snapshot.phase !== 'QUESTION_ACTIVE' || runtime.snapshot.buzz?.step !== 'HELD') return;
    const next = judgeFloor(runtime.snapshot, verdict, Date.now(), answer);
    saveSnapshot(runtime, next);
    // Nobody left to buzz in after a wrong answer: the question is over.
    if (verdict === 'correct' || eligibleBuzzers(next).length === 0) finishRound(runtime);
  };

  /** "Host picks": hands the open single-delivery question to another Player, until somebody has answered. */
  const retargetSingle = (playerId: string) => {
    const runtime = hostRef.current;
    if (!runtime || !canRetarget(runtime.snapshot, playerId)) return;
    saveSnapshot(runtime, { ...runtime.snapshot, target: playerId });
  };

  const startQuestion = (skipMissingMedia = false) => {
    if (!hostRef.current) return;
    const runtime = hostRef.current;
    // A double click must not restart a running question or start one after the podium.
    if (runtime.snapshot.phase !== 'LOBBY' && runtime.snapshot.phase !== 'ROUND_SUMMARY') return;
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
    const next = openQuestion(runtime.snapshot, startTime, hasAudioClip);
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
    // Only a scored round can be left: a double click on "Next" would otherwise skip an unscored question.
    if (runtime.snapshot.phase !== 'ROUND_SUMMARY') return;
    if (runtime.snapshot.questionIndex + 1 >= runtime.snapshot.quiz.questions.length || runtime.snapshot.finalPodium) {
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

  // The Host screen is on a TV or laptop for the whole game; it must not dim between questions. No banner, no extra UI.
  useWakeLock(['lobby', 'question', 'summary', 'podium'].includes(screen) && !!hostRuntime, 'Host screen');

  const endHostRoom = (announce = true, preserveSession = false) => {
    const runtime = hostRef.current;
    if (runtime && announce) {
      // Players still waiting for approval are told too, instead of being left to a silent disconnect.
      const waiting = [...runtime.pendingJoins.values()].map((entry) => entry.connection);
      const notifications = [...runtime.connections.values(), ...waiting].map((connection) =>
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
    runtime.rttSamples.delete(id);
    const removedPlayer = runtime.snapshot.players.find((person) => person.id === id);
    const answers = { ...runtime.snapshot.answers };
    if (removedPlayer) delete answers[removedPlayer.token];
    const players = runtime.snapshot.players.filter((person) => person.id !== id);
    saveSnapshot(runtime, {
      ...runtime.snapshot,
      players,
      answers,
      roundAnswers: countRoundAnswers(players, answers),
      ...(runtime.snapshot.finalPodium
        ? { finalPodium: removePlayerFromPodium(runtime.snapshot.finalPodium, id, players, runtime.snapshot.teams) }
        : {}),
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
    setNotice(moved ? t('playerMovedToTeam', { name: person.nickname, team: teamLabel(team, locale) ?? team.name }) : t('teamAssignmentUnavailable'), moved ? 'success' : 'error');
  };

  const balanceTeams = (shuffle = false) => {
    const runtime = hostRef.current;
    if (!runtime || !runtime.snapshot.teamMode ||
      (runtime.snapshot.phase !== 'LOBBY' && runtime.snapshot.phase !== 'ROUND_SUMMARY')) return;
    const assignments = balancedTeamAssignments(runtime.snapshot.players, runtime.snapshot.teams, shuffle);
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

  const shareRoomLink = async () => {
    try {
      await navigator.share({ title: selectedQuiz?.title, url: roomUrl });
    } catch (error) {
      if ((error as { name?: string }).name !== 'AbortError') void copyRoomLink();
    }
  };


  const approveJoin = (id: string) => hostRef.current?.approveJoin(id);
  const rejectJoin = (id: string) => hostRef.current?.rejectJoin(id);

  return { autoEndMs, judgeBuzz, retargetSingle, approveJoin, rejectJoin, finishRound, beginHostRoom, markAudioClipStarted, endAudioClip, startQuestion, advanceHost, endHostRoom, retryHosting, closeSavedHostRoom, kickPlayer, movePlayerToTeam, balanceTeams, copyRoomLink, shareRoomLink };
}

