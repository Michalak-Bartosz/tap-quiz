import { Icon } from '../ui/Icon';

/** The most lives anybody still has, which is what the hearts are drawn against (the Room's setting is not sent to phones). */
export function livesTotal(players: Array<{ lives?: number }>, own?: number): number {
  return Math.max(own ?? 0, ...players.map((person) => person.lives ?? 0));
}

/** The lives a Player has left in "1 z 10": hearts, with the lost ones faded; nothing in a classic game. */
export function Lives({ lives, total, label }: { lives?: number; total: number; label: string }) {
  if (lives === undefined) return null;
  return (
    <span className="lives" role="img" aria-label={label} data-lives={lives}>
      {Array.from({ length: Math.max(total, lives) }, (_, index) => <Icon key={index} name="heart" size="1em" className={index < lives ? 'life' : 'life lost'} />)}
    </span>
  );
}
