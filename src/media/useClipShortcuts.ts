import { useEffect, useRef, type MouseEvent } from 'react';
import { eventBelongsToOtherControl } from './mediaClip';

const SEEK_STEP_SEC = 5;

/**
 * A media button pressed with the pointer must not keep the focus: the next Space is meant for the clip, not for pressing that
 * button again. Keyboard users who tab to the button still activate it with Space.
 */
export function pressWithoutFocus(event: MouseEvent): void {
  if (!(event.target as Element).closest('button')) return;
  event.preventDefault();
  (document.activeElement as HTMLElement | null)?.blur();
}

type ClipShortcuts = { toggle: () => void; replay: () => void; mute: () => void; seekBy: (seconds: number) => void };

/**
 * Space pauses or resumes the clip, R replays it, M mutes and the arrow keys seek 5 s, like a media player. Space leaves focused buttons and links alone
 * (it activates them), and neither key fires while typing or while a dialog is open.
 */
export function useClipShortcuts(shortcuts: ClipShortcuts): void {
  const latest = useRef(shortcuts);
  latest.current = shortcuts;
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.repeat || event.ctrlKey || event.metaKey || event.altKey) return;
      if (event.code === 'Space') {
        if (eventBelongsToOtherControl(event, false)) return;
        event.preventDefault();
        latest.current.toggle();
      } else if (event.code === 'KeyR' || event.code === 'KeyM' || event.code === 'ArrowLeft' || event.code === 'ArrowRight') {
        if (eventBelongsToOtherControl(event, true)) return;
        event.preventDefault();
        if (event.code === 'KeyR') latest.current.replay();
        else if (event.code === 'KeyM') latest.current.mute();
        else latest.current.seekBy(event.code === 'ArrowLeft' ? -SEEK_STEP_SEC : SEEK_STEP_SEC);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
}
