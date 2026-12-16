import { useRef, useState } from 'react';
import type { LocalizedError } from '../../i18n';
import type { HostRuntime, SavedHostSession } from '../types';
import { readSavedHostSession } from '../storage';

/** The Host's side of a Room: runtime, connection status, saved session and the invite key. */
export function useHostState() {
  const [hostRuntime, setHostRuntime] = useState<HostRuntime | null>(null);
  const hostRef = useRef<HostRuntime | null>(null);
  const hostChannelRef = useRef<BroadcastChannel | null>(null);
  const lastPresenceRef = useRef(0);
  const [roomKeyText, setRoomKeyText] = useState('');
  const [roomId, setRoomId] = useState('');
  const [peerError, setPeerError] = useState<LocalizedError | null>(null);
  const [peerConnectionState, setPeerConnectionState] = useState<'connecting' | 'connected' | 'disconnected' | 'error'>('disconnected');
  const [hostBusy, setHostBusy] = useState(false);
  const [savedHostSession, setSavedHostSession] = useState<SavedHostSession | null>(readSavedHostSession);
  const [otherTabActive, setOtherTabActive] = useState(false);
  const [countdown, setCountdown] = useState(0);
  const [copyState, setCopyState] = useState<'copy' | 'copied' | 'select'>('copy');
  const peerStatus = hostBusy ? 'connecting' : peerConnectionState;
  return {
    hostRuntime, setHostRuntime, hostRef, hostChannelRef, lastPresenceRef,
    roomKeyText, setRoomKeyText, roomId, setRoomId, peerError, setPeerError,
    peerConnectionState, setPeerConnectionState, hostBusy, setHostBusy,
    savedHostSession, setSavedHostSession, otherTabActive, setOtherTabActive,
    countdown, setCountdown, copyState, setCopyState, peerStatus,
  };
}
