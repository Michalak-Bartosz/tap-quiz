import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNotify, type ToastTone } from '../ui/notify';
import { localizeError, type LocalizedError, type TranslationKey } from '../i18n';
import { rankPlayers, type PlayerRoomSnapshot, type RoomSnapshot } from '../domain';
import { countConnectedPlayers } from '../game/roomSnapshots';
import { isValidRoomId } from '../net/transport';
import { shouldClearPlayerSessionForRejection } from '../net/reconnect';
import { clearPlayerSession, readSavedPlayer, writePlayerSession } from './storage';
import { getRoomUrl } from './roomUrl';
import { useSettingsState } from './state/useSettingsState';
import { useLibraryState } from './state/useLibraryState';
import { useEditorState } from './state/useEditorState';
import { useNavigationState } from './state/useNavigationState';
import { useRoomSetupState } from './state/useRoomSetupState';
import { useHostState } from './state/useHostState';
import { usePlayerState } from './state/usePlayerState';
import { useMediaPreloadState } from './state/useMediaPreloadState';

/**
 * The app's state, composed from one small hook per domain (settings, library, editor,
 * navigation, room setup, Host, Player, media preload) plus values derived across them.
 * Controllers (useHostRoom, usePlayerRoom, useQuizLibrary) declare which slice they use.
 */
export function useAppState() {
  const settings = useSettingsState();
  const { locale } = settings;
  const library = useLibraryState(locale);
  const { selectedQuiz } = library;
  const editor = useEditorState();
  const navigation = useNavigationState();
  const { joinRoomId, hasCompleteRoomInvite, savedPlayerAtStart, setSavedPlayerAtStart, screen } = navigation;
  const roomSetup = useRoomSetupState(selectedQuiz, locale);
  const host = useHostState();
  const player = usePlayerState(hasCompleteRoomInvite);
  const [snapshot, setSnapshot] = useState<RoomSnapshot | PlayerRoomSnapshot | null>(() => navigation.savedFinalAtStart);
  const [showIndividualStandings, setShowIndividualStandings] = useState(false);
  const notify = useNotify();
  /** Transient, non-blocking message shown as a toast (outcomes and short errors). */
  const setNotice = useCallback((message: string, tone: ToastTone = 'info') => { if (message) notify.show({ message, tone }); }, [notify]);

  const hostQuiz = snapshot && !('self' in snapshot) ? snapshot.quiz : selectedQuiz;
  const media = useMediaPreloadState(screen, hostQuiz, snapshot);

  const { setJoinError, setPlayerError } = player;
  useEffect(() => {
    if (joinRoomId && !isValidRoomId(joinRoomId)) {
      setJoinError({ kind: 'protocol', code: 'INVALID_ROOM' });
      setPlayerError({ kind: 'protocol', code: 'INVALID_ROOM' });
    }
  }, [joinRoomId, setJoinError, setPlayerError]);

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

  const localized = (error: LocalizedError | null) => error ? localizeError(locale, error) : '';
  const playerConnectionStatusKey: TranslationKey = player.playerConnectionState === 'connected'
    ? 'roomConnectionConnected'
    : player.playerConnectionState === 'connecting'
      ? 'roomConnectionConnecting'
      : player.playerConnectionState === 'reconnecting'
        ? 'roomConnectionReconnecting'
        : player.playerConnectionState === 'replaced'
          ? 'roomConnectionReplaced'
          : 'roomConnectionDisconnected';
  const peerStatusKey: TranslationKey = host.peerStatus === 'connected'
    ? 'peerStatusConnected'
    : host.peerStatus === 'connecting'
      ? 'peerStatusConnecting'
      : host.peerStatus === 'disconnected'
        ? 'peerStatusDisconnected'
        : 'peerStatusError';

  const self = snapshot && 'self' in snapshot
    ? snapshot.self
    : snapshot?.players.find((person) => person.token === player.playerToken);
  const playerTeam = snapshot && 'self' in snapshot && self?.teamId
    ? snapshot.teams.find((team) => team.id === self.teamId)
    : undefined;
  const orderedPlayers = useMemo(() => rankPlayers(snapshot?.players ?? []), [snapshot?.players]);
  const missingMediaQuestions = hostQuiz.questions.flatMap((question, questionIndex) =>
    question.audioSourceType === 'upload' && !question.uploadedMediaId ? [questionIndex + 1] : []);

  return {
    ...settings, ...library, ...editor, ...navigation, ...roomSetup, ...host, ...player, ...media,
    notify, setNotice, snapshot, setSnapshot, showIndividualStandings, setShowIndividualStandings,
    clearRejectedPlayerSession,
    peerErrorMessage: localized(host.peerError),
    joinErrorMessage: localized(player.joinError),
    playerErrorMessage: localized(player.playerError),
    teamChangeErrorMessage: localized(player.teamChangeError),
    connectedPlayersCount: snapshot ? countConnectedPlayers(snapshot.players) : 0,
    playerConnectionStatusKey, peerStatusKey,
    hostQuiz, player: self, playerTeam, orderedPlayers,
    currentQuestion: snapshot?.quiz.questions[snapshot.questionIndex],
    roomUrl: host.roomId ? getRoomUrl(host.roomId, host.roomKeyText, { title: hostQuiz.title, teamMode: snapshot && !('self' in snapshot) ? snapshot.teamMode : roomSetup.teamMode }) : '',
    missingMediaQuestions,
  };
}

export type AppState = ReturnType<typeof useAppState>;
