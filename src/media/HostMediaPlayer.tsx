import { useCallback, useEffect, useRef, useState } from 'react';
import { mediaIsVideo } from './mediaKind';
import type { Question } from '../domain';
import { translate, type Locale, type TranslationKey } from '../i18n';
import { getUploadedMedia } from './media';
import { clipEndOf, clipSecondsOf } from './mediaClip';
import { Icon } from '../ui/Icon';
import { ImageStage } from './ImageStage';
import { MediaClipActions } from './MediaClipActions';
import { useClipShortcuts } from './useClipShortcuts';
import { YouTubeIdleControls } from './YouTubeIdleControls';
import '../styles/youtube-controls.css';
import '../styles/media-clip.css';
import '../styles/youtube-clip-mode.css';
import '../styles/youtube-ad-reveal.css';

type YouTubePlayerState = { data: number };
const PLAYBACK_RATES = [0.5, 0.75, 1, 1.25, 1.5, 2];
export type YouTubePlayerInstance = {
  destroy: () => void;
  cueVideoById: (videoId: string, startSeconds?: number) => void;
  getCurrentTime: () => number;
  getDuration: () => number;
  pauseVideo: () => void;
  playVideo: () => void;
  seekTo: (seconds: number, allowSeekAhead: boolean) => void;
  mute: () => void;
  unMute: () => void;
  isMuted: () => boolean;
  setVolume: (volume: number) => void;
  getVolume: () => number;
  setPlaybackRate: (rate: number) => void;
  getAvailablePlaybackRates: () => number[];
  loadModule: (module: string) => void;
  unloadModule: (module: string) => void;
};
type YouTubeApi = {
  Player: new (
    element: HTMLElement,
    options: {
      videoId: string;
      playerVars: Record<string, number | string>;
      events: {
        onReady: () => void;
        onStateChange: (event: YouTubePlayerState) => void;
        onError: () => void;
      };
    },
  ) => YouTubePlayerInstance;
  PlayerState: { CUED: number; ENDED: number; PLAYING: number };
};

declare global {
  interface Window {
    YT?: YouTubeApi;
    onYouTubeIframeAPIReady?: () => void;
  }
}

/**
 * A YouTube Player object only gets its methods once the embedded iframe reports ready, so calling one earlier
 * (for instance Skip audio on a slow connection) throws and would take the whole Host screen down.
 */
function callYouTubePlayer<M extends keyof YouTubePlayerInstance>(player: YouTubePlayerInstance | null, method: M, ...args: Parameters<YouTubePlayerInstance[M]>): void {
  try {
    const fn = player?.[method] as ((...rest: unknown[]) => unknown) | undefined;
    if (typeof fn === 'function') fn.apply(player, args);
  } catch {
    // The embed is already torn down; there is nothing left to stop.
  }
}

let youtubeApiPromise: Promise<YouTubeApi> | undefined;

function loadYouTubeApi(): Promise<YouTubeApi> {
  if (window.YT?.Player) return Promise.resolve(window.YT);
  if (!youtubeApiPromise) {
    youtubeApiPromise = new Promise((resolve, reject) => {
      const previousCallback = window.onYouTubeIframeAPIReady;
      const timeout = window.setTimeout(() => {
        youtubeApiPromise = undefined;
        reject(new Error('Could not load the YouTube player.'));
      }, 15_000);
      window.onYouTubeIframeAPIReady = () => {
        previousCallback?.();
        window.clearTimeout(timeout);
        if (window.YT?.Player) resolve(window.YT);
        else reject(new Error('The YouTube player is unavailable.'));
      };
      if (!document.getElementById('tapquiz-youtube-api')) {
        const script = document.createElement('script');
        script.id = 'tapquiz-youtube-api';
        script.src = 'https://www.youtube.com/iframe_api';
        script.onerror = () => {
          window.clearTimeout(timeout);
          youtubeApiPromise = undefined;
          reject(new Error('Could not load the YouTube player.'));
        };
        document.head.appendChild(script);
      }
    });
  }
  return youtubeApiPromise;
}

const REPLAY_GUARD_MS = 800;
/** A pre-roll ad plays from 0:00, so a clip that starts later is only really running once the player has reached it. */
const CLIP_ENTRY_SLACK_SEC = 1.5;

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
      media.removeEventListener('error', onError);
      media.pause();
      media.removeAttribute('src');
      media.load();
      if (error) reject(error);
      else resolve();
    };
    const onReady = () => finish();
    const onError = () => finish(new Error('The media clip could not be preloaded.'));
    const onAbort = () => finish(new DOMException('Media preload was cancelled.', 'AbortError'));
    const timeout = window.setTimeout(() => finish(new Error(`Media preload timed out after ${timeoutMs / 1000} seconds.`)), timeoutMs);
    media.addEventListener('canplaythrough', onReady, { once: true });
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

export function HostMediaPlayer({ question, autoPlay = true, stopPlayback = false, onClipStarted, onClipEnded, onReplay, onAdChange, clipCommand, cinemaKey = false, onImageActivate, imageWheelZoom = false, locale }: {
  question: Question;
  locale: Locale;
  autoPlay?: boolean;
  stopPlayback?: boolean;
  /** `clipSeconds` is the length of the clip when it is known at the start (else undefined). */
  onClipStarted: (clipSeconds?: number) => void;
  onClipEnded: () => void;
  /** Called when the Host restarts the clip, so the layout can go back to the big picture. */
  onReplay?: () => void;
  /** True while a YouTube ad (or any start that takes suspiciously long) is in front of the clip; Practice stops its clock then. */
  onAdChange?: (active: boolean) => void;
  /**
   * Buzzer rounds: after a wrong answer the clip starts over or goes on. Each new `id` is one command; the first value seen on
   * mount is not run.
   */
  clipCommand?: { id: number; mode: 'restart' | 'resume' };
  /** The Host screen has a cinema mode (F key); Practice has none, so its hint leaves F out. */
  cinemaKey?: boolean;
  /** A click or tap on the picture (Host and Practice switch cinema mode with it). */
  onImageActivate?: () => void;
  /** In cinema mode a plain wheel zooms the picture; otherwise only Ctrl/⌘ + wheel does, so the page still scrolls. */
  imageWheelZoom?: boolean;
}) {
  const t = (key: TranslationKey) => translate(locale, key);
  const containerRef = useRef<HTMLDivElement>(null);
  const playerRef = useRef<YouTubePlayerInstance | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const clipEndedRef = useRef(false);
  // When the clip ended: a click or key that lands just after (the layout moves under the pointer, a remote key repeats) must not restart it.
  const clipEndedAtRef = useRef(0);
  // Callbacks and flags the embed's events read live. Parents often pass fresh arrow functions every render (Practice re-renders each
  // second while the clock runs); listing them as effect dependencies would tear the YouTube player down and rebuild it every time.
  const onClipStartedRef = useRef(onClipStarted);
  const onClipEndedRef = useRef(onClipEnded);
  const autoStartRef = useRef(false);
  onClipStartedRef.current = onClipStarted;
  onClipEndedRef.current = onClipEnded;
  autoStartRef.current = autoPlay && !stopPlayback;
  const [mediaUrl, setMediaUrl] = useState('');
  const [mimeType, setMimeType] = useState('');
  const [mediaError, setMediaError] = useState('');
  const [needsUserGesture, setNeedsUserGesture] = useState(false);
  const [youtubeReady, setYoutubeReady] = useState(false);
  const [youtubePlaying, setYoutubePlaying] = useState(false);
  const [youtubeStarted, setYoutubeStarted] = useState(false);
  // YouTube may put an ad in front of the clip. We never guess at it: until the clip really runs the embed stays
  // uncovered and clickable (so the Host can skip the ad), and the Host can reveal it again by hand mid-clip.
  const [revealPlayer, setRevealPlayer] = useState(false);
  const [clipEnded, setClipEnded] = useState(false);
  const [muted, setMuted] = useState(false);
  const [volume, setVolume] = useState(100);
  const [rate, setRate] = useState(1);
  const [captions, setCaptions] = useState(false);
  const finishClip = useCallback(() => {
    setClipEnded(true);
    clipEndedAtRef.current = Date.now();
    if (clipEndedRef.current) return;
    clipEndedRef.current = true;
    onClipEndedRef.current();
  }, []);

  useEffect(() => {
    let active = true;
    let objectUrl = '';
    clipEndedRef.current = false;
    setMediaUrl('');
    setMediaError('');
    setNeedsUserGesture(false);
    setYoutubeReady(false);
    setYoutubePlaying(false);
    setYoutubeStarted(false);
    setRevealPlayer(false);
    setClipEnded(false);
    setRate(1);
    setCaptions(false);
    if (question.audioSourceType === 'upload' && question.uploadedMediaId) {
      void getUploadedMedia(question.uploadedMediaId).then((record) => {
        if (!active) return;
        if (!record) {
          setMediaError(t('uploadedMediaMissing'));
          return;
        }
        objectUrl = URL.createObjectURL(record.blob);
        setMimeType(record.mimeType);
        setMediaUrl(objectUrl);
      }).catch(() => {
        if (!active) return;
        setMediaError(t('uploadedMediaLoadError'));
      });
    } else if (question.audioSourceType === 'url' || question.audioSourceType === 'base64') {
      setMimeType(question.audioUrl?.match(/^data:([^;,]+)/)?.[1] ?? '');
      setMediaUrl(question.audioUrl ?? '');
    }
    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [question.audioSourceType, question.audioUrl, question.uploadedMediaId]);

  useEffect(() => {
    if (question.audioSourceType !== 'youtube' || !question.youtubeVideoId || !containerRef.current) return;
    let disposed = false;
    let interval = 0;
    clipEndedRef.current = false;
    void loadYouTubeApi().then((api) => {
      if (disposed || !containerRef.current) return;
      const clipEnd = clipEndOf(question);
      playerRef.current = new api.Player(containerRef.current, {
        videoId: question.youtubeVideoId!,
        playerVars: {
          start: Math.floor(question.audioStartSec),
          ...(clipEnd !== undefined ? { end: Math.ceil(clipEnd) } : {}),
          playsinline: 1,
          // YouTube's own bar never auto-hides in a paused or covered embed, so the Host draws its own idle-hiding controls.
          controls: 0,
          disablekb: 1,
          fs: 0,
          rel: 0,
          modestbranding: 1,
          iv_load_policy: 3,
          cc_load_policy: 0,
          cc_lang_pref: locale,
          hl: locale,
        },
        events: {
          onReady: () => {
            playerRef.current?.seekTo(question.audioStartSec, true);
            try {
              setMuted(playerRef.current?.isMuted() === true);
              setVolume(playerRef.current?.getVolume() ?? 100);
            } catch {
              // Volume stays at its default when the embed cannot report it.
            }
            // Picture-only clips are silent whatever the video's own volume is.
            if (question.youtubeMode === 'video') {
              callYouTubePlayer(playerRef.current, 'mute');
              setMuted(true);
            }
            setYoutubeReady(true);
            // The Host or player just pressed a button to get here, so the browser allows sound; a blocked start leaves the play button.
            if (autoStartRef.current) callYouTubePlayer(playerRef.current, 'playVideo');
          },
          onStateChange: ({ data }) => {
            setYoutubePlaying(data === api.PlayerState.PLAYING);
            if (data !== api.PlayerState.PLAYING) {
              window.clearInterval(interval);
              interval = 0;
            }
            if (data === api.PlayerState.PLAYING) {
              if (question.youtubeMode === 'video') callYouTubePlayer(playerRef.current, 'mute');
              window.clearInterval(interval);
              let begun = false;
              const clipIsRunning = () => {
                const player = playerRef.current;
                if (!player) return false;
                // Ads report PLAYING too; a clip that starts after 0:00 is only running once the player is near its start.
                if (question.audioStartSec <= 2) return true;
                try {
                  return player.getCurrentTime() >= question.audioStartSec - CLIP_ENTRY_SLACK_SEC;
                } catch {
                  return true;
                }
              };
              const begin = () => {
                begun = true;
                setYoutubeStarted(true);
                setClipEnded(false);
                let total: number | undefined;
                try { total = playerRef.current?.getDuration(); } catch { /* length unknown */ }
                onClipStartedRef.current(clipSecondsOf(question, total));
              };
              if (clipIsRunning()) begin();
              interval = window.setInterval(() => {
                const player = playerRef.current;
                if (!begun && clipIsRunning()) begin();
                if (begun && clipEnd !== undefined && player && player.getCurrentTime() >= clipEnd) {
                  player.pauseVideo();
                  window.clearInterval(interval);
                  interval = 0;
                  finishClip();
                }
              }, 150);
            }
            if (data === api.PlayerState.ENDED) {
              window.clearInterval(interval);
              interval = 0;
              callYouTubePlayer(playerRef.current, 'pauseVideo');
              finishClip();
            }
          },
          onError: () => setMediaError(t('youtubeVideoLoadError')),
        },
      });
    }).catch(() => {
      if (!disposed) setMediaError(t('youtubeVideoLoadError'));
    });
    return () => {
      disposed = true;
      window.clearInterval(interval);
      callYouTubePlayer(playerRef.current, 'destroy');
      playerRef.current = null;
    };
  }, [question.audioSourceType, question.audioStartSec, question.audioEndSec, question.audioDurationSec, question.youtubeVideoId, question.youtubeMode, finishClip, locale]);

  const clipEnd = clipEndOf(question);
  const isYouTube = question.audioSourceType === 'youtube';
  const youtubeMode = question.youtubeMode ?? 'both';
  const video = mediaIsVideo(question, mimeType);
  const requestPlayback = () => {
    const element = audioRef.current ?? videoRef.current;
    // A clip that already reached its end restarts from the start instead of stopping again at once.
    if (element && (element.ended || (clipEnd !== undefined && element.currentTime >= clipEnd))) element.currentTime = question.audioStartSec;
    const playback = element?.play();
    if (playback) {
      void playback.then(() => setNeedsUserGesture(false)).catch(() => setNeedsUserGesture(true));
    }
  };
  const mediaElement = () => audioRef.current ?? videoRef.current;
  const replayClip = () => {
    if (Date.now() - clipEndedAtRef.current < REPLAY_GUARD_MS) return;
    onReplay?.();
    setClipEnded(false);
    if (isYouTube) {
      const player = playerRef.current;
      if (!youtubeReady || !player) return;
      try {
        player.seekTo(question.audioStartSec, true);
        player.playVideo();
      } catch {
        // The embed is not ready or already torn down.
      }
      return;
    }
    const element = mediaElement();
    if (!element) return;
    element.currentTime = question.audioStartSec;
    requestPlayback();
  };
  // From "ready" until the clip really runs: the embed loads, or an ad plays in front of it.
  const youtubeLoading = isYouTube && youtubeReady && !youtubeStarted && autoPlay && !stopPlayback && !mediaError;
  const playerOpen = youtubeLoading || (revealPlayer && !stopPlayback);
  const adActive = playerOpen;
  const onAdChangeRef = useRef(onAdChange);
  onAdChangeRef.current = onAdChange;
  useEffect(() => {
    onAdChangeRef.current?.(adActive);
    return () => onAdChangeRef.current?.(false);
  }, [adActive]);
  const toggleClip = () => {
    if (isYouTube) {
      if (!youtubeReady) return;
      if (clipEnded) replayClip();
      else callYouTubePlayer(playerRef.current, youtubePlaying ? 'pauseVideo' : 'playVideo');
      return;
    }
    const element = mediaElement();
    if (!element) return;
    if (element.paused) requestPlayback();
    else element.pause();
  };
  const seekToClipSecond = (secondsIntoClip: number) => {
    const target = question.audioStartSec + Math.max(0, secondsIntoClip);
    const limit = clipEnd !== undefined ? clipEnd - 0.1 : undefined;
    const position = limit !== undefined ? Math.min(target, limit) : target;
    if (limit !== undefined && target >= limit) {
      // Seeking to the very end finishes the clip, exactly like playing it out.
      if (isYouTube) callYouTubePlayer(playerRef.current, 'pauseVideo');
      else mediaElement()?.pause();
      finishClip();
      return;
    }
    setClipEnded(false);
    if (isYouTube) callYouTubePlayer(playerRef.current, 'seekTo', position, true);
    else if (mediaElement()) mediaElement()!.currentTime = position;
  };
  const seekByClip = (delta: number) => {
    if (isYouTube) {
      try {
        seekToClipSecond((playerRef.current?.getCurrentTime() ?? question.audioStartSec) + delta - question.audioStartSec);
      } catch {
        // The embed is not ready.
      }
      return;
    }
    const element = mediaElement();
    if (element) seekToClipSecond(element.currentTime + delta - question.audioStartSec);
  };
  const toggleMute = () => {
    if (isYouTube) {
      if (youtubeMode === 'video') return;
      callYouTubePlayer(playerRef.current, muted ? 'unMute' : 'mute');
      setMuted(!muted);
      return;
    }
    const element = mediaElement();
    if (element) element.muted = !element.muted;
  };
  const changeVolume = (next: number) => {
    callYouTubePlayer(playerRef.current, 'setVolume', next);
    if (next > 0 && muted) callYouTubePlayer(playerRef.current, 'unMute');
    setVolume(next);
    setMuted(next === 0);
  };
  const cycleRate = () => {
    let rates = PLAYBACK_RATES;
    try {
      const offered = playerRef.current?.getAvailablePlaybackRates?.();
      if (offered?.length) rates = PLAYBACK_RATES.filter((candidate) => offered.includes(candidate));
    } catch {
      // Keep the default list.
    }
    const next = rates[(rates.indexOf(rate) + 1) % rates.length] ?? 1;
    callYouTubePlayer(playerRef.current, 'setPlaybackRate', next);
    setRate(next);
  };
  const toggleCaptions = () => {
    callYouTubePlayer(playerRef.current, captions ? 'unloadModule' : 'loadModule', 'captions');
    setCaptions(!captions);
  };
  const hasClip = isYouTube ? youtubeReady : !!mediaUrl && !mediaError;
  useClipShortcuts({
    toggle: () => { if (hasClip) toggleClip(); },
    replay: () => { if (hasClip) replayClip(); },
    mute: () => { if (hasClip) toggleMute(); },
    seekBy: (delta) => { if (hasClip) seekByClip(delta); },
  });
  const lastCommandRef = useRef(clipCommand?.id);
  useEffect(() => {
    if (!clipCommand || clipCommand.id === lastCommandRef.current) return;
    lastCommandRef.current = clipCommand.id;
    if (!hasClip) return;
    setClipEnded(false);
    if (clipCommand.mode === 'restart') {
      // The Host hears the end of the restarted clip again.
      clipEndedRef.current = false;
      if (isYouTube) {
        callYouTubePlayer(playerRef.current, 'seekTo', question.audioStartSec, true);
        callYouTubePlayer(playerRef.current, 'playVideo');
        return;
      }
      const element = mediaElement();
      if (element) element.currentTime = question.audioStartSec;
    }
    if (isYouTube) callYouTubePlayer(playerRef.current, 'playVideo');
    else requestPlayback();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clipCommand?.id]);
  useEffect(() => {
    if (!stopPlayback) return;
    videoRef.current?.pause();
    audioRef.current?.pause();
    callYouTubePlayer(playerRef.current, 'pauseVideo');
  }, [stopPlayback]);

  return (
    <div className="host-media-player">
      {question.imageUrl && <ImageStage
        src={question.imageUrl}
        alt={question.imageAlt ?? ''}
        focus={question.imageFocus}
        startZoom={question.imageZoom}
        onActivate={onImageActivate}
        wheelZoom={imageWheelZoom}
        labels={{ error: t('questionImageLoadError'), retry: t('imageLoadRetry'), reset: t('imageZoomReset') }}
      />}
      {isYouTube && mediaError ? null : isYouTube ? (
        <>
          <div className={`youtube-player is-mode-${youtubeMode}${youtubePlaying ? ' is-playing' : ''}${playerOpen ? ' is-open' : ''}`} data-clip-mode={youtubeMode}>
            <div ref={containerRef} />
            {youtubeMode === 'audio' && !playerOpen && (
              // Sound-only clips keep the embed running behind an opaque cover, so the picture never gives the answer away.
              <div className="youtube-audio-cover" aria-hidden="true">
                <Icon name="musicNote" size="2.4em" />
                <span className="youtube-audio-bars"><i /><i /><i /><i /><i /></span>
              </div>
            )}
            {youtubeReady && (
              <YouTubeIdleControls
                playerRef={playerRef}
                playing={youtubePlaying}
                ended={clipEnded}
                clipStart={question.audioStartSec}
                clipEnd={clipEnd}
                onToggle={toggleClip}
                onReplay={replayClip}
                onSeek={seekToClipSecond}
                extras={{
                  muted, volume, rate, captions, silent: youtubeMode === 'video',
                  onToggleMute: toggleMute, onVolume: changeVolume, onCycleRate: cycleRate, onToggleCaptions: toggleCaptions,
                  labels: { mute: t('mediaMute'), unmute: t('mediaUnmute'), volume: t('mediaVolume'), speed: t('mediaSpeed'), captions: t('mediaCaptions') },
                }}
                labels={{ play: t('mediaPlayClip'), pause: t('mediaPauseClip'), replay: t('mediaReplayClip'), finished: t('mediaClipFinished'), progress: t('mediaClipProgress') }}
              />
            )}
          </div>
          {youtubeLoading && <div className="youtube-loading-hint" role="status">{t('youtubeLoadingHint')}</div>}
          {youtubeStarted && !clipEnded && !stopPlayback && (
            <button type="button" className="button button-quiet youtube-reveal-toggle" aria-pressed={revealPlayer} onClick={() => setRevealPlayer(!revealPlayer)}>
              {t(revealPlayer ? 'youtubeHidePlayer' : 'youtubeRevealPlayer')}
            </button>
          )}
          {youtubeReady && !stopPlayback && !youtubeStarted && youtubeMode !== 'video' && <button className="button button-quiet" onClick={() => callYouTubePlayer(playerRef.current, 'playVideo')}>{t('enableSound')}</button>}
          {youtubeReady && <MediaClipActions ended={clipEnded} finishedLabel={t('mediaClipFinished')} replayLabel={t('mediaReplayClip')} hint={t(cinemaKey ? 'mediaShortcutsHintCinema' : 'mediaShortcutsHint')} />}
        </>
      ) : mediaUrl ? (
        video ? (
          <video
            ref={videoRef}
            src={mediaUrl}
            controls
            preload="auto"
            onLoadedMetadata={(event) => { event.currentTarget.currentTime = question.audioStartSec; }}
            onCanPlay={autoPlay && !stopPlayback ? requestPlayback : undefined}
            onPlay={(event) => { setNeedsUserGesture(false); setClipEnded(false); onClipStarted(clipSecondsOf(question, event.currentTarget.duration)); }}
            onTimeUpdate={(event) => {
              if (clipEnd !== undefined && event.currentTarget.currentTime >= clipEnd) {
                event.currentTarget.pause();
                finishClip();
              }
            }}
            onEnded={finishClip}
            onError={() => setMediaError(t('mediaLoadError'))}
          />
        ) : (
          <audio
            ref={audioRef}
            src={mediaUrl}
            controls
            preload="auto"
            onLoadedMetadata={(event) => { event.currentTarget.currentTime = question.audioStartSec; }}
            onCanPlay={autoPlay && !stopPlayback ? requestPlayback : undefined}
            onPlay={(event) => { setNeedsUserGesture(false); setClipEnded(false); onClipStarted(clipSecondsOf(question, event.currentTarget.duration)); }}
            onTimeUpdate={(event) => {
              if (clipEnd !== undefined && event.currentTarget.currentTime >= clipEnd) {
                event.currentTarget.pause();
                finishClip();
              }
            }}
            onEnded={finishClip}
            onError={() => setMediaError(t('audioLoadError'))}
          />
        )
      ) : question.audioSourceType === 'upload' ? (
        mediaError || !question.uploadedMediaId
          ? <p className="media-error">{mediaError || t('noMediaForQuestion')}</p>
          // The file is read from the browser's storage; until it arrives this is loading, not an error.
          : <p className="media-loading" role="status">{t('mediaLoading')}</p>
      ) : null}
      {!isYouTube && mediaUrl && !mediaError && <MediaClipActions ended={clipEnded} onReplay={replayClip} replayLabel={t('mediaReplayClip')} finishedLabel={t('mediaClipFinished')} hint={t(cinemaKey ? 'mediaShortcutsHintCinema' : 'mediaShortcutsHint')} />}
      {(needsUserGesture || (!autoPlay && !isYouTube)) && !stopPlayback && <button className="button button-quiet" onClick={requestPlayback}>{t('enableSound')}</button>}
      {mediaError && question.audioSourceType !== 'upload' && <p className="media-error" role="status">{mediaError}</p>}
    </div>
  );
}
