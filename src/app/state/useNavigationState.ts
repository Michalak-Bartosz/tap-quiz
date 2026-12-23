import { useState } from 'react';
import { isValidRoomId, normalizeRoomId, payloadEncryptionEnabled } from '../../net/transport';
import type { PlayerRoomSnapshot } from '../../domain';
import type { RoomInviteInfo, SavedPlayerSession, Screen } from '../types';
import { clearPlayerSession, playerSessionRecentlyActive, readSavedFinalSnapshot, readSavedPlayer } from '../storage';
import { readRoomInviteInfo } from '../roomUrl';

/** What the tab was opened with (invite link, saved player session) and which screen it starts on. */
export function useNavigationState() {
  const rawJoinRoomId = new URLSearchParams(window.location.search).get('join');
  const joinRoomId = rawJoinRoomId === null ? null : normalizeRoomId(rawJoinRoomId);
  const [initialInviteInfo] = useState<RoomInviteInfo>(() => readRoomInviteInfo(window.location.hash));
  const invitationKey = new URLSearchParams(window.location.hash.slice(1)).get('key') ?? '';
  const hasCompleteRoomInvite = Boolean(joinRoomId && isValidRoomId(joinRoomId) &&
    (!payloadEncryptionEnabled || /^[A-Za-z0-9_-]{43}=?$/.test(invitationKey)));
  const [savedPlayerAtStart, setSavedPlayerAtStart] = useState<SavedPlayerSession | null>(() => {
    const saved = readSavedPlayer();
    // A half-made join (no token) is not a game to come back to: drop it so it cannot pull the app onto the Join screen.
    // One the Host still holds (approval, team choice) is: the reload goes on waiting.
    if (saved && !saved.token && !saved.awaitingHost && !saved.finalPodiumSnapshot && !new URLSearchParams(window.location.search).get('join')) {
      clearPlayerSession(saved.roomId);
      return null;
    }
    return saved;
  });
  const playerRoomAtStart = joinRoomId ?? savedPlayerAtStart?.roomId ?? null;
  const savedFinalAtStart: PlayerRoomSnapshot | null = readSavedFinalSnapshot(playerRoomAtStart);
  const [screen, setScreen] = useState<Screen>(() =>
    savedFinalAtStart
      ? savedFinalAtStart.uiPhase === 'ROUND_RESULT' ? 'playerResult' : 'playerPodium'
      : joinRoomId || savedPlayerAtStart?.awaitingHost || (savedPlayerAtStart?.token && playerSessionRecentlyActive(savedPlayerAtStart.roomId)) ? 'join' : 'library');
  const isPlayerScreen = screen === 'join' || screen === 'playerLobby' ||
    screen === 'answering' || screen === 'playerResult' || screen === 'playerPodium';

  return {
    joinRoomId, initialInviteInfo, invitationKey, hasCompleteRoomInvite,
    savedPlayerAtStart, setSavedPlayerAtStart, playerRoomAtStart, savedFinalAtStart,
    screen, setScreen, isPlayerScreen,
  };
}
