/**
 * Asks YouTube's oEmbed endpoint whether a video exists and may be embedded, and what it is called.
 * `unknown` when there is no answer to go by (offline, a blocked request, a server fault).
 */
export type VideoCheck = { state: 'ok'; title: string } | { state: 'blocked' | 'missing' | 'unknown' };

export async function checkVideo(videoId: string, signal?: AbortSignal): Promise<VideoCheck> {
  const watch = encodeURIComponent(`https://www.youtube.com/watch?v=${videoId}`);
  try {
    const response = await fetch(`https://www.youtube.com/oembed?url=${watch}&format=json`, { signal });
    if (response.status === 401 || response.status === 403) return { state: 'blocked' };
    // oEmbed answers 400 for an id that never existed and 404 for one that is gone.
    if (response.status === 400 || response.status === 404) return { state: 'missing' };
    if (!response.ok) return { state: 'unknown' };
    const body = await response.json() as { title?: unknown };
    return { state: 'ok', title: typeof body.title === 'string' ? body.title : '' };
  } catch {
    return { state: 'unknown' };
  }
}
