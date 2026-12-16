import { setSoundEnabled as setSfxEnabled } from '../audio/sfx';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNotify, type ToastTone } from '../ui/notify';
import { preloadMediaQuestion } from '../media/mediaPreload';
import { localizedDemoQuizzes } from '../demo/demoQuizzes';
import { getBrowserLocale, localizeError, translate, type LocalizedError, type Locale, type TranslationKey } from '../i18n';
import { takeInitialLibrary, subscribeLibraryChanges } from './libraryStore';
import { resolveQuizLanguage, type PlayerLanguageMode, type QuizLanguage, demoQuiz, rankPlayers, type QuizIssue, type PlayerRoomSnapshot, type Quiz, type RoomSnapshot, type ScoringMode, type Team, type TeamAssignmentMode } from '../domain';
import { countConnectedPlayers } from '../game/roomSnapshots';
import { isValidRoomId, normalizeRoomId, payloadEncryptionEnabled } from '../net/transport';
import { shouldClearPlayerSessionForRejection } from '../net/reconnect';
import { Screen, PlayerConnectionState, WireMessage, HostRuntime, PlayerRuntime, SavedPlayerSession, SavedHostSession, RoomInviteInfo } from '../app/types';
import { SETTINGS_KEY } from './constants';
import { quizIconFor, quizColorFor } from '../app/quizVisuals';
import { readSelectedQuizId, rememberSelectedQuizId, readRoomOptions, readSavedHostSession, readSavedPlayer, playerSessionRecentlyActive, readLastNickname, writePlayerSession, clearPlayerSession, readSavedFinalSnapshot, readSettings, getInitialTheme } from '../app/storage';
import type { RoomOptions } from '../game/roomOptions';
import { readRoomInviteInfo, getRoomUrl } from './roomUrl';


export function useAppState() {
  const rawJoinRoomId = new URLSearchParams(window.location.search).get('join');
  const joinRoomId = rawJoinRoomId === null ? null : normalizeRoomId(rawJoinRoomId);
  const [initialInviteInfo] = useState<RoomInviteInfo>(() => readRoomInviteInfo(window.location.hash));
  const invitationKey = new URLSearchParams(window.location.hash.slice(1)).get('key') ?? '';
  const hasCompleteRoomInvite = Boolean(joinRoomId && isValidRoomId(joinRoomId) &&
    (!payloadEncryptionEnabled || /^[A-Za-z0-9_-]{43}=?$/.test(invitationKey)));
  const [savedPlayerAtStart, setSavedPlayerAtStart] = useState<SavedPlayerSession | null>(() => {
    const saved = readSavedPlayer();
    // A half-made join (no token) is not a game to come back to: drop it so it cannot pull the app onto the Join screen.
    if (saved && !saved.token && !saved.finalPodiumSnapshot && !new URLSearchParams(window.location.search).get('join')) {
      clearPlayerSession(saved.roomId);
      return null;
    }
    return saved;
  });
  const playerRoomAtStart = joinRoomId ?? savedPlayerAtStart?.roomId ?? null;
  const savedFinalAtStart = readSavedFinalSnapshot(playerRoomAtStart);
  const [screen, setScreen] = useState<Screen>(() =>
    savedFinalAtStart
      ? savedFinalAtStart.uiPhase === 'ROUND_RESULT' ? 'playerResult' : 'playerPodium'
      : joinRoomId || (savedPlayerAtStart?.token && playerSessionRecentlyActive(savedPlayerAtStart.roomId)) ? 'join' : 'library');
  const [theme, setTheme] = useState<'light' | 'dark'>(getInitialTheme);
  const [locale, setLocale] = useState<Locale>(() => readSettings().locale ?? getBrowserLocale());
  const [projectorMode, setProjectorMode] = useState(() => readSettings().projectorMode === true);
  const [hapticsEnabled, setHapticsEnabled] = useState(() => readSettings().hapticsEnabled !== false);
  const [soundEnabled, setSoundEnabled] = useState(() => readSettings().soundEnabled !== false);
  const [customQuizzes, setCustomQuizzes] = useState<Quiz[]>(takeInitialLibrary);
  const [selectedQuizId, setSelectedQuizId] = useState(() => {
    const remembered = readSelectedQuizId();
    return remembered && (remembered.startsWith('demo-') || customQuizzes.some((quiz) => quiz.id === remembered)) ? remembered : demoQuiz.id;
  });
  useEffect(() => rememberSelectedQuizId(selectedQuizId), [selectedQuizId]);
  // Another tab saved or deleted quizzes: follow it, otherwise the next save here would overwrite those changes.
  useEffect(() => subscribeLibraryChanges(setCustomQuizzes), []);
  const [editingQuiz, setEditingQuiz] = useState<Quiz>(demoQuiz);
  const [practiceQuiz, setPracticeQuiz] = useState<Quiz | null>(null);
  /** Opens the editor with the AI helper already showing (on this tab); the editor takes it once. */
  const [editorAi, setEditorAi] = useState<'build' | 'paste' | null>(null);
  const [editorError, setEditorError] = useState('');
  const [editorIssues, setEditorIssues] = useState<QuizIssue[]>([]);
  const [editorBaseline, setEditorBaseline] = useState('');
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const notify = useNotify();
  /** Transient, non-blocking message shown as a toast (outcomes and short errors). */
  const setNotice = useCallback((message: string, tone: ToastTone = 'info') => { if (message) notify.show({ message, tone }); }, [notify]);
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
  const pendingRoundRef = useRef<{
    questionIndex: number;
    timeUp?: number;
    correctText?: string;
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
  const [playerBusy, setPlayerBusy] = useState(false);
  /** True while the Host has not yet accepted this Player (manual approval). */
  const [joinPending, setJoinPending] = useState(false);
  useEffect(() => { if (!playerBusy) setJoinPending(false); }, [playerBusy]);
  const [playerConnectionState, setPlayerConnectionState] = useState<PlayerConnectionState>('disconnected');
  const [nickname, setNickname] = useState(() => readSavedPlayer()?.nickname || readLastNickname());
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
  const [selectedText, setSelectedText] = useState('');
  const [countdown, setCountdown] = useState(0);
  const [copyState, setCopyState] = useState<'copy' | 'copied' | 'select'>('copy');
  const [teamMode, setTeamMode] = useState(false);
  const [teamCount, setTeamCount] = useState(3);
  const [teamAssignment, setTeamAssignment] = useState<TeamAssignmentMode>('MANUAL');
  const [scoringMode, setScoringMode] = useState<ScoringMode>('DYNAMIC');
  const [roomOptions, setRoomOptions] = useState<RoomOptions>(readRoomOptions);
  const [roomLanguageChoice, setRoomLanguage] = useState<QuizLanguage | null>(null);
  const [playerLanguage, setPlayerLanguage] = useState<PlayerLanguageMode>('OWN');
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
  const clearRejectedPlayerSession = (errorCode: string, retryable = false) => {
    if (!shouldClearPlayerSessionForRejection(errorCode, retryable)) return;
    const savedSession = readSavedPlayer();
    if (savedSession?.finalPodiumSnapshot) {
      const preservedSession = { ...savedSession, token: '' };
      writePlayerSession(preservedSession);
      setSavedPlayerAtStart(preservedSession);
    } else {
      clearPlayerSession(savedSession?.roomId);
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
  const roomLanguage = resolveQuizLanguage(selectedQuiz, roomLanguageChoice ?? locale);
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
  const missingMediaQuestions = hostQuiz.questions.flatMap((question, questionIndex) =>
    question.audioSourceType === 'upload' && !question.uploadedMediaId ? [questionIndex + 1] : []);
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme === 'dark' ? '#121413' : '#faf9f7');
    document.documentElement.lang = locale;
    localStorage.setItem(SETTINGS_KEY, JSON.stringify({ ...readSettings(), theme, locale, hapticsEnabled, soundEnabled, projectorMode }));
    setSfxEnabled(soundEnabled);
  }, [theme, locale, hapticsEnabled, soundEnabled, projectorMode]);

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
    projectorMode,
    setProjectorMode,
    soundEnabled,
    setSoundEnabled,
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
    notify,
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
    selectedText,
    setSelectedText,
    countdown,
    setCountdown,
    copyState,
    setCopyState,
    teamMode,
    setTeamMode,
    teamCount,
    setTeamCount,
    teamAssignment,
    setTeamAssignment,
    scoringMode,
    roomOptions,
    setRoomOptions,
    joinPending,
    setJoinPending,
    setScoringMode,
    roomLanguage,
    setRoomLanguage,
    playerLanguage,
    setPlayerLanguage,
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
    clearRejectedPlayerSession,
    connectedPlayersCount,
    playerConnectionStatusKey,
    peerStatus,
    peerStatusKey,
    practiceQuiz,
    editorAi,
    setEditorAi,
    setPracticeQuiz,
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
    missingMediaQuestions,
    isPlayerScreen,
    minimumTeamSize,
  };
}

export type AppState = ReturnType<typeof useAppState>;
