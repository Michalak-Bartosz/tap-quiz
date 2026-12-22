import type { CopyValues } from '../i18n/format';
import type { TranslationKey } from '../i18n';
import { Icon } from '../ui/Icon';

/** Places gained or lost since the last question, as a small arrow with the number; nothing when the rank did not move. */
export function RankMove({ t, change }: { t: (key: TranslationKey, values?: CopyValues) => string; change: number }) {
  if (change === 0) return null;
  const up = change > 0;
  const label = t(up ? 'rankUp' : 'rankDown', { count: Math.abs(change) });
  return <span className={`rank-move ${up ? 'is-up' : 'is-down'}`} title={label}>
    <Icon name={up ? 'arrowUp' : 'arrowDown'} size="0.9em" label={label} />{Math.abs(change)}
  </span>;
}
