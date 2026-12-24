import { describe, expect, it } from 'vitest';
import { handshakeMessage, pendingPlayerSession, resolveJoinInput, type JoinInputSources } from './joinInput';
import { connectionClosedAction, peerFailureAction } from './peerFailure';
import type { SavedPlayerSession } from '../../app/types';

const ROOM = '12345678-1234-4234-8234-123456789abc';
const base: JoinInputSources = { urlJoin: null, joinRoomId: null, hashKey: 'k'.repeat(43), saved: null, nickname: 'Ala', encrypted: true, insecureAllowed: false };
const saved = (over: Partial<SavedPlayerSession> = {}): SavedPlayerSession => ({ roomId: ROOM, token: 'tok', sessionKey: 'sess', nickname: 'Ola', ...over }) as SavedPlayerSession;

describe('resolveJoinInput', () => {
  it('rejects a missing or invalid room', () => {
    expect(resolveJoinInput({ ...base })).toEqual({ ok: false, error: { kind: 'protocol', code: 'INVALID_ROOM' } });
  });
  it('prefers the pasted invite, then the URL, then the tab room, then the saved session', () => {
    const r = resolveJoinInput({ ...base, roomAccess: { roomId: ROOM, key: 'pasted' }, urlJoin: 'other', joinRoomId: 'x' });
    expect(r).toMatchObject({ ok: true, id: ROOM, keyText: 'pasted' });
    expect(resolveJoinInput({ ...base, joinRoomId: ROOM })).toMatchObject({ ok: true, id: ROOM });
    expect(resolveJoinInput({ ...base, saved: saved() })).toMatchObject({ ok: true, id: ROOM });
  });
  it('resumes a saved session with a token and uses its key without asking for a nickname', () => {
    const r = resolveJoinInput({ ...base, nickname: '', hashKey: '', saved: saved() });
    expect(r).toMatchObject({ ok: true, keyText: 'sess', cleanName: 'Ola' });
    expect(r.ok && r.existingSession?.token).toBe('tok');
  });
  it('does not resume a half-made join (no token)', () => {
    const r = resolveJoinInput({ ...base, saved: saved({ token: '' }) });
    expect(r.ok && r.existingSession).toBeNull();
  });
  it('requires a 2-20 character nickname for a new Player', () => {
    expect(resolveJoinInput({ ...base, joinRoomId: ROOM, nickname: 'A' })).toMatchObject({ ok: false, error: { code: 'INVALID_NICKNAME' } });
    expect(resolveJoinInput({ ...base, joinRoomId: ROOM, nickname: '' })).toMatchObject({ ok: false, error: { code: 'INVALID_NICKNAME' } });
  });
  it('requires a key when encrypted, and refuses unencrypted rooms unless allowed', () => {
    expect(resolveJoinInput({ ...base, joinRoomId: ROOM, hashKey: '' })).toMatchObject({ ok: false, error: { code: 'MISSING_OR_INVALID_KEY' } });
    expect(resolveJoinInput({ ...base, joinRoomId: ROOM, encrypted: false })).toMatchObject({ ok: false, error: { key: 'unencryptedDisabled' } });
    expect(resolveJoinInput({ ...base, joinRoomId: ROOM, encrypted: false, insecureAllowed: true })).toMatchObject({ ok: true, keyText: '' });
  });
});

describe('pendingPlayerSession and handshakeMessage', () => {
  it('marks a new join as pending and keeps the token of a resumed one', () => {
    expect(pendingPlayerSession(ROOM, 'k', 'Ala', null)).toMatchObject({ token: '', pendingJoin: true, nickname: 'Ala', sessionKey: 'k' });
    expect(pendingPlayerSession(ROOM, '', '', saved())).toMatchObject({ token: 'tok', pendingJoin: false, nickname: 'Ola', sessionKey: null });
  });
  it('reconnects with the token, joins with a nickname and optional team', () => {
    expect(handshakeMessage(saved(), 'Ala', 'pl', '', 'tab-1', 'phone-1')).toEqual({ type: 'RECONNECT', sessionToken: 'tok', language: 'pl', tab: 'tab-1' });
    expect(handshakeMessage(null, 'Ala', 'en', '', 'tab-1', 'phone-1')).toEqual({ type: 'JOIN', nickname: 'Ala', language: 'en', tab: 'tab-1', device: 'phone-1' });
    expect(handshakeMessage(null, 'Ala', 'en', 't1', 'tab-1', 'phone-1')).toMatchObject({ selectedTeamId: 't1' });
  });
});

describe('failure actions', () => {
  it('ends the session when the Room is gone', () => {
    expect(peerFailureAction('peer-unavailable', true, false)).toBe('room-unavailable');
  });
  it('shows diagnosed errors without retrying and retries the rest', () => {
    expect(peerFailureAction('host-not-found', true, false)).toBe('show-and-stop');
    expect(peerFailureAction('network', true, false)).toBe('retry');
  });
  it('leaves superseded connections alone while a retry is scheduled', () => {
    expect(peerFailureAction('network', false, true)).toBe('ignore');
    expect(peerFailureAction('network', false, false)).toBe('settle');
  });
  it('reconnects on close only for the current connection with a saved session', () => {
    expect(connectionClosedAction(true, true, false)).toBe('retry');
    expect(connectionClosedAction(true, false, false)).toBe('settle');
    expect(connectionClosedAction(false, true, true)).toBe('ignore');
  });
});
