import { useEffect, useRef } from 'react';
import { playSound } from './sfx';

function vibrate(pattern: number | number[]) {
  if ('vibrate' in navigator) navigator.vibrate?.(pattern);
}

/**
 * Ticks once per second during the last five seconds of a running question; optionally buzzes when time is up.
 * `haptics` adds the same beats as vibration (a short tap per second, a firmer one for the last two seconds, a long
 * buzz when time is up) on a phone; callers pass the Haptics setting and leave it off once the Player has answered.
 */
export function useCountdownSound(countdown: number, running: boolean, options: { timeUp?: boolean; haptics?: boolean } = {}): void {
  const previous = useRef<number | null>(null);
  useEffect(() => {
    if (!running) { previous.current = null; return; }
    if (previous.current !== null && previous.current !== countdown) {
      if (countdown >= 1 && countdown <= 5) {
        playSound('tick');
        if (options.haptics) vibrate(countdown <= 2 ? 40 : 18);
      } else if (countdown === 0) {
        if (options.timeUp) playSound('timeUp');
        if (options.haptics) vibrate([160, 70, 160]);
      }
    }
    previous.current = countdown;
  }, [countdown, running]);
}
