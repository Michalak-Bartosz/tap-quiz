/** Loading a code chunk over a flaky network, and surviving a deploy that replaced the chunk's file. */

const BACKOFF_MS = [300, 900];
const RELOAD_KEY = 'tapquiz_chunk_reload_at';
/** One automatic reload per this window: a chunk that is truly gone must not loop the page. */
const RELOAD_WINDOW_MS = 60_000;

/** True for the errors a browser throws when a dynamically imported file cannot be fetched (404, offline, blocked). */
export function isChunkLoadError(error: unknown): boolean {
  const message = error instanceof Error ? `${error.name} ${error.message}` : String(error);
  return /dynamically imported module|Importing a module script failed|Loading chunk|Loading CSS chunk|error loading dynamically|Unable to preload CSS/i.test(message);
}

const wait = (ms: number) => new Promise<void>((resolve) => { window.setTimeout(resolve, ms); });

/** Reloads the page once per minute when a chunk is missing, which is what a new deploy looks like to an old tab. */
function reloadForNewVersion(): boolean {
  // Offline, a reload would replace the app with the browser's error page.
  if (!navigator.onLine) return false;
  try {
    const last = Number(sessionStorage.getItem(RELOAD_KEY) ?? 0);
    if (Date.now() - last < RELOAD_WINDOW_MS) return false;
    sessionStorage.setItem(RELOAD_KEY, String(Date.now()));
  } catch { return false; }
  window.location.reload();
  return true;
}

/**
 * Runs `load`, retrying with a short backoff. With `reloadWhenMissing` (only while the app starts, when nothing
 * can be lost), a chunk that still fails to load reloads the page once, so the HTML points at the new chunk names;
 * that call never settles. Later failures throw and the error boundary offers a button instead, because a reload
 * would end a Room the Host is running.
 */
export async function importWithRetry<T>(load: () => Promise<T>, { reloadWhenMissing = false, backoff = BACKOFF_MS }: { reloadWhenMissing?: boolean; backoff?: readonly number[] } = {}): Promise<T> {
  for (let attempt = 0; ; attempt += 1) {
    try {
      return await load();
    } catch (error) {
      if (attempt < backoff.length) { await wait(backoff[attempt]); continue; }
      if (reloadWhenMissing && isChunkLoadError(error) && reloadForNewVersion()) return new Promise<T>(() => {});
      throw error;
    }
  }
}
