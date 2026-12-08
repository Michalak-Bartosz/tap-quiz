import { useEffect, useMemo, useRef, useState } from 'react';
import { preloadMediaQuestion } from '../HostMediaPlayer';
import { localizedDemoQuizzes } from '../demoQuizzes';
import { getBrowserLocale, localizeError, translate, type LocalizedError, type Locale, type TranslationKey } from '../i18n';
import { demoQuiz, countConnectedPlayers, rankPlayers, type QuizIssue, type PlayerRoomSnapshot, type Quiz, type RoomSnapshot, type ScoringMode, type Team, type TeamAssignmentMode } from '../domain';
import { isValidRoomId, payloadEncryptionEnabled, peerRateLimitRetryDelayMs } from '../transport';
import { shouldClearPlayerSessionForRejection } from '../reconnect';
import { Screen, PlayerConnectionState, WireMessage, HostRuntime, PlayerRuntime, SavedPlayerSession, SavedHostSession, RoomInviteInfo } from '../app/types';
import { PLAYER_SESSION_KEY, PEER_RATE_LIMIT_KEY } from '../app/constants';
import { quizIconFor, quizColorFor } from '../app/quizVisuals';
import { readPeerRateLimitUntil, readCustomQuizzes, readSavedHostSession, readSavedPlayer, readSavedFinalSnapshot, readSettings } from '../app/storage';
import { readRoomInviteInfo, getRoomUrl } from '../app/roomUrl';


export function useAppState() {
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
  const playerConnectionStatusKey: TranslationKey = playerConnectionState === 'connected'
    ? 'roomConnectionConnected'
    : playerConnectionState === 'connecting'
      ? 'roomConnectionConnecting'
      : playerConnectionState === 'reconnecting'
        ? 'roomConnectionReconnecting'
        : 'roomConnectionDisconnected';
  const peerStatus = hostBusy ? 'connecting' : peerConnectionState;
  const peerStatusKey: TranslationKey = peerStatus === 'connected'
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
    if (snapshot?.phase === 'ROUND_SUMMARY') setShowIndividualStandings(false);
  }, [snapshot?.phase, snapshot?.questionIndex]);


  const isPlayerScreen = screen === 'join' || screen === 'playerLobby' ||
    screen === 'answering' || screen === 'playerResult' || screen === 'playerPodium';
  const minimumTeamSize = joinTeams.length
    ? Math.min(...joinTeams.map((team) => joinTeamCounts[team.id] ?? 0))
    : 0;

  return {
    joinRoomId,
    initialInviteInfo,
    invitationKey,
    hasCompleteRoomInvite,
    savedPlayerAtStart,
    setSavedPlayerAtStart,
    playerRoomAtStart,
    savedFinalAtStart,
    screen,
    setScreen,
    theme,
    setTheme,
    locale,
    setLocale,
    hapticsEnabled,
    setHapticsEnabled,
    customQuizzes,
    setCustomQuizzes,
    selectedQuizId,
    setSelectedQuizId,
    editingQuiz,
    setEditingQuiz,
    editorError,
    setEditorError,
    editorIssues,
    setEditorIssues,
    editorBaseline,
    setEditorBaseline,
    confirmDiscard,
    setConfirmDiscard,
    notice,
    setNotice,
    hostRuntime,
    setHostRuntime,
    hostRef,
    hostChannelRef,
    lastPresenceRef,
    playerRef,
    reconnectAttemptsRef,
    reconnectTimerRef,
    playerReconnectEnabledRef,
    teamChangeTimerRef,
    clockOffsetRef,
    peerRateLimitProbeRef,
    pendingRoundRef,
    snapshot,
    setSnapshot,
    roomKeyText,
    setRoomKeyText,
    roomId,
    setRoomId,
    peerError,
    setPeerError,
    peerConnectionState,
    setPeerConnectionState,
    hostBusy,
    setHostBusy,
    savedHostSession,
    setSavedHostSession,
    otherTabActive,
    setOtherTabActive,
    peerRateLimitUntil,
    setPeerRateLimitUntil,
    peerRateLimitUntilRef,
    peerRateLimitClock,
    setPeerRateLimitClock,
    playerBusy,
    setPlayerBusy,
    playerConnectionState,
    setPlayerConnectionState,
    nickname,
    setNickname,
    roomCodeInput,
    setRoomCodeInput,
    showRoomCodeInput,
    setShowRoomCodeInput,
    joinError,
    setJoinError,
    joinTeams,
    setJoinTeams,
    joinTeamCounts,
    setJoinTeamCounts,
    selectedTeamId,
    setSelectedTeamId,
    playerToken,
    setPlayerToken,
    teamChangeBusy,
    setTeamChangeBusy,
    teamChangeError,
    setTeamChangeError,
    selectedOption,
    setSelectedOption,
    countdown,
    setCountdown,
    copyState,
    setCopyState,
    roomCodeCopyState,
    setRoomCodeCopyState,
    teamMode,
    setTeamMode,
    teamCount,
    setTeamCount,
    teamAssignment,
    setTeamAssignment,
    scoringMode,
    setScoringMode,
    showIndividualStandings,
    setShowIndividualStandings,
    playerError,
    setPlayerError,
    mediaPreload,
    setMediaPreload,
    t,
    editingQuizIcon,
    editingQuizColor,
    peerErrorMessage,
    joinErrorMessage,
    playerErrorMessage,
    teamChangeErrorMessage,
    activatePeerRateLimit,
    peerRateLimitRemainingSeconds,
    isPeerRateLimited,
    clearRejectedPlayerSession,
    connectedPlayersCount,
    playerConnectionStatusKey,
    peerStatus,
    peerStatusKey,
    allQuizzes,
    selectedQuiz,
    hostQuiz,
    player,
    playerTeam,
    orderedPlayers,
    currentQuestion,
    hostPhase,
    preloadStartIndex,
    mediaPreloadQuestions,
    mediaPreloadKey,
    canStartAfterPreload,
    roomUrl,
    secureRoomCode,
    missingMediaQuestions,
    isPlayerScreen,
    minimumTeamSize,
  };
}

export type AppState = ReturnType<typeof useAppState>;
