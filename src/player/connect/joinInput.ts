import { sanitizeNickname } from '../../domain';
import { isValidRoomId, normalizeRoomId } from '../../net/transport';
import type { LocalizedError } from '../../i18n';
import type { SavedPlayerSession } from '../../app/types';

export interface JoinInputSources {
  /** Room and key from a pasted invite, when the Player used that field. */
  roomAccess?: { roomId: string; key: string };
  /** `?join=` of the current URL. */
  urlJoin: string | null;
  /** The room the tab was opened for. */
  joinRoomId: string | null;
  /** `#key=` of the current URL. */
  hashKey: string;
  saved: SavedPlayerSession | null;
  nickname: string;
  encrypted: boolean;
  insecureAllowed: boolean;
}

export type JoinInput =
  | { ok: false; error: LocalizedError }
  | { ok: true; id: string; existingSession: SavedPlayerSession | null; keyText: string; cleanName: string };

/**
 * Decides which Room this Player joins and with what: the room id, a session to resume (only when it has a token),
 * the encryption key and the cleaned nickname. Pure: the caller shows the error and does the connecting.
 */
export function resolveJoinInput(source: JoinInputSources): JoinInput {
  const { roomAccess, saved } = source;
  const id = normalizeRoomId(roomAccess?.roomId ?? source.urlJoin ?? source.joinRoomId ?? saved?.roomId ?? '');
  if (!isValidRoomId(id)) return { ok: false, error: { kind: 'protocol', code: 'INVALID_ROOM' } };
  const roomSession = saved?.roomId === id ? saved : null;
  const existingSession = roomSession && roomSession.token ? roomSession : null;
  const keyText = source.encrypted ? roomAccess?.key ?? roomSession?.sessionKey ?? source.hashKey : '';
  const cleanName = sanitizeNickname(source.nickname || roomSession?.nickname || '');
  if (!existingSession && (!cleanName || cleanName.length < 2 || cleanName.length > 20)) {
    return { ok: false, error: { kind: 'protocol', code: 'INVALID_NICKNAME' } };
  }
  if (source.encrypted && !keyText) return { ok: false, error: { kind: 'protocol', code: 'MISSING_OR_INVALID_KEY' } };
  if (!source.encrypted && !source.insecureAllowed) return { ok: false, error: { kind: 'copy', key: 'unencryptedDisabled' } };
  return { ok: true, id, existingSession, keyText, cleanName };
}

/** The session written to storage before connecting, so a reload mid-join can resume. */
export function pendingPlayerSession(id: string, keyText: string, cleanName: string, existing: SavedPlayerSession | null, awaitingHost = false): SavedPlayerSession {
  return {
    roomId: id,
    token: existing?.token ?? '',
    sessionKey: keyText || null,
    nickname: cleanName || existing?.nickname,
    pendingJoin: !existing,
    ...(!existing && awaitingHost ? { awaitingHost: true } : {}),
    ...(existing?.playerSnapshot ? { playerSnapshot: existing.playerSnapshot } : {}),
    ...(existing?.finalPodiumSnapshot ? { finalPodiumSnapshot: existing.finalPodiumSnapshot } : {}),
  };
}

/** The first message on an open connection: resume with the token, or join with a nickname (and team). */
export function handshakeMessage(existing: SavedPlayerSession | null, cleanName: string, language: string, selectedTeamId: string, tab: string, device: string) {
  return existing
    ? { type: 'RECONNECT', sessionToken: existing.token, language, tab }
    : { type: 'JOIN', nickname: cleanName, language, tab, device, ...(selectedTeamId ? { selectedTeamId } : {}) };
}
