import { deflateSync, Inflate } from 'fflate';
import { z } from '../quiz/zod';
import { REACTION_EMOJI } from '../game/reactions';
import { judgeViewSchema } from '../round/judgeView';
import { CORRECT_TEXT_MAX_LENGTH } from '../quiz/questionTypes';
import { finalPodiumSchema, playerRoomSnapshotSchema, TEXT_MAX_LENGTH } from '../domain';
import { QUIZ_LANGUAGES } from '../quiz/translations';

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
  type: z.string().check(z.minLength(1)),
  senderId: z.string().check(z.minLength(1)),
  timestamp: z.number(),
  iv: z.string(),
  compressed: z.boolean(),
  payload: z.union([z.string(), z.record(z.string(), z.unknown()), z.array(z.unknown())]),
});

const roomConfigSchema = z.object({
  gameMode: z.enum(['SOLO', 'TEAMS']),
  teams: z.array(z.object({ id: z.string(), name: z.string(), color: z.string() })),
  teamAssignment: z.enum(['AUTO', 'MANUAL']),
  teamCounts: z.optional(z.array(z.object({ teamId: z.string(), count: z.int().check(z.nonnegative()) }))),
});
const joinAckSuccessSchema = z.looseObject({
  type: z.literal('JOIN_ACK'),
  success: z.literal(true),
  sessionToken: z.string().check(z.minLength(1)),
  roomConfig: z.optional(roomConfigSchema),
  playerSnapshot: playerRoomSnapshotSchema,
});
const joinAckFailureSchema = z.looseObject({
  type: z.literal('JOIN_ACK'),
  success: z.literal(false),
  errorCode: z.optional(z.string()),
  errorMessage: z.optional(z.string()),
  retryable: z.optional(z.boolean()),
  roomConfig: z.optional(roomConfigSchema),
});

export const wireMessageSchema = z.union([
  z.looseObject({ type: z.literal('JOIN'), nickname: z.string(), selectedTeamId: z.optional(z.string()) }),
  z.looseObject({ type: z.literal('RECONNECT'), sessionToken: z.string().check(z.minLength(1)) }),
  z.looseObject({ type: z.literal('TEAM_CHANGE'), sessionToken: z.string().check(z.minLength(1)), teamId: z.string().check(z.minLength(1)) }),
  z.looseObject({ type: z.literal('TEAM_CHANGE_ACK'), success: z.boolean(), errorCode: z.optional(z.string()) }),
  joinAckSuccessSchema,
  joinAckFailureSchema,
  z.looseObject({
    type: z.literal('TEAM_COUNTS'),
    teams: z.array(z.object({ id: z.string(), name: z.string(), color: z.string() })),
    teamCounts: z.array(z.object({ teamId: z.string(), count: z.int().check(z.nonnegative()) })),
  }),
  z.looseObject({ type: z.literal('STATE'), snapshot: playerRoomSnapshotSchema }),
  z.looseObject({
    type: z.literal('QUESTION_START'),
    questionIndex: z.int().check(z.nonnegative()),
    timeLimit: z.number().check(z.positive()),
    optionsCount: z.int().check(z.positive()),
    startTime: z.number(),
    audioClipDurationSec: z.optional(z.number().check(z.positive())),
  }),
  z.looseObject({
    type: z.literal('AUDIO_CLIP_ENDED'),
    questionIndex: z.int().check(z.nonnegative()),
    answerWindowStartTime: z.number(),
    timeLimit: z.number().check(z.positive()),
    endsAt: z.optional(z.number()),
  }),
  z.looseObject({
    type: z.literal('SUBMIT_ANSWER'),
    questionIndex: z.int().check(z.nonnegative()),
    selectedOption: z.int().check(z.nonnegative()),
    text: z.optional(z.string().check(z.maxLength(TEXT_MAX_LENGTH * 4))),
    clientTimestamp: z.optional(z.number()),
  }),
  z.looseObject({
    type: z.literal('BUZZ_CLAIM'),
    questionIndex: z.int().check(z.nonnegative()),
    attempt: z.int().check(z.nonnegative()),
    clientTimestamp: z.optional(z.number()),
  }),
  z.looseObject({ type: z.literal('BID'), questionIndex: z.int().check(z.nonnegative()), seconds: z.int().check(z.gte(1)).check(z.lte(3600)) }),
  z.looseObject({ type: z.literal('NOMINATE'), questionIndex: z.int().check(z.nonnegative()), targetId: z.string().check(z.minLength(1)).check(z.maxLength(100)) }),
  z.looseObject({ type: z.literal('REACT'), emoji: z.enum(REACTION_EMOJI) }),
  z.looseObject({ type: z.literal('LANGUAGE'), language: z.enum(QUIZ_LANGUAGES) }),
  z.looseObject({ type: z.literal('JUDGE_JOIN'), judgeToken: z.string().check(z.minLength(1)).check(z.maxLength(100)) }),
  z.looseObject({ type: z.literal('JUDGE_STATE'), view: judgeViewSchema }),
  z.looseObject({
    type: z.literal('JUDGE_VERDICT'),
    questionIndex: z.int().check(z.nonnegative()),
    attempt: z.int().check(z.nonnegative()),
    verdict: z.enum(['correct', 'wrong']),
    /** The `askedId` of the view the verdict was given on. */
    askedId: z.optional(z.string().check(z.maxLength(100))),
  }),
  z.looseObject({ type: z.literal('JUDGE_CORRECT'), questionIndex: z.int().check(z.nonnegative()), key: z.string().check(z.maxLength(120)), correct: z.boolean() }),
  z.looseObject({ type: z.literal('ANSWER_REJECTED'), questionIndex: z.int().check(z.nonnegative()), reason: z.literal('TOO_LATE') }),
  z.looseObject({ type: z.literal('TIME_UP'), correctOption: z.int().check(z.nonnegative()), correctText: z.optional(z.string().check(z.maxLength(CORRECT_TEXT_MAX_LENGTH))) }),
  z.looseObject({
    type: z.literal('SCORE_UPDATE'),
    phase: z.literal('ROUND_SUMMARY'),
    currentScore: z.number(),
    rank: z.int().check(z.positive()),
    teamScore: z.optional(z.number()),
    teamRank: z.optional(z.int().check(z.positive())),
    isCorrect: z.boolean(),
    tookPart: z.optional(z.boolean()),
    scoreGained: z.number(),
    bonus: z.optional(z.number()),
    answerTimeMs: z.optional(z.number().check(z.nonnegative())),
    speedBonus: z.optional(z.number().check(z.nonnegative())),
    correctAnswersCount: z.int().check(z.nonnegative()),
    totalQuestions: z.int().check(z.positive()),
    streak: z.optional(z.int().check(z.nonnegative())),
    prevRank: z.optional(z.int().check(z.positive())),
  }),
  z.looseObject({ type: z.literal('PODIUM_READY'), ...finalPodiumSchema.shape }),
  z.looseObject({ type: z.literal('LEAVE'), sessionToken: z.string().check(z.minLength(1)) }),
  z.looseObject({ type: z.literal('SESSION_ENDED'), reason: z.literal('HOST_ENDED_EARLY') }),
  z.looseObject({ type: z.literal('JOIN_PENDING') }),
  z.looseObject({ type: z.literal('PING'), timestamp: z.number() }),
  z.looseObject({ type: z.literal('PONG'), timestamp: z.number() }),
  z.looseObject({
    type: z.literal('TEAM_ASSIGNMENT_UPDATE'),
    teamId: z.string().check(z.minLength(1)),
    teamName: z.string().check(z.minLength(1)),
    teamColor: z.string().check(z.minLength(1)),
    teamScore: z.optional(z.number()),
    teamRank: z.optional(z.int().check(z.positive())),
  }),
  z.looseObject({ type: z.literal('KICK') }),
  z.looseObject({ type: z.literal('SESSION_REPLACED') }),
  z.looseObject({ type: z.literal('ERROR'), code: z.string(), message: z.string() }),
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
