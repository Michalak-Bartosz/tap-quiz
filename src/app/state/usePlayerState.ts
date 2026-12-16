import { useEffect, useRef, useState } from 'react';
import type { LocalizedError } from '../../i18n';
import type { PlayerRoomSnapshot, Team } from '../../domain';
import type { PlayerConnectionState, PlayerRuntime, WireMessage } from '../types';
import { readLastNickname, readSavedPlayer } from '../storage';

/** The Player's side of a Room: connection, join form, team choice and the current answer. */
export function usePlayerState(hasCompleteRoomInvite: boolean) {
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
  const [playerError, setPlayerError] = useState<LocalizedError | null>(null);
  const minimumTeamSize = joinTeams.length
    ? Math.min(...joinTeams.map((team) => joinTeamCounts[team.id] ?? 0))
    : 0;
  return {
    playerRef, reconnectAttemptsRef, reconnectTimerRef, playerReconnectEnabledRef, teamChangeTimerRef,
    clockOffsetRef, pendingRoundRef, playerBusy, setPlayerBusy, joinPending, setJoinPending,
    playerConnectionState, setPlayerConnectionState, nickname, setNickname,
    roomCodeInput, setRoomCodeInput, showRoomCodeInput, setShowRoomCodeInput,
    joinError, setJoinError, joinTeams, setJoinTeams, joinTeamCounts, setJoinTeamCounts,
    selectedTeamId, setSelectedTeamId, playerToken, setPlayerToken,
    teamChangeBusy, setTeamChangeBusy, teamChangeError, setTeamChangeError,
    selectedOption, setSelectedOption, selectedText, setSelectedText,
    playerError, setPlayerError, minimumTeamSize,
  };
}
