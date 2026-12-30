import { useCallback, useEffect, useRef, useState } from 'react';
import { loadYouTubeApi, loadSoundCloud, callYouTubePlayer, type YouTubePlayerInstance } from '../media/youtubeApi';
import { Icon } from '../ui/Icon';
import { InfoTip } from '../ui/InfoTip';
import { ClipSlider } from './ClipSlider';
import type { ClipPart, ClipRange } from './clipRange';
import type { EditorText } from './editorText';

type TrimSource =
  | { kind: 'file'; url: string; video: boolean; label?: string }
  | { kind: 'youtube'; videoId: string }
  | { kind: 'soundcloud'; track: string };

type Props = {
  source: TrimSource;
  start: number;
  end: number | undefined;
  tx: EditorText;
  onRange: (part: ClipPart, range: ClipRange) => void;
};

type Playback = {
  now: () => number;
  /** 0 or not finite while the player cannot tell. */
  duration: () => number;
  play: (from: number) => void;
  pause: () => void;
  /** Stands at a moment without playing, to see and check it. */
  show: (at: number, settled: boolean) => void;
};

const POLL_MS = 100;
const YOUTUBE_PAUSED = 2;
/** Playing, paused and buffering: a seek in any other state would start the video. */
const SEEKABLE = [1, YOUTUBE_PAUSED, 3];

/**
 * The recording itself, to find the fragment by ear: listen, and pull the handles to where it starts and ends.
 * Key it by the source, so another recording starts from a clean state.
 */
export function ClipTrimmer({ source, start, end, tx, onRange }: Props) {
  const playback = useRef<Playback | null>(null);
  const host = useRef<HTMLDivElement>(null);
  const startAt = useRef(start);
  startAt.current = start;
  const [open, setOpen] = useState(false);
  const [ready, setReady] = useState(false);
  const [previewing, setPreviewing] = useState(false);
  const [failed, setFailed] = useState<'' | 'error' | 'offline'>('');
  /** Counts the reloads after the connection came back. */
  const [round, setRound] = useState(0);
  const [now, setNow] = useState(0);
  const [duration, setDuration] = useState(0);
  const measure = useCallback(() => {
    const length = playback.current?.duration() ?? 0;
    if (Number.isFinite(length) && length > 0) setDuration(length);
  }, []);
  const soundcloud = source.kind === 'soundcloud';
  const videoId = source.kind === 'youtube' ? source.videoId : source.kind === 'soundcloud' ? source.track : '';
  // Offline, a recording on the web says nothing about its link.
  const remote = source.kind !== 'file' || /^https?:/i.test(source.url);
  const fail = useCallback(() => setFailed(remote && !navigator.onLine ? 'offline' : 'error'), [remote]);

  useEffect(() => {
    if (failed !== 'offline') return undefined;
    const retry = () => { setFailed(''); setReady(false); setRound((value) => value + 1); };
    window.addEventListener('online', retry);
    return () => window.removeEventListener('online', retry);
  }, [failed]);

  // YouTube and SoundCloud are loaded only when the author asks: every question opened would otherwise call them.
  useEffect(() => {
    const box = host.current;
    if (!open || !videoId || !box) return undefined;
    let disposed = false;
    let player: YouTubePlayerInstance | null = null;
    let state = -1;
    const target = box.appendChild(document.createElement('div'));
    (soundcloud ? loadSoundCloud() : loadYouTubeApi()).then((api) => {
      if (disposed) return;
      player = new api.Player(target, {
        videoId,
        playerVars: { playsinline: 1, rel: 0, start: Math.floor(startAt.current) },
        events: {
          onReady: () => {
            const current = player!;
            playback.current = {
              now: () => { try { return current.getCurrentTime() || 0; } catch { return 0; } },
              duration: () => { try { return current.getDuration() || 0; } catch { return 0; } },
              play: (from) => { callYouTubePlayer(current, 'seekTo', from, true); callYouTubePlayer(current, 'playVideo'); },
              pause: () => callYouTubePlayer(current, 'pauseVideo'),
              show: (at, settled) => {
                if (!SEEKABLE.includes(state)) return;
                callYouTubePlayer(current, 'pauseVideo');
                if (settled) callYouTubePlayer(current, 'seekTo', at, true);
              },
            };
            setReady(true);
            measure();
          },
          onStateChange: ({ data }) => { state = data; if (data === api.PlayerState.ENDED || data === YOUTUBE_PAUSED) setPreviewing(false); },
          onError: fail,
        },
      });
    }).catch(() => { if (!disposed) fail(); });
    return () => {
      disposed = true;
      playback.current = null;
      callYouTubePlayer(player, 'destroy');
      box.replaceChildren();
    };
  }, [open, videoId, soundcloud, round, fail, measure]);

  // The embed reports no position by itself, and a fragment has to stop on time.
  useEffect(() => {
    if (!ready || (source.kind === 'file' && !previewing)) return undefined;
    const timer = window.setInterval(() => {
      const at = playback.current?.now() ?? 0;
      setNow(at);
      measure();
      if (previewing && end !== undefined && at >= end) {
        playback.current?.pause();
        setPreviewing(false);
      }
    }, POLL_MS);
    return () => window.clearInterval(timer);
  }, [ready, previewing, end, source.kind, measure]);

  const media = (element: HTMLMediaElement | null) => {
    playback.current = element && {
      now: () => element.currentTime,
      duration: () => element.duration,
      show: (at) => { element.pause(); element.currentTime = at; },
      play: (from) => { element.currentTime = from; void element.play().catch(() => setPreviewing(false)); },
      pause: () => element.pause(),
    };
  };
  const mediaEvents = {
    onLoadedMetadata: () => { setReady(true); measure(); },
    onDurationChange: measure,
    onTimeUpdate: () => setNow(playback.current?.now() ?? 0),
    onPause: () => setPreviewing(false),
    onError: fail,
  };

  const preview = () => {
    if (previewing) playback.current?.pause();
    else playback.current?.play(start);
    setPreviewing(!previewing);
  };
  const show = (at: number, settled: boolean) => {
    setPreviewing(false);
    playback.current?.show(at, settled);
  };

  return (
    <div className="clip-trimmer">
      {source.kind === 'file' && (source.video
        ? <video key={round} className="media-preview-player" ref={media} src={source.url} controls preload="metadata" aria-label={source.label} {...mediaEvents} />
        : <audio key={round} className="media-preview-player" ref={media} src={source.url} controls preload="metadata" aria-label={source.label} {...mediaEvents} />)}
      {source.kind !== 'file' && (open
        ? <div className={`clip-trimmer-embed${soundcloud ? ' is-soundcloud' : ''}`} ref={host} />
        : source.kind === 'youtube' ? (
          <button type="button" className="clip-trimmer-open" onClick={() => setOpen(true)}>
            <img className="youtube-thumb" src={`https://i.ytimg.com/vi/${source.videoId}/mqdefault.jpg`} alt="" />
            <span><Icon name="playArrow" /> {tx('trimOpen')}</span>
          </button>
        ) : <button type="button" className="button button-quiet" onClick={() => setOpen(true)}><Icon name="playArrow" size="1em" /> {tx('trimOpen')}</button>)}
      {failed && <small className="form-error" role="alert">{tx(failed === 'offline' ? 'trimOfflineError' : source.kind === 'file' ? 'trimLinkError' : soundcloud ? 'trimTrackError' : 'trimVideoError')}</small>}
      {ready && !failed && <>
        {duration > 0 && <ClipSlider duration={duration} start={start} end={end} now={now} tx={tx} onChange={onRange} onSeek={show} />}
        <div className="clip-trimmer-actions">
          <button type="button" className="button button-quiet" onClick={preview}><Icon name={previewing ? 'pause' : 'playArrow'} size="1em" /> {tx(previewing ? 'trimStop' : 'trimPlay')}</button>
          {duration > 0 && <InfoTip text={tx('trimSliderTip')} />}
        </div>
      </>}
    </div>
  );
}
