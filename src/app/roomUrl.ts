import { isValidRoomId } from '../net/transport';
import { RoomInviteInfo } from './types';

export function readRoomInviteInfo(hash: string): RoomInviteInfo {
  const params = new URLSearchParams(hash.replace(/^#/, ''));
  const title = params.get('title')?.trim().slice(0, 80);
  const mode = params.get('mode');
  return {
    ...(title ? { title } : {}),
    ...(mode === 'teams' || mode === 'solo' ? { teamMode: mode === 'teams' } : {}),
  };
}

export function getRoomUrl(roomId: string, key: string, info: RoomInviteInfo = {}): string {
  const params = new URLSearchParams();
  if (key) params.set('key', key);
  if (info.title) params.set('title', info.title.slice(0, 80));
  if (info.teamMode !== undefined) params.set('mode', info.teamMode ? 'teams' : 'solo');
  const fragment = params.size ? `#${params.toString()}` : '';
  return `${window.location.origin}${window.location.pathname}?join=${encodeURIComponent(roomId)}${fragment}`;
}

/** The same Room link with the judge's secret: the phone that opens it sees the answers and gives the verdicts instead of playing. */
export function getJudgeUrl(roomUrl: string, judgeToken: string): string {
  if (!roomUrl) return '';
  return roomUrl.replace(/\?join=([^#&]+)/, (_all, id: string) => `?join=${id}&judge=${encodeURIComponent(judgeToken)}`);
}

export function clearRoomAccessFromUrl(): void {
  const url = new URL(window.location.href);
  if (!url.searchParams.has('join') && !url.hash) return;
  url.searchParams.delete('join');
  url.hash = '';
  // The state stays: it marks the entry the app's Back handling added.
  window.history.replaceState(window.history.state ?? null, '', `${url.pathname}${url.search}`);
}

/** What a typed or pasted invitation leads to. A judge link carries `judge`: it opens the judge's page, not a seat in the game. */
export function parseRoomAccessCode(value: string): { roomId: string; key: string; info?: RoomInviteInfo; judge?: string } | null {
  const trimmed = value.trim();
  if (!trimmed) return null;
  const input = /^https?:\/\//i.test(trimmed) ? trimmed : /https?:\/\/\S+/i.exec(trimmed)?.[0] ?? trimmed;
  try {
    const url = new URL(input, window.location.origin);
    const linkedRoomId = url.searchParams.get('join');
    if (linkedRoomId !== null) {
      if (!isValidRoomId(linkedRoomId)) return null;
      const judge = url.searchParams.get('judge');
      return {
        ...(judge ? { judge } : {}),
        roomId: linkedRoomId.toLowerCase(),
        key: new URLSearchParams(url.hash.slice(1)).get('key') ?? '',
        info: readRoomInviteInfo(url.hash),
      };
    }
  } catch {
    return null;
  }
  const match = /^([0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12})(?:[.#](?:key=)?([A-Za-z0-9_-]{43}=?))?$/i.exec(input);
  return match ? { roomId: match[1].toLowerCase(), key: match[2] ?? '' } : null;
}
