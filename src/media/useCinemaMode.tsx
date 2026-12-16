import { useEffect, useRef, useState } from 'react';
import { eventBelongsToOtherControl } from './mediaClip';
import { Icon } from '../ui/Icon';

/**
 * Cinema mode for question media (Host and Practice): while a video or clip plays the media takes the whole stage and
 * the answers wait; the Host can switch with the button or the F key. `defaultValue` is what applies until the
 * Host chose; a choice belongs to one question (`questionKey`).
 */
export function useCinemaMode({ enabled, questionKey, defaultValue }: { enabled: boolean; questionKey: string | number; defaultValue: boolean }) {
  const [choice, setChoice] = useState<{ key: string | number; value: boolean } | null>(null);
  const cinema = enabled && (choice?.key === questionKey ? choice.value : defaultValue);
  const setCinema = (value: boolean) => setChoice({ key: questionKey, value });
  const toggle = useRef<() => void>(() => undefined);
  toggle.current = () => setCinema(!cinema);
  const cinemaNow = useRef(cinema);
  cinemaNow.current = cinema;
  const setChoiceRef = useRef(setCinema);
  setChoiceRef.current = setCinema;
  useEffect(() => {
    if (!enabled) return undefined;
    const onKey = (event: KeyboardEvent) => {
      if ((event.code !== 'KeyF' && event.code !== 'Escape') || event.repeat || event.ctrlKey || event.metaKey || event.altKey || event.defaultPrevented) return;
      if (eventBelongsToOtherControl(event, true)) return;
      if (event.code === 'Escape' && !cinemaNow.current) return;
      event.preventDefault();
      if (event.code === 'Escape') setChoiceRef.current(false); else toggle.current();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [enabled]);
  return { cinema, setCinema };
}

export function CinemaToggle({ cinema, onChange, cinemaLabel, answersLabel }: { cinema: boolean; onChange: (value: boolean) => void; cinemaLabel: string; answersLabel: string }) {
  return (
    <button type="button" className="button button-quiet cinema-toggle" aria-pressed={cinema} onClick={() => onChange(!cinema)}>
      <Icon name={cinema ? 'fullscreenExit' : 'fullscreen'} /> {cinema ? answersLabel : cinemaLabel} <kbd>F</kbd>
    </button>
  );
}
