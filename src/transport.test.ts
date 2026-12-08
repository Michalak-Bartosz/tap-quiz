import { describe, expect, it, vi } from 'vitest';
import {
  decodeMessage,
  encodeMessage,
  generateRoomKey,
  importRoomKey,
  insecureNoKeyAllowed,
  payloadCompressionEnabled,
  payloadEncryptionEnabled,
  reconnectDisconnectedPeer,
} from './transport';

describe('room message transport', () => {
  it('reconnects only a disconnected PeerJS peer that has not been destroyed', () => {
    const reconnect = vi.fn();

    expect(reconnectDisconnectedPeer({
      disconnected: true,
      destroyed: false,
      reconnect,
    })).toBe(true);
    expect(reconnect).toHaveBeenCalledOnce();

    expect(reconnectDisconnectedPeer({
      disconnected: false,
      destroyed: false,
      reconnect,
    })).toBe(false);
    expect(reconnectDisconnectedPeer({
      disconnected: true,
      destroyed: true,
      reconnect,
    })).toBe(false);
    expect(reconnect).toHaveBeenCalledOnce();
  });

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
