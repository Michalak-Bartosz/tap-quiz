import { deflateSync, Inflate } from 'fflate';
import { z } from '../quiz/zod';
import { judgeViewSchema } from '../round/judgeView';
import { finalPodiumSchema, playerRoomSnapshotSchema, TEXT_MAX_LENGTH } from '../domain';

export const MAX_ENVELOPE_PAYLOAD_CHARS = 700_000;
const MAX_DECOMPRESSED_BYTES = 1_048_576;
const encoder = new TextEncoder();
const decoder = new TextDecoder();
type SecureConnection = { open: boolean; send: (data: unknown) => void };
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
  z.object({
    type: z.literal('TEAM_COUNTS'),
    teams: z.array(z.object({ id: z.string(), name: z.string(), color: z.string() })),
    teamCounts: z.array(z.object({ teamId: z.string(), count: z.number().int().nonnegative() })),
  }).passthrough(),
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
    endsAt: z.number().finite().optional(),
  }).passthrough(),
  z.object({
    type: z.literal('SUBMIT_ANSWER'),
    questionIndex: z.number().int().nonnegative(),
    selectedOption: z.number().int().nonnegative(),
    text: z.string().max(TEXT_MAX_LENGTH * 4).optional(),
    clientTimestamp: z.number().finite().optional(),
  }).passthrough(),
  z.object({
    type: z.literal('BUZZ_CLAIM'),
    questionIndex: z.number().int().nonnegative(),
    attempt: z.number().int().nonnegative(),
    clientTimestamp: z.number().finite().optional(),
  }).passthrough(),
  z.object({ type: z.literal('BID'), questionIndex: z.number().int().nonnegative(), seconds: z.number().int().min(1).max(3600) }).passthrough(),
  z.object({ type: z.literal('NOMINATE'), questionIndex: z.number().int().nonnegative(), targetId: z.string().min(1).max(100) }).passthrough(),
  z.object({ type: z.literal('JUDGE_JOIN'), judgeToken: z.string().min(1).max(100) }).passthrough(),
  z.object({ type: z.literal('JUDGE_STATE'), view: judgeViewSchema }).passthrough(),
  z.object({
    type: z.literal('JUDGE_VERDICT'),
    questionIndex: z.number().int().nonnegative(),
    attempt: z.number().int().nonnegative(),
    verdict: z.enum(['correct', 'wrong']),
  }).passthrough(),
  z.object({ type: z.literal('ANSWER_REJECTED'), questionIndex: z.number().int().nonnegative(), reason: z.literal('TOO_LATE') }).passthrough(),
  z.object({ type: z.literal('TIME_UP'), correctOption: z.number().int().nonnegative(), correctText: z.string().max(200).optional() }).passthrough(),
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
  z.object({ type: z.literal('JOIN_PENDING') }).passthrough(),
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

// Inflates with a hard output cap so a hostile peer cannot send a decompression bomb.
type Bytes = Uint8Array<ArrayBuffer>;

function inflateLimited(bytes: Bytes, maxBytes: number): Bytes {
  const chunks: Uint8Array[] = [];
  let total = 0;
  const inflater = new Inflate((chunk) => {
    total += chunk.length;
    if (total > maxBytes) throw new Error('Room message is too large after decompression.');
    chunks.push(chunk);
  });
  inflater.push(bytes, true);
  const out = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    out.set(chunk, offset);
    offset += chunk.length;
  }
  return out;
}

// Binds the cleartext envelope fields to the ciphertext so they cannot be swapped or spoofed.
function additionalData(senderId: string, type: string): Bytes {
  return encoder.encode(`tapquiz-v1|${senderId}|${type}`);
}

function toBase64Url(bytes: Bytes): string {
  let binary = '';
  bytes.forEach((byte) => (binary += String.fromCharCode(byte)));
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function fromBase64Url(value: string): Bytes {
  if (!/^[A-Za-z0-9_-]{43}=?$/.test(value)) throw new Error('Invalid session key.');
  const normalized = value.replace(/=+$/, '');
  const binary = atob(normalized.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - normalized.length % 4) % 4));
  const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0));
  if (toBase64Url(bytes) !== normalized) throw new Error('Invalid session key.');
  return bytes;
}

function toBase64(bytes: Bytes): string {
  let binary = '';
  bytes.forEach((byte) => (binary += String.fromCharCode(byte)));
  return btoa(binary);
}

function fromBase64(value: string): Bytes {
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

/** Room ids are lowercase UUIDs; a link or code typed in capitals must still name the same signalling room. */
export function normalizeRoomId(value: string): string {
  return value.trim().toLowerCase();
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
  const type = messageType(parsedMessage.data);
  const json = encoder.encode(JSON.stringify(parsedMessage.data));
  const bytes = payloadCompressionEnabled ? deflateSync(json) : json;
  const iv = payloadEncryptionEnabled ? crypto.getRandomValues(new Uint8Array(12)) : new Uint8Array();
  const encrypted = payloadEncryptionEnabled
    ? new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: additionalData(senderId, type) }, key!, bytes))
    : bytes;
  const payload = payloadCompressionEnabled || payloadEncryptionEnabled
    ? toBase64(encrypted)
    : JSON.parse(decoder.decode(encrypted)) as Record<string, unknown> | unknown[];
  return {
    type,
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
  if (typeof envelope.payload === 'string' && envelope.payload.length > MAX_ENVELOPE_PAYLOAD_CHARS) {
    throw new Error('Room message is too large.');
  }
  if (envelope.compressed !== payloadCompressionEnabled) throw new Error('Room message compression settings do not match.');
  if (payloadEncryptionEnabled && (!key || !envelope.iv || typeof envelope.payload !== 'string')) {
    throw new Error('Malformed encrypted room message.');
  }
  if (!payloadEncryptionEnabled && (!insecureNoKeyAllowed || envelope.iv !== '')) {
    throw new Error('Unencrypted room messages are not allowed.');
  }
  let bytes: Bytes;
  if (payloadEncryptionEnabled) {
    const iv = fromBase64(envelope.iv);
    if (iv.byteLength !== 12) throw new Error('Malformed room message IV.');
    bytes = new Uint8Array(await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv, additionalData: additionalData(envelope.senderId, envelope.type) },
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
  const clear = payloadCompressionEnabled ? inflateLimited(bytes, MAX_DECOMPRESSED_BYTES) : bytes;
  const messageValue: unknown = JSON.parse(decoder.decode(clear));
  const parsedMessage = wireMessageSchema.safeParse(messageValue);
  if (!parsedMessage.success) {
    throw new Error(`Invalid room message: ${parsedMessage.error.issues[0]?.message ?? 'unknown shape'}`);
  }
  const message = parsedMessage.data as T;
  if (messageType(message) !== envelope.type) throw new Error('Room message type does not match its envelope.');
  return message;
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

/**
 * Decrypts incoming envelopes concurrently but hands the messages to `handle` strictly in arrival order.
 * WebCrypto may finish a small message before an earlier large one (e.g. a quiz STATE followed by TIME_UP), and
 * handling them out of order showed stale state. A message that fails to decode never blocks the ones after it.
 */
export type OrderedReceiver = ((data: unknown, expectedSenderId?: string) => void) & {
  /** Resolves once every message received so far has been decoded and handled. */
  idle: () => Promise<void>;
};

/**
 * Decodes (async: decryption) and handles messages strictly in arrival order. A connection that closes right after its
 * last message must wait for `idle()` before acting on the close, or the message (a kick, the end of the game) is lost to it.
 */
export function createOrderedReceiver<T>(
  key: CryptoKey | null,
  handle: (message: T) => void,
  onError: (error: unknown) => void,
): OrderedReceiver {
  let tail: Promise<void> = Promise.resolve();
  const receive = (data: unknown, expectedSenderId?: string) => {
    const decoded = decodeMessage<T>(data, key, expectedSenderId);
    decoded.catch(() => undefined);
    tail = tail.then(() => decoded).then(handle, onError).catch(onError);
  };
  return Object.assign(receive, { idle: () => tail });
}
