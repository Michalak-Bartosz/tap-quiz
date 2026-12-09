import { useCallback, useEffect, useRef, useState, type MutableRefObject, type PointerEvent } from 'react';
import type { YouTubePlayerInstance } from './HostMediaPlayer';

const IDLE_HIDE_MS = 2500;

/**
 * Host-drawn controls over a chromeless YouTube embed. Like YouTube's own player they show on pointer or keyboard
 * activity and fade out after a short idle while the clip plays; a paused clip keeps them visible.
 */
export function YouTubeIdleControls({ playerRef, playing, clipStart, clipEnd, playLabel, pauseLabel }: {
  playerRef: MutableRefObject<YouTubePlayerInstance | null>;
  playing: boolean;
  clipStart: number;
  clipEnd?: number;
  playLabel: string;
  pauseLabel: string;
}) {
  const [active, setActive] = useState(true);
  const [progress, setProgress] = useState(0);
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
    if (!playing) return;
    const id = window.setInterval(() => {
      try {
        const player = playerRef.current;
        if (!player || typeof player.getCurrentTime !== 'function') return;
        const end = clipEnd ?? player.getDuration();
        const span = end - clipStart;
        if (span > 0) setProgress(Math.min(1, Math.max(0, (player.getCurrentTime() - clipStart) / span)));
      } catch {
        // The embed is being torn down.
      }
    }, 250);
    return () => window.clearInterval(id);
  }, [playing, playerRef, clipStart, clipEnd]);

  const toggle = () => {
    const player = playerRef.current;
    if (!player) return;
    try {
      if (playing) player.pauseVideo();
      else player.playVideo();
    } catch {
      // Not ready yet.
    }
    wake();
  };

  const onPointer = (event: PointerEvent) => {
    if (event.pointerType === 'mouse' && event.type === 'pointerleave') return;
    wake();
  };

  return (
    <div
      className={`youtube-controls${active || !playing ? ' is-active' : ''}`}
      onPointerMove={onPointer}
      onPointerDown={onPointer}
      onFocusCapture={wake}
    >
      <button type="button" className="youtube-controls-surface" tabIndex={-1} aria-hidden="true" onClick={toggle} />
      <div className="youtube-controls-bar">
        <button type="button" className="youtube-controls-toggle" onClick={toggle} aria-label={playing ? pauseLabel : playLabel}>
          {playing ? '❚❚' : '▶'}
        </button>
        <div className="youtube-controls-progress" aria-hidden="true"><span style={{ width: `${progress * 100}%` }} /></div>
      </div>
    </div>
  );
}
