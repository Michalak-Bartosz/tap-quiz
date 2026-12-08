import { useEffect, useRef } from 'react';
import { playSound } from './sfx';

/** Ticks once per second during the last five seconds of a running question; optionally buzzes when time is up. */
export function useCountdownSound(countdown: number, running: boolean, options: { timeUp?: boolean } = {}): void {
  const previous = useRef<number | null>(null);
  useEffect(() => {
    if (!running) { previous.current = null; return; }
    if (previous.current !== null && previous.current !== countdown) {
      if (countdown >= 1 && countdown <= 5) playSound('tick');
      else if (countdown === 0 && options.timeUp) playSound('timeUp');
    }
    previous.current = countdown;
  }, [countdown, running]);
}
