import type { ReactionEmoji } from '../game/reactions';
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { BUZZ_CLAIM, buzzKeyOf } from '../game/buzzer';
import type { RoomPeer } from '../net/p2p';
import { type PlayerRoomSnapshot } from '../domain';
import { createOrderedReceiver, importRoomKey, insecureNoKeyAllowed, payloadEncryptionEnabled, sendSecure } from '../net/transport';
import { assertOnline, nextReconnectRetry, SLOW_RETRY_MS } from '../net/reconnect';
import { WireMessage, PlayerRuntime, RoomInviteInfo } from '../app/types';
import { PLAYER_SESSION_KEY } from '../app/constants';
import { readSavedPlayer, persistPlayerSnapshot, writePlayerSession, clearPlayerSession, TAB_ID, deviceId } from '../app/storage';
import { clearRoomAccessFromUrl, getJudgeUrl, getRoomUrl, parseRoomAccessCode } from '../app/roomUrl';
import type { AppState } from '../app/useAppState';
import { handlePlayerMessage } from './playerMessages';
import { handshakeMessage, pendingPlayerSession, resolveJoinInput } from './connect/joinInput';
import { connectionClosedAction, peerFailureAction } from './connect/peerFailure';
import { clearUnconfirmedAnswer, rememberUnconfirmedAnswer } from './unconfirmedAnswer';
import { useWakeLock } from '../app/useWakeLock';

/** The Host pings every 5 s; this long without any message from it means the connection is dead. */
const HOST_SILENCE_LIMIT_MS = 15_000;
const ANSWER_NOT_SENT_TOAST = 'answer-not-sent';

export type PlayerRoomState = Pick<AppState, 'locale' | 'joinRoomId' | 'initialInviteInfo' | 'setSavedPlayerAtStart' | 'screen' | 'setScreen' | 'hapticsEnabled' | 'playerRef' | 'reconnectAttemptsRef' | 'reconnectTimerRef' | 'playerReconnectEnabledRef' | 'teamChangeTimerRef' | 'clockOffsetRef' | 'pendingRoundRef' | 'snapshot' | 'setSnapshot' | 'playerBusy' | 'setPlayerBusy' | 'playerConnectionState' | 'setPlayerConnectionState' | 'notify' | 'nickname' | 'roomCodeInput' | 'setRoomCodeInput' | 'setShowRoomCodeInput' | 'setJoinError' | 'joinTeams' | 'setJoinTeams' | 'setJoinTeamCounts' | 'selectedTeamId' | 'setSelectedTeamId' | 'playerToken' | 'setPlayerToken' | 'setTeamChangeBusy' | 'setTeamChangeError' | 'selectedOption' | 'setSelectedOption' | 'setSelectedText' | 'setPlayerError' | 'clearRejectedPlayerSession' | 'setNotice' | 't'> &
  Pick<AppState, 'setJoinPending'>;

export function usePlayerRoom(state: PlayerRoomState) {
  const { locale, joinRoomId, initialInviteInfo, setSavedPlayerAtStart, screen, setScreen, hapticsEnabled, playerRef, reconnectAttemptsRef, reconnectTimerRef, playerReconnectEnabledRef, teamChangeTimerRef, clockOffsetRef, pendingRoundRef, snapshot, setSnapshot, playerBusy, setPlayerBusy, playerConnectionState, setPlayerConnectionState, notify, nickname, roomCodeInput, setRoomCodeInput, setShowRoomCodeInput, setJoinError, joinTeams, setJoinTeams, setJoinTeamCounts, selectedTeamId, setSelectedTeamId, playerToken, setPlayerToken, setTeamChangeBusy, setTeamChangeError, selectedOption, setSelectedOption, setSelectedText, setPlayerError, clearRejectedPlayerSession, setNotice, t } = state;
  /** Connection handlers live longer than the render that made them: they read the dictionary of the language now picked. */
  const tRef = useRef(t);
  tRef.current = t;
  const tNow: typeof t = (...args) => tRef.current(...args);
  const commitPendingRound = useCallback(() => {
    const pending = pendingRoundRef.current;
    if (!pending || pending.timeUp === undefined || !pending.scoreUpdate || !pending.snapshot) return;
    const scoreUpdate = pending.scoreUpdate;
    const updatedSelf = {
      ...pending.snapshot.self,
      lastCorrect: scoreUpdate.tookPart === false ? undefined : scoreUpdate.isCorrect === true,
      roundScore: Number(scoreUpdate.scoreGained),
      roundBonus: Number.isFinite(scoreUpdate.bonus) ? Number(scoreUpdate.bonus) : undefined,
      score: Number(scoreUpdate.currentScore),
      correctAnswers: Number(scoreUpdate.correctAnswersCount),
      ...(Number.isInteger(scoreUpdate.rank) ? { rank: Number(scoreUpdate.rank) } : {}),
      ...(Number.isInteger(scoreUpdate.streak) ? { streak: Number(scoreUpdate.streak) } : {}),
      ...(Number.isInteger(scoreUpdate.prevRank) ? { prevRank: Number(scoreUpdate.prevRank) } : {}),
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
      lastCorrectText: pending.correctText ?? null,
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
    setSelectedText(updatedSelf.lastAnswerText ?? '');
    setScreen('playerResult');
  }, []);

  useEffect(() => {
    const onVisibilityChange = () => {
      if (!playerReconnectEnabledRef.current || document.visibilityState !== 'visible' || playerBusy) return;
      const saved = readSavedPlayer();
      if (!saved) return;
      if (screen === 'playerPodium' && !saved.token) return;
      const runtime = playerRef.current;
      if (!runtime?.connection.open) {
        const slowWaiting = slowRetryPendingRef.current && reconnectTimerRef.current !== null;
        if (slowWaiting) {
          window.clearTimeout(reconnectTimerRef.current!);
          reconnectTimerRef.current = null;
          void connectPlayer();
        } else if (reconnectTimerRef.current === null) retryPlayerConnection();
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

  useWakeLock(['playerLobby', 'answering', 'playerResult', 'playerPodium'].includes(screen), 'player screen');

  // A dead connection is not always reported: after a Wi-Fi/mobile switch the data channel can stay "open" for a long time while
  // nothing arrives. The Host pings every 5 s, so silence for 15 s means the Host is unreachable: close the connection so the normal
  // reconnect (and the visible "reconnecting" state) takes over instead of letting the Player tap answers into the void.
  useEffect(() => {
    if (!['playerLobby', 'answering', 'playerResult', 'playerPodium'].includes(screen)) return;
    const interval = window.setInterval(() => {
      const runtime = playerRef.current;
      if (!runtime?.connection.open || !playerReconnectEnabledRef.current || document.visibilityState !== 'visible') return;
      if (Date.now() - lastHostSeenRef.current > HOST_SILENCE_LIMIT_MS) runtime.connection.close();
    }, 3_000);
    const onVisible = () => { if (document.visibilityState === 'visible') lastHostSeenRef.current = Date.now(); };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [screen]);

  // A reload restores the saved Player session: on the Join screen (mid-question, lobby, waiting for the Host, ...), the
  // result screen or the podium (the Host may start another game). Reconnect on its own instead of waiting for a tap on "Resume game". Failures are bounded: a missing Host ends in
  // the existing error (no automatic loop) and the explicit Resume/Leave buttons stay available.
  const autoResumedRef = useRef(false);
  const lastHostSeenRef = useRef(Date.now());
  /** True while the timer in `reconnectTimerRef` is the slow background search for a Host that is still gone. */
  const slowRetryPendingRef = useRef(false);
  /** Counts connection attempts: an attempt that is no longer the newest (cancelled, left, superseded) stops at its next step. */
  const attemptRef = useRef(0);
  const clearRetryTimer = () => {
    if (reconnectTimerRef.current !== null) window.clearTimeout(reconnectTimerRef.current);
    reconnectTimerRef.current = null;
    slowRetryPendingRef.current = false;
  };
  /** Somebody to keep looking for: a game to return to, or a request the Host has already received. */
  const hasHostToFind = () => {
    const saved = readSavedPlayer();
    return Boolean(saved?.token || saved?.awaitingHost);
  };
  useEffect(() => {
    if (autoResumedRef.current || playerRef.current) return;
    const saved = readSavedPlayer();
    if (!saved?.token && !(screen === 'join' && saved?.awaitingHost)) return;
    if (screen === 'join' ? Boolean(joinRoomId) && saved.roomId !== joinRoomId : screen !== 'playerResult' && screen !== 'playerPodium') return;
    autoResumedRef.current = true;
    if (saved.awaitingHost) setShowRoomCodeInput(false);
    void connectPlayer();
  }, []);

  const connectPlayer = async (event?: FormEvent, roomAccess?: { roomId: string; key: string }) => {
    event?.preventDefault();
    // The offset belongs to one Host's clock: never carry it over from an earlier Room.
    if (event || roomAccess) clockOffsetRef.current = 0;
    if (event) {
      reconnectAttemptsRef.current = 0;
      clearRetryTimer();
    }
    const saved = readSavedPlayer();
    const input = resolveJoinInput({
      roomAccess, saved, nickname, joinRoomId,
      urlJoin: new URLSearchParams(window.location.search).get('join'),
      hashKey: new URLSearchParams(window.location.hash.slice(1)).get('key') ?? '',
      encrypted: payloadEncryptionEnabled, insecureAllowed: insecureNoKeyAllowed,
    });
    if (!input.ok) {
      setJoinError(input.error);
      return;
    }
    const { id, existingSession, keyText, cleanName } = input;
    const activeRuntime = playerRef.current;
    if (joinTeams.length && activeRuntime?.roomId === id && activeRuntime.connection.open) {
      playerReconnectEnabledRef.current = true;
      setPlayerBusy(true);
      setJoinError(null);
      void sendSecure(activeRuntime.connection, {
        type: 'JOIN',
        nickname: cleanName,
        selectedTeamId,
        language: locale,
        device: deviceId(),
      }, activeRuntime.key, activeRuntime.peer.id);
      return;
    }
    const attempt = ++attemptRef.current;
    const cancelled = () => attempt !== attemptRef.current;
    playerReconnectEnabledRef.current = true;
    setPlayerBusy(true);
    setPlayerConnectionState(existingSession ? 'reconnecting' : 'connecting');
    setJoinError(null);
    setPlayerError(null);
    let peer: RoomPeer | null = null;
    let keyValidated = false;
    try {
      const key = payloadEncryptionEnabled ? await importRoomKey(keyText ?? '') : null;
      keyValidated = true;
      if (cancelled()) return;
      if (saved && saved.roomId !== id) {
        sessionStorage.removeItem(PLAYER_SESSION_KEY);
        sessionStorage.removeItem('tapquiz_final_podium_snapshot');
      }
      const pendingSession = pendingPlayerSession(id, keyText, cleanName, existingSession, saved?.roomId === id && saved.awaitingHost);
      writePlayerSession(pendingSession);
      setSavedPlayerAtStart(pendingSession);
      // The pasted link did its work: from here on the invitation is known, so a refused name does not ask for the link again.
      if (roomAccess) {
        setRoomCodeInput('');
        setShowRoomCodeInput(false);
      }
      clearRoomAccessFromUrl();
      assertOnline();
      const p2p = await import('../net/p2p');
      peer = await p2p.createPlayerPeerReady(id, keyText ?? '', existingSession ? p2p.RECONNECT_JITTER_MS : 0);
      if (cancelled()) {
        peer.destroy();
        return;
      }
      const connection = peer.connect();
      const runtime: PlayerRuntime = { peer, connection, key, roomId: id };
      playerRef.current = runtime;
      lastHostSeenRef.current = Date.now();
      setJoinTeams([]);
      setJoinTeamCounts({});
      setSelectedTeamId('');
      let handshakeTimer: number | undefined;
      const startHandshakeTimer = () => {
        window.clearTimeout(handshakeTimer);
        handshakeTimer = window.setTimeout(() => {
          // A connection that was closed, cancelled or replaced has nothing to retry: its successor is in charge.
          if (playerRef.current !== runtime) return;
          playerRef.current = null;
          connection.close();
          peer?.destroy();
          retryPlayerConnection();
        }, 8000);
      };
      // Only a Player who typed or opened an invite sees the Join screen with the error; a silent resume goes back to the library.
      const explicitJoin = Boolean(event || roomAccess || joinRoomId);
      let roomUnavailableHandled = false;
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
        if (explicitJoin) setJoinError({ kind: 'protocol', code: 'ROOM_NOT_FOUND' });
        else setJoinError(null);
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
          if (explicitJoin) {
            setShowRoomCodeInput(true);
            setScreen('join');
          } else {
            setScreen('library');
            setNotice(tRef.current('roomEnded'), 'info');
          }
        }
      };
      connection.on('open', () => {
        lastHostSeenRef.current = Date.now();
        startHandshakeTimer();
        const message = handshakeMessage(existingSession, cleanName, locale, selectedTeamId, TAB_ID, deviceId());
        void sendSecure(connection, message, key, runtime.peer.id);
      });
      const receive = createOrderedReceiver<WireMessage>(key, (message) => {
        lastHostSeenRef.current = Date.now();
        // A superseded connection (handshake timeout, retry) must not overwrite the state of its successor.
        if (playerRef.current !== runtime) return;
        handlePlayerMessage({
          ...state, t: tNow, existingSession, connection, peer: peer as RoomPeer, runtime, key, keyText: keyText ?? '', id,
          commitPendingRound, retryPlayerConnection,
          clearHandshakeTimer: () => window.clearTimeout(handshakeTimer),
        }, message);
      }, (error) => console.warn('Ignored an invalid room message.', error));
      connection.on('data', (data) => receive(data, connection.peer));
      connection.on('close', () => {
        // Messages that arrived just before the close (a kick, the end of the game) are still being decrypted: handle them first.
        void receive.idle().then(() => {
          // The signalling rooms of a dead connection are useless; leaving them avoids piling up relay subscriptions on retries.
          peer?.destroy();
          const action = connectionClosedAction(playerRef.current === runtime, Boolean(readSavedPlayer()), reconnectTimerRef.current !== null);
          if (action === 'retry') {
            playerRef.current = null;
            setPlayerConnectionState('reconnecting');
            retryPlayerConnection();
          } else if (action === 'settle') {
            setPlayerBusy(false);
            if (!playerRef.current) setPlayerConnectionState((current) => current === 'replaced' ? current : 'disconnected');
          }
        });
      });
      peer.on('error', (error) => {
        window.clearTimeout(handshakeTimer);
        const errorType = error.type || 'network';
        const action = peerFailureAction(errorType, playerRef.current === runtime, reconnectTimerRef.current !== null);
        if (action === 'room-unavailable') {
          handleRoomUnavailable();
          return;
        }
        if (playerRef.current === runtime) setJoinError({ kind: 'peer', code: errorType });
        if (action === 'show-and-stop') {
          // The discovery timeout already waited long enough and knows the cause; automatic
          // retries would only hide it. Show it and let the Player retry manually.
          playerRef.current = null;
          peer?.destroy();
          setPlayerBusy(false);
          setPlayerConnectionState('disconnected');
          // The Host may just be reloading: keep looking slowly in the background while a saved session exists.
          if (playerReconnectEnabledRef.current && hasHostToFind()) scheduleSlowRetry();
        } else if (action === 'retry') {
          playerRef.current = null;
          setPlayerConnectionState('reconnecting');
          peer?.destroy();
          retryPlayerConnection();
        } else if (action === 'settle') {
          setPlayerBusy(false);
          if (!playerRef.current) setPlayerConnectionState('disconnected');
        }
      });
    } catch (error) {
      peer?.destroy();
      if (cancelled()) return;
      const code = error && typeof error === 'object' && 'type' in error && typeof error.type === 'string'
        ? error.type
        : '';
      setJoinError(!keyValidated && payloadEncryptionEnabled
        ? { kind: 'protocol', code: 'MISSING_OR_INVALID_KEY' }
        : code ? { kind: 'peer', code } : { kind: 'protocol', code: 'INVALID_ROOM' });
      if (code === 'offline') {
        // No point retrying at once: say so, and keep looking slowly when there is a session to return to (the `online` event also wakes it).
        setPlayerBusy(false);
        setPlayerConnectionState('disconnected');
        if (playerReconnectEnabledRef.current && hasHostToFind()) scheduleSlowRetry();
      } else if (keyValidated) retryPlayerConnection();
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
    if (parsed.judge) {
      // Rebuilt on this page's own address: the link may have been copied from another deployment of the app.
      window.location.assign(getJudgeUrl(getRoomUrl(parsed.roomId, parsed.key, parsed.info), parsed.judge));
      return;
    }
    reconnectAttemptsRef.current = 0;
    clearRetryTimer();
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

  const scheduleSlowRetry = () => {
    clearRetryTimer();
    slowRetryPendingRef.current = true;
    reconnectTimerRef.current = window.setTimeout(() => {
      reconnectTimerRef.current = null;
      slowRetryPendingRef.current = false;
      if (!playerReconnectEnabledRef.current || !hasHostToFind()) return;
      if (document.visibilityState !== 'visible') {
        scheduleSlowRetry();
        return;
      }
      void connectPlayer();
    }, SLOW_RETRY_MS);
  };

  const retryPlayerConnection = () => {
    const retry = nextReconnectRetry(reconnectAttemptsRef.current);
    if (!retry) {
      setJoinError({ kind: 'protocol', code: 'HANDSHAKE_TIMEOUT' });
      setPlayerBusy(false);
      setPlayerConnectionState('disconnected');
      // The Host may simply be reloading: keep looking slowly while a saved session exists, only on a visible tab.
      if (playerReconnectEnabledRef.current && hasHostToFind()) scheduleSlowRetry();
      return;
    }
    reconnectAttemptsRef.current = retry.retriesUsed;
    slowRetryPendingRef.current = false;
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
    clearRetryTimer();
    setJoinError(null);
    void connectPlayer();
  };

  const reportNotSent = () => notify.show({ id: ANSWER_NOT_SENT_TOAST, tone: 'error', message: t('answerNotSent') });
  // The warning says "reconnecting": take it away as soon as the connection is back.
  useEffect(() => { if (playerConnectionState === 'connected') notify.dismiss(ANSWER_NOT_SENT_TOAST); }, [playerConnectionState, notify]);

  // The language picked on the phone mid-game: the Host sends the questions in it from now on. Sent again after a reconnect,
  // which repeats the language of the moment the Player joined.
  useEffect(() => {
    const runtime = playerRef.current;
    if (playerConnectionState === 'connected' && runtime?.connection.open) void sendSecure(runtime.connection, { type: 'LANGUAGE', language: locale }, runtime.key, runtime.peer.id);
  }, [locale, playerConnectionState, playerRef]);

  const submitAnswer = (option: number, text?: string) => {
    const runtime = playerRef.current;
    if (!runtime || !snapshot || !('self' in snapshot) || snapshot.phase !== 'QUESTION_ACTIVE' ||
      (snapshot.audioClipActive !== true &&
        (snapshot.endsAt === undefined || Date.now() + clockOffsetRef.current >= snapshot.endsAt))) return;
    if (snapshot.pausedAt !== undefined) return;
    if (snapshot.answerLocked === true && selectedOption !== null) return;
    if (!runtime.connection.open) {
      // Do not show an answer as sent when there is no live connection to send it over.
      reportNotSent();
      return;
    }
    setSelectedOption(option);
    if (text !== undefined) setSelectedText(text);
    const message = { type: 'SUBMIT_ANSWER', questionIndex: snapshot.questionIndex, selectedOption: option, ...(text !== undefined ? { text } : {}), clientTimestamp: Date.now() };
    rememberUnconfirmedAnswer({ playerId: snapshot.self.id, game: snapshot.game, questionIndex: snapshot.questionIndex, option, ...(text !== undefined ? { text } : {}) });
    void sendSecure(runtime.connection, message, runtime.key, runtime.peer.id);
    if (hapticsEnabled && 'vibrate' in navigator) navigator.vibrate?.(16);
  };

  /** The attempt this phone has already buzzed in on, so the button shows "sent" and cannot be tapped twice. */
  const [buzzedKey, setBuzzedKey] = useState('');
  // Forgotten once no question is open (another game or Room starts with the same question numbers), when the link is
  // lost (the buzz may have gone nowhere; the Host's state says whether it arrived) and when the Host pauses: a paused Host
  // refuses what is still on its way.
  const playerPhase = snapshot?.phase;
  const playerPaused = snapshot?.pausedAt !== undefined;
  useEffect(() => {
    if (playerPhase !== 'QUESTION_ACTIVE' || playerConnectionState !== 'connected' || playerPaused) setBuzzedKey('');
  }, [playerPhase, playerConnectionState, playerPaused]);
  const submitBuzz = () => {
    const runtime = playerRef.current;
    if (!runtime || !snapshot || !('self' in snapshot) || snapshot.phase !== 'QUESTION_ACTIVE' || !snapshot.buzz ||
      snapshot.buzz.step !== 'ARMED' || snapshot.buzz.blocked || snapshot.clipPending) return;
    const key = buzzKeyOf(snapshot);
    if (buzzedKey === key) return;
    if (!runtime.connection.open) {
      reportNotSent();
      return;
    }
    setBuzzedKey(key);
    void sendSecure(runtime.connection, { type: BUZZ_CLAIM, questionIndex: snapshot.questionIndex, attempt: snapshot.buzz.attempt, clientTimestamp: Date.now() }, runtime.key, runtime.peer.id);
    if (hapticsEnabled && 'vibrate' in navigator) navigator.vibrate?.(30);
  };

  /** The answer of the Player who holds the floor on a buzzer question the app judges (a tile, or typed text). */
  const submitBuzzAnswer = (option: number, text?: string) => {
    const runtime = playerRef.current;
    if (!runtime || !snapshot || !('self' in snapshot) || snapshot.phase !== 'QUESTION_ACTIVE' || snapshot.buzz?.step !== 'HELD' ||
      snapshot.buzz.holderId !== snapshot.self.id) return;
    if (!runtime.connection.open) {
      reportNotSent();
      return;
    }
    void sendSecure(runtime.connection, { type: 'SUBMIT_ANSWER', questionIndex: snapshot.questionIndex, selectedOption: option, ...(text !== undefined ? { text } : {}), clientTimestamp: Date.now() }, runtime.key, runtime.peer.id);
    if (hapticsEnabled && 'vibrate' in navigator) navigator.vibrate?.(16);
  };

  /** Auction: "I need only this many seconds of the clip". */
  const placeBid = (seconds: number) => {
    const runtime = playerRef.current;
    if (!runtime || !snapshot || !('self' in snapshot) || snapshot.phase !== 'QUESTION_ACTIVE' || !snapshot.buzz?.bid || snapshot.buzz.bid.done) return;
    if (!runtime.connection.open) {
      reportNotSent();
      return;
    }
    void sendSecure(runtime.connection, { type: 'BID', questionIndex: snapshot.questionIndex, seconds }, runtime.key, runtime.peer.id);
    if (hapticsEnabled && 'vibrate' in navigator) navigator.vibrate?.(16);
  };

  /** The Player who just answered correctly picks who is asked next. */
  const nominatePlayer = (targetId: string) => {
    const runtime = playerRef.current;
    if (!runtime || !snapshot || !('self' in snapshot) || !snapshot.nominate) return;
    if (!runtime.connection.open) {
      reportNotSent();
      return;
    }
    void sendSecure(runtime.connection, { type: 'NOMINATE', questionIndex: snapshot.questionIndex, targetId }, runtime.key, runtime.peer.id);
    if (hapticsEnabled && 'vibrate' in navigator) navigator.vibrate?.(16);
  };

  /** A quick emoji for the Host screen, only while the Room takes reactions. */
  const sendReaction = (emoji: ReactionEmoji) => {
    const runtime = playerRef.current;
    if (!runtime || !snapshot || !('self' in snapshot) || !snapshot.reactionsOpen || !runtime.connection.open) return;
    void sendSecure(runtime.connection, { type: 'REACT', emoji }, runtime.key, runtime.peer.id);
    if (hapticsEnabled && 'vibrate' in navigator) navigator.vibrate?.(10);
  };

  /** Stops connecting, or waiting to connect, without giving up the saved game. */
  const cancelConnect = () => {
    attemptRef.current += 1;
    clearRetryTimer();
    reconnectAttemptsRef.current = 0;
    playerReconnectEnabledRef.current = false;
    setPlayerConnectionState('disconnected');
    setPlayerBusy(false);
    setJoinTeams([]);
    setJoinError(null);
    const runtime = playerRef.current;
    playerRef.current = null;
    runtime?.peer.destroy();
  };

  const leaveRoom = (to: 'join' | 'library' = 'library') => {
    const runtime = playerRef.current;
    attemptRef.current += 1;
    clearRetryTimer();
    if (teamChangeTimerRef.current !== null) window.clearTimeout(teamChangeTimerRef.current);
    teamChangeTimerRef.current = null;
    setTeamChangeBusy(false);
    setTeamChangeError(null);
    reconnectAttemptsRef.current = 0;
    playerReconnectEnabledRef.current = false;
    setPlayerConnectionState('disconnected');
    setPlayerBusy(false);
    setJoinTeams([]);
    setJoinError(null);
    if (runtime) {
      // Without a token there is nothing to leave yet (waiting for approval): closing the connection withdraws the request.
      if (playerToken) {
        void sendSecure(runtime.connection, { type: 'LEAVE', sessionToken: playerToken }, runtime.key, runtime.peer.id)
          .finally(() => runtime.peer.destroy());
      } else runtime.peer.destroy();
    }
    playerRef.current = null;
    clearPlayerSession();
    clearUnconfirmedAnswer();
    sessionStorage.removeItem('tapquiz_final_podium_snapshot');
    setSavedPlayerAtStart(null);
    setSnapshot(null);
    setPlayerToken('');
    setSelectedOption(null);
    setSelectedText('');
    setScreen(to);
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


  return { connectPlayer, joinInfo, submitJoin, retryPlayerConnectionManually, submitAnswer, submitBuzz, submitBuzzAnswer, placeBid, nominatePlayer, sendReaction, buzzedKey, leaveRoom, cancelConnect, changePlayerTeam };
}

