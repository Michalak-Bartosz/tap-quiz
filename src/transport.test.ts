import { describe, expect, it, vi } from 'vitest';
import {
  createOrderedReceiver,
  decodeMessage,
  encodeMessage,
  generateRoomKey,
  importRoomKey,
  insecureNoKeyAllowed,
  normalizeRoomId,
  payloadCompressionEnabled,
  payloadEncryptionEnabled,
} from './transport';

describe('room message transport', () => {
  it('round-trips messages using the configured encryption and compression flags', async () => {
    const message = { type: 'PING', timestamp: 1234 };
    if (!payloadEncryptionEnabled && !insecureNoKeyAllowed) {
      await expect(encodeMessage(message, null, 'peer-host')).rejects.toThrow(
        'Unencrypted room messages are disabled',
      );
      return;
    }

    const key = payloadEncryptionEnabled
      ? await importRoomKey(await generateRoomKey())
      : null;
    const envelope = await encodeMessage(message, key, 'peer-host');

    expect(envelope.compressed).toBe(payloadCompressionEnabled);
    if (payloadEncryptionEnabled) expect(envelope.iv).toMatch(/^[A-Za-z0-9+/]+={0,2}$/);
    else expect(envelope.iv).toBe('');
    expect(typeof envelope.payload).toBe(
      payloadEncryptionEnabled || payloadCompressionEnabled ? 'string' : 'object',
    );
    await expect(decodeMessage(envelope, key, 'peer-host')).resolves.toEqual(message);
    await expect(decodeMessage(envelope, key, 'different-peer')).rejects.toThrow(
      'sender does not match',
    );
  });

  it('requires an encryption key when payload encryption is enabled', async () => {
    if (!payloadEncryptionEnabled) return;
    await expect(encodeMessage({ type: 'PING', timestamp: 1234 }, null, 'peer-host'))
      .rejects.toThrow('Room encryption requires a session key');
  });

  it('round-trips retryable session-conflict acknowledgements', async () => {
    const message = {
      type: 'JOIN_ACK',
      success: false,
      errorCode: 'SESSION_NOT_FOUND',
      errorMessage: 'This player session is already connected.',
      retryable: true,
    };
    if (!payloadEncryptionEnabled && !insecureNoKeyAllowed) {
      await expect(encodeMessage(message, null, 'peer-host')).rejects.toThrow(
        'Unencrypted room messages are disabled',
      );
      return;
    }

    const key = payloadEncryptionEnabled
      ? await importRoomKey(await generateRoomKey())
      : null;
    const envelope = await encodeMessage(message, key, 'peer-host');

    await expect(decodeMessage(envelope, key, 'peer-host')).resolves.toEqual(message);
  });

  it('round-trips team-selection prompts with current team sizes', async () => {
    const message = {
      type: 'JOIN_ACK',
      success: false,
      errorCode: 'TEAM_SELECTION_REQUIRED',
      roomConfig: {
        gameMode: 'TEAMS',
        teamAssignment: 'MANUAL',
        teams: [{ id: 'team-a', name: 'Team A', color: '#005445' }],
        teamCounts: [{ teamId: 'team-a', count: 2 }],
      },
    };
    if (!payloadEncryptionEnabled && !insecureNoKeyAllowed) {
      await expect(encodeMessage(message, null, 'peer-host')).rejects.toThrow(
        'Unencrypted room messages are disabled',
      );
      return;
    }

    const key = payloadEncryptionEnabled
      ? await importRoomKey(await generateRoomKey())
      : null;
    const envelope = await encodeMessage(message, key, 'peer-host');

    await expect(decodeMessage(envelope, key, 'peer-host')).resolves.toEqual(message);
  });

  it('round-trips authenticated team changes and acknowledgements', async () => {
    const messages = [
      { type: 'TEAM_CHANGE', sessionToken: 'player-session', teamId: 'team-2' },
      { type: 'TEAM_CHANGE_ACK', success: false, errorCode: 'LOBBY_LOCKED' },
    ];
    if (!payloadEncryptionEnabled && !insecureNoKeyAllowed) {
      await expect(encodeMessage(messages[0], null, 'peer-host')).rejects.toThrow(
        'Unencrypted room messages are disabled',
      );
      return;
    }

    const key = payloadEncryptionEnabled
      ? await importRoomKey(await generateRoomKey())
      : null;
    for (const message of messages) {
      const envelope = await encodeMessage(message, key, 'peer-host');
      await expect(decodeMessage(envelope, key, 'peer-host')).resolves.toEqual(message);
    }
  });
});

describe('createOrderedReceiver', () => {
  it('handles messages in arrival order even when an earlier one decrypts later, and survives bad messages', async () => {
    if (!payloadEncryptionEnabled) return;
    const key = await importRoomKey(await generateRoomKey());
    const first = await encodeMessage({ type: 'PING', timestamp: 1 }, key, 'host');
    const bad = { ...(await encodeMessage({ type: 'PING', timestamp: 2 }, key, 'host')), senderId: 'someone-else' };
    const last = await encodeMessage({ type: 'PING', timestamp: 3 }, key, 'host');
    const realDecrypt = crypto.subtle.decrypt.bind(crypto.subtle);
    let calls = 0;
    const spy = vi.spyOn(crypto.subtle, 'decrypt').mockImplementation(async (...args: Parameters<typeof realDecrypt>) => {
      const slow = calls++ === 0;
      if (slow) await new Promise((resolve) => setTimeout(resolve, 30));
      return realDecrypt(...args);
    });
    const seen: number[] = [];
    const errors: unknown[] = [];
    const receive = createOrderedReceiver<{ timestamp: number }>(key, (message) => seen.push(message.timestamp), (error) => errors.push(error));
    receive(first, 'host');
    receive(bad, 'host');
    receive(last, 'host');
    await new Promise((resolve) => setTimeout(resolve, 80));
    spy.mockRestore();
    expect(seen).toEqual([1, 3]);
    expect(errors).toHaveLength(1);
  });

  it('reports idle only after every message received so far was handled', async () => {
    const key = payloadEncryptionEnabled ? await importRoomKey(await generateRoomKey()) : null;
    const seen: number[] = [];
    const receive = createOrderedReceiver<{ timestamp: number }>(key, (message) => seen.push(message.timestamp), () => undefined);
    receive(await encodeMessage({ type: 'PING', timestamp: 7 }, key, 'host'), 'host');
    expect(seen).toEqual([]);
    await receive.idle();
    expect(seen).toEqual([7]);
  });
});

describe('normalizeRoomId', () => {
  it('maps a capitalised link or code onto the Host\'s lowercase Room id', () => {
    expect(normalizeRoomId(' 123E4567-E89B-42D3-A456-426614174000 ')).toBe('123e4567-e89b-42d3-a456-426614174000');
  });
});
