import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { ChangeEvent, FormEvent, KeyboardEvent as ReactKeyboardEvent } from 'react';
import type Peer from 'peerjs';
import type { DataConnection } from 'peerjs';
import { QRCodeSVG } from 'qrcode.react';
import { createPortal } from 'react-dom';
import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';
import { HostMediaPlayer, preloadMediaQuestion } from './HostMediaPlayer';
import { localizedDemoQuizzes } from './demoQuizzes';
import {
  formatPlayerCount,
  formatQuestionCount,
  formatRateLimitDuration,
  formatTeamCount,
  getBrowserLocale,
  localizeError,
  translate,
  type LocalizedError,
  type Locale,
  type TranslationKey,
} from './i18n';
import {
  CUSTOM_QUIZZES_KEY,
  QUIZ_COLOR_IDS,
  QUIZ_ICON_IDS,
  demoQuiz,
  demoQuizTwo,
  applyFinalPodiumToPlayerSnapshot,
  countRoundAnswers,
  countConnectedPlayers,
  countWaitingPlayers,
  getAnswerSubmissionRejection,
  normalizeYouTubeVideoId,
  newQuestion,
  playerRoomSnapshotSchema,
  finalPodiumSchema,
  legacySavedHostSessionSchema,
  persistedHostSessionSchema,
  rankTeams,
  rankPlayers,
  speedBonusFor,
  roomSnapshotFromHostState,
  removeRoomPlayer,
  sanitizeNickname,
  selectMvp,
  scoreAnswer,
  toPersistedHostState,
  toQuizPackage,
  toPlayerSnapshot,
  validateQuiz,
  collectQuizIssues,
  type QuizIssue,
} from './domain';
import type { Phase, Player, PlayerRoomSnapshot, PendingMediaUpload, PublicPlayer, Question, Quiz, QuizColorId, QuizIconId, RoomSnapshot, ScoringMode, StoredQuizEntry, Team, TeamAssignmentMode } from './domain';
import { deleteUploadedMedia, getUploadedMedia, MEDIA_DB_NAME, saveUploadedMedia } from './media';
import {
  connectToRoom,
  createHostPeerReady,
  createPlayerPeerReady,
  decodeMessage,
  generateRoomKey,
  importRoomKey,
  insecureNoKeyAllowed,
  isValidRoomId,
  payloadEncryptionEnabled,
  peerRateLimitRetryDelayMs,
  reconnectDisconnectedPeer,
  sendSecure,
} from './transport';
import { nextReconnectRetry, roomErrorForPeerError, shouldClearPlayerSessionForRejection } from './reconnect';
import { Screen, PlayerConnectionState, WireMessage, HostRuntime, PlayerRuntime, SavedPlayerSession, SavedHostSession, RoomInviteInfo } from './app/types';
import { OPTION_SYMBOLS, OPTION_CLASSES, PLAYER_SESSION_KEY, HOST_SESSION_KEY, QUIZ_ICON_LABELS, QUIZ_COLOR_LABELS, PEER_RATE_LIMIT_KEY, PRESENCE_POLL_MS, PRESENCE_TIMEOUT_MS } from './app/constants';
import { quizIconFor, quizColorFor } from './app/quizVisuals';
import { readPeerRateLimitUntil, readCustomQuizzes, readSavedHostSession, persistHostSession, readSavedPlayer, persistPlayerSnapshot, readSavedFinalSnapshot, readSettings } from './app/storage';
import { makeTeams } from './app/teams';
import { readRoomInviteInfo, getRoomUrl, clearRoomAccessFromUrl, parseRoomAccessCode } from './app/roomUrl';
import { screenForPlayerPhase } from './app/screens';
import { QuizArtworkIcon } from './components/QuizArtworkIcon';
import { QuestionEditor } from './components/QuestionEditor';
import { HostQuestionPanel } from './components/HostQuestionPanel';
import { TeamSelector } from './components/TeamSelector';
import { LanguageToggle } from './components/LanguageToggle';
import { Podium } from './components/Podium';

function App() {
  const joinRoomId = new URLSearchParams(window.location.search).get('join');
  const [initialInviteInfo] = useState<RoomInviteInfo>(() => readRoomInviteInfo(window.location.hash));
  const invitationKey = new URLSearchParams(window.location.hash.slice(1)).get('key') ?? '';
  const hasCompleteRoomInvite = Boolean(joinRoomId && isValidRoomId(joinRoomId) &&
    (!payloadEncryptionEnabled || /^[A-Za-z0-9_-]{43}=?$/.test(invitationKey)));
  const [savedPlayerAtStart, setSavedPlayerAtStart] = useState<SavedPlayerSession | null>(readSavedPlayer);
  const playerRoomAtStart = joinRoomId ?? savedPlayerAtStart?.roomId ?? null;
  const savedFinalAtStart = readSavedFinalSnapshot(playerRoomAtStart);
  const [screen, setScreen] = useState<Screen>(() =>
    savedFinalAtStart
      ? savedFinalAtStart.uiPhase === 'ROUND_RESULT' ? 'playerResult' : 'playerPodium'
      : joinRoomId || savedPlayerAtStart ? 'join' : 'library');
  const [theme, setTheme] = useState<'light' | 'dark'>(() => readSettings().theme ?? 'light');
  const [locale, setLocale] = useState<Locale>(() => readSettings().locale ?? getBrowserLocale());
  const [hapticsEnabled, setHapticsEnabled] = useState(() => readSettings().hapticsEnabled !== false);
  const [customQuizzes, setCustomQuizzes] = useState<Quiz[]>(readCustomQuizzes);
  const [selectedQuizId, setSelectedQuizId] = useState(demoQuiz.id);
  const [editingQuiz, setEditingQuiz] = useState<Quiz>(demoQuiz);
  const [editorError, setEditorError] = useState('');
  const [editorIssues, setEditorIssues] = useState<QuizIssue[]>([]);
  const [editorBaseline, setEditorBaseline] = useState('');
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const [notice, setNotice] = useState('');
  const [hostRuntime, setHostRuntime] = useState<HostRuntime | null>(null);
  const hostRef = useRef<HostRuntime | null>(null);
  const hostChannelRef = useRef<BroadcastChannel | null>(null);
  const lastPresenceRef = useRef(0);
  const playerRef = useRef<PlayerRuntime | null>(null);
  const reconnectAttemptsRef = useRef(0);
  const reconnectTimerRef = useRef<number | null>(null);
  const playerReconnectEnabledRef = useRef(false);
  const teamChangeTimerRef = useRef<number | null>(null);
  const clockOffsetRef = useRef(0);
  const peerRateLimitProbeRef = useRef<Promise<number | null> | null>(null);
  const pendingRoundRef = useRef<{
    questionIndex: number;
    timeUp?: number;
    scoreUpdate?: WireMessage;
    snapshot?: PlayerRoomSnapshot;
  } | null>(null);
  const [snapshot, setSnapshot] = useState<RoomSnapshot | PlayerRoomSnapshot | null>(() => savedFinalAtStart);
  const [roomKeyText, setRoomKeyText] = useState('');
  const [roomId, setRoomId] = useState('');
  const [peerError, setPeerError] = useState<LocalizedError | null>(null);
  const [peerConnectionState, setPeerConnectionState] = useState<'connecting' | 'connected' | 'disconnected' | 'error'>('disconnected');
  const [hostBusy, setHostBusy] = useState(false);
  const [savedHostSession, setSavedHostSession] = useState<SavedHostSession | null>(readSavedHostSession);
  const [otherTabActive, setOtherTabActive] = useState(false);
  const [peerRateLimitUntil, setPeerRateLimitUntil] = useState<number | null>(readPeerRateLimitUntil);
  const peerRateLimitUntilRef = useRef(peerRateLimitUntil);
  const [peerRateLimitClock, setPeerRateLimitClock] = useState(Date.now());
  const [playerBusy, setPlayerBusy] = useState(false);
  const [playerConnectionState, setPlayerConnectionState] = useState<PlayerConnectionState>('disconnected');
  const [nickname, setNickname] = useState(() => readSavedPlayer()?.nickname ?? '');
  const [roomCodeInput, setRoomCodeInput] = useState('');
  const [showRoomCodeInput, setShowRoomCodeInput] = useState(!hasCompleteRoomInvite);
  const [joinError, setJoinError] = useState<LocalizedError | null>(null);
  const [joinTeams, setJoinTeams] = useState<Team[]>([]);
  const [joinTeamCounts, setJoinTeamCounts] = useState<Record<string, number>>({});
  const [selectedTeamId, setSelectedTeamId] = useState('');
  const [playerToken, setPlayerToken] = useState(() => readSavedPlayer()?.token ?? '');
  const [teamChangeBusy, setTeamChangeBusy] = useState(false);
  const [teamChangeError, setTeamChangeError] = useState<LocalizedError | null>(null);
  const [selectedOption, setSelectedOption] = useState<number | null>(null);
  const [countdown, setCountdown] = useState(0);
  const [copyState, setCopyState] = useState<'copy' | 'copied' | 'select'>('copy');
  const [roomCodeCopyState, setRoomCodeCopyState] = useState<'copy' | 'copied' | 'select'>('copy');
  const [teamMode, setTeamMode] = useState(false);
  const [teamCount, setTeamCount] = useState(3);
  const [teamAssignment, setTeamAssignment] = useState<TeamAssignmentMode>('MANUAL');
  const [scoringMode, setScoringMode] = useState<ScoringMode>('DYNAMIC');
  const [showIndividualStandings, setShowIndividualStandings] = useState(false);
  const [playerError, setPlayerError] = useState<LocalizedError | null>(null);
  const [mediaPreload, setMediaPreload] = useState<{
    key: string;
    status: 'loading' | 'ready' | 'error';
    failedQuestion?: number;
    continueAnyway?: boolean;
  }>({ key: '', status: 'ready' });
  const t = (key: TranslationKey, values?: Record<string, string | number>) => translate(locale, key, values);
  const editingQuizIcon = quizIconFor(editingQuiz);
  const editingQuizColor = quizColorFor(editingQuiz);
  const peerErrorMessage = peerError ? localizeError(locale, peerError) : '';
  const joinErrorMessage = joinError ? localizeError(locale, joinError) : '';
  const playerErrorMessage = playerError ? localizeError(locale, playerError) : '';
  const teamChangeErrorMessage = teamChangeError ? localizeError(locale, teamChangeError) : '';
  const activatePeerRateLimit = async (errorType: string, knownDelayMs?: number): Promise<boolean> => {
    if (!['network', 'server-error', 'socket-error', 'socket-closed', 'webrtc'].includes(errorType)) return false;
    let delayMs = knownDelayMs ?? null;
    if (delayMs === null) {
      let probe = peerRateLimitProbeRef.current;
      if (!probe) {
        probe = peerRateLimitRetryDelayMs();
        peerRateLimitProbeRef.current = probe;
      }
      try {
        delayMs = await probe;
      } catch (error) {
        console.warn('Could not check the PeerJS rate limit.', error);
        return false;
      } finally {
        if (peerRateLimitProbeRef.current === probe) peerRateLimitProbeRef.current = null;
      }
    }
    if (delayMs === null) return false;
    const retryAt = Date.now() + delayMs;
    peerRateLimitUntilRef.current = retryAt;
    setPeerRateLimitUntil(retryAt);
    setPeerRateLimitClock(Date.now());
    if (reconnectTimerRef.current !== null) window.clearTimeout(reconnectTimerRef.current);
    reconnectTimerRef.current = null;
    try {
      localStorage.setItem(PEER_RATE_LIMIT_KEY, String(retryAt));
    } catch (error) {
      console.warn('Could not save the PeerJS rate-limit timer.', error);
    }
    return true;
  };
  const peerRateLimitRemainingSeconds = peerRateLimitUntil
    ? Math.max(0, Math.ceil((peerRateLimitUntil - peerRateLimitClock) / 1000))
    : 0;
  const isPeerRateLimited = peerRateLimitUntilRef.current !== null &&
    peerRateLimitUntilRef.current > Date.now();
  const clearRejectedPlayerSession = (errorCode: string, retryable = false) => {
    if (!shouldClearPlayerSessionForRejection(errorCode, retryable)) return;
    const savedSession = readSavedPlayer();
    if (savedSession?.finalPodiumSnapshot) {
      const preservedSession = { ...savedSession, token: '' };
      sessionStorage.setItem(PLAYER_SESSION_KEY, JSON.stringify(preservedSession));
      setSavedPlayerAtStart(preservedSession);
    } else {
      sessionStorage.removeItem(PLAYER_SESSION_KEY);
      setSavedPlayerAtStart(null);
    }
  };
  const connectedPlayersCount = snapshot ? countConnectedPlayers(snapshot.players) : 0;
  const playerConnectionStatusKey = playerConnectionState === 'connected'
    ? 'roomConnectionConnected'
    : playerConnectionState === 'connecting'
      ? 'roomConnectionConnecting'
      : playerConnectionState === 'reconnecting'
        ? 'roomConnectionReconnecting'
        : 'roomConnectionDisconnected';
  const peerStatus = hostBusy ? 'connecting' : peerConnectionState;
  const peerStatusKey = peerStatus === 'connected'
    ? 'peerStatusConnected'
    : peerStatus === 'connecting'
      ? 'peerStatusConnecting'
      : peerStatus === 'disconnected'
        ? 'peerStatusDisconnected'
        : 'peerStatusError';

  const allQuizzes = useMemo(() => {
    const customById = new Map(customQuizzes.map((quiz) => [quiz.id, quiz]));
    const [koala, beaver] = localizedDemoQuizzes(locale);
    const builtInIds = new Set([koala.id, beaver.id]);
    return [
      customById.get(koala.id) ?? koala,
      customById.get(beaver.id) ?? beaver,
      ...customQuizzes.filter((quiz) => !builtInIds.has(quiz.id)),
    ];
  }, [customQuizzes, locale]);
  const selectedQuiz = allQuizzes.find((quiz) => quiz.id === selectedQuizId) ?? demoQuiz;
  const hostQuiz = snapshot && !('self' in snapshot) ? snapshot.quiz : selectedQuiz;
  const player = snapshot && 'self' in snapshot
    ? snapshot.self
    : snapshot?.players.find((person) => person.token === playerToken);
  const playerTeam = snapshot && 'self' in snapshot && player?.teamId
    ? snapshot.teams.find((team) => team.id === player.teamId)
    : undefined;
  const orderedPlayers = useMemo(() => rankPlayers(snapshot?.players ?? []), [snapshot?.players]);
  const currentQuestion = snapshot?.quiz.questions[snapshot.questionIndex];
  const hostPhase = snapshot && !('self' in snapshot) ? snapshot.phase : null;
  const preloadStartIndex = screen === 'lobby'
    ? 0
    : (screen === 'question' || screen === 'summary') && hostPhase
      ? (snapshot && !('self' in snapshot) ? snapshot.questionIndex + 1 : 0)
      : -1;
  const mediaPreloadQuestions = useMemo(() => preloadStartIndex < 0 ? [] : hostQuiz.questions
    .map((question, index) => ({ question, index }))
    .filter(({ question, index }) => index >= preloadStartIndex &&
      (question.audioSourceType === 'url' || question.audioSourceType === 'youtube'))
    .slice(0, 3), [hostQuiz, preloadStartIndex]);
  const mediaPreloadKey = `${hostQuiz.id}:${mediaPreloadQuestions.map(({ question, index }) =>
    `${index}-${question.id}-${question.audioUrl ?? question.youtubeVideoId ?? ''}`).join(',')}`;
  const canStartAfterPreload = mediaPreloadQuestions.length === 0 ||
    (mediaPreload.key === mediaPreloadKey &&
      (mediaPreload.status === 'ready' || mediaPreload.continueAnyway === true));
  const roomUrl = roomId ? getRoomUrl(roomId, roomKeyText, { title: hostQuiz.title, teamMode }) : '';
  const secureRoomCode = roomId ? `${roomId}${roomKeyText ? `.${roomKeyText}` : ''}` : '';
  const missingMediaQuestions = hostQuiz.questions.flatMap((question, questionIndex) =>
    question.audioSourceType === 'upload' && !question.uploadedMediaId ? [questionIndex + 1] : []);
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
    document.documentElement.dataset.theme = theme;
    document.documentElement.lang = locale;
    localStorage.setItem('tapquiz_settings_v1', JSON.stringify({ ...readSettings(), theme, locale, hapticsEnabled }));
  }, [theme, locale, hapticsEnabled]);

  useEffect(() => {
    if (peerRateLimitUntil === null) return;
    const interval = window.setInterval(() => {
      const now = Date.now();
      setPeerRateLimitClock(now);
      if (peerRateLimitUntil <= now) {
        peerRateLimitUntilRef.current = null;
        setPeerRateLimitUntil(null);
        try {
          localStorage.removeItem(PEER_RATE_LIMIT_KEY);
        } catch (error) {
          console.warn('Could not clear the expired PeerJS rate-limit timer.', error);
        }
      }
    }, 1000);
    return () => window.clearInterval(interval);
  }, [peerRateLimitUntil]);

  useEffect(() => {
    const onRateLimitStorage = (event: StorageEvent) => {
      if (event.key !== PEER_RATE_LIMIT_KEY && event.key !== null) return;
      const retryAt = event.newValue ? Number(event.newValue) : NaN;
      const activeRetryAt = Number.isFinite(retryAt) && retryAt > Date.now() ? retryAt : null;
      peerRateLimitUntilRef.current = activeRetryAt;
      setPeerRateLimitUntil(activeRetryAt);
      setPeerRateLimitClock(Date.now());
    };
    window.addEventListener('storage', onRateLimitStorage);
    return () => window.removeEventListener('storage', onRateLimitStorage);
  }, []);

  useEffect(() => {
    if (preloadStartIndex < 0) return;
    const controller = new AbortController();
    let active = true;
    setMediaPreload({ key: mediaPreloadKey, status: 'loading' });
    void (async () => {
      for (const { question, index } of mediaPreloadQuestions) {
        try {
          await preloadMediaQuestion(question, 15_000, controller.signal);
        } catch (error) {
          if (!active || (error instanceof DOMException && error.name === 'AbortError')) return;
          setMediaPreload((current) => ({
            ...current,
            key: mediaPreloadKey,
            status: 'error',
            failedQuestion: index + 1,
          }));
        }
      }
      if (active) {
        setMediaPreload((current) => current.status === 'error'
          ? current
          : { key: mediaPreloadKey, status: 'ready' });
      }
    })();
    return () => {
      active = false;
      controller.abort();
    };
  }, [mediaPreloadKey, mediaPreloadQuestions, preloadStartIndex]);

  useEffect(() => {
    if (joinRoomId && !isValidRoomId(joinRoomId)) {
      setJoinError({ kind: 'protocol', code: 'INVALID_ROOM' });
      setPlayerError({ kind: 'protocol', code: 'INVALID_ROOM' });
    }
  }, [joinRoomId]);

  useEffect(() => {
    if (joinRoomId && isValidRoomId(joinRoomId) && !hasCompleteRoomInvite && !savedPlayerAtStart?.token &&
      !(savedPlayerAtStart?.roomId === joinRoomId)) {
      setJoinError({ kind: 'protocol', code: 'MISSING_OR_INVALID_KEY' });
    }
    // Evaluated once for the URL the tab was opened with.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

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
    if (snapshot?.phase === 'ROUND_SUMMARY') setShowIndividualStandings(false);
  }, [snapshot?.phase, snapshot?.questionIndex]);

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
      hostRef.current = null;
      setHostRuntime(null);
      setSnapshot(null);
      setRoomId('');
      setRoomKeyText('');
      setScreen('library');
      setNotice(translate(locale, 'hostMovedTabs'));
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

  const persistQuizzes = useCallback((quizzes: Quiz[]) => {
    const now = Date.now();
    const updatedQuizzes = quizzes.map((quiz) => ({
      ...quiz,
      createdAt: quiz.createdAt ?? now,
      updatedAt: now,
    }));
    const entries: StoredQuizEntry[] = updatedQuizzes.map((quiz) => ({
      storageId: quiz.id,
      createdAt: quiz.createdAt ?? now,
      updatedAt: now,
      ...(quiz.demoKey ? { demoKey: quiz.demoKey } : {}),
      ...(quiz.pendingMediaUploads ? { pendingMediaUploads: quiz.pendingMediaUploads } : {}),
      quiz: toQuizPackage(quiz),
    }));
    localStorage.setItem(CUSTOM_QUIZZES_KEY, JSON.stringify(entries));
    setCustomQuizzes(updatedQuizzes);
  }, []);

  const removeQuizEntry = (quiz: Quiz) => {
    const remaining = customQuizzes.filter((entry) => entry.id !== quiz.id);
    persistQuizzes(remaining);
    if (selectedQuizId === quiz.id) setSelectedQuizId(demoQuiz.id);
    const activeQuiz = hostRef.current?.snapshot.quiz ?? savedHostSession?.snapshot.quiz;
    const retainedMediaIds = new Set([...remaining, ...(activeQuiz ? [activeQuiz] : [])]
      .flatMap((entry) => entry.questions.flatMap((question) =>
        question.uploadedMediaId ? [question.uploadedMediaId] : [])));
    const orphanedIds = new Set(quiz.questions.flatMap((question) =>
      question.uploadedMediaId && !retainedMediaIds.has(question.uploadedMediaId)
        ? [question.uploadedMediaId]
        : []));
    void Promise.all([...orphanedIds].map((id) => deleteUploadedMedia(id)))
      .catch((error: unknown) => setNotice(error instanceof Error ? error.message : t('cannotSaveMedia')));
  };

  const saveSnapshot = useCallback((runtime: HostRuntime, next: RoomSnapshot) => {
    const previous = runtime.snapshot;
    runtime.snapshot = next;
    setSnapshot(next);
    const persisted = {
      roomId: runtime.roomId,
      roomKey: runtime.keyText,
      snapshot: next,
      lastActiveTimestamp: Date.now(),
    };
    persistHostSession(persisted);
    setSavedHostSession(persisted);
    for (const [playerId, connection] of runtime.connections) {
      const connectedPlayer = next.players.find((person) => person.id === playerId);
      const playerSnapshot = connectedPlayer ? toPlayerSnapshot(next, connectedPlayer.token) : null;
      if (!connectedPlayer || !playerSnapshot) continue;
      void sendSecure(connection, { type: 'STATE', snapshot: playerSnapshot }, runtime.key, runtime.peer.id);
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

  const finishRound = useCallback((runtime: HostRuntime) => {
    if (runtime.snapshot.phase !== 'QUESTION_ACTIVE') return;
    const questionIndex = runtime.snapshot.questionIndex;
    const question = runtime.snapshot.quiz.questions[questionIndex];
    const correctOptionIndex = question.correctOptionIndex;
    const isFinalQuestion = questionIndex === runtime.snapshot.quiz.questions.length - 1;
    const answers = runtime.snapshot.answers ?? {};
    const scoredPlayers = runtime.snapshot.players.map((person) => {
      const answer = answers[person.token];
      const isCorrect = Boolean(answer && answer.selectedOption === correctOptionIndex);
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
    saveSnapshot(runtime, { ...runtime.snapshot, players: nextPlayers, roundAnswers });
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
    if (peerRateLimitUntilRef.current !== null && peerRateLimitUntilRef.current > Date.now()) return;
    setHostBusy(true);
    setPeerConnectionState('connecting');
    setPeerError(null);
    let peer: Peer | null = null;
    let peerStartupAttempted = false;
    try {
      if (restored) {
        const currentSession = readSavedHostSession();
        if (!currentSession || currentSession.roomId !== restored.roomId) {
          setSavedHostSession(null);
          setNotice(t('savedRoomUnavailable'));
          setHostBusy(false);
          return;
        }
        restored = currentSession;
      }
      if (!restored) {
        const activeRoom = readSavedHostSession();
        if (activeRoom) {
          setSavedHostSession(activeRoom);
          setNotice(t('activeRoomCannotStart'));
          setHostBusy(false);
          setScreen('library');
          return;
        }
      }
      const id = restored?.roomId ?? crypto.randomUUID();
      const keyText = payloadEncryptionEnabled
        ? restored?.roomKey || await generateRoomKey()
        : '';
      const key = payloadEncryptionEnabled ? await importRoomKey(keyText) : null;
      hostChannelRef.current?.postMessage({ type: 'TAKEOVER', roomId: id });
      peerStartupAttempted = true;
      peer = await createHostPeerReady(id);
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
          quiz: selectedQuiz,
          questionIndex: 0,
          players: [],
          teams: teamMode ? makeTeams(teamCount) : [],
          teamMode,
          teamAssignment,
          scoringMode,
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

      peer.on('connection', (connection) => {
        connection.on('data', (data) => {
          void decodeMessage<WireMessage>(data, key, connection.peer).then((message) => {
            if (message.type === 'JOIN' || message.type === 'RECONNECT') {
              const sendJoinError = (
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
              const isReconnect = message.type === 'RECONNECT';
              const token = typeof message.sessionToken === 'string' ? message.sessionToken : '';
              let joined: Player | undefined;
              if (isReconnect) {
                joined = runtime.snapshot.players.find((person) => person.token === token);
                if (!joined) {
                  sendJoinError('SESSION_NOT_FOUND', 'This player session has expired.');
                  return;
                }
                joined = { ...joined, connected: true };
              } else {
                if (runtime.snapshot.phase !== 'LOBBY') {
                  sendJoinError('LOBBY_LOCKED', 'This Room has already started.');
                  return;
                }
                const cleanName = sanitizeNickname(typeof message.nickname === 'string' ? message.nickname : '');
                if (cleanName.length < 2 || cleanName.length > 20) {
                  sendJoinError('INVALID_NICKNAME', 'Use a name between 2 and 20 characters.');
                  return;
                }
                if (runtime.snapshot.players.some((person) => person.nickname.toLowerCase() === cleanName.toLowerCase())) {
                  sendJoinError('NICK_DUPLICATE', 'That name is already in this Room.');
                  return;
                }
                const playerId = crypto.randomUUID();
                let team: Team | undefined;
                if (runtime.snapshot.teamMode) {
                  const counts = runtime.snapshot.teams.map((candidate) => ({
                    team: candidate,
                    count: runtime.snapshot.players.filter((person) => person.teamId === candidate.id).length,
                  }));
                  if (runtime.snapshot.teamAssignment === 'MANUAL') {
                    const selectedId = typeof message.selectedTeamId === 'string' ? message.selectedTeamId : '';
                    const selected = counts.find((candidate) => candidate.team.id === selectedId);
                    const minimum = Math.min(...counts.map((candidate) => candidate.count));
                    if (!selected) {
                      sendJoinError('TEAM_SELECTION_REQUIRED', 'Choose a team before joining.', false);
                      return;
                    }
                    if (selected.count + 1 > minimum + 1) {
                      sendJoinError('INVALID_TEAM', 'Choose a team that is still within the allowed balance.', false);
                      return;
                    }
                    team = selected.team;
                  } else {
                    team = counts.sort((a, b) => a.count - b.count)[0]?.team;
                  }
                }
                joined = {
                  id: playerId,
                  token: crypto.randomUUID(),
                  nickname: cleanName,
                  score: 0,
                  connected: true,
                  teamId: team?.id,
                  correctAnswers: 0,
                  reactionMs: 0,
                };
              }
              if (!joined) return;
              const players = isReconnect
                ? runtime.snapshot.players.map((person) => person.id === joined!.id ? joined! : person)
                : [...runtime.snapshot.players, joined];
              const previousConnection = runtime.connections.get(joined.id);
              runtime.connections.set(joined.id, connection);
              runtime.lastPong.set(joined.id, Date.now());
              connection.on('close', () => {
                if (runtime.connections.get(joined!.id) !== connection) return;
                runtime.connections.delete(joined!.id);
                runtime.lastPong.delete(joined!.id);
                updatePlayerConnections(runtime, runtime.snapshot.players.map((person) =>
                  person.id === joined!.id ? { ...person, connected: false } : person));
              });
              if (previousConnection && previousConnection !== connection) previousConnection.close();
              const next = { ...runtime.snapshot, players };
              runtime.snapshot = next;
              setSnapshot(next);
              const persistedSession = {
                roomId: runtime.roomId,
                roomKey: keyText,
                snapshot: next,
                lastActiveTimestamp: Date.now(),
              };
              persistHostSession(persistedSession);
              setSavedHostSession(persistedSession);
              const playerSnapshot = toPlayerSnapshot(next, joined.token);
              if (!playerSnapshot) return;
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
              for (const [otherId, other] of runtime.connections) {
                if (other === connection) continue;
                const otherPlayer = next.players.find((person) => person.id === otherId);
                const otherSnapshot = otherPlayer ? toPlayerSnapshot(next, otherPlayer.token) : null;
                if (otherSnapshot) sendSecure(other, { type: 'STATE', snapshot: otherSnapshot }, key, runtime.peer.id);
              }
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
                optionCount: q.options.length,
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
              const [playerId] = linkedPlayer;
              const linkedPerson = runtime.snapshot.players.find((person) => person.id === playerId);
              if (!linkedPerson) return;
              if (runtime.snapshot.answers?.[linkedPerson.token]?.selectedOption === option) return;
              const timestamp = Date.now();
              const answers = {
                ...runtime.snapshot.answers,
                [linkedPerson.token]: {
                  selectedOption: option,
                  timestamp,
                  answeredDuringAudioClip: runtime.snapshot.audioClipActive === true,
                },
              };
              const players = runtime.snapshot.players.map((person) => {
                if (person.id !== playerId) return person;
                return { ...person, lastAnswer: option };
              });
              const next = {
                ...runtime.snapshot,
                answers,
                players,
                roundAnswers: countRoundAnswers(players, answers),
              };
              saveSnapshot(runtime, next);
            }
            if (message.type === 'LEAVE') {
              const entry = [...runtime.connections.entries()].find(([, linked]) => linked === connection);
              if (!entry) return;
              const activePlayer = runtime.snapshot.players.find((person) => person.id === entry[0]);
              if (!activePlayer || message.sessionToken !== activePlayer.token) return;
              runtime.connections.delete(entry[0]);
              runtime.lastPong.delete(entry[0]);
              saveSnapshot(runtime, removeRoomPlayer(runtime.snapshot, entry[0]));
              connection.close();
            }
          }).catch((error: unknown) => {
            console.warn('Ignored an invalid room message.', error);
          });
        });
      });
      peer.on('error', (error) => {
        const errorType = error.type || 'network';
        void (async () => {
          await activatePeerRateLimit(errorType);
          setPeerConnectionState('error');
          setPeerError({ kind: 'peer', code: errorType });
          setHostBusy(false);
        })();
      });
      peer.on('open', () => {
        setPeerConnectionState('connected');
        setPeerError(null);
        setHostBusy(false);
      });
      peer.on('disconnected', () => {
        void (async () => {
          if (await activatePeerRateLimit('socket-closed')) {
            setPeerConnectionState('disconnected');
            setPeerError({ kind: 'copy', key: 'signalingInterrupted' });
            setHostBusy(false);
            return;
          }
          if (hostRef.current?.peer === peer) {
            try {
              if (reconnectDisconnectedPeer(peer)) {
                setPeerConnectionState('connecting');
                setPeerError(null);
                setHostBusy(false);
                return;
              }
            } catch (error) {
              console.warn('Could not reconnect the Host to the PeerJS signaling server.', error);
            }
          }
          setPeerConnectionState('disconnected');
          setPeerError({ kind: 'copy', key: 'signalingInterrupted' });
          setHostBusy(false);
        })();
      });
    } catch (error) {
      peer?.destroy();
      const code = error && typeof error === 'object' && 'type' in error && typeof error.type === 'string'
        ? error.type
        : '';
      const knownRateLimitDelay = error && typeof error === 'object' &&
        'peerRateLimitRetryDelayMs' in error &&
        typeof error.peerRateLimitRetryDelayMs === 'number'
        ? error.peerRateLimitRetryDelayMs
        : undefined;
      if (peerStartupAttempted && await activatePeerRateLimit(code || 'network', knownRateLimitDelay)) {
        setPeerConnectionState('error');
        setPeerError({ kind: 'peer', code });
        setHostBusy(false);
        return;
      }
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
      setNotice(t('missingQuestionUpload', { number: questionIndex + 1 }));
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
        optionsCount: question.options.length,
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
        setNotice(t('missingQuestionUpload', { number: questionIndex + 1 }));
        return;
      }
      const next = { ...runtime.snapshot, questionIndex };
      saveSnapshot(runtime, next);
      runtime.snapshot = next;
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
    if (peerRateLimitUntilRef.current !== null && peerRateLimitUntilRef.current > Date.now()) return;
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
    setNotice(applyTeamAssignments(new Map([[playerId, teamId]]))
        ? t('playerMovedToTeam', { name: person.nickname, team: team.name })
        : t('teamAssignmentUnavailable'));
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

  const editorDirty = screen === 'editor' &&
    JSON.stringify({ q: editingQuiz, i: editingQuizIcon, c: editingQuizColor }) !== editorBaseline;
  const leaveEditor = () => {
    if (editorDirty) { setConfirmDiscard(true); return; }
    setScreen('library');
  };

  const editQuiz = (quiz: Quiz) => {
    setEditingQuiz(structuredClone(quiz));
    setEditorBaseline(JSON.stringify({ q: quiz, i: quizIconFor(quiz), c: quizColorFor(quiz) }));
    setConfirmDiscard(false);
    setEditorError('');
    setEditorIssues([]);
    setScreen('editor');
  };

  const saveEditedQuiz = (event: FormEvent, thenSetup = false) => {
    event.preventDefault();
    const validation = validateQuiz({
      ...editingQuiz,
      icon: editingQuizIcon,
      color: editingQuizColor,
    });
    if (!validation.quiz) {
      const issues = collectQuizIssues({ ...editingQuiz, icon: editingQuizIcon, color: editingQuizColor });
      setEditorIssues(issues);
      setEditorError(issues.length ? '' : validation.error ?? t('invalidQuizDetails'));
      const first = issues.find((issue) => issue.questionIndex !== undefined)?.questionIndex;
      window.setTimeout(() => {
        const target = first !== undefined ? document.querySelectorAll('.question-editor')[first] : document.querySelector('.form-error');
        target?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }, 0);
      return;
    }
    setEditorIssues([]);
    const quiz = validation.quiz;
    const exists = customQuizzes.some((item) => item.id === quiz.id);
    const next = exists
      ? customQuizzes.map((item) => item.id === quiz.id ? quiz : item)
      : [...customQuizzes, quiz];
    persistQuizzes(next);
    setSelectedQuizId(quiz.id);
    setScreen(thenSetup ? 'setup' : 'library');
    setNotice(t('quizSavedNotice'));
  };

  const editorLiveIssueCount = screen === 'editor'
    ? collectQuizIssues({ ...editingQuiz, icon: editingQuizIcon, color: editingQuizColor }).length
    : 0;

  const importQuiz = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    try {
      let parsed: unknown;
      let archiveFiles: Record<string, Uint8Array> | null = null;
      let archiveManifest: Array<{ questionIndex: number; fileName: string; path: string; mimeType: string }> = [];
      if (file.name.toLowerCase().endsWith('.zip')) {
        archiveFiles = unzipSync(new Uint8Array(await file.arrayBuffer()));
        const quizPath = archiveFiles['quiz.json']
          ? 'quiz.json'
          : Object.keys(archiveFiles).find((path) => path.toLowerCase().endsWith('.json') &&
            path.toLowerCase() !== 'manifest.json');
        if (!quizPath) throw new Error('The ZIP package does not contain quiz.json.');
        parsed = JSON.parse(strFromU8(archiveFiles[quizPath]));
        if (archiveFiles['manifest.json']) {
          const manifest: unknown = JSON.parse(strFromU8(archiveFiles['manifest.json']));
          if (manifest && typeof manifest === 'object' && 'media' in manifest && Array.isArray(manifest.media)) {
            archiveManifest = manifest.media.flatMap((item): Array<{ questionIndex: number; fileName: string; path: string; mimeType: string }> => {
              if (!item || typeof item !== 'object' || !('questionIndex' in item) ||
                !Number.isInteger(item.questionIndex) || !('fileName' in item) || typeof item.fileName !== 'string' ||
                !('path' in item) || typeof item.path !== 'string' || !('mimeType' in item) || typeof item.mimeType !== 'string') {
                return [];
              }
              return [{ questionIndex: Number(item.questionIndex), fileName: item.fileName, path: item.path, mimeType: item.mimeType }];
            });
          }
        }
      } else {
        parsed = JSON.parse(await file.text());
      }
      const candidates = Array.isArray(parsed) ? parsed : [parsed];
      const valid: Quiz[] = [];
      const importErrors: string[] = [];
      for (const candidate of candidates) {
        const result = validateQuiz(candidate);
        if (!result.quiz) {
          if (result.error) importErrors.push(result.error);
          continue;
        }
        const questions = [...result.quiz.questions];
        const pendingMediaUploads: PendingMediaUpload[] = [];
        for (let questionIndex = 0; questionIndex < questions.length; questionIndex += 1) {
          const question = questions[questionIndex];
          if (question.audioSourceType !== 'upload') continue;
          const bundledMedia = archiveManifest.find((item) => item.questionIndex === questionIndex);
          const mediaBytes = bundledMedia ? archiveFiles?.[bundledMedia.path] : undefined;
          if (bundledMedia && mediaBytes && archiveFiles) {
            const mediaFile = new File([mediaBytes], bundledMedia.fileName, { type: bundledMedia.mimeType });
            const stored = await saveUploadedMedia(mediaFile);
            questions[questionIndex] = {
              ...question,
              uploadedMediaId: stored.id,
              uploadedMediaName: stored.fileName,
              uploadedMediaMimeType: stored.mimeType,
            };
            continue;
          }
          const existingMedia = question.uploadedMediaId
            ? await getUploadedMedia(question.uploadedMediaId)
            : null;
          if (existingMedia) continue;
          const expectedName = question.uploadedMediaName || `question-${questionIndex + 1}.mp3`;
          questions[questionIndex] = { ...question, uploadedMediaId: undefined };
          pendingMediaUploads.push({ questionId: question.id, questionIndex, expectedName });
        }
        valid.push({
          ...result.quiz,
          id: crypto.randomUUID(),
          questions,
          ...(pendingMediaUploads.length ? { pendingMediaUploads } : {}),
        });
      }
      if (!valid.length) throw new Error(importErrors[0] ?? 'No valid quizzes found in this file.');
      persistQuizzes([...customQuizzes, ...valid]);
      const hasEmbeddedMedia = valid.some((quiz) => quiz.questions.some((question) =>
        question.imageUrl?.startsWith('data:') || question.audioUrl?.startsWith('data:')));
      const large = file.size > 1024 * 1024 || hasEmbeddedMedia;
      setNotice(`${new Intl.NumberFormat(locale).format(valid.length)} ${t('importedQuizzes')}${large ? ` ${t('largePackageNotice')}` : ''}`);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : t('cannotReadQuiz'));
    } finally {
      event.target.value = '';
    }
  };

  const uploadPendingMediaFiles = async (event: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files ?? []);
    const pending = editingQuiz.pendingMediaUploads ?? [];
    const assigned = new Set<number>();
    let uploaded = 0;
    try {
      for (const file of files) {
        const namedIndex = /(?:q|question)[-_ ]?(\d+)/i.exec(file.name);
        const target = namedIndex
          ? pending.find((item) => item.questionIndex + 1 === Number(namedIndex[1]) && !assigned.has(item.questionIndex))
          : files.length === 1 && pending.length === 1 && !assigned.has(pending[0].questionIndex)
            ? pending[0]
            : undefined;
        if (!target) continue;
        const stored = await saveUploadedMedia(file);
        assigned.add(target.questionIndex);
        setEditingQuiz((current) => ({
          ...current,
          questions: current.questions.map((question, index) => index === target.questionIndex ? {
            ...question,
            audioSourceType: 'upload',
            audioUrl: undefined,
            youtubeVideoId: undefined,
            uploadedMediaId: stored.id,
            uploadedMediaName: stored.fileName,
            uploadedMediaMimeType: stored.mimeType,
          } : question),
          pendingMediaUploads: current.pendingMediaUploads?.filter((item) => item.questionId !== target.questionId),
        }));
        uploaded += 1;
      }
      if (uploaded === 0) {
        setEditorError(t('mediaFilenameHint'));
      } else {
        setEditorError('');
        setNotice(`${new Intl.NumberFormat(locale).format(uploaded)} ${t('mediaFilesAdded')}`);
      }
    } catch (error) {
      setEditorError(error instanceof Error ? error.message : t('cannotSaveMedia'));
    } finally {
      event.target.value = '';
    }
  };

  const portableQuiz = (quiz: Quiz) => ({
    ...toQuizPackage(quiz),
    questions: quiz.questions.map((question) => {
      if (question.audioSourceType !== 'upload') return question;
      const { uploadedMediaId: _uploadedMediaId, ...portableQuestion } = question;
      return portableQuestion;
    }),
  });

  const exportQuiz = (quiz: Quiz) => {
    const data = JSON.stringify(portableQuiz(quiz), null, 2);
    const blob = new Blob([data], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `${quiz.title.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'tapquiz'}.json`;
    anchor.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 0);
    if (data.length > 1024 * 1024 || data.includes('data:')) {
      setNotice(t('largeQuizNotice'));
    }
  };

  const exportQuizWithMedia = async (quiz: Quiz) => {
    try {
      const media: Array<{ questionIndex: number; fileName: string; path: string; mimeType: string }> = [];
      const files: Record<string, Uint8Array> = {};
      for (let questionIndex = 0; questionIndex < quiz.questions.length; questionIndex += 1) {
        const question = quiz.questions[questionIndex];
        if (question.audioSourceType !== 'upload' || !question.uploadedMediaId) continue;
        const stored = await getUploadedMedia(question.uploadedMediaId);
        if (!stored) continue;
        const safeName = stored.fileName.replace(/[\\/:*?"<>|]/g, '-');
        const path = `media/q${questionIndex + 1}-${safeName}`;
        files[path] = new Uint8Array(await stored.blob.arrayBuffer());
        media.push({ questionIndex, fileName: stored.fileName, path, mimeType: stored.mimeType });
      }
      files['quiz.json'] = strToU8(JSON.stringify(portableQuiz(quiz), null, 2));
      files['manifest.json'] = strToU8(JSON.stringify({ version: 1, media }, null, 2));
      const archive = zipSync(files);
      const blob = new Blob([archive], { type: 'application/zip' });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = `${quiz.title.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'tapquiz'}.zip`;
      anchor.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 0);
      if (blob.size > 1024 * 1024 || portableQuiz(quiz).questions.some((question) =>
        question.imageUrl?.startsWith('data:') || question.audioUrl?.startsWith('data:'))) {
        setNotice(t('packageOverLimitNotice'));
      }
    } catch (error) {
      setNotice(error instanceof Error ? error.message : t('cannotPackageQuiz'));
    }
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

  const isPlayerScreen = screen === 'join' || screen === 'playerLobby' ||
    screen === 'answering' || screen === 'playerResult' || screen === 'playerPodium';
  const minimumTeamSize = joinTeams.length
    ? Math.min(...joinTeams.map((team) => joinTeamCounts[team.id] ?? 0))
    : 0;
  const savedRoomInfo = savedHostSession && (
    <>
      <div className="resume-room-info"><span>↻</span><div><strong>{t('roomInProgress')}</strong><small>{savedHostSession.snapshot.quiz.title} · {formatPlayerCount(savedHostSession.snapshot.players.length, locale)}</small></div></div>
      {otherTabActive && <small className="resume-error" role="status">{t('passiveHostTab')}</small>}
      {peerError && <small className="resume-error" role="alert">{peerErrorMessage}</small>}
    </>
  );
  const savedRoomBanner = savedHostSession && (
    <div className="resume-banner">
      {savedRoomInfo}
      <div className="resume-actions">
        <button className="button button-primary" disabled={hostBusy || isPeerRateLimited} onClick={() => void beginHostRoom(savedHostSession)}>
          {hostBusy ? (locale === 'pl' ? 'Ponowne łączenie…' : 'Reconnecting…') : `${t(peerError ? 'retryHosting' : otherTabActive ? 'takeOverControl' : 'resumeRoom')} →`}
        </button>
        <button className="text-button danger" disabled={hostBusy} onClick={closeSavedHostRoom}>{t('closeRoom')}</button>
      </div>
    </div>
  );

  return (
    <div className={`app-shell ${isPlayerScreen ? 'player-shell' : ''} ${screen === 'playerLobby' ? 'player-lobby-shell' : ''}`}>
      <header className="topbar">
        <button className="brand" onClick={() => {
          if (!hostRuntime && (!isPlayerScreen || screen === 'join')) setScreen(joinRoomId ? 'join' : 'library');
        }} aria-label={t('tapquizHome')}>
          <span className="brand-mark">T</span>
          <span><strong>TapQuiz</strong><small>{t('playTogether')}</small></span>
        </button>
        <div className="topbar-actions">
          <LanguageToggle locale={locale} label={t('language')} onChange={setLocale} />
          <button className="theme-toggle haptics-toggle" aria-pressed={hapticsEnabled} aria-label={t('haptics')}
            onClick={() => setHapticsEnabled((enabled) => !enabled)}>⌁ <span>{t('haptics')}</span></button>
          <button className="theme-toggle" aria-pressed={theme === 'dark'} onClick={() => setTheme(theme === 'light' ? 'dark' : 'light')} aria-label={t(theme === 'light' ? 'switchToDark' : 'switchToLight')}>
            {theme === 'light' ? '☾' : '☀'} <span>{theme === 'light' ? t('dark') : t('light')}</span>
          </button>
        </div>
      </header>

      {notice && <div className="toast" role="status">{notice}<button onClick={() => setNotice('')} aria-label={t('dismiss')}>×</button></div>}
      {isPeerRateLimited && peerRateLimitRemainingSeconds > 0 && (
        <div className="peer-rate-limit-banner" role="status" aria-live="off">
          <span aria-hidden="true">⏱</span>
          <div>
            <strong>{t('peerRateLimitTitle')}</strong>
            <p>{t('peerRateLimitMessage', {
              time: formatRateLimitDuration(peerRateLimitRemainingSeconds, locale),
            })}</p>
          </div>
        </div>
      )}

      {screen === 'library' && (
        <main className="page library-page">
          {savedRoomBanner}
          <div className="welcome-row">
            <div>
              <p className="eyebrow">{t('heroEyebrow')}</p>
              <h1>{t('heroTitle')}</h1>
              <p className="lede">{t('heroDescription')}</p>
            </div>
            <div className="welcome-sticker" aria-hidden="true"><span>✦</span><strong>{t('readySetQuiz')}</strong><i>✳</i></div>
          </div>
          <div className="section-heading">
            <div><h2>{t('quizLibrary')}</h2><p>{t('chooseQuiz')}</p></div>
            <div className="button-row">
              <label className="button button-quiet file-button">↑ {t('importQuiz')}<input type="file" accept=".json,.zip,application/json,application/zip" onChange={importQuiz} /></label>
              <button className="button button-quiet" onClick={() => { setRoomCodeInput(''); setJoinError(null); setScreen('join'); }}>{t('joinWithCode')}</button>
              <button className="button button-primary" onClick={() => editQuiz({ id: crypto.randomUUID(), title: '', description: '', questions: [newQuestion()] })}>＋ {t('createQuiz')}</button>
            </div>
          </div>
          <div className="quiz-grid">
            {allQuizzes.map((quiz, index) => {
              const overridden = quiz.id === demoQuiz.id || quiz.id === demoQuizTwo.id
                ? customQuizzes.find((entry) => entry.id === quiz.id)
                : undefined;
              return (
                <article key={quiz.id} className={`quiz-card ${selectedQuizId === quiz.id ? 'selected' : ''} accent-${index % 4}`}>
                  <button className="quiz-select" onClick={() => setSelectedQuizId(quiz.id)} aria-label={t('selectQuiz', { name: quiz.title })}>
                    <span className="quiz-art" data-color={quizColorFor(quiz)}>
                      <QuizArtworkIcon icon={quizIconFor(quiz)} />
                    </span>
                    <span className="quiz-meta">{overridden ? t('editedDemo') : quiz.id.startsWith('demo-') ? t('tapquizOriginal') : t('yourQuiz')}<span>{formatQuestionCount(quiz.questions.length, locale)}</span></span>
                    <strong>{quiz.title || t('untitledQuiz')}</strong>
                    <span className="quiz-description">{quiz.description || t('customQuizReady')}</span>
                    {quiz.pendingMediaUploads?.length ? <span className="quiz-badge-warning">{t('missingFilesBadge', { count: quiz.pendingMediaUploads.length })}</span> : null}
                  </button>
                  <div className="quiz-card-footer">
                    <button className="text-button" onClick={() => editQuiz(quiz)}>{t('editQuiz')}</button>
                    <button className="icon-button" onClick={() => exportQuiz(quiz)} aria-label={t('exportQuiz', { name: quiz.title })}>↓</button>
                    <button className="text-button" onClick={() => void exportQuizWithMedia(quiz)}>{t('exportZip')}</button>
                    {quiz.id.startsWith('demo-') ? (
                      overridden && <button className="text-button muted" onClick={() => removeQuizEntry(quiz)}>{t('restoreFactory')}</button>
                    ) : (
                      <button className="text-button danger" onClick={() => removeQuizEntry(quiz)}>{t('deleteQuiz')}</button>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
          <div className="launch-banner">
            <div><span className="live-icon">↗</span><div><strong>{t('upNext')}: {selectedQuiz.title}</strong><p>{formatQuestionCount(selectedQuiz.questions.length, locale)} · {t('roomRules')}</p></div></div>
            <button className="button button-primary" onClick={() => setScreen('setup')}>{t('setUpRoom')} <span>→</span></button>
          </div>
          <footer className="page-foot"><span>{t('footerMade')}</span><span>{t('footerPrivacy')}</span></footer>
        </main>
      )}

      {screen === 'editor' && (
        <main className="page editor-page">
          <button className="back-link" onClick={leaveEditor}>{t('backToLibraryArrow')}</button>
          {confirmDiscard && <div className="discard-banner" role="alertdialog" aria-label={t('discardChangesTitle')}><strong>{t('discardChangesTitle')}</strong><span>{t('discardChangesBody')}</span><div><button type="button" className="button button-quiet" onClick={() => setConfirmDiscard(false)}>{t('keepEditing')}</button><button type="button" className="button button-primary" onClick={() => { setConfirmDiscard(false); setScreen('library'); }}>{t('discardChanges')}</button></div></div>}
          <div className="editor-heading"><p className="eyebrow">{t('quizStudio')}</p><h1>{t('buildQuiz')}</h1><p>{t('makeQuestionsCount')}</p></div>
          <form onSubmit={saveEditedQuiz} noValidate className="editor-form">
            <section className="panel quiz-details">
              <h2>{t('startWithBasics')}</h2>
              <label>{t('quizTitle')}<input value={editingQuiz.title} maxLength={70} onChange={(event) => setEditingQuiz({ ...editingQuiz, title: event.target.value })} placeholder={t('quizTitlePlaceholder')} required /><small className="char-counter">{editingQuiz.title.length} / 70</small>{editorIssues.some((issue) => issue.code === 'title') && <small className="form-error field-error" role="alert">{t('issue_title')}</small>}</label>
              <label>{t('shortDescription')}<textarea value={editingQuiz.description} maxLength={180} onChange={(event) => setEditingQuiz({ ...editingQuiz, description: event.target.value })} placeholder={t('descriptionPlaceholder')} rows={2} /></label>
              <div className="quiz-appearance">
                <h3>{t('quizAppearance')}</h3>
                <fieldset className="quiz-appearance-group">
                  <legend>{t('quizIcon')}</legend>
                  <div className="quiz-icon-options">
                    {QUIZ_ICON_IDS.map((icon) => (
                      <button key={icon} type="button" className="quiz-icon-option"
                        aria-label={t(QUIZ_ICON_LABELS[icon])}
                        aria-pressed={editingQuizIcon === icon}
                        onClick={() => setEditingQuiz((current) => ({ ...current, icon }))}>
                        <span className="quiz-art" data-color={editingQuizColor}><QuizArtworkIcon icon={icon} /></span>
                        <span>{t(QUIZ_ICON_LABELS[icon])}</span>
                      </button>
                    ))}
                  </div>
                </fieldset>
                <fieldset className="quiz-appearance-group">
                  <legend>{t('quizColor')}</legend>
                  <div className="quiz-color-options">
                    {QUIZ_COLOR_IDS.map((color) => (
                      <button key={color} type="button" className="quiz-color-option"
                        aria-label={t(QUIZ_COLOR_LABELS[color])}
                        aria-pressed={editingQuizColor === color}
                        onClick={() => setEditingQuiz((current) => ({ ...current, color }))}>
                        <span className="quiz-color-swatch" data-color={color} />
                        <span>{t(QUIZ_COLOR_LABELS[color])}</span>
                      </button>
                    ))}
                  </div>
                </fieldset>
              </div>
            </section>
            <div className="section-heading question-editor-title"><div><h2>{t('yourQuestions')} <span className="count-badge">{editingQuiz.questions.length}</span></h2><p>{t('questionInstructions')}</p></div>
              <button type="button" className="button button-quiet" onClick={() => setEditingQuiz({ ...editingQuiz, questions: [...editingQuiz.questions, newQuestion()] })}>{t('addQuestion')}</button>
            </div>
            {editingQuiz.pendingMediaUploads?.length ? <label className="button button-quiet file-button">{t('uploadMissingMedia')}<input type="file" multiple accept="audio/*,video/mp4,video/webm" onChange={uploadPendingMediaFiles} /></label> : null}
            {editingQuiz.questions.map((question, questionIndex) => (
              <QuestionEditor
                key={`${editingQuiz.id}-${questionIndex}`}
                question={question}
                questionIndex={questionIndex}
                locale={locale}
                canDelete={editingQuiz.questions.length > 1}
                issues={editorIssues.filter((issue) => issue.questionIndex === questionIndex).map((issue) => t(`issue_${issue.code}` as TranslationKey))}
                onMove={(direction) => {
                  const target = questionIndex + direction;
                  if (target < 0 || target >= editingQuiz.questions.length) return;
                  const questions = [...editingQuiz.questions];
                  [questions[questionIndex], questions[target]] = [questions[target]!, questions[questionIndex]!];
                  setEditingQuiz({ ...editingQuiz, questions });
                  setEditorIssues([]);
                }}
                isFirst={questionIndex === 0}
                isLast={questionIndex === editingQuiz.questions.length - 1}
                onChange={(next) => setEditingQuiz({
                  ...editingQuiz,
                  questions: editingQuiz.questions.map((item, index) => index === questionIndex ? next : item),
                })}
                onDelete={() => setEditingQuiz({ ...editingQuiz, questions: editingQuiz.questions.filter((_, index) => index !== questionIndex) })}
                pendingMedia={editingQuiz.pendingMediaUploads?.find((item) => item.questionId === question.id)}
                onFileUpload={(file) => {
                  void (async () => {
                    try {
                      const stored = await saveUploadedMedia(file);
                      setEditingQuiz((current) => ({
                        ...current,
                        questions: current.questions.map((item, index) => index === questionIndex ? {
                          ...item,
                          audioSourceType: 'upload',
                          audioUrl: undefined,
                          youtubeVideoId: undefined,
                          uploadedMediaId: stored.id,
                          uploadedMediaName: stored.fileName,
                          uploadedMediaMimeType: stored.mimeType,
                        } : item),
                        pendingMediaUploads: current.pendingMediaUploads?.filter((item) => item.questionId !== question.id),
                      }));
                      setNotice(`${stored.fileName} ${t('savedMedia')} ${locale === 'pl' ? 'w tej przeglądarce.' : 'to this browser.'}`);
                    } catch (error) {
                      setEditorError(error instanceof Error ? error.message : t('cannotSaveMedia'));
                    }
                  })();
                }}
              />
            ))}
            {editorError && <p className="form-error" role="alert">{editorError}</p>}
            {editorIssues.some((issue) => issue.questionIndex === undefined && issue.code !== 'title') && <ul className="form-error" role="alert">{editorIssues.filter((issue) => issue.questionIndex === undefined && issue.code !== 'title').map((issue, i) => <li key={i}>{t(`issue_${issue.code}` as TranslationKey)}</li>)}</ul>}
            <div className="form-actions"><span className={`schema-status ${editorLiveIssueCount ? 'invalid' : 'valid'}`} role="status">{editorLiveIssueCount ? t('schemaIssues', { count: editorLiveIssueCount }) : t('schemaValid')}</span><button type="button" className="button button-quiet" onClick={leaveEditor}>{t('cancel')}</button><button type="submit" className="button button-quiet">{t('saveQuiz')}</button><button type="button" className="button button-primary" onClick={(event) => saveEditedQuiz(event as unknown as FormEvent, true)}>{t('saveAndUseInRoom')} <span>→</span></button></div>
          </form>
        </main>
      )}

      {screen === 'setup' && (
        <main className="page setup-page">
          <button className="back-link" onClick={() => setScreen('library')}>← {t('backToLibrary')}</button>
          {savedHostSession && <div className="resume-banner">{savedRoomInfo}</div>}
          <div className="setup-layout">
            <section className="setup-copy">
              <p className="eyebrow">{t('roomSetup')}</p>
              <h1>{t('setupHeadline')}</h1>
              <p className="lede">{t('setupDescription')}</p>
              <div className="setup-quiz-card"><span className="quiz-art" data-color={quizColorFor(selectedQuiz)}><QuizArtworkIcon icon={quizIconFor(selectedQuiz)} /></span><div><small>{t('selectedQuiz')}</small><strong>{selectedQuiz.title}</strong><span>{formatQuestionCount(selectedQuiz.questions.length, locale)} · {t('aboutMinutes')} {new Intl.NumberFormat(locale).format(Math.ceil(selectedQuiz.questions.reduce((sum, item) => sum + item.timeLimit, 0) / 60))} {t('minutesUnit')}</span></div><button className="text-button" onClick={() => setScreen('library')}>{t('change')}</button></div>
            </section>
            <section className="panel setup-options">
              <div><p className="eyebrow">{t('playMode')}</p><h2>{t('chooseGameMode')}</h2></div>
              <button className={`mode-option ${!teamMode ? 'active' : ''}`} onClick={() => setTeamMode(false)}><span className="mode-icon">♙</span><span><strong>{t('soloMode')}</strong><small>{t('soloSubtitle')}</small></span><i>{!teamMode ? '●' : '○'}</i></button>
              <button className={`mode-option ${teamMode ? 'active' : ''}`} onClick={() => setTeamMode(true)}><span className="mode-icon teams" aria-hidden="true"><span>♟</span><span>♟</span></span><span><strong>{t('teamMode')}</strong><small>{t('teamSubtitle')}</small></span><i>{teamMode ? '●' : '○'}</i></button>
              {teamMode && <label className="field-label">{t('numberOfTeams')}<select value={teamCount} onChange={(event) => setTeamCount(Number(event.target.value))}>{[2, 3, 4, 5, 6].map((number) => <option key={number} value={number}>{formatTeamCount(number, locale)}</option>)}</select></label>}
              {teamMode && <label className="field-label">{t('teamAssignment')}<select value={teamAssignment} onChange={(event) => setTeamAssignment(event.target.value === 'MANUAL' ? 'MANUAL' : 'AUTO')}><option value="AUTO">{t('autoBalance')}</option><option value="MANUAL">{t('manualTeams')}</option></select></label>}
              <label className="field-label">{t('scoringMode')}<select value={scoringMode} onChange={(event) => setScoringMode(event.target.value === 'FIXED' ? 'FIXED' : 'DYNAMIC')}><option value="DYNAMIC">{t('dynamicMode')}</option><option value="FIXED">{t('fixedMode')}</option></select></label>
              <div className="privacy-note"><span>▣</span><p><strong>{t('privacyHeadline')}</strong> {t('privacyDescription')}</p></div>
              {peerError && !savedHostSession && <p className="form-error" role="alert">{peerErrorMessage}</p>}
              {savedHostSession ? (
                <div className="setup-room-actions">
                  <button className="button button-primary button-wide" disabled={hostBusy || isPeerRateLimited} onClick={() => void beginHostRoom(savedHostSession)}>
                    {hostBusy ? <><span className="spinner" /> {t('startingRoom')}</> : t(peerError ? 'retryHosting' : otherTabActive ? 'takeOverControl' : 'resumeRoom')}
                  </button>
                  <button className="button button-quiet" disabled={hostBusy} onClick={closeSavedHostRoom}>{t('closeRoom')}</button>
                </div>
              ) : (
                <button className="button button-primary button-wide" disabled={hostBusy || isPeerRateLimited} onClick={() => void beginHostRoom()}>{hostBusy ? <><span className="spinner" /> {t('startingRoom')}</> : peerError ? <>{t('retryHosting')} <span>↻</span></> : <>{t('createRoom')} <span>→</span></>}</button>
              )}
              <p className="small-note">{t('roomLinkReady')}</p>
            </section>
          </div>
        </main>
      )}

      {(screen === 'lobby' || screen === 'question' || screen === 'summary') && snapshot && !('self' in snapshot) && (
        <main className="page host-room-page">
          <div className="room-heading">
            <div><p className="eyebrow">{snapshot.phase === 'LOBBY' ? t('roomOpen') : `${t('questionOf')} ${snapshot.questionIndex + 1} / ${snapshot.quiz.questions.length}`}</p><h1>{snapshot.phase === 'LOBBY' ? t('bringPeopleIn') : snapshot.phase === 'QUESTION_ACTIVE' ? t('roomPlaying') : t('roundLanded')}</h1></div>
            <button className="button button-quiet" onClick={() => endHostRoom(true)}>{t('closeRoom')}</button>
          </div>
          {peerError && <div className="room-warning" role="alert"><div className="room-warning-copy"><span>{peerErrorMessage}</span><small>{t('retryHostingHint')}</small></div><button className="text-button" disabled={isPeerRateLimited} onClick={retryHosting}>{t('retryHosting')}</button></div>}
          {snapshot.players.filter((person) => person.connected).length > 20 &&
            <div className="room-warning" role="status">{t('moreThan20Players')}</div>}
          <div className={`room-layout ${snapshot.phase === 'LOBBY' ? '' : 'room-layout-playing'}`}>
            {snapshot.phase === 'LOBBY' && <section className="panel invite-panel">
              <div className="panel-title">
                <span className="secure-pill" data-status={peerStatus} role="status" title={t('peerSignalStatus')}
                  aria-label={`${t('peerSignalStatus')}: ${t(peerStatusKey)}`}>
                  <span className="secure-dot" /> {t(peerStatusKey)}
                </span>
                <span className="mono room-code">{t('roomId')} · {roomId.slice(0, 8).toUpperCase()}</span>
              </div>
              <h2>{t('scanToJoin')}</h2>
              <p>{t('cameraInstruction')}</p>
              <div className="qr-wrap">{roomUrl && <QRCodeSVG value={roomUrl} size={196} bgColor="transparent" fgColor="currentColor" level="H" includeMargin />}</div>
              <label className="share-link">{t('roomLink')}<input readOnly value={roomUrl} onFocus={(event) => event.target.select()} /></label>
              <button className="button button-primary button-wide" onClick={() => void copyRoomLink()}>{t(copyState === 'copy' ? 'copyLink' : copyState === 'copied' ? 'copied' : 'selectCopyLink')} <span>↗</span></button>
              <label className="share-link secure-room-code">{t('roomCode')}<input readOnly value={secureRoomCode} onFocus={(event) => event.target.select()} /></label>
              <button className="button button-quiet button-wide" onClick={() => void copyRoomCode()}>{t(roomCodeCopyState === 'copy' ? 'copyRoomCode' : roomCodeCopyState === 'copied' ? 'copied' : 'selectCopyRoomCode')} <span>↗</span></button>
              <p className="small-note">{t('roomCodeHint')}</p>
            </section>}
            <section className="panel roster-panel">
              {snapshot.phase === 'LOBBY' && <div className="roster-head"><div><p className="eyebrow">{snapshot.players.length ? t('yourLineup') : t('roomRoster')}</p><h2>{formatPlayerCount(snapshot.players.length, locale)}</h2></div><span className="player-count" data-has-connected={connectedPlayersCount > 0}
                aria-label={t('connectedPlayersCount', { count: connectedPlayersCount })}
                title={t('connectedPlayersCount', { count: connectedPlayersCount })} role="img">
                {connectedPlayersCount > 0 ? (
                  <svg className="player-count-icon" viewBox="0 0 24 24" aria-hidden="true">
                    <circle cx="9" cy="8" r="3" />
                    <path d="M3.5 19a5.5 5.5 0 0 1 11 0" />
                    <path d="M16 5.5a3 3 0 0 1 0 5.8M17 14a5 5 0 0 1 3.5 4.8" />
                  </svg>
                ) : (
                  <svg className="player-count-icon" viewBox="0 0 24 24" aria-hidden="true">
                    <circle cx="9" cy="8" r="3" />
                    <path d="M3.5 19a5.5 5.5 0 0 1 11 0M16 5.5a3 3 0 0 1 0 5.8M17 14a5 5 0 0 1 3.5 4.8M4 4l16 16" />
                  </svg>
                )}
                <span>{connectedPlayersCount}</span>
              </span></div>}
              {snapshot.phase !== 'LOBBY' ? null : snapshot.players.length === 0 ? <div className="empty-roster"><span>♙</span><strong>{t('quietRoom')}</strong><p>{t('playersPopUp')}</p></div> : (
                <div className="player-list">{snapshot.players.map((person, index) => {
                  const team = snapshot.teams.find((candidate) => candidate.id === person.teamId);
                  return (
                    <div key={person.id} className="roster-player">
                      <span className={`avatar avatar-${index % 5}`} style={team ? { backgroundColor: team.color } : undefined}>
                        {person.nickname.slice(0, 1).toUpperCase()}
                      </span>
                      <strong>{person.nickname}</strong>
                      {snapshot.teamMode && snapshot.phase === 'LOBBY' && <TeamSelector
                        teams={snapshot.teams}
                        value={person.teamId}
                        label={t('movePlayerToTeam', { name: person.nickname })}
                        onChange={(teamId) => movePlayerToTeam(person.id, teamId)}
                      />}
                      <span className="connection-state">{person.connected ? `● ${t('here')}` : `○ ${t('away')}`}</span>
                      {snapshot.phase === 'LOBBY' && <button className="icon-button danger" aria-label={t('kickPlayer')} onClick={() => kickPlayer(person.id)}>×</button>}
                    </div>
                  );
                })}</div>
              )}
              {snapshot.phase === 'LOBBY' ? <div className="lobby-start">
                {snapshot.teamMode && snapshot.players.length > 0 && <div className="team-control-row"><button className="button button-quiet" onClick={() => balanceTeams(false)}>{t('balanceTeams')}</button><button className="button button-quiet" onClick={() => balanceTeams(true)}>{t('shuffleTeams')}</button></div>}
                {missingMediaQuestions.length > 0 && <div className="room-warning">{t(missingMediaQuestions.length === 1 ? 'missingUploadedMedia' : 'missingUploadedMediaPlural')} {missingMediaQuestions.join(', ')}.<button className="text-button" onClick={() => editQuiz(selectedQuiz)}>{t('fixInEditor')}</button></div>}
                {mediaPreloadQuestions.length > 0 && mediaPreload.key === mediaPreloadKey && mediaPreload.status === 'loading' &&
                  <p className="small-note">{t('preparingClips')}</p>}
                {mediaPreload.status === 'error' && mediaPreload.key === mediaPreloadKey &&
                  <div className="room-warning" role="status">{t('preloadFailed')} {mediaPreload.failedQuestion}.<button className="text-button" onClick={() => setMediaPreload((current) => ({ ...current, continueAnyway: true }))}>{t('continueDespiteError')}</button></div>}
                <p>{snapshot.players.length ? t('everyoneHere') : t('startReady')}</p>
                <button className="button button-primary button-wide" disabled={!snapshot.players.length || !canStartAfterPreload} onClick={() => startQuestion(missingMediaQuestions.length > 0)}>{t('startGame')}{missingMediaQuestions.length > 0 ? ` ${t('skipMissingMedia')}` : ''} <span>→</span></button>
              </div> : (
                <HostQuestionPanel snapshot={snapshot} countdown={countdown} autoPlay={!hostRuntime?.suppressAutoplay}
                  showIndividualStandings={showIndividualStandings} onToggleStandings={() => setShowIndividualStandings((value) => !value)}
                  onEnd={() => hostRef.current && finishRound(hostRef.current)} onAdvance={advanceHost} onKick={kickPlayer}
                  onMoveTeam={movePlayerToTeam} onBalanceTeams={balanceTeams} onClipStarted={markAudioClipStarted}
                  onClipEnded={endAudioClip} onSkipAudio={endAudioClip} locale={locale} />
              )}
            </section>
          </div>
        </main>
      )}

      {screen === 'podium' && snapshot && !('self' in snapshot) && (
        <main className="page podium-page">
          <div className="podium-heading"><p className="eyebrow">{t('thatIsAWrap')}</p><h1>{t('whatAFinish')}</h1><p>{snapshot.quiz.title} · {formatQuestionCount(snapshot.quiz.questions.length, locale)}</p></div>
          <Podium players={orderedPlayers} teams={snapshot.teams} teamMode={snapshot.teamMode} locale={locale}
            totalQuestions={snapshot.quiz.questions.length} finalPodium={snapshot.finalPodium} />
          <div className="podium-actions"><button className="button button-quiet" onClick={() => exportQuiz(snapshot.quiz)}>{t('exportThisQuiz')}</button><button className="button button-primary" onClick={() => endHostRoom(false)}>{t('exitToLibrary')} <span>→</span></button></div>
        </main>
      )}

      {screen === 'join' && (
        <main className="player-page join-page">
          <button className="back-link join-back-link" disabled={playerBusy} onClick={() => {
            clearRoomAccessFromUrl();
            setJoinError(null);
            setScreen('library');
          }}>{t('backToLibraryArrow')}</button>
          <div className="join-card panel">
            <span className="player-illustration">✳</span>
            <p className="eyebrow">{t('invited')}</p>
            <h1>{t('joinTitle')}</h1>
            <p className="lede">{t('joinSubtitle')}</p>
            {(joinInfo.title || joinInfo.teamMode !== undefined) && <div className="join-room-info">
              {joinInfo.title && <strong>{joinInfo.title}</strong>}
              {joinInfo.teamMode !== undefined && <span>{t(joinInfo.teamMode ? 'teamMode' : 'soloMode')}</span>}
            </div>}
            {savedPlayerAtStart?.token && (!joinRoomId || savedPlayerAtStart.roomId === joinRoomId) && <div className="resume-banner player-resume">
                <div><strong>{t('savedGame')}</strong><small>{snapshot && 'self' in snapshot ? snapshot.quiz.title : savedPlayerAtStart.playerSnapshot?.quiz.title ?? t('reconnectRoomHint')}</small></div>
                <button className="button button-primary" disabled={playerBusy || isPeerRateLimited} onClick={() => { reconnectAttemptsRef.current = 0; void connectPlayer(); }}>{playerBusy ? t('reconnecting') : t('resumeGame')}</button>
                <button className="text-button danger" onClick={leaveRoom}>{t('leave')}</button>
            </div>}
            {playerError && <div className="inline-alert">{playerErrorMessage}</div>}
            <form onSubmit={submitJoin}>
              {showRoomCodeInput
                ? <label>{t('roomCodeOrLink')}<input autoCapitalize="off" autoComplete="url" spellCheck={false} value={roomCodeInput}
                    onChange={(event) => { setRoomCodeInput(event.target.value); setJoinError(null); }} placeholder={t('roomCodePlaceholder')} />
                    <small className="small-note">{t('roomCodeHelp')}</small>
                  </label>
                : <div className="invite-link-note"><span>{t('inviteLinkReady')}</span><button type="button" className="text-button" onClick={() => setShowRoomCodeInput(true)}>{t('enterRoomCode')}</button></div>}
              <label>{t('yourName')}<input autoComplete="nickname" autoFocus maxLength={20} value={nickname} onChange={(event) => setNickname(event.target.value)} placeholder={t('nicknamePlaceholder')} />
                <small className="small-note nickname-counter">{nickname.length} / 20</small></label>
              {joinTeams.length > 0 && <>
                <label>{t('chooseTeam')}<select required value={selectedTeamId} onChange={(event) => setSelectedTeamId(event.target.value)}>
                  <option value="" disabled>{t('chooseTeam')}</option>
                  {joinTeams.map((team) => {
                    const count = joinTeamCounts[team.id] ?? 0;
                    return <option key={team.id} value={team.id} disabled={count > minimumTeamSize}>{team.name} ({count})</option>;
                  })}
                </select></label>
                <small className="small-note">{t('chooseTeamPrompt')}</small>
              </>}
              {joinError && <p className="form-error" role="alert">{joinErrorMessage}</p>}
              <button className="button button-primary button-wide" disabled={playerBusy || isPeerRateLimited || (joinTeams.length > 0 && !selectedTeamId) || (!joinRoomId && !readSavedPlayer() && !roomCodeInput.trim())}>{playerBusy ? <><span className="spinner" /> {t('joining')}</> : <>{t('joinRoom')} <span>→</span></>}</button>
            </form>
            <p className="small-note">{t('noSignup')}</p>
          </div>
        </main>
      )}

      {screen === 'playerLobby' && snapshot && 'self' in snapshot && (
        <main className="player-page player-waiting">
          <div className="player-topline">
            <span>{t('roomLobbyTitle')}</span>
            <span className="player-connection-status" data-status={playerConnectionState} role="status"
              aria-label={t(playerConnectionStatusKey)} title={t(playerConnectionStatusKey)}>
              <i aria-hidden="true" /> {t(playerConnectionStatusKey)}
            </span>
          </div>
          <div className="waiting-content">
            <div className="waiting-spark">✳</div>
            <p className="eyebrow">{t('youreIn')}, {player?.nickname}</p>
            <h1>{t('keepEyes')}</h1>
            <p>{t('hostStarts')}</p>
            {playerConnectionState !== 'disconnected' && <div className="waiting-dots"><i /><i /><i /></div>}
            {playerConnectionState === 'disconnected' && (
              <div className="connection-recovery">
                {joinErrorMessage && <p role="alert">{joinErrorMessage}</p>}
                <button className="button button-primary" disabled={isPeerRateLimited} onClick={retryPlayerConnectionManually}>{t('retryRoomConnection')}</button>
              </div>
            )}
            <div className="waiting-score"><span>{t('playersInRoom')}</span><strong>{formatPlayerCount(connectedPlayersCount, locale)}</strong></div>
            {snapshot.teamMode && playerTeam && (
              <div className="player-team-change">
                <p>{t('changeTeamHint')}</p>
                <TeamSelector teams={snapshot.teams} value={playerTeam.id} label={t('chooseTeam')}
                  disabled={teamChangeBusy} onChange={changePlayerTeam} />
                {teamChangeError && <p className="player-team-error" role="alert">{teamChangeErrorMessage}</p>}
              </div>
            )}
            <div className="waiting-actions">
              <button className="button button-quiet" onClick={leaveRoom}>{t('leaveRoom')}</button>
            </div>
          </div>
        </main>
      )}

      {screen === 'answering' && snapshot && 'self' in snapshot && currentQuestion && (
        <main className="player-page answering-page">
          <div className="player-topline"><span><span className="brand-mark small">T</span> <b>{snapshot.questionIndex + 1} / {snapshot.quiz.questions.length}</b></span><span className={`player-clock ${countdown <= 5 && snapshot.endsAt !== undefined ? 'urgent' : ''}`}>{snapshot.audioClipActive ? '♪' : snapshot.endsAt === undefined ? '…' : `${countdown}s`}</span></div>
          <div className="player-progress"><span style={{ width: `${Math.max(0, Math.min(100, countdown / currentQuestion.timeLimit * 100))}%` }} /></div>
          <p className="eyebrow player-round-label">{snapshot.quiz.title}</p>
          <div className="answer-status">{snapshot.clipPending ? t('listenClip') : selectedOption === null ? t('tapAnswer') : `${String.fromCharCode(65 + selectedOption)} · ${t('answerSent')}`}</div>
          <div className={`answer-grid ${selectedOption !== null ? 'has-selection' : ''}`}>
            {currentQuestion.options.map((option, index) => (
              <button key={index} disabled={snapshot.clipPending || (snapshot.endsAt !== undefined && countdown <= 0 && !snapshot.audioClipActive)} className={`answer-tile ${OPTION_CLASSES[index]} ${selectedOption === index ? 'answer-selected' : ''}`} onClick={() => submitAnswer(index)}>
                <span>{OPTION_SYMBOLS[index]} <b>{String.fromCharCode(65 + index)}</b></span><strong>{option}</strong>{selectedOption === index && <i className="answer-check" aria-hidden="true">✓</i>}
              </button>
            ))}
          </div>
          <div className="player-score-line"><span>{player?.nickname}{player?.teamId ? ` · ${snapshot.teams.find((team) => team.id === player.teamId)?.name}` : ''}</span><strong>{new Intl.NumberFormat(locale).format(player?.score ?? 0)} {t('pointsUnit')}</strong></div>
        </main>
      )}

      {screen === 'playerResult' && snapshot && 'self' in snapshot && currentQuestion && (
        <main className="player-page result-page">
          <div className="player-topline"><span><span className="brand-mark small">T</span> {t('roundLabel')} {snapshot.questionIndex + 1}</span><button className="text-button danger" onClick={leaveRoom}>{t('leaveRoom')}</button></div>
          <div className={`result-mark ${player?.lastCorrect ? 'correct' : 'incorrect'}`}>{player?.lastCorrect ? '✓' : '×'}</div>
          <p className="eyebrow">{player?.lastCorrect ? t('niceOne') : t('notThisTime')}</p>
          <h1>{player?.lastCorrect ? t('youGotIt') : t('answerWas')}</h1>
          <div className="result-answers">
            <div className="correct-answer">
              <span className="correct-label">{t('yourAnswer')}</span>
              <strong>{snapshot.self.lastAnswer === undefined
                ? t('noAnswerSubmitted')
                : currentQuestion.options[snapshot.self.lastAnswer] ?? t('noAnswerSubmitted')}</strong>
            </div>
            <div className="correct-answer">
              <span className="correct-label">{t('correctAnswer')}</span>
              <strong>{currentQuestion.options[snapshot.lastCorrectOption ?? 0]}</strong>
            </div>
          </div>
          {snapshot.lastRoundResult?.answerTimeMs !== undefined && <p className="result-timing">{t('answeredIn', { time: (snapshot.lastRoundResult.answerTimeMs / 1000).toFixed(1) })}{(snapshot.lastRoundResult.speedBonus ?? 0) > 0 && <> · {t('speedBonus', { points: snapshot.lastRoundResult.speedBonus ?? 0 })}</>}</p>}
          <div className="result-stats"><div><span>{t('roundPoints')}</span><strong>+{new Intl.NumberFormat(locale).format(player?.roundScore ?? 0)}</strong></div><div><span>{t('yourTotal')}</span><strong>{new Intl.NumberFormat(locale).format(player?.score ?? 0)}</strong></div>
            {player?.rank !== undefined && <div><span>{t('yourRank')}</span><strong>{t('rankOf', { rank: player.rank, total: snapshot.players.length })}</strong></div>}
            {snapshot.teamMode && playerTeam && snapshot.teamRank !== undefined && <div><span>{t('teamStanding')}</span><strong>{t('teamStandingValue', { rank: snapshot.teamRank, score: new Intl.NumberFormat(locale).format(snapshot.teamScore ?? 0) })}</strong><small>{playerTeam.name}</small></div>}
          </div>
          {snapshot.finalPodium
            ? <button className="button button-primary button-wide" onClick={() => {
              const finalSnapshot: PlayerRoomSnapshot = {
                ...snapshot,
                phase: 'FINAL_PODIUM',
                uiPhase: 'FINAL_PODIUM',
              };
              persistPlayerSnapshot(finalSnapshot, true);
              sessionStorage.removeItem('tapquiz_final_podium_snapshot');
              setSnapshot(finalSnapshot);
              setScreen('playerPodium');
            }}>{t('seePodium')} <span>→</span></button>
            : <div className="result-waiting"><span className="waiting-dots"><i /><i /><i /></span><span>{t('waitingForHost')}</span></div>}
        </main>
      )}

      {screen === 'playerPodium' && snapshot && 'self' in snapshot && (
        <main className="player-page player-podium">
          <div className="player-topline"><span className="brand-mark small">T</span><button className="text-button danger" onClick={leaveRoom}>{t('backToJoin')}</button></div>
          <div className="player-podium-intro"><span className="trophy">✦</span><p className="eyebrow">{t('finalPodium')}</p><h1>{t('podiumHeadline')}</h1><p>{snapshot.quiz.title}</p></div>
          <Podium players={orderedPlayers} teams={snapshot.teams} teamMode={snapshot.teamMode} locale={locale}
            totalQuestions={snapshot.quiz.questions.length} finalPodium={snapshot.finalPodium} />
          <div className="player-self-score"><span>{t('yourFinalScore')}</span><strong>{new Intl.NumberFormat(locale).format(player?.score ?? 0)} {t('pointsUnit')}</strong></div>
          <button className="button button-primary button-wide" onClick={leaveRoom}>{t('backToJoin')}</button>
        </main>
      )}
    </div>
  );
}

export default App;
