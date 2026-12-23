import { mediaIsVideo } from './mediaKind';
import type { Question } from '../domain';
import { callYouTubePlayer, loadYouTubeApi, type YouTubePlayerInstance } from './youtubeApi';

/** Loads a question's clip ahead of time (YouTube cue or audio/video buffering) so it starts at once when the question opens. */
export async function preloadMediaQuestion(
  question: Question,
  timeoutMs = 15_000,
  signal?: AbortSignal,
): Promise<void> {
  if (question.audioSourceType === 'youtube' && question.youtubeVideoId) {
    const videoId = question.youtubeVideoId;
    const api = await loadYouTubeApi();
    await new Promise<void>((resolve, reject) => {
      const container = document.createElement('div');
      container.setAttribute('aria-hidden', 'true');
      container.style.cssText = 'position:fixed;left:-10000px;top:0;width:var(--hairline);height:var(--hairline);overflow:hidden';
      document.body.appendChild(container);
      let settled = false;
      let player: YouTubePlayerInstance | null = null;
      const finish = (error?: Error) => {
        if (settled) return;
        settled = true;
        window.clearTimeout(timeout);
        signal?.removeEventListener('abort', onAbort);
        callYouTubePlayer(player, 'destroy');
        container.remove();
        if (error) reject(error);
        else resolve();
      };
      const onAbort = () => finish(new DOMException('Media preload was cancelled.', 'AbortError'));
      const timeout = window.setTimeout(() => finish(new Error('Media preload timed out after 15 seconds.')), timeoutMs);
      signal?.addEventListener('abort', onAbort, { once: true });
      if (signal?.aborted) {
        onAbort();
        return;
      }
      try {
        player = new api.Player(container, {
          videoId,
          playerVars: { start: Math.floor(question.audioStartSec), playsinline: 1 },
          events: {
            onReady: () => player?.cueVideoById(videoId, question.audioStartSec),
            onStateChange: ({ data }) => {
              if (data === api.PlayerState.CUED) finish();
            },
            onError: () => finish(new Error('The YouTube clip could not be preloaded.')),
          },
        });
      } catch (error) {
        finish(error instanceof Error ? error : new Error('The YouTube clip could not be preloaded.'));
      }
    });
    return;
  }
  if (question.audioSourceType !== 'url' || !question.audioUrl) return;
  await new Promise<void>((resolve, reject) => {
    const media = document.createElement(mediaIsVideo(question) ? 'video' : 'audio');
    media.preload = 'auto';
    let settled = false;
    const finish = (error?: Error) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timeout);
      signal?.removeEventListener('abort', onAbort);
      media.removeEventListener('canplaythrough', onReady);
      media.removeEventListener('suspend', onSuspend);
      media.removeEventListener('error', onError);
      media.pause();
      media.removeAttribute('src');
      media.load();
      if (error) reject(error);
      else resolve();
    };
    const onReady = () => finish();
    // Safari on an iPhone or iPad reads only the metadata until a clip is played: the browser stopping there with a readable
    // clip is all the loading there will be, not a failure.
    const readable = () => media.readyState >= 1;
    const onSuspend = () => { if (readable()) finish(); };
    const onError = () => finish(new Error('The media clip could not be preloaded.'));
    const onAbort = () => finish(new DOMException('Media preload was cancelled.', 'AbortError'));
    // A slow line may still be buffering at the time limit: a clip that reads is not reported as broken.
    const timeout = window.setTimeout(() => finish(readable() ? undefined : new Error(`Media preload timed out after ${timeoutMs / 1000} seconds.`)), timeoutMs);
    media.addEventListener('canplaythrough', onReady, { once: true });
    media.addEventListener('suspend', onSuspend);
    media.addEventListener('error', onError, { once: true });
    signal?.addEventListener('abort', onAbort, { once: true });
    if (signal?.aborted) {
      onAbort();
      return;
    }
    media.src = question.audioUrl!;
    media.load();
  });
}
