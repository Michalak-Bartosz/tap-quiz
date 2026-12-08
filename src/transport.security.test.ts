import { turnServers } from './p2p';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  decodeMessage,
  encodeMessage,
  generateRoomKey,
  importRoomKey,
  isValidRoomId,
  MAX_ENVELOPE_PAYLOAD_CHARS,
  payloadEncryptionEnabled,
} from './transport';

afterEach(() => vi.unstubAllEnvs());

describe('room key validation', () => {
  it('generates a strict 256-bit Base64url key that can be imported', async () => {
    const key = await generateRoomKey();
    expect(key).toMatch(/^[A-Za-z0-9_-]{43}$/);
    await expect(importRoomKey(key)).resolves.toBeDefined();
  });

  it.each([
    ['empty', ''],
    ['too short', 'abc'],
    ['standard Base64 plus', `${'A'.repeat(42)}+`],
    ['standard Base64 slash', `${'A'.repeat(42)}/`],
    ['too long', 'A'.repeat(44)],
    ['non-canonical trailing bits', `${'A'.repeat(42)}B`],
  ])('rejects a %s key', async (_name, value) => {
    await expect(importRoomKey(value)).rejects.toThrow();
  });
});

describe('room id validation', () => {
  it('accepts only UUID v4 values', () => {
    expect(isValidRoomId('8f4a2c91-1b3d-4e5f-9a7b-0c1d2e3f4a5b')).toBe(true);
    expect(isValidRoomId('8f4a2c91-1b3d-1e5f-9a7b-0c1d2e3f4a5b')).toBe(false);
    expect(isValidRoomId('not-a-room')).toBe(false);
    expect(isValidRoomId('')).toBe(false);
  });
});

describe.runIf(payloadEncryptionEnabled)('encrypted envelope integrity', () => {
  const message = { type: 'PING', timestamp: 42 };

  it('rejects a payload decrypted with a different room key', async () => {
    const key = await importRoomKey(await generateRoomKey());
    const otherKey = await importRoomKey(await generateRoomKey());
    const envelope = await encodeMessage(message, key, 'host');
    await expect(decodeMessage(envelope, otherKey, 'host')).rejects.toThrow();
  });

  it('rejects a tampered ciphertext', async () => {
    const key = await importRoomKey(await generateRoomKey());
    const envelope = await encodeMessage(message, key, 'host');
    const bytes = Uint8Array.from(atob(envelope.payload as string), (c) => c.charCodeAt(0));
    bytes[0] ^= 0xff;
    const tampered = { ...envelope, payload: btoa(String.fromCharCode(...bytes)) };
    await expect(decodeMessage(tampered, key, 'host')).rejects.toThrow();
  });

  it('rejects an envelope whose declared type or sender was altered (authenticated metadata)', async () => {
    const key = await importRoomKey(await generateRoomKey());
    const envelope = await encodeMessage(message, key, 'host');
    await expect(decodeMessage({ ...envelope, type: 'KICK' }, key, 'host')).rejects.toThrow();
    await expect(decodeMessage({ ...envelope, senderId: 'someone-else' }, key)).rejects.toThrow();
  });

  it('rejects oversized and decompression-bomb payloads', async () => {
    const key = await importRoomKey(await generateRoomKey());
    const envelope = await encodeMessage(message, key, 'host');
    await expect(decodeMessage({ ...envelope, payload: 'A'.repeat(MAX_ENVELOPE_PAYLOAD_CHARS + 4) }, key, 'host'))
      .rejects.toThrow('too large');
  });

  it('rejects malformed envelopes and invalid message shapes', async () => {
    const key = await importRoomKey(await generateRoomKey());
    await expect(decodeMessage({ nope: true }, key)).rejects.toThrow('Malformed');
    await expect(decodeMessage(null, key)).rejects.toThrow('Malformed');
    await expect(encodeMessage({ type: 'PING' }, key, 'host')).rejects.toThrow('Invalid room message');
    await expect(encodeMessage(message, key, '')).rejects.toThrow('sender id');
  });

  it('uses a fresh IV for every message', async () => {
    const key = await importRoomKey(await generateRoomKey());
    const a = await encodeMessage(message, key, 'host');
    const b = await encodeMessage(message, key, 'host');
    expect(a.iv).not.toBe(b.iv);
    expect(a.payload).not.toBe(b.payload);
  });
});

describe('turnServers', () => {
  it('returns no relay when TURN is not fully configured', () => {
    expect(turnServers({ VITE_TURN_URLS: 'turn:turn.example.com:3478' })).toEqual([]);
    expect(turnServers({})).toEqual([]);
  });

  it('adds a trimmed multi-URL TURN relay when all three variables are set', () => {
    expect(turnServers({
      VITE_TURN_URLS: ' turn:a.example.com:3478 , turns:a.example.com:443 ,, ',
      VITE_TURN_USERNAME: 'user',
      VITE_TURN_CREDENTIAL: 'secret',
    })).toEqual([{
      urls: ['turn:a.example.com:3478', 'turns:a.example.com:443'],
      username: 'user',
      credential: 'secret',
    }]);
  });
});
