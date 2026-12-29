import { useEffect, useReducer } from 'react';
import { readySecondsLeft } from '../round/getReady';

/** Whole seconds of the "get ready" countdown left on the Host's clock (`offset` = the Host's clock minus this device's); 0 once the question runs. */
export function useGetReadySeconds(snapshot: { phase?: string; startTime?: number; pausedAt?: number }, offset: () => number = () => 0): number {
  const { phase, startTime, pausedAt } = snapshot;
  // Counted while rendering: a copy kept in state lags one render behind a new question, which then shows before its countdown.
  const secondsNow = () => readySecondsLeft({ phase, startTime, pausedAt }, Date.now() + offset());
  const seconds = secondsNow();
  const [, rerender] = useReducer((ticks: number) => ticks + 1, 0);
  useEffect(() => {
    if (seconds === 0) return undefined;
    const interval = window.setInterval(() => { if (secondsNow() !== seconds) rerender(); }, 100);
    return () => window.clearInterval(interval);
  }, [seconds, startTime, phase, pausedAt]);
  return seconds;
}

/** The 3-2-1 shown instead of the question until it opens: same on the Host screen and on the phones. */
/** `heading` is `h1` where the countdown is the whole screen (a phone), so that the screen has its page heading. */
export function GetReady({ seconds, title, caption, className = '', heading: Heading = 'h2' }: { seconds: number; title: string; caption: string; className?: string; heading?: 'h1' | 'h2' }) {
  return (
    <div className={`get-ready ${className}`} role="status" data-get-ready={seconds}>
      <p className="eyebrow">{caption}</p>
      <Heading className="get-ready-title">{title}</Heading>
      <strong className="get-ready-count" key={seconds} aria-label={String(seconds)}>{seconds}</strong>
    </div>
  );
}
