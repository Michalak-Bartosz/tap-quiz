import { useCallback, useEffect, useRef } from 'react';
import type { RoomPeer } from '../net/p2p';
import { assertOnline } from '../net/reconnect';
import { teamLabel } from '../i18n/teamNames';
import { clipEnded, clipStarted, openQuestion } from '../round/roundTransitions';
import { isBuzzRoundDecided, judgeFloor, takeFloor, isAuctionOpen } from '../round/buzzRound';
import { pickWinner, tappedAt } from '../game/buzzer';
import { scoreRound } from '../round/scoreRound';
import { correctRound, correctRoundAll, overturnWrong, type Correction } from '../round/correction';
import { pauseForRestore, pauseRound, resumeRound } from '../round/pauseRound';
import type { BuzzAnswer, Phase, Player, Quiz, RoomSnapshot } from '../domain';
import { countRoundAnswers } from '../game/roomSnapshots';
import { createOrderedReceiver, generateRoomKey, importRoomKey, payloadEncryptionEnabled } from '../net/transport';
import type { WireMessage, HostRuntime, SavedHostSession } from '../app/types';
import { HOST_SESSION_KEY } from '../app/constants';
import { readSavedHostSession, persistHostSession, writeRoomOptions } from '../app/storage';
import { balancedTeamAssignments, canEditTeams, withTeamAssignments } from '../app/teams';
import { createCoalescer, disposeHostSync, hostSyncFor, PERSIST_COALESCE_MS, STATE_COALESCE_MS, UI_COALESCE_MS } from './hostSync';
import { handleHostMessage } from './hostMessages';
import { announceRoomEnded, broadcastPlayerStates, sendKick } from './hostBroadcast';
import { createJoinFlow } from './hostJoinFlow';
import { roomSettingsOf, initialHostSnapshot, reconfiguredSnapshot, rematchSnapshot, screenForPhase, snapshotWithoutPlayer, type RoomSettings } from './hostRoomState';
import { canRetarget } from '../round/singleRound';
import { withDepartedLives } from '../round/departedLives';
import { endsRound, releaseDeparted } from '../round/departure';
import { isSpokenCorrect, spokenHolder, withSpokenAnswer, type SpokenAnswer } from '../round/spoken';
import { mayNominate } from '../round/rules';
import { nominationChoices } from '../round/lives';
import type { AppState } from '../app/useAppState';
import { useWakeLock } from '../app/useWakeLock';
import { useReactionFeed } from './useReactionFeed';
import { useHostButtons } from './useHostButtons';
import { useHostPresence, type HostPresenceState } from './useHostPresence';
import { useAnswerTimeout, useHostCountdown, useHostHeartbeat, useRoundClock, type HostCountdownState, type HostHeartbeatState, type RoundClockState } from './useHostTimers';

export type HostRoomState = Pick<AppState, 'screen' | 'setScreen' | 'locale' | 'setNotice' | 'hostRuntime' | 'setHostRuntime' | 'hostRef' | 'hostChannelRef' | 'clockOffsetRef' | 'setSnapshot' | 'setRoomKeyText' | 'setRoomId' | 'setPeerError' | 'setPeerConnectionState' | 'setHostBusy' | 'setSavedHostSession' | 'setCountdown' | 'teamMode' | 'teamCount' | 'teamAssignment' | 'scoringMode' | 'roomOptions' | 'roomLanguage' | 'playerLanguage' | 't' | 'selectedQuiz' | 'otherTabActive'> &
  HostPresenceState & HostCountdownState & RoundClockState & HostHeartbeatState;

export function useHostRoom(state: HostRoomState) {
  const { screen, setScreen, locale, setNotice, hostRuntime, setHostRuntime, hostRef, hostChannelRef, clockOffsetRef, setSnapshot, setRoomKeyText, setRoomId, setPeerError, setPeerConnectionState, setHostBusy, setSavedHostSession, setCountdown, teamMode, teamCount, teamAssignment, scoringMode, roomOptions, roomLanguage, playerLanguage, t, selectedQuiz, otherTabActive } = state;
  // Saved again on the way out, so a restored Room knows when its clock was left.
  useHostPresence(state, () => endHostRoom(true), (runtime) => persistNow(runtime));
  useHostCountdown(state);
  const { reactions, showReaction } = useReactionFeed();
  const screenRef = useRef(screen);
  screenRef.current = screen;

  const persistNow = useCallback((runtime: HostRuntime) => {
    const persisted = {
      roomId: runtime.roomId,
      roomKey: runtime.keyText,
      judgeToken: runtime.judgeToken,
      snapshot: runtime.snapshot,
      lastActiveTimestamp: Date.now(),
    };
    persistHostSession(persisted);
    setSavedHostSession(persisted);
  }, []);

  /** Sends each connected Player their own snapshot, skipping Players whose view did not change. */
  const broadcastState = useCallback((runtime: HostRuntime) => {
    if (hostRef.current === runtime) broadcastPlayerStates(runtime, syncOf(runtime));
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
  const saveSnapshot = useCallback((runtime: HostRuntime, changed: RoomSnapshot, deferred = false) => {
    // A connection that drops, or a timer, can still report to a Room that was closed or taken over: saving would bring it back.
    if (hostRef.current !== runtime) return;
    const sync = syncOf(runtime);
    const next = runtime.turnAwayClosed(changed);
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

  const finishRound = useCallback((runtime: HostRuntime) => {
    if (runtime.snapshot.phase !== 'QUESTION_ACTIVE') return;
    if (runtime.buzzTimer !== undefined) window.clearTimeout(runtime.buzzTimer);
    runtime.buzzTimer = undefined;
    runtime.buzzRound = undefined;
    saveSnapshot(runtime, scoreRound(runtime.snapshot, Date.now()).next);
  }, [saveSnapshot]);

  /** The Host, or the judge, turns a verdict around or cancels the question just played. */
  const correctVerdict = useCallback((...changes: Correction[]) => {
    const runtime = hostRef.current;
    if (!runtime) return;
    if (runtime.snapshot.phase === 'QUESTION_ACTIVE') {
      const overturned = changes[0] && overturnWrong(runtime.snapshot, changes[0]);
      if (!overturned) return;
      runtime.snapshot = overturned;
      finishRound(runtime);
      return;
    }
    const scored = correctRoundAll(runtime.snapshot, changes);
    if (!scored) return;
    saveSnapshot(runtime, scored.next);
  }, [saveSnapshot, finishRound]);

  const updatePlayerConnections = useCallback((runtime: HostRuntime, nextPlayers: Player[]) => {
    const roundAnswers = countRoundAnswers(nextPlayers, runtime.snapshot.answers);
    saveSnapshot(runtime, { ...runtime.snapshot, players: nextPlayers, roundAnswers }, true);
  }, [saveSnapshot]);

  /** `remaining` is the Room already without the Player, who takes the floor, the winning bid or the turn with them. */
  const dropPlayer = useCallback((runtime: HostRuntime, remaining: RoomSnapshot, playerId: string, deferred = false) => {
    const before = runtime.snapshot;
    // Whoever leaves after a question was scored takes along what cancelling or restoring it would make of their lives.
    const otherwise = correctRound(before, { kind: 'void', voided: before.review?.voided !== true })?.next.players;
    const next = releaseDeparted(withDepartedLives(before, remaining, playerId, otherwise), playerId, Date.now());
    saveSnapshot(runtime, next, deferred);
    if (endsRound(before, next)) finishRound(runtime);
  }, [saveSnapshot, finishRound]);

  // Presses become claims like a phone's; the timer that settles them is this hook's.
  const buttons = useHostButtons(state, saveSnapshot, (runtime, delayMs) => scheduleBuzzSettle(runtime, delayMs));
  const autoEndMs = useRoundClock(state, finishRound);
  useHostHeartbeat(state, updatePlayerConnections, saveSnapshot);

  const beginHostRoom = async (restored?: SavedHostSession) => {
    // Connecting takes a while, and the Host may have gone to another screen meanwhile: then no Room opens over it.
    const from = screenRef.current;
    const left = () => {
      const now = screenRef.current;
      // A retry starts inside a Room and passes through the library.
      if (now === from || (from !== 'setup' && now === 'library')) return false;
      setPeerConnectionState('disconnected');
      setHostBusy(false);
      return true;
    };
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
      // Only a tab that can host takes the Room over: offline, or without the connection code, the other tab keeps running it.
      assertOnline();
      const p2p = await import('../net/p2p');
      // Another tab keeps running the Room it has when nobody is waiting to take it over here any more.
      if (left()) return;
      hostChannelRef.current?.postMessage({ type: 'TAKEOVER', roomId: id });
      peer = await p2p.createHostPeerReady(id, keyText);
      if (left()) { peer.destroy(); return; }
      // The tab that was hosting saved its last changes on the way out.
      if (restored) restored = readSavedHostSession() ?? restored;
      setPeerConnectionState('connected');
      setHostBusy(false);
      const initialSnapshot = initialHostSnapshot(restored, {
        quiz: selectedQuiz, roomLanguage, teamCount, teamMode, teamAssignment, scoringMode, options: roomOptions, playerLanguage,
      });
      const runtime: HostRuntime = {
        peer,
        roomId: id,
        key,
        keyText,
        connections: new Map(),
        lastPong: new Map(),
        rttSamples: new Map(),
        judgeToken: restored?.judgeToken ?? crypto.randomUUID(),
        judges: new Set(),
        snapshot: initialSnapshot,
        // A clip cut off by the reload waits for the Host to start it. One that still waits for the auction was never started, and
        // the click on "Resume Room" already lets the browser play it once the bidding closes.
        suppressAutoplay: Boolean(restored && initialSnapshot.phase === 'QUESTION_ACTIVE' && !isAuctionOpen(initialSnapshot.buzz)),
        pendingJoins: new Map(),
        teamWatchers: new Map(),
        approveJoin: () => undefined,
        rejectJoin: () => undefined,
        turnAwayClosed: (next) => next,
      };
      hostRef.current = runtime;
      setHostRuntime(runtime);
      setRoomId(id);
      setRoomKeyText(keyText);
      setSnapshot(runtime.snapshot);
      setScreen(screenForPhase(runtime.snapshot.phase));
      const persistedSession = {
        roomId: id,
        roomKey: keyText,
        judgeToken: runtime.judgeToken,
        snapshot: runtime.snapshot,
        lastActiveTimestamp: Date.now(),
      };
      persistHostSession(persistedSession);
      setSavedHostSession(persistedSession);

      const { sendJoinFailure, completeJoin, queueJoin, replaceRequest } = createJoinFlow({ runtime, saveSnapshot, updatePlayerConnections, syncOf });

      peer.on('connection', (connection) => {
        const receive = createOrderedReceiver<WireMessage>(key, (message) => {
          handleHostMessage({ runtime, key, saveSnapshot, dropPlayer, updatePlayerConnections, sendJoinFailure, queueJoin, replaceRequest, completeJoin, scheduleBuzzSettle, judgeBuzz, answerAloud, correctVerdict, showReaction: (playerId, emoji) => showReaction(runtime, playerId, emoji) }, connection, message);
        }, (error) => console.warn('Ignored an invalid room message.', error));
        connection.on('data', (data) => receive(data, connection.peer));
      });
    } catch (error) {
      peer?.destroy();
      const code = error && typeof error === 'object' && 'type' in error && typeof error.type === 'string'
        ? error.type
        : '';
      setPeerConnectionState('error');
      setPeerError(code ? { kind: 'peer', code: code === 'offline' ? 'host-offline' : code } : { kind: 'copy', key: 'cannotStartRoom' });
      setHostBusy(false);
    }
  };

  const markAudioClipStarted = useCallback((clipSeconds?: number) => {
    const runtime = hostRef.current;
    if (!runtime) return;
    const next = clipStarted(runtime.snapshot, Date.now(), clipSeconds);
    if (next) saveSnapshot(runtime, next);
  }, [saveSnapshot]);

  /** The Host pauses the open question, or resumes it with exactly the time that was left. */
  const togglePause = useCallback(() => {
    const runtime = hostRef.current;
    if (!runtime || runtime.snapshot.phase !== 'QUESTION_ACTIVE') return;
    const now = Date.now();
    const next = runtime.snapshot.pausedAt === undefined ? pauseRound(runtime.snapshot, now) : resumeRound(runtime.snapshot, now);
    if (next !== runtime.snapshot) saveSnapshot(runtime, next);
  }, [saveSnapshot]);

  // A phone or tablet suspends a page that is left for another app or a locked screen (a call comes in), so Players could
  // not send answers while the clock ran on. Pause on the way out; the Host resumes when back. A computer keeps a hidden
  // tab working, so there the game goes on.
  useEffect(() => {
    const pauseWhenLeft = () => {
      const runtime = hostRef.current;
      if (!runtime || document.visibilityState !== 'hidden' || !window.matchMedia?.('(pointer: coarse)').matches) return;
      const next = pauseForRestore(runtime.snapshot, Date.now());
      if (next !== runtime.snapshot) saveSnapshot(runtime, next);
    };
    document.addEventListener('visibilitychange', pauseWhenLeft);
    return () => document.removeEventListener('visibilitychange', pauseWhenLeft);
  }, [saveSnapshot]);

  const endAudioClip = useCallback(() => {
    const runtime = hostRef.current;
    if (!runtime) return;
    const next = clipEnded(runtime.snapshot, Date.now());
    if (!next) return;
    saveSnapshot(runtime, next);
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
    // Somebody who was kicked while their claim was being collected does not take the floor.
    if (!winner || !current.players.some((person) => person.id === winner.playerId)) return;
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
    // A verdict given while paused resumes the question: the game goes on from it.
    const next = judgeFloor(resumeRound(runtime.snapshot, Date.now()), verdict, Date.now(), answer);
    saveSnapshot(runtime, next);
    if (verdict === 'correct' || isBuzzRoundDecided(next)) finishRound(runtime);
  };

  useAnswerTimeout(state, () => judgeBuzz('wrong'));

  /** A Player without a phone said their answer: on the buzzer it is the verdict, asked alone it closes the question. */
  const answerAloud = (answer: SpokenAnswer) => {
    const runtime = hostRef.current;
    if (!runtime || runtime.snapshot.phase !== 'QUESTION_ACTIVE') return;
    if (spokenHolder(runtime.snapshot)) {
      judgeBuzz(isSpokenCorrect(runtime.snapshot, answer) ? 'correct' : 'wrong', 'option' in answer ? { option: answer.option } : undefined);
      return;
    }
    const next = withSpokenAnswer(resumeRound(runtime.snapshot, Date.now()), answer, Date.now());
    if (!next) return;
    saveSnapshot(runtime, next);
    finishRound(runtime);
  };

  /** Picks who is asked next for a correct answerer who has no phone to do it. */
  const nominateFor = (playerId: string) => {
    const runtime = hostRef.current;
    const chooser = runtime?.snapshot.target;
    if (!runtime || !chooser || !mayNominate(runtime.snapshot, chooser) || !nominationChoices(runtime.snapshot.players, chooser).some((person) => person.id === playerId)) return;
    saveSnapshot(runtime, { ...runtime.snapshot, nextTarget: playerId });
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

  /** After the podium: the same Room and Players go back to the lobby for another game. */
  const playAgain = () => {
    const runtime = hostRef.current;
    if (!runtime || runtime.snapshot.phase !== 'FINAL_PODIUM') return;
    saveSnapshot(runtime, rematchSnapshot(runtime.snapshot));
    setScreen('lobby');
  };

  /** In the lobby: another quiz or other rules for the next game, with the same Players. */
  const changeRoomSetup = (settings: RoomSettings) => {
    const runtime = hostRef.current;
    if (!runtime || runtime.snapshot.phase !== 'LOBBY') return;
    writeRoomOptions(settings.options);
    saveSnapshot(runtime, reconfiguredSnapshot(runtime.snapshot, settings));
  };

  /** The editor opened over the lobby ("Fix in quiz editor") closes back into the Room, which plays what was saved. */
  const returnToRoom = (saved?: Quiz) => {
    const runtime = hostRef.current;
    if (!runtime) return false;
    const { snapshot } = runtime;
    if (saved) saveSnapshot(runtime, reconfiguredSnapshot(snapshot, roomSettingsOf(snapshot, saved, { locale, teamCount, teamAssignment })));
    setScreen(screenForPhase(snapshot.phase));
    return true;
  };
  const endHostRoom = (announce = true, preserveSession = false) => {
    const runtime = hostRef.current;
    if (runtime && announce) {
      void announceRoomEnded(runtime).finally(() => runtime.peer.destroy());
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
    const saved = readSavedHostSession();
    if (saved && !hostRef.current) {
      // The tab that still hosts it tells its phones itself; with none, they are told from here (offline, nobody can be).
      hostChannelRef.current?.postMessage({ type: 'CLOSE', roomId: saved.roomId });
      // Loaded only when needed, to keep it out of the start of the app.
      if (!otherTabActive) void import('./farewellRoom').then(({ farewellRoom }) => farewellRoom(saved)).catch(() => undefined);
    }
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
    dropPlayer(runtime, snapshotWithoutPlayer(runtime.snapshot, id), id);
    if (connection) {
      void sendKick(runtime, connection).finally(() => connection.close());
    }
  };

  const applyTeamAssignments = (assignments: Map<string, string>) => {
    const runtime = hostRef.current;
    if (!runtime || !canEditTeams(runtime.snapshot)) return false;
    const next = withTeamAssignments(runtime.snapshot, assignments);
    if (!next) return false;
    saveSnapshot(runtime, next);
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
    if (!runtime || !canEditTeams(runtime.snapshot)) return;
    const assignments = balancedTeamAssignments(runtime.snapshot, shuffle);
    applyTeamAssignments(assignments);
  };

  const approveJoin = (id: string) => hostRef.current?.approveJoin(id);
  const rejectJoin = (id: string) => hostRef.current?.rejectJoin(id);

  return { returnToRoom, changeRoomSetup, buttons, reactions, autoEndMs, judgeBuzz, correctVerdict, retargetSingle, answerAloud, nominateFor, approveJoin, rejectJoin, finishRound, togglePause, beginHostRoom, markAudioClipStarted, endAudioClip, startQuestion, advanceHost, playAgain, endHostRoom, retryHosting, closeSavedHostRoom, kickPlayer, movePlayerToTeam, balanceTeams };
}

