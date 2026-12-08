import type { RoomConnection, RoomPeer } from '../p2p';
import { type Locale } from '../i18n';
import { type PlayerRoomSnapshot, type RoomSnapshot } from '../domain';


export type Screen =
  | 'library'
  | 'editor'
  | 'setup'
  | 'lobby'
  | 'question'
  | 'summary'
  | 'podium'
  | 'join'
  | 'playerLobby'
  | 'answering'
  | 'playerResult'
  | 'playerPodium'
  | 'practice'
  | 'aiQuiz';
export type PlayerConnectionState = 'connecting' | 'connected' | 'reconnecting' | 'disconnected';
export type WireMessage = Record<string, unknown> & { type: string };
export type HostRuntime = {
  peer: RoomPeer;
  roomId: string;
  key: CryptoKey | null;
  keyText: string;
  connections: Map<string, RoomConnection>;
  lastPong: Map<string, number>;
  snapshot: RoomSnapshot;
  suppressAutoplay: boolean;
};

export type PlayerRuntime = { peer: RoomPeer; connection: RoomConnection; key: CryptoKey | null; roomId: string };
export type SavedPlayerSession = {
  roomId: string;
  token: string;
  sessionKey?: string | null;
  nickname?: string;
  pendingJoin?: boolean;
  playerSnapshot?: PlayerRoomSnapshot;
  finalPodiumSnapshot?: PlayerRoomSnapshot;
};
export type SavedHostSession = { roomId: string; roomKey: string; snapshot: RoomSnapshot; lastActiveTimestamp: number };
export type SavedSettings = { theme?: 'light' | 'dark'; locale?: Locale; hapticsEnabled?: boolean; soundEnabled?: boolean };


export type RoomInviteInfo = { title?: string; teamMode?: boolean };
