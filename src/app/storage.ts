import { CUSTOM_QUIZZES_KEY, playerRoomSnapshotSchema, persistedHostSessionSchema, validateQuiz, type PlayerRoomSnapshot, type Quiz } from '../domain';
import { roomSnapshotFromHostState, toPersistedHostState } from '../game/roomSnapshots';
import { isValidRoomId, normalizeRoomId, payloadEncryptionEnabled } from '../net/transport';
import { SavedPlayerSession, SavedHostSession, SavedSettings } from './types';
import { TEAM_PALETTE, PLAYER_SESSION_KEY, PLAYER_SESSION_LOCAL_PREFIX, PLAYER_SESSION_TTL_MS, LAST_NICKNAME_KEY, DEVICE_ID_KEY, HOST_SESSION_KEY, SETTINGS_KEY, ROOM_OPTIONS_KEY } from './constants';
import { externalizeImages, imageStoreUsable, isImageRef, markImageStoreUnusable, pendingRefs, reportImageStoreProblem, resolveRef, restoreImages, storeImagesInBackground } from './imageStore';
import { isKeyVolatile } from './resilientStorage';
import { DEFAULT_ROOM_OPTIONS, parseRoomOptions, type RoomOptions } from '../game/roomOptions';

/** Raw library text kept when some of it could not be read, so a later save does not destroy the only copy. */
export const CUSTOM_QUIZZES_BACKUP_KEY = `${CUSTOM_QUIZZES_KEY}_unreadable_backup`;

function keepUnreadableBackup(raw: string | null): void {
  if (!raw) return;
  try { localStorage.setItem(CUSTOM_QUIZZES_BACKUP_KEY, raw); } catch { /* storage is full; nothing more to do */ }
}

/** Swaps stored picture references for their Data URLs (or notes them as still to be loaded from IndexedDB). */
function withLoadedImages(quizId: string, quiz: object): object {
  if (!('questions' in quiz) || !Array.isArray(quiz.questions)) return quiz;
  return {
    ...quiz,
    questions: quiz.questions.map((question: unknown) => {
      if (!question || typeof question !== 'object' || !('imageUrl' in question) || !isImageRef(question.imageUrl)) return question;
      const id = 'id' in question && typeof question.id === 'string' ? question.id : '';
      const { imageUrl, ...rest } = question;
      const data = resolveRef(quizId, id, imageUrl);
      return data === undefined ? rest : { ...rest, imageUrl: data };
    }),
  };
}

export function readCustomQuizzes(): Quiz[] {
  let raw: string | null = null;
  pendingRefs.clear();
  try {
    raw = localStorage.getItem(CUSTOM_QUIZZES_KEY);
    const saved: unknown = JSON.parse(raw ?? '[]');
    if (!Array.isArray(saved)) { keepUnreadableBackup(raw); return []; }
    const seenIds = new Set<string>();
    let dropped = false;
    const quizzes = saved.flatMap((entry): Quiz[] => {
      let quiz: Quiz | undefined;
      if (entry && typeof entry === 'object' && 'quiz' in entry &&
        entry.quiz && typeof entry.quiz === 'object' && 'storageId' in entry &&
        typeof entry.storageId === 'string') {
        quiz = validateQuiz({
          ...withLoadedImages(entry.storageId, entry.quiz),
          id: entry.storageId,
          ...(typeof entry.createdAt === 'number' ? { createdAt: entry.createdAt } : {}),
          ...(typeof entry.updatedAt === 'number' ? { updatedAt: entry.updatedAt } : {}),
          ...(Array.isArray(entry.pendingMediaUploads) ? { pendingMediaUploads: entry.pendingMediaUploads } : {}),
        }).quiz;
      } else {
        quiz = validateQuiz(entry).quiz;
      }
      // Two entries with one id would be edited, deleted and keyed as one quiz.
      if (!quiz || seenIds.has(quiz.id)) { dropped = true; return []; }
      seenIds.add(quiz.id);
      return [quiz];
    });
    if (dropped) keepUnreadableBackup(raw);
    return quizzes;
  } catch (error) {
    keepUnreadableBackup(raw);
    console.warn('Could not restore the saved quiz library.', error);
    return [];
  }
}


/** A saved Host session keeps its quiz pictures in IndexedDB; put them back before the session is validated. */
function withRestoredHostImages(raw: unknown): unknown {
  if (!raw || typeof raw !== 'object' || !('hostState' in raw)) return raw;
  const state = raw.hostState;
  if (!state || typeof state !== 'object' || !('quizData' in state) || !state.quizData || typeof state.quizData !== 'object' ||
    !('questions' in state.quizData) || !Array.isArray(state.quizData.questions)) return raw;
  return {
    ...raw,
    hostState: { ...state, quizData: { ...state.quizData, questions: restoreImages(state.quizData.questions as Array<{ imageUrl?: string }>) } },
  };
}

export function readSavedHostSession(): SavedHostSession | null {
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(HOST_SESSION_KEY) ?? 'null');
    if (!raw) return null;
    const parsed = persistedHostSessionSchema.safeParse(withRestoredHostImages(raw));
    const snapshot = parsed.success ? roomSnapshotFromHostState(parsed.data) : null;
    if (!parsed.success || !snapshot) {
      localStorage.removeItem(HOST_SESSION_KEY);
      console.warn('Removed an invalid saved Host session.', parsed.success ? undefined : parsed.error);
      return null;
    }
    let saved: SavedHostSession = {
      roomId: parsed.data.roomId,
      roomKey: parsed.data.roomKey,
      judgeToken: parsed.data.judgeToken,
      snapshot,
      lastActiveTimestamp: parsed.data.hostState.lastActiveTimestamp,
    };
    const now = Date.now();
    if (!isValidRoomId(saved.roomId) || (payloadEncryptionEnabled && !saved.roomKey) ||
      saved.lastActiveTimestamp > now ||
      now - saved.lastActiveTimestamp > 24 * 60 * 60 * 1000) {
      localStorage.removeItem(HOST_SESSION_KEY);
      return null;
    }
    saved = {
      ...saved,
      snapshot: {
        ...saved.snapshot,
        teams: saved.snapshot.teams.map((team) => ({
          ...team,
          color: TEAM_PALETTE.find((entry) => entry.name === team.name)?.color ?? team.color,
        })),
      },
    };
    return saved;
  } catch (error) {
    localStorage.removeItem(HOST_SESSION_KEY);
    console.warn('Could not restore the saved Host session.', error);
    return null;
  }
}

/**
 * Saves the Host's Room so it survives a reload. Storage can refuse (quota exceeded by a quiz with embedded media,
 * private mode), and that must never abort the game: callers persist in the middle of a phase change, right before
 * the Players are sent their new state. Returns whether the session was stored.
 */
export function persistHostSession(session: SavedHostSession): boolean {
  try {
    const persisted = toPersistedHostState(session.snapshot, session.lastActiveTimestamp);
    const parsed = persistedHostSessionSchema.safeParse({
      roomId: session.roomId,
      roomKey: session.roomKey,
      judgeToken: session.judgeToken,
      ...persisted,
    });
    if (!parsed.success) {
      throw new Error(`Could not persist an invalid HostState: ${parsed.error.issues[0]?.message ?? 'unknown shape'}`);
    }
    const write = (useStore: boolean): Map<string, string> => {
      const images = new Map<string, string>();
      const quizData = parsed.data.hostState.quizData;
      const questions = externalizeImages(session.snapshot.quiz.id, quizData.questions, images, useStore, false);
      localStorage.setItem(HOST_SESSION_KEY, JSON.stringify({ ...parsed.data, hostState: { ...parsed.data.hostState, quizData: { ...quizData, questions } } }));
      return images;
    };
    const images = write(imageStoreUsable());
    // Pictures go to IndexedDB after the session is written; if that fails, write the session again with them inline.
    storeImagesInBackground(images, () => { markImageStoreUnusable(); try { write(false); reportImageStoreProblem(isKeyVolatile(localStorage, HOST_SESSION_KEY) ? 'unsaved' : 'inline'); } catch { reportImageStoreProblem('unsaved'); /* storage full: the session stays without pictures */ } });
    return true;
  } catch (error) {
    console.warn('Could not save the Host session.', error);
    return false;
  }
}

function parsePlayerSession(raw: string | null): SavedPlayerSession | null {
  try {
    const value: unknown = JSON.parse(raw ?? 'null');
    if (!value || typeof value !== 'object' || !('roomId' in value) ||
      typeof value.roomId !== 'string' || !('token' in value) || typeof value.token !== 'string') return null;
    const finalSnapshot = 'finalPodiumSnapshot' in value
      ? playerRoomSnapshotSchema.safeParse(value.finalPodiumSnapshot)
      : null;
    const playerSnapshot = 'playerSnapshot' in value
      ? playerRoomSnapshotSchema.safeParse(value.playerSnapshot)
      : null;
    return {
      roomId: value.roomId,
      token: value.token,
      ...('sessionKey' in value && (typeof value.sessionKey === 'string' || value.sessionKey === null)
        ? { sessionKey: value.sessionKey }
        : 'key' in value && (typeof value.key === 'string' || value.key === null)
          ? { sessionKey: value.key }
          : {}),
      ...('nickname' in value && typeof value.nickname === 'string' ? { nickname: value.nickname } : {}),
      ...('pendingJoin' in value && typeof value.pendingJoin === 'boolean' ? { pendingJoin: value.pendingJoin } : {}),
      ...('awaitingHost' in value && value.awaitingHost === true ? { awaitingHost: true } : {}),
      ...(playerSnapshot?.success ? { playerSnapshot: playerSnapshot.data } : {}),
      ...(finalSnapshot?.success ? { finalPodiumSnapshot: finalSnapshot.data } : {}),
    };
  } catch (error) {
    console.warn('Could not restore the saved player session.', error);
    return null;
  }
}


/**
 * Player session storage. The tab keeps the full session in sessionStorage; a trimmed copy (token, room key, nickname,
 * no snapshots) lives in localStorage per room with an expiry, so a closed tab or an in-app browser resumes the same Player.
 */
type LocalPlayerEntry = { expiresAt: number; session: SavedPlayerSession; owner?: string; beat?: number; seenAt?: number };

/** A tab that still holds a session keeps its entry "alive"; another tab must not take that Player over. */
/** New on every page load, so a duplicated tab differs from its original although it carries a copy of the session. */
export const TAB_ID = Math.random().toString(36).slice(2);
const OWNER_BEAT_MS = 5_000;
const OWNER_STALE_MS = 15_000;
let beatTimer: number | null = null;
/** Rooms this tab holds the Player of; `true` once it is in the game with it, `false` while it is only offered from the library. */
const ownedRooms = new Map<string, boolean>();

function touchOwnedEntries(released: boolean): void {
  try {
    for (const [roomId, inGame] of ownedRooms) {
      const key = PLAYER_SESSION_LOCAL_PREFIX + roomId;
      const entry: unknown = JSON.parse(localStorage.getItem(key) ?? 'null');
      if (!entry || typeof entry !== 'object' || (entry as LocalPlayerEntry).owner !== TAB_ID) { ownedRooms.delete(roomId); continue; }
      localStorage.setItem(key, JSON.stringify({ ...entry, beat: released ? 0 : Date.now(), ...(inGame ? { seenAt: Date.now() } : {}) }));
    }
  } catch { /* storage unavailable */ }
}

function startOwnerBeat(): void {
  if (beatTimer !== null || typeof window === 'undefined' || typeof window.setInterval !== 'function') return;
  beatTimer = window.setInterval(() => touchOwnedEntries(false), OWNER_BEAT_MS);
  window.addEventListener?.('pagehide', () => touchOwnedEntries(true));
}

function readLocalPlayerEntry(roomId: string, forRecovery = false): SavedPlayerSession | null {
  try {
    const entry: unknown = JSON.parse(localStorage.getItem(PLAYER_SESSION_LOCAL_PREFIX + roomId) ?? 'null');
    if (!entry || typeof entry !== 'object' || !('expiresAt' in entry) || typeof entry.expiresAt !== 'number' ||
      entry.expiresAt <= Date.now() || !('session' in entry)) return null;
    const { owner, beat } = entry as LocalPlayerEntry;
    if (forRecovery && owner && owner !== TAB_ID && typeof beat === 'number' && Date.now() - beat < OWNER_STALE_MS) return null;
    const session = parsePlayerSession(JSON.stringify(entry.session));
    return session?.token && session.roomId === roomId ? session : null;
  } catch { return null; }
}

/** Removes expired or unreadable per-room entries. */
function pruneExpiredPlayerSessions(): void {
  try {
    for (let i = localStorage.length - 1; i >= 0; i -= 1) {
      const key = localStorage.key(i);
      if (!key?.startsWith(PLAYER_SESSION_LOCAL_PREFIX)) continue;
      if (!readLocalPlayerEntry(key.slice(PLAYER_SESSION_LOCAL_PREFIX.length))) localStorage.removeItem(key);
    }
  } catch { /* storage unavailable: nothing to clean */ }
}

function newestLocalPlayerSession(): SavedPlayerSession | null {
  let best: { expiresAt: number; session: SavedPlayerSession } | null = null;
  try {
    for (let i = 0; i < localStorage.length; i += 1) {
      const key = localStorage.key(i);
      if (!key?.startsWith(PLAYER_SESSION_LOCAL_PREFIX)) continue;
      const roomId = key.slice(PLAYER_SESSION_LOCAL_PREFIX.length);
      const session = readLocalPlayerEntry(roomId, true);
      const expiresAt = (JSON.parse(localStorage.getItem(key) ?? '{}') as LocalPlayerEntry).expiresAt;
      if (session && (!best || expiresAt > best.expiresAt)) best = { expiresAt, session };
    }
  } catch { return null; }
  return best?.session ?? null;
}

/** `recovered` takes over a closed tab's copy without counting it as play: that would make an old game look just left. */
function mirrorPlayerSession(session: SavedPlayerSession, recovered = false): void {
  try {
    if (!session.token || session.finalPodiumSnapshot) {
      localStorage.removeItem(PLAYER_SESSION_LOCAL_PREFIX + session.roomId);
      return;
    }
    const { playerSnapshot: _snapshot, finalPodiumSnapshot: _final, ...minimal } = session;
    const key = PLAYER_SESSION_LOCAL_PREFIX + session.roomId;
    const seenAt = recovered ? (JSON.parse(localStorage.getItem(key) ?? '{}') as LocalPlayerEntry).seenAt : Date.now();
    const entry: LocalPlayerEntry = { expiresAt: Date.now() + PLAYER_SESSION_TTL_MS, session: { ...minimal, pendingJoin: false }, owner: TAB_ID, beat: Date.now(), seenAt };
    ownedRooms.set(session.roomId, !recovered);
    startOwnerBeat();
    localStorage.setItem(key, JSON.stringify(entry));
  } catch { /* a full or blocked localStorage only loses the closed-tab recovery */ }
}

const SELECTED_QUIZ_KEY = 'tapquiz_selected_quiz_v1';

/** A random id of this phone, sent only to the Host: lives lost in a game stay lost when it joins again. */
export function deviceId(): string {
  let id: string | null = null;
  try { id = localStorage.getItem(DEVICE_ID_KEY); } catch { /* without storage the name has to do */ }
  if (id) return id;
  id = crypto.randomUUID();
  try { localStorage.setItem(DEVICE_ID_KEY, id); } catch { /* as above */ }
  return id;
}

/** The quiz that was "Up next" when the app was last used, so a reload does not drop the Host back on the first demo quiz. */
export function readSelectedQuizId(): string | null {
  try { return localStorage.getItem(SELECTED_QUIZ_KEY) || null; } catch { return null; }
}

export function rememberSelectedQuizId(id: string): void {
  try { localStorage.setItem(SELECTED_QUIZ_KEY, id); } catch { /* optional convenience */ }
}

export function readLastNickname(): string {
  try { return (localStorage.getItem(LAST_NICKNAME_KEY) ?? '').slice(0, 20); } catch { return ''; }
}

export function rememberNickname(nickname: string): void {
  const clean = nickname.trim().slice(0, 20);
  if (!clean) return;
  try { localStorage.setItem(LAST_NICKNAME_KEY, clean); } catch { /* optional convenience */ }
}

/** Saves the Player session for this tab and keeps the closed-tab copy fresh. */
export function writePlayerSession(session: SavedPlayerSession): void {
  sessionStorage.setItem(PLAYER_SESSION_KEY, JSON.stringify(session));
  mirrorPlayerSession(session);
}

/** Forgets the Player session (leave, kick, end of game): this tab and the closed-tab copy of that room. */
export function clearPlayerSession(roomId?: string): void {
  const id = roomId ?? parsePlayerSession(sessionStorage.getItem(PLAYER_SESSION_KEY))?.roomId;
  sessionStorage.removeItem(PLAYER_SESSION_KEY);
  try { if (id) localStorage.removeItem(PLAYER_SESSION_LOCAL_PREFIX + id); } catch { /* ignore */ }
}

/** A reload or brief tab switch keeps the Player in the game; a session untouched for longer is only offered from the library. */
const RECENT_PLAYER_MS = 2 * 60_000;
export function playerSessionRecentlyActive(roomId: string): boolean {
  try {
    const entry: unknown = JSON.parse(localStorage.getItem(PLAYER_SESSION_LOCAL_PREFIX + roomId) ?? 'null');
    const seenAt = entry && typeof entry === 'object' ? (entry as LocalPlayerEntry).seenAt : undefined;
    return typeof seenAt === 'number' && Date.now() - seenAt < RECENT_PLAYER_MS;
  } catch { return false; }
}

/** The tab's own session, else the closed-tab copy for the room in the link (or the newest one). */
export function readSavedPlayer(): SavedPlayerSession | null {
  const own = parsePlayerSession(sessionStorage.getItem(PLAYER_SESSION_KEY));
  const linkRoom = normalizeRoomId(new URLSearchParams(typeof window === 'undefined' ? '' : window.location.search).get('join') ?? '');
  if (own && (!linkRoom || own.roomId === linkRoom)) return own;
  pruneExpiredPlayerSessions();
  const recovered = (linkRoom && isValidRoomId(linkRoom) ? readLocalPlayerEntry(linkRoom, true) : null) ??
    (linkRoom ? null : newestLocalPlayerSession());
  if (!recovered) return own;
  try { sessionStorage.setItem(PLAYER_SESSION_KEY, JSON.stringify(recovered)); } catch { /* tab storage blocked: still resume */ }
  mirrorPlayerSession(recovered, true); // this tab owns the Player from now on
  return recovered;
}

export function persistPlayerSnapshot(snapshot: PlayerRoomSnapshot, finalPodium = false): void {
  const saved = readSavedPlayer();
  if (!saved) return;
  try {
    writePlayerSession({
      ...saved,
      playerSnapshot: snapshot,
      ...(finalPodium ? { finalPodiumSnapshot: snapshot } : {}),
    });
  } catch (error) {
    // A full or blocked storage must not stop the Player from seeing the live game.
    console.warn('Could not save the player session.', error);
  }
}

export function readSavedFinalSnapshot(roomId: string | null): PlayerRoomSnapshot | null {
  if (!roomId) return null;
  try {
    const savedPlayer = readSavedPlayer();
    const saved: unknown = savedPlayer?.finalPodiumSnapshot ??
      (savedPlayer?.playerSnapshot?.finalPodium ? savedPlayer.playerSnapshot : undefined) ??
      JSON.parse(sessionStorage.getItem('tapquiz_final_podium_snapshot') ?? 'null');
    const parsed = playerRoomSnapshotSchema.safeParse(saved);
    if (!parsed.success) return null;
    const snapshot = parsed.data;
    return (snapshot?.phase === 'FINAL_PODIUM' ||
      snapshot?.phase === 'ROUND_SUMMARY' &&
      snapshot.questionIndex === snapshot.quiz?.questions?.length - 1 &&
      Boolean(snapshot.finalPodium)) &&
      savedPlayer?.roomId === roomId &&
      Array.isArray(snapshot.players) &&
      snapshot.quiz?.questions?.length
      ? snapshot
      : null;
  } catch {
    return null;
  }
}

export function readSettings(): SavedSettings {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(SETTINGS_KEY) ?? '{}');
    if (!saved || typeof saved !== 'object') return {};
    return {
      ...('theme' in saved && (saved.theme === 'light' || saved.theme === 'dark') ? { theme: saved.theme } : {}),
      ...('locale' in saved && (saved.locale === 'en' || saved.locale === 'pl') ? { locale: saved.locale } : {}),
      ...('hapticsEnabled' in saved && typeof saved.hapticsEnabled === 'boolean'
        ? { hapticsEnabled: saved.hapticsEnabled }
        : {}),
      ...('soundEnabled' in saved && typeof saved.soundEnabled === 'boolean' ? { soundEnabled: saved.soundEnabled } : {}),
      ...('projectorMode' in saved && typeof saved.projectorMode === 'boolean' ? { projectorMode: saved.projectorMode } : {}),
    };
  } catch {
    return {};
  }
}

/** The Host's last-used Room options, so the next game starts with the same rules. */
export function readRoomOptions(): RoomOptions {
  try {
    return parseRoomOptions(JSON.parse(localStorage.getItem(ROOM_OPTIONS_KEY) ?? 'null'));
  } catch {
    return DEFAULT_ROOM_OPTIONS;
  }
}

export function writeRoomOptions(options: RoomOptions): void {
  try {
    localStorage.setItem(ROOM_OPTIONS_KEY, JSON.stringify(options));
  } catch (error) {
    console.warn('Could not remember the Room options.', error);
  }
}
