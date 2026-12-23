import { useCallback, useEffect, useRef, useState, type CSSProperties, type MutableRefObject, type PointerEvent } from 'react';
import type { YouTubePlayerInstance } from './youtubeApi';
import { formatClock } from './mediaClip';
import { Icon } from '../ui/Icon';

const IDLE_HIDE_MS = 2500;
/** YouTube paints its own title, pause button and logo for the first moments of playback, even with controls=0. */
const SETTLE_MS = 3200;

export type ClipExtras = {
  muted: boolean;
  volume: number;
  rate: number;
  captions: boolean;
  /** Picture-only clips are always muted, so the sound controls stay out. */
  silent?: boolean;
  onToggleMute: () => void;
  onVolume: (volume: number) => void;
  onCycleRate: () => void;
  onToggleCaptions: () => void;
  labels: { mute: string; unmute: string; volume: string; speed: string; captions: string };
};

export type YouTubeControlLabels = { play: string; pause: string; replay: string; finished: string; progress: string };


/**
 * Host-drawn controls over a chromeless YouTube embed. They show on pointer or keyboard activity and fade out after a
 * short idle while the clip plays; a paused or finished clip keeps them visible. Progress and time describe the clip
 * only (start..end), never the whole video. When the clip is over a panel covers the embed so no YouTube end screen shows.
 */
export function YouTubeIdleControls({ playerRef, playing, ended, clipStart, clipEnd, onToggle, onReplay, onSeek, extras, labels }: {
  playerRef: MutableRefObject<YouTubePlayerInstance | null>;
  playing: boolean;
  ended: boolean;
  clipStart: number;
  clipEnd?: number;
  onToggle: () => void;
  onReplay: () => void;
  onSeek: (secondsIntoClip: number) => void;
  extras: ClipExtras;
  labels: YouTubeControlLabels;
}) {
  const [active, setActive] = useState(true);
  const [position, setPosition] = useState({ elapsed: 0, span: clipEnd !== undefined ? clipEnd - clipStart : 0 });
  const [settling, setSettling] = useState(false);
  const timer = useRef(0);

  const wake = useCallback(() => {
    setActive(true);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setActive(false), IDLE_HIDE_MS);
  }, []);

  useEffect(() => {
    if (playing) wake();
    else {
      window.clearTimeout(timer.current);
      setActive(true);
    }
    return () => window.clearTimeout(timer.current);
  }, [playing, wake]);

  useEffect(() => {
    if (!playing) {
      setSettling(false);
      return undefined;
    }
    setSettling(true);
    const id = window.setTimeout(() => setSettling(false), SETTLE_MS);
    return () => window.clearTimeout(id);
  }, [playing]);

  useEffect(() => {
    const sync = () => {
      try {
        const player = playerRef.current;
        if (!player || typeof player.getCurrentTime !== 'function') return;
        const end = clipEnd ?? player.getDuration();
        const span = Math.max(0, end - clipStart);
        const elapsed = ended ? span : Math.min(span || Infinity, Math.max(0, player.getCurrentTime() - clipStart));
        setPosition((previous) => previous.span === span && ((!ended && Math.abs(previous.elapsed - elapsed) < 0.2) || previous.elapsed === elapsed) ? previous : { elapsed, span });
      } catch {
        // The embed is being torn down.
      }
    };
    sync();
    if (!playing) return undefined;
    const id = window.setInterval(sync, 250);
    return () => window.clearInterval(id);
  }, [playing, ended, playerRef, clipStart, clipEnd]);

  const onPointer = (event: PointerEvent) => {
    if (event.pointerType === 'mouse' && event.type === 'pointerleave') return;
    wake();
  };
  const press = (action: () => void) => () => { action(); wake(); };
  const progress = position.span > 0 ? Math.min(1, position.elapsed / position.span) : 0;
  const mainLabel = ended ? labels.replay : playing ? labels.pause : labels.play;
  const mainAction = ended ? onReplay : onToggle;

  return (
    <div
      className={`youtube-controls${active || !playing ? ' is-active' : ''}${ended ? ' is-ended' : ''}${playing ? ' is-playing' : ''}${!playing || settling ? ' is-veiled' : ''}`}
      onPointerMove={onPointer}
      onPointerDown={onPointer}
      onFocusCapture={wake}
    >
      <div className="youtube-controls-veil" aria-hidden="true" />
      <button type="button" className="youtube-controls-surface" tabIndex={-1} aria-hidden="true" onClick={press(mainAction)} />
      {!playing && (
        <div className="youtube-controls-center" aria-hidden={ended ? undefined : true}>
          {ended && <span className="youtube-controls-finished">{labels.finished}</span>}
          <button type="button" className="youtube-controls-big" tabIndex={ended ? 0 : -1} aria-label={mainLabel} onClick={press(mainAction)}>
            <Icon name={ended ? 'replay' : 'playArrow'} size="1.6em" />
          </button>
        </div>
      )}
      <div className="youtube-controls-bar">
        <button type="button" className="youtube-controls-button" onClick={press(ended ? onReplay : onToggle)} aria-label={mainLabel} title={mainLabel}>
          <Icon name={ended ? 'replay' : playing ? 'pause' : 'playArrow'} size="1.35em" />
        </button>
        <span className="youtube-controls-time" aria-hidden="true">
          {formatClock(position.elapsed)}{position.span > 0 && <span className="youtube-controls-total"> / {formatClock(position.span)}</span>}
        </span>
        <input
          type="range"
          className="youtube-controls-seek"
          aria-label={labels.progress}
          min={0}
          max={Math.max(position.span, 0.1)}
          step={0.1}
          value={Math.min(position.elapsed, Math.max(position.span, 0.1))}
          disabled={position.span <= 0}
          aria-valuetext={position.span > 0 ? `${formatClock(position.elapsed)} / ${formatClock(position.span)}` : formatClock(position.elapsed)}
          style={{ '--seek-progress': `${progress * 100}%` } as CSSProperties}
          onChange={(event) => {
            const seconds = Number(event.currentTarget.value);
            setPosition((previous) => ({ ...previous, elapsed: seconds }));
            onSeek(seconds);
            wake();
          }}
        />
        {!extras.silent && <div className="youtube-controls-volume">
          <button type="button" className="youtube-controls-button" onClick={press(extras.onToggleMute)} aria-pressed={extras.muted}
            aria-label={extras.muted ? extras.labels.unmute : extras.labels.mute} title={extras.muted ? extras.labels.unmute : extras.labels.mute}>
            <Icon name={extras.muted || extras.volume === 0 ? 'volumeOff' : 'volumeUp'} size="1.35em" />
          </button>
          <input type="range" className="youtube-controls-seek youtube-controls-level" min={0} max={100} step={5}
            value={extras.muted ? 0 : extras.volume} aria-label={extras.labels.volume}
            style={{ '--seek-progress': `${extras.muted ? 0 : extras.volume}%` } as CSSProperties}
            onChange={(event) => { extras.onVolume(Number(event.currentTarget.value)); wake(); }} />
        </div>}
        <button type="button" className="youtube-controls-button youtube-controls-speed" onClick={press(extras.onCycleRate)}
          aria-label={`${extras.labels.speed}: ${extras.rate}×`} title={extras.labels.speed}>{extras.rate}×</button>
        <button type="button" className="youtube-controls-button youtube-controls-cc" onClick={press(extras.onToggleCaptions)}
          aria-pressed={extras.captions} aria-label={`CC: ${extras.labels.captions}`} title={extras.labels.captions}>CC</button>
        {!ended && (
          <button type="button" className="youtube-controls-button" onClick={press(onReplay)} aria-label={labels.replay} title={labels.replay}>
            <Icon name="replay" size="1.25em" />
          </button>
        )}
      </div>
    </div>
  );
}
