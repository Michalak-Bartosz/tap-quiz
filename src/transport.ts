import Peer, { type DataConnection, type PeerOptions } from 'peerjs';
import { deflateSync, inflateSync } from 'fflate';
import { z } from 'zod';
import { finalPodiumSchema, playerRoomSnapshotSchema } from './domain';
import { rateLimitRetryDelayMs } from './reconnect';

const encoder = new TextEncoder();
const decoder = new TextDecoder();
type SecureConnection = Pick<DataConnection, 'open' | 'send'>;
const connectionSendQueues = new WeakMap<SecureConnection, Promise<void>>();
export const payloadEncryptionEnabled = import.meta.env.VITE_PAYLOAD_ENCRYPTION_ENABLED !== 'false';
export const payloadCompressionEnabled = import.meta.env.VITE_PAYLOAD_COMPRESSION_ENABLED !== 'false';
export const insecureNoKeyAllowed = import.meta.env.VITE_ALLOW_INSECURE_NO_KEY === 'true';

export type Envelope = {
  type: string;
  senderId: string;
  timestamp: number;
  iv: string;
  compressed: boolean;
  payload: string | Record<string, unknown> | unknown[];
};

export const envelopeSchema = z.object({
  type: z.string().min(1),
  senderId: z.string().min(1),
  timestamp: z.number().finite(),
  iv: z.string(),
  compressed: z.boolean(),
  payload: z.union([z.string(), z.record(z.string(), z.unknown()), z.array(z.unknown())]),
});

const roomConfigSchema = z.object({
  gameMode: z.enum(['SOLO', 'TEAMS']),
  teams: z.array(z.object({ id: z.string(), name: z.string(), color: z.string() })),
  teamAssignment: z.enum(['AUTO', 'MANUAL']),
  teamCounts: z.array(z.object({ teamId: z.string(), count: z.number().int().nonnegative() })).optional(),
});
const joinAckSuccessSchema = z.object({
  type: z.literal('JOIN_ACK'),
  success: z.literal(true),
  sessionToken: z.string().min(1),
  roomConfig: roomConfigSchema.optional(),
  playerSnapshot: playerRoomSnapshotSchema,
}).passthrough();
const joinAckFailureSchema = z.object({
  type: z.literal('JOIN_ACK'),
  success: z.literal(false),
  errorCode: z.string().optional(),
  errorMessage: z.string().optional(),
  retryable: z.boolean().optional(),
  roomConfig: roomConfigSchema.optional(),
}).passthrough();

export const wireMessageSchema = z.union([
  z.object({ type: z.literal('JOIN'), nickname: z.string(), selectedTeamId: z.string().optional() }).passthrough(),
  z.object({ type: z.literal('RECONNECT'), sessionToken: z.string().min(1) }).passthrough(),
  z.object({ type: z.literal('TEAM_CHANGE'), sessionToken: z.string().min(1), teamId: z.string().min(1) }).passthrough(),
  z.object({ type: z.literal('TEAM_CHANGE_ACK'), success: z.boolean(), errorCode: z.string().optional() }).passthrough(),
  joinAckSuccessSchema,
  joinAckFailureSchema,
  z.object({ type: z.literal('STATE'), snapshot: playerRoomSnapshotSchema }).passthrough(),
  z.object({
    type: z.literal('QUESTION_START'),
    questionIndex: z.number().int().nonnegative(),
    timeLimit: z.number().positive(),
    optionsCount: z.number().int().positive(),
    startTime: z.number().finite(),
    audioClipDurationSec: z.number().positive().optional(),
  }).passthrough(),
  z.object({
    type: z.literal('AUDIO_CLIP_ENDED'),
    questionIndex: z.number().int().nonnegative(),
    answerWindowStartTime: z.number().finite(),
    timeLimit: z.number().positive(),
  }).passthrough(),
  z.object({
    type: z.literal('SUBMIT_ANSWER'),
    questionIndex: z.number().int().nonnegative(),
    selectedOption: z.number().int().nonnegative(),
    clientTimestamp: z.number().finite().optional(),
  }).passthrough(),
  z.object({ type: z.literal('TIME_UP'), correctOption: z.number().int().nonnegative() }).passthrough(),
  z.object({
    type: z.literal('SCORE_UPDATE'),
    phase: z.literal('ROUND_SUMMARY'),
    currentScore: z.number().finite(),
    rank: z.number().int().positive(),
    teamScore: z.number().finite().optional(),
    teamRank: z.number().int().positive().optional(),
    isCorrect: z.boolean(),
    scoreGained: z.number().finite(),
    answerTimeMs: z.number().finite().nonnegative().optional(),
    speedBonus: z.number().finite().nonnegative().optional(),
    correctAnswersCount: z.number().int().nonnegative(),
    totalQuestions: z.number().int().positive(),
  }).passthrough(),
  z.object({ type: z.literal('PODIUM_READY'), ...finalPodiumSchema.shape }).passthrough(),
  z.object({ type: z.literal('LEAVE'), sessionToken: z.string().min(1) }).passthrough(),
  z.object({ type: z.literal('SESSION_ENDED'), reason: z.literal('HOST_ENDED_EARLY') }).passthrough(),
  z.object({ type: z.literal('PING'), timestamp: z.number().finite() }).passthrough(),
  z.object({ type: z.literal('PONG'), timestamp: z.number().finite() }).passthrough(),
  z.object({
    type: z.literal('TEAM_ASSIGNMENT_UPDATE'),
    teamId: z.string().min(1),
    teamName: z.string().min(1),
    teamColor: z.string().min(1),
    teamScore: z.number().finite().optional(),
    teamRank: z.number().int().positive().optional(),
  }).passthrough(),
  z.object({ type: z.literal('KICK') }).passthrough(),
  z.object({ type: z.literal('ERROR'), code: z.string(), message: z.string() }).passthrough(),
]);

function toBase64Url(bytes: Uint8Array): string {
  let binary = '';
  bytes.forEach((byte) => (binary += String.fromCharCode(byte)));
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function fromBase64Url(value: string): Uint8Array {
  if (!/^[A-Za-z0-9_-]{43}=?$/.test(value)) throw new Error('Invalid session key.');
  const normalized = value.replace(/=+$/, '');
  const binary = atob(normalized.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - normalized.length % 4) % 4));
  const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0));
  if (toBase64Url(bytes) !== normalized) throw new Error('Invalid session key.');
  return bytes;
}

function toBase64(bytes: Uint8Array): string {
  let binary = '';
  bytes.forEach((byte) => (binary += String.fromCharCode(byte)));
  return btoa(binary);
}

function fromBase64(value: string): Uint8Array {
  if (!/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(value)) {
    throw new Error('Malformed Base64 data.');
  }
  return Uint8Array.from(atob(value), (char) => char.charCodeAt(0));
}

function messageType(message: unknown): string {
  return message && typeof message === 'object' && 'type' in message && typeof message.type === 'string'
    ? message.type
    : 'UNKNOWN';
}

export function isValidRoomId(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}

export async function generateRoomKey(): Promise<string> {
  return toBase64Url(crypto.getRandomValues(new Uint8Array(32)));
}

export async function importRoomKey(value: string): Promise<CryptoKey> {
  const raw = fromBase64Url(value);
  if (raw.byteLength !== 32) throw new Error('The room key must be 256 bits.');
  return crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt', 'decrypt']);
}

export async function encodeMessage(
  message: unknown,
  key: CryptoKey | null,
  senderId: string,
): Promise<Envelope> {
  if (!senderId) throw new Error('Room messages require a sender id.');
  if (!payloadEncryptionEnabled && !insecureNoKeyAllowed) {
    throw new Error('Unencrypted room messages are disabled outside explicitly enabled development mode.');
  }
  if (payloadEncryptionEnabled && !key) throw new Error('Room encryption requires a session key.');
  const parsedMessage = wireMessageSchema.safeParse(message);
  if (!parsedMessage.success) {
    throw new Error(`Invalid room message: ${parsedMessage.error.issues[0]?.message ?? 'unknown shape'}`);
  }
  const json = encoder.encode(JSON.stringify(parsedMessage.data));
  const bytes = payloadCompressionEnabled ? deflateSync(json) : json;
  const iv = payloadEncryptionEnabled ? crypto.getRandomValues(new Uint8Array(12)) : new Uint8Array();
  const encrypted = payloadEncryptionEnabled
    ? new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key!, bytes))
    : bytes;
  const payload = payloadCompressionEnabled || payloadEncryptionEnabled
    ? toBase64(encrypted)
    : JSON.parse(decoder.decode(encrypted)) as Record<string, unknown> | unknown[];
  return {
    type: messageType(parsedMessage.data),
    senderId,
    timestamp: Date.now(),
    iv: payloadEncryptionEnabled ? toBase64(iv) : '',
    compressed: payloadCompressionEnabled,
    payload,
  };
}

export async function decodeMessage<T>(
  value: unknown,
  key: CryptoKey | null,
  expectedSenderId?: string,
): Promise<T> {
  const parsedEnvelope = envelopeSchema.safeParse(value);
  if (!parsedEnvelope.success) throw new Error('Malformed room message envelope.');
  const envelope = parsedEnvelope.data;
  if (expectedSenderId && envelope.senderId !== expectedSenderId) {
    throw new Error('Room message sender does not match the connected peer.');
  }
  if (envelope.compressed !== payloadCompressionEnabled) throw new Error('Room message compression settings do not match.');
  if (payloadEncryptionEnabled && (!key || !envelope.iv || typeof envelope.payload !== 'string')) {
    throw new Error('Malformed encrypted room message.');
  }
  if (!payloadEncryptionEnabled && (!insecureNoKeyAllowed || envelope.iv !== '')) {
    throw new Error('Unencrypted room messages are not allowed.');
  }
  let bytes: Uint8Array;
  if (payloadEncryptionEnabled) {
    const iv = fromBase64(envelope.iv);
    if (iv.byteLength !== 12) throw new Error('Malformed room message IV.');
    bytes = new Uint8Array(await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv },
      key!,
      fromBase64(envelope.payload as string),
    ));
  } else if (payloadCompressionEnabled) {
    if (typeof envelope.payload !== 'string') throw new Error('Malformed compressed room message.');
    bytes = fromBase64(envelope.payload);
  } else {
    if (!envelope.payload || typeof envelope.payload !== 'object') {
      throw new Error('Malformed unencrypted room message.');
    }
    bytes = encoder.encode(JSON.stringify(envelope.payload));
  }
  const clear = payloadCompressionEnabled ? inflateSync(bytes) : bytes;
  const messageValue: unknown = JSON.parse(decoder.decode(clear));
  const parsedMessage = wireMessageSchema.safeParse(messageValue);
  if (!parsedMessage.success) {
    throw new Error(`Invalid room message: ${parsedMessage.error.issues[0]?.message ?? 'unknown shape'}`);
  }
  const message = parsedMessage.data as T;
  if (messageType(message) !== envelope.type) throw new Error('Room message type does not match its envelope.');
  return message;
}

export function peerOptions(): PeerOptions {
  const iceServers: RTCIceServer[] = [{ urls: 'stun:stun.l.google.com:19302' }];
  const turnUrls = import.meta.env.VITE_TURN_URLS?.split(',').map((url: string) => url.trim()).filter(Boolean) ?? [];
  if (turnUrls.length && import.meta.env.VITE_TURN_USERNAME && import.meta.env.VITE_TURN_CREDENTIAL) {
    iceServers.push({
      urls: turnUrls,
      username: import.meta.env.VITE_TURN_USERNAME,
      credential: import.meta.env.VITE_TURN_CREDENTIAL,
    });
  }
  const options: PeerOptions = { debug: 1, config: { iceServers } };
  if (import.meta.env.VITE_PEERJS_HOST) {
    options.host = import.meta.env.VITE_PEERJS_HOST;
    options.port = Number(import.meta.env.VITE_PEERJS_PORT || 443);
    options.path = import.meta.env.VITE_PEERJS_PATH || '/';
    options.secure = true;
  }
  return options;
}

export async function peerRateLimitRetryDelayMs(): Promise<number | null> {
  const options = peerOptions();
  const secure = options.secure ?? true;
  const host = options.host ?? '0.peerjs.com';
  const port = options.port ?? (secure ? 443 : 80);
  const path = options.path ?? '/';
  const key = options.key ?? 'peerjs';
  const normalizedPath = path.endsWith('/') ? path : `${path}/`;
  const url = new URL(`${secure ? 'https' : 'http'}://${host}:${port}${normalizedPath}${key}/id`);
  url.searchParams.set('ts', `${Date.now()}${Math.random()}`);
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 3000);
  try {
    const response = await fetch(url, { cache: 'no-store', signal: controller.signal });
    return rateLimitRetryDelayMs(response.status, response.headers.get('Retry-After'));
  } finally {
    window.clearTimeout(timeout);
  }
}

export function createHostPeer(id: string): Peer {
  return new Peer(id, peerOptions());
}

export function createHostPeerReady(id: string): Promise<Peer> {
  return new Promise((resolve, reject) => {
    let attempts = 0;
    const retryOrReject = async (error: unknown) => {
      const errorType = error && typeof error === 'object' && 'type' in error &&
        typeof error.type === 'string' ? error.type : '';
      const retryDelay = errorType === 'unavailable-id' && attempts < 5
        ? 500
        : ['network', 'server-error', 'socket-error', 'socket-closed'].includes(errorType) && attempts < 3
          ? 500 * attempts
          : null;
      if (retryDelay === null) {
        reject(error);
        return;
      }
      if (['network', 'server-error', 'socket-error', 'socket-closed'].includes(errorType)) {
        try {
          const rateLimitDelayMs = await peerRateLimitRetryDelayMs();
          if (rateLimitDelayMs !== null) {
            const rateLimitError = error instanceof Error ? error : new Error('PeerJS rate limited the connection.');
            reject(Object.assign(rateLimitError, { type: errorType, peerRateLimitRetryDelayMs: rateLimitDelayMs }));
            return;
          }
        } catch (checkError) {
          console.warn('Could not check the PeerJS rate limit before retrying Host setup.', checkError);
        }
      }
      window.setTimeout(attempt, retryDelay);
    };
    const attempt = () => {
      attempts += 1;
      let peer: Peer;
      try {
        peer = createHostPeer(id);
      } catch (error) {
        retryOrReject(error);
        return;
      }
      let settled = false;
      const fail = (error: Error & { type?: string }) => {
        if (settled) return;
        settled = true;
        window.clearTimeout(timeout);
        peer.destroy();
        retryOrReject(error);
      };
      const timeout = window.setTimeout(() => {
        fail(Object.assign(new Error('Timed out while opening the Host connection.'), { type: 'network' }));
      }, 10000);
      peer.on('open', () => {
        if (settled) return;
        settled = true;
        window.clearTimeout(timeout);
        resolve(peer);
      });
      peer.on('error', fail);
    };
    attempt();
  });
}

export function createPlayerPeer(): Peer {
  return new Peer(peerOptions());
}

export function reconnectDisconnectedPeer(
  peer: Pick<Peer, 'disconnected' | 'destroyed' | 'reconnect'>,
): boolean {
  if (!peer.disconnected || peer.destroyed) return false;
  peer.reconnect();
  return true;
}

export function createPlayerPeerReady(): Promise<Peer> {
  return new Promise((resolve, reject) => {
    const peer = createPlayerPeer();
    let settled = false;
    const timeout = window.setTimeout(() => {
      if (settled) return;
      settled = true;
      peer.destroy();
      reject(new Error('Could not reach the PeerJS signaling service.'));
    }, 8000);
    peer.on('open', () => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timeout);
      resolve(peer);
    });
    peer.on('error', (error) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timeout);
      peer.destroy();
      reject(error);
    });
  });
}

export function connectToRoom(peer: Peer, roomId: string): DataConnection {
  return peer.connect(roomId, { reliable: true, serialization: 'json' });
}

export function sendSecure(
  connection: SecureConnection,
  message: unknown,
  key: CryptoKey | null,
  senderId: string,
): Promise<void> {
  const previous = connectionSendQueues.get(connection) ?? Promise.resolve();
  const queued = previous.catch(() => undefined).then(async () => {
    if (!connection.open) return;
    const envelope = await encodeMessage(message, key, senderId);
    if (connection.open) connection.send(envelope);
  });
  connectionSendQueues.set(connection, queued);
  return queued;
}
