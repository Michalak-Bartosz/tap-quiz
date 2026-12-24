import type { ReactionLimiter } from '../game/reactions';
import type { RoomConnection, RoomPeer } from '../net/p2p';
import { type Locale } from '../i18n';
import { type PlayerRoomSnapshot, type RoomSnapshot } from '../domain';
import type { BuzzRound } from '../game/buzzer';
import type { ClockSample } from '../player/hostClock';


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
  | 'practice';
/** `replaced`: another tab of this Player took the seat; this one waits to be told to take it back. */
export type PlayerConnectionState = 'connecting' | 'connected' | 'reconnecting' | 'disconnected' | 'replaced';
export type WireMessage = Record<string, unknown> & { type: string };
export type HostRuntime = {
  peer: RoomPeer;
  roomId: string;
  key: CryptoKey | null;
  keyText: string;
  connections: Map<string, RoomConnection>;
  lastPong: Map<string, number>;
  /** Recent PING/PONG round-trip times (ms) per Player id; they decide each Player's answer grace. */
  rttSamples: Map<string, number[]>;
  snapshot: RoomSnapshot;
  /** Claims collected for the current attempt of a buzzer question, until the arbiter settles them (never saved). */
  buzzRound?: BuzzRound;
  buzzTimer?: number;
  /** Secret in the judge's link: whoever presents it may see the answer to a spoken question and give the verdict. */
  judgeToken: string;
  /** Phones that joined as the judge (not Players: they never appear in the roster or the scores). */
  judges: Set<RoomConnection>;
  suppressAutoplay: boolean;
  /** Join requests waiting for the Host's decision (manual approval), by pending Player id. */
  pendingJoins: Map<string, { connection: RoomConnection; message: WireMessage }>;
  /** Connections choosing a team before they are admitted, with the team counts last sent to each. */
  teamWatchers?: Map<RoomConnection, string>;
  /** When each Player last reacted, and the Room's recent reactions (never saved). */
  reactionLimiter?: ReactionLimiter;
  approveJoin: (id: string) => void;
  rejectJoin: (id: string) => void;
  /** Refuses the waiting requests the Room in `next` can no longer take, and returns it without them. */
  turnAwayClosed: (next: RoomSnapshot) => RoomSnapshot;
};

export type PlayerRuntime = {
  peer: RoomPeer;
  connection: RoomConnection;
  key: CryptoKey | null;
  roomId: string;
  /** Gives up on this connection and makes a new one unless the Host replies soon. */
  awaitReply?: () => void;
  /** The Host's times seen on this connection, see `player/hostClock.ts`. */
  clockSamples?: ClockSample[];
};
export type SavedPlayerSession = {
  roomId: string;
  token: string;
  sessionKey?: string | null;
  nickname?: string;
  pendingJoin?: boolean;
  /** The Host has the join request (approval queue) or asks for a team: a reload goes on waiting instead of losing it. */
  awaitingHost?: boolean;
  playerSnapshot?: PlayerRoomSnapshot;
  finalPodiumSnapshot?: PlayerRoomSnapshot;
};
export type SavedHostSession = { roomId: string; roomKey: string; judgeToken?: string; snapshot: RoomSnapshot; lastActiveTimestamp: number };
export type SavedSettings = { theme?: 'light' | 'dark'; locale?: Locale; hapticsEnabled?: boolean; soundEnabled?: boolean; projectorMode?: boolean };


export type RoomInviteInfo = { title?: string; teamMode?: boolean };
