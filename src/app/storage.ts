import { CUSTOM_QUIZZES_KEY, playerRoomSnapshotSchema, persistedHostSessionSchema, validateQuiz, type PlayerRoomSnapshot, type Quiz } from '../domain';
import { roomSnapshotFromHostState, toPersistedHostState } from '../roomSnapshots';
import { isValidRoomId, payloadEncryptionEnabled } from '../transport';
import { SavedPlayerSession, SavedHostSession, SavedSettings } from './types';
import { TEAM_PALETTE, PLAYER_SESSION_KEY, HOST_SESSION_KEY, SETTINGS_KEY, ROOM_OPTIONS_KEY } from './constants';
import { externalizeImages, imageStoreUsable, isImageRef, markImageStoreUnusable, pendingRefs, resolveRef, restoreImages, storeImagesInBackground } from './imageStore';
import { DEFAULT_ROOM_OPTIONS, parseRoomOptions, type RoomOptions } from '../roomOptions';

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
          ...(entry.demoKey === 'koala' || entry.demoKey === 'beaver' ? { demoKey: entry.demoKey } : {}),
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
    storeImagesInBackground(images, () => { markImageStoreUnusable(); try { write(false); } catch { /* storage full: the session stays without pictures */ } });
    return true;
  } catch (error) {
    console.warn('Could not save the Host session.', error);
    return false;
  }
}

export function readSavedPlayer(): SavedPlayerSession | null {
  try {
    const value: unknown = JSON.parse(sessionStorage.getItem(PLAYER_SESSION_KEY) ?? 'null');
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
      ...(playerSnapshot?.success ? { playerSnapshot: playerSnapshot.data } : {}),
      ...(finalSnapshot?.success ? { finalPodiumSnapshot: finalSnapshot.data } : {}),
    };
  } catch (error) {
    console.warn('Could not restore the saved player session.', error);
    return null;
  }
}

export function persistPlayerSnapshot(snapshot: PlayerRoomSnapshot, finalPodium = false): void {
  const saved = readSavedPlayer();
  if (!saved) return;
  try {
    sessionStorage.setItem(PLAYER_SESSION_KEY, JSON.stringify({
      ...saved,
      playerSnapshot: snapshot,
      ...(finalPodium ? { finalPodiumSnapshot: snapshot } : {}),
    }));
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

/** The saved theme, else the one the system prefers. */
export function getInitialTheme(): 'light' | 'dark' {
  const saved = readSettings().theme;
  if (saved) return saved;
  return typeof window !== 'undefined' && window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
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
