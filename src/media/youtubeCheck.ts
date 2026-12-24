/** Asks YouTube's oEmbed endpoint whether a video exists and may be played on other sites, and what it is called. */
export type YouTubeCheck = { state: 'ok'; title: string } | { state: 'missing' | 'blocked' };

/** `null`: no verdict (no network, or an answer that says nothing about the video). */
export async function checkYouTube(videoId: string, signal: AbortSignal): Promise<YouTubeCheck | null> {
  const watch = encodeURIComponent(`https://www.youtube.com/watch?v=${videoId}`);
  try {
    const response = await fetch(`https://www.youtube.com/oembed?url=${watch}&format=json`, { signal });
    if (response.status === 401 || response.status === 403) return { state: 'blocked' };
    // oEmbed answers 400 for an id that never existed and 404 for one that is gone.
    if (response.status === 400 || response.status === 404) return { state: 'missing' };
    if (!response.ok) return null;
    const body = await response.json() as { title?: unknown };
    return { state: 'ok', title: typeof body.title === 'string' ? body.title : '' };
  } catch {
    return null;
  }
}
