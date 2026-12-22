import { describe, expect, it } from 'vitest';
import { connectionHelpUrl, hasConnectionHelp } from './connectionHelp';
import { peerFailureAction } from '../player/connect/peerFailure';
import { localizeError } from '../i18n';

describe('connection help', () => {
  it('offers the guide for network causes only', () => {
    expect(hasConnectionHelp({ kind: 'peer', code: 'offline' })).toBe(true);
    expect(hasConnectionHelp({ kind: 'peer', code: 'peer-connect-no-turn' })).toBe(true);
    expect(hasConnectionHelp({ kind: 'peer', code: 'invalid-id' })).toBe(false);
    expect(hasConnectionHelp({ kind: 'protocol', code: 'ROOM_NOT_FOUND' })).toBe(false);
    expect(hasConnectionHelp(null)).toBe(false);
  });
  it('links the guide in the Player language', () => {
    expect(connectionHelpUrl('en', 'https://x.test')).toMatch(/docs\/troubleshooting\/$/);
    expect(connectionHelpUrl('pl', 'https://x.test')).toMatch(/docs\/pl\/troubleshooting\/$/);
  });
  it('explains an offline phone at once and does not hammer the network with retries', () => {
    expect(localizeError('en', { kind: 'peer', code: 'offline' })).toContain('offline');
    expect(localizeError('pl', { kind: 'peer', code: 'offline' })).toContain('offline');
    expect(peerFailureAction('offline', true, false)).toBe('show-and-stop');
  });
});
