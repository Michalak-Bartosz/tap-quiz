import { Icon } from '../ui/Icon';
import type { TranslationKey } from '../i18n';

/** The most lives anybody still has, which is what the hearts are drawn against (the Room's setting is not sent to phones). */
export function livesTotal(players: Array<{ lives?: number }>, own?: number): number {
  return Math.max(own ?? 0, ...players.map((person) => person.lives ?? 0));
}

/** The lives a Player has left: hearts, with the lost ones faded (`compact`: one heart and the count, for crowded rosters); nothing in a game without lives. */
export function Lives({ lives, total, label, compact }: { lives?: number; total: number; label: string; compact?: boolean }) {
  if (lives === undefined) return null;
  if (compact) {
    return (
      <span className="lives lives-compact" role="img" aria-label={label} data-lives={lives}>
        <Icon name="heart" size="1em" className={lives > 0 ? 'life' : 'life lost'} />
        <span aria-hidden="true">{lives}</span>
      </span>
    );
  }
  return (
    <span className="lives" role="img" aria-label={label} data-lives={lives}>
      {Array.from({ length: Math.max(total, lives) }, (_, index) => <Icon key={index} name="heart" size="1em" className={index < lives ? 'life' : 'life lost'} />)}
    </span>
  );
}

/** One heart and the count, for standings: with lives they decide the order before points do. */
export function LivesLeft({ lives, t }: { lives?: number; t: (key: TranslationKey, values?: Record<string, string | number>) => string }) {
  return <Lives compact lives={lives} total={lives ?? 0} label={t('livesLeft', { count: lives ?? 0 })} />;
}
