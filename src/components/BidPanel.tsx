import { Icon } from '../ui/Icon';
import { BidClock } from './BidClock';
import type { PlayerRoomSnapshot } from '../domain';
import type { AppModel } from '../app/useAppModel';

/** The phone while the auction runs: bid how few seconds of the clip you need; each bid has to go below the best one. */
export function BidPanel({ app, snapshot }: { app: AppModel; snapshot: PlayerRoomSnapshot }) {
  const { t, placeBid } = app;
  const bid = snapshot.buzz?.bid;
  if (!bid) return null;
  const offline = app.playerConnectionState !== 'connected' || snapshot.pausedAt !== undefined;
  const limit = bid.bestSeconds !== undefined ? bid.bestSeconds - 1 : bid.length;
  const seconds = Array.from({ length: Math.min(bid.length, 30) }, (_, index) => index + 1);
  return (
    <section className="bid-panel" aria-labelledby="bid-title">
      <h2 id="bid-title">{t('bidPrompt')}</h2>
      <p className="bid-best" role="status">
        {bid.bestSeconds === undefined ? t('bidNoBids') : bid.mine ? t('bidYours', { seconds: bid.bestSeconds }) : t('bidBest', { name: bid.bestNickname ?? '', seconds: bid.bestSeconds })}
      </p>
      {snapshot.pausedAt === undefined && <BidClock deadline={bid.endsAt - app.clockOffsetRef.current} hasBid={bid.bestSeconds !== undefined} t={t} />}
      <div className="chip-row" role="group" aria-label={t('bidPrompt')}>
        {seconds.map((value) => (
          <button key={value} type="button" className="chip" aria-disabled={offline || value > limit || bid.mine === true || undefined} onClick={() => { if (!offline && value <= limit && bid.mine !== true) placeBid(value); }}>{value} s</button>
        ))}
      </div>
      <p className="small-note"><Icon name="bolt" size="1em" /> {t('bidHint')}</p>
    </section>
  );
}
