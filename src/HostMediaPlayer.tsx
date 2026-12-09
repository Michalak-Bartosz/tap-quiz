import { useCallback, useEffect, useRef, useState } from 'react';
import type { Question } from './domain';
import { translate, type Locale } from './i18n';
import { getUploadedMedia } from './media';
import { YouTubeIdleControls } from './YouTubeIdleControls';
import './styles/youtube-controls.css';

type YouTubePlayerState = { data: number };
export type YouTubePlayerInstance = {
  destroy: () => void;
  cueVideoById: (videoId: string, startSeconds?: number) => void;
  getCurrentTime: () => number;
  getDuration: () => number;
  pauseVideo: () => void;
  playVideo: () => void;
  seekTo: (seconds: number, allowSeekAhead: boolean) => void;
};
type YouTubeApi = {
  Player: new (
    element: HTMLElement,
    options: {
      videoId: string;
      playerVars: Record<string, number>;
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
function callYouTubePlayer(player: YouTubePlayerInstance | null, method: 'destroy' | 'pauseVideo' | 'playVideo'): void {
  try {
    if (typeof player?.[method] === 'function') player[method]();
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

function mediaIsVideo(question: Question, mimeType?: string): boolean {
  if (mimeType?.startsWith('video/')) return true;
  const source = question.audioUrl ?? question.uploadedMediaName ?? '';
  return /\.(mp4|webm)(?:$|[?#])/i.test(source);
}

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
      container.style.cssText = 'position:fixed;left:-10000px;top:0;width:1px;height:1px;overflow:hidden';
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

export function HostMediaPlayer({ question, autoPlay = true, stopPlayback = false, onClipStarted, onClipEnded, locale }: {
  question: Question;
  locale: Locale;
  autoPlay?: boolean;
  stopPlayback?: boolean;
  onClipStarted: () => void;
  onClipEnded: () => void;
}) {
  const t = (key: 'questionImageLoadError' | 'youtubeVideoLoadError' | 'mediaLoadError' | 'audioLoadError' | 'noMediaForQuestion' | 'enableSound' | 'mediaPlayClip' | 'mediaPauseClip' | 'uploadedMediaMissing' | 'uploadedMediaLoadError') => translate(locale, key);
  const containerRef = useRef<HTMLDivElement>(null);
  const playerRef = useRef<YouTubePlayerInstance | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const clipEndedRef = useRef(false);
  const [mediaUrl, setMediaUrl] = useState('');
  const [mimeType, setMimeType] = useState('');
  const [mediaError, setMediaError] = useState('');
  const [imageError, setImageError] = useState(false);
  const [needsUserGesture, setNeedsUserGesture] = useState(false);
  const [youtubeReady, setYoutubeReady] = useState(false);
  const [youtubePlaying, setYoutubePlaying] = useState(false);
  const finishClip = useCallback(() => {
    if (clipEndedRef.current) return;
    clipEndedRef.current = true;
    onClipEnded();
  }, [onClipEnded]);

  useEffect(() => {
    let active = true;
    let objectUrl = '';
    clipEndedRef.current = false;
    setMediaUrl('');
    setMediaError('');
    setImageError(false);
    setNeedsUserGesture(false);
    setYoutubeReady(false);
    setYoutubePlaying(false);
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
      const clipEnd = question.audioEndSec ??
        (question.audioDurationSec !== undefined ? question.audioStartSec + question.audioDurationSec : undefined);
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
        },
        events: {
          onReady: () => {
            playerRef.current?.seekTo(question.audioStartSec, true);
            setYoutubeReady(true);
          },
          onStateChange: ({ data }) => {
            setYoutubePlaying(data === api.PlayerState.PLAYING);
            if (data !== api.PlayerState.PLAYING) {
              window.clearInterval(interval);
              interval = 0;
            }
            if (data === api.PlayerState.PLAYING) {
              onClipStarted();
              window.clearInterval(interval);
              interval = window.setInterval(() => {
                const player = playerRef.current;
                if (clipEnd !== undefined && player && player.getCurrentTime() >= clipEnd) {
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
  }, [question.audioSourceType, question.audioStartSec, question.audioEndSec, question.audioDurationSec, question.youtubeVideoId, finishClip, onClipStarted, locale]);

  const clipEnd = question.audioEndSec ??
    (question.audioDurationSec !== undefined ? question.audioStartSec + question.audioDurationSec : undefined);
  const isYouTube = question.audioSourceType === 'youtube';
  const video = mediaIsVideo(question, mimeType);
  const requestPlayback = () => {
    const playback = (audioRef.current ?? videoRef.current)?.play();
    if (playback) {
      void playback.then(() => setNeedsUserGesture(false)).catch(() => setNeedsUserGesture(true));
    }
  };
  useEffect(() => {
    if (!stopPlayback) return;
    videoRef.current?.pause();
    audioRef.current?.pause();
    callYouTubePlayer(playerRef.current, 'pauseVideo');
  }, [stopPlayback]);

  return (
    <div className="host-media-player">
      {question.imageUrl && !imageError && <img className="host-question-image" src={question.imageUrl} alt="" onError={() => setImageError(true)} />}
      {question.imageUrl && imageError && <div className="media-error" role="status">{t('questionImageLoadError')}</div>}
      {isYouTube ? (
        <>
          <div className="youtube-player">
            <div ref={containerRef} />
            {youtubeReady && (
              <YouTubeIdleControls
                playerRef={playerRef}
                playing={youtubePlaying && !stopPlayback}
                clipStart={question.audioStartSec}
                clipEnd={clipEnd}
                playLabel={t('mediaPlayClip')}
                pauseLabel={t('mediaPauseClip')}
              />
            )}
          </div>
          {youtubeReady && !stopPlayback && <button className="button button-quiet" onClick={() => callYouTubePlayer(playerRef.current, 'playVideo')}>{t('enableSound')}</button>}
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
            onPlay={() => { setNeedsUserGesture(false); onClipStarted(); }}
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
            onPlay={() => { setNeedsUserGesture(false); onClipStarted(); }}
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
        <p className="media-error">{mediaError || t('noMediaForQuestion')}</p>
      ) : null}
      {(needsUserGesture || (!autoPlay && !isYouTube)) && !stopPlayback && <button className="button button-quiet" onClick={requestPlayback}>{t('enableSound')}</button>}
      {mediaError && question.audioSourceType !== 'upload' && <p className="media-error" role="status">{mediaError}</p>}
    </div>
  );
}
