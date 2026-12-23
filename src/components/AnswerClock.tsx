import { useEffect, useState } from 'react';
import { playSound } from '../audio/sfx';
import { Icon } from '../ui/Icon';
import { DeadlineBar } from './DeadlineBar';
import type { TranslationKey } from '../i18n';

/** Whole seconds until `deadline` (this device's clock), re-rendering as they pass; null without a deadline. */
export function useSecondsUntil(deadline: number | undefined): number | null {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (deadline === undefined) return;
    setNow(Date.now());
    const interval = window.setInterval(() => setNow(Date.now()), 200);
    return () => window.clearInterval(interval);
  }, [deadline]);
  return deadline === undefined ? null : Math.max(0, Math.ceil((deadline - now) / 1000));
}

/**
 * The time the Player who has the floor has to answer. When it runs out, a spoken answer still waits for the Host
 * or the judge; an answer the app judges is wrong (the Host's timer does that, this only shows it). `deadline` is on this device's own clock.
 */
export function AnswerClock({ deadline, totalMs, t, sound = false }: { deadline: number; totalMs?: number; t: (key: TranslationKey, values?: Record<string, string | number>) => string; sound?: boolean }) {
  const seconds = useSecondsUntil(deadline) ?? 0;
  const over = seconds === 0;
  useEffect(() => { if (over && sound) playSound('timeUp'); }, [over]);
  return (
    <div className="answer-clock" data-over={over || undefined} data-urgent={(!over && seconds <= 5) || undefined} role="timer">
      {/* The key replays the beat of the last seconds. */}
      <p key={seconds <= 5 ? seconds : 'calm'}><Icon name="timer" size="1.1em" /> <span>{over ? t('answerTimeUp') : t('answerTimeLeft', { seconds })}</span></p>
      <DeadlineBar deadline={deadline} totalMs={totalMs} />
    </div>
  );
}
