import { useSecondsUntil } from './AnswerClock';
import { DeadlineBar } from './DeadlineBar';
import { bidWindowMs } from '../round/buzzRound';
import type { TranslationKey } from '../i18n';

/** What is left to make a bid, or to outbid the best one. `deadline` is on this device's own clock. */
export function BidClock({ deadline, hasBid, t }: { deadline: number; hasBid: boolean; t: (key: TranslationKey, values?: Record<string, string | number>) => string }) {
  const seconds = useSecondsUntil(deadline) ?? 0;
  return (
    <div className="bid-clock" data-urgent={seconds <= 2 || undefined}>
      <p role="timer">{t(hasBid ? 'bidOutbidLeft' : 'bidTimeLeft', { seconds })}</p>
      <DeadlineBar deadline={deadline} totalMs={bidWindowMs(hasBid)} />
    </div>
  );
}
