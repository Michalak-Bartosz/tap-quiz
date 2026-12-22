import { useEffect, useState } from 'react';
import { readySecondsLeft } from '../round/getReady';

/** Whole seconds of the "get ready" countdown left on the Host's clock (`offset` = the Host's clock minus this device's); 0 once the question runs. */
export function useGetReadySeconds(snapshot: { phase?: string; startTime?: number }, offset: () => number = () => 0): number {
  const [seconds, setSeconds] = useState(() => readySecondsLeft(snapshot, Date.now() + offset()));
  const startTime = snapshot.startTime;
  const phase = snapshot.phase;
  useEffect(() => {
    const update = () => setSeconds(readySecondsLeft({ phase, startTime }, Date.now() + offset()));
    update();
    if (startTime === undefined || startTime + offset() <= Date.now()) return undefined;
    const interval = window.setInterval(() => {
      update();
      if (Date.now() + offset() >= startTime) window.clearInterval(interval);
    }, 100);
    return () => window.clearInterval(interval);
  }, [startTime, phase]);
  return seconds;
}

/** The 3-2-1 shown instead of the question until it opens: same on the Host screen and on the phones. */
export function GetReady({ seconds, title, caption, className = '' }: { seconds: number; title: string; caption: string; className?: string }) {
  return (
    <div className={`get-ready ${className}`} role="status" data-get-ready={seconds}>
      <p className="eyebrow">{caption}</p>
      <h2 className="get-ready-title">{title}</h2>
      <strong className="get-ready-count" key={seconds} aria-label={String(seconds)}>{seconds}</strong>
    </div>
  );
}
