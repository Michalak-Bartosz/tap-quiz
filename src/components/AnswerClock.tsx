import { useEffect, useState } from 'react';
import { playSound } from '../audio/sfx';
import { Icon } from '../ui/Icon';
import type { TranslationKey } from '../i18n';

/**
 * The time the Player who has the floor has to answer. A signal only: nothing closes when it runs out, the Host (or the
 * judge) still decides. `deadline` is on this device's own clock.
 */
export function AnswerClock({ deadline, t, sound = false }: { deadline: number; t: (key: TranslationKey, values?: Record<string, string | number>) => string; sound?: boolean }) {
  const [now, setNow] = useState(() => Date.now());
  const seconds = Math.max(0, Math.ceil((deadline - now) / 1000));
  useEffect(() => {
    setNow(Date.now());
    const interval = window.setInterval(() => setNow(Date.now()), 200);
    return () => window.clearInterval(interval);
  }, [deadline]);
  const over = seconds === 0;
  useEffect(() => { if (over && sound) playSound('timeUp'); }, [over]);
  return (
    <p className="answer-clock" data-over={over || undefined} role="timer">
      <Icon name={over ? 'close' : 'bolt'} size="1.1em" /> <span>{over ? t('answerTimeUp') : t('answerTimeLeft', { seconds })}</span>
    </p>
  );
}
