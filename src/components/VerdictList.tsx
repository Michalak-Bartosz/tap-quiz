import { Icon } from '../ui/Icon';
import type { TranslationKey } from '../i18n';

type Translate = (key: TranslationKey, values?: Record<string, string | number>) => string;

type Item = { key: string; names: string[]; correct: boolean; said?: string };

/** Judged answers with the button that turns each verdict around; the Host's screen and the judge's phone show the same rows. */
export function VerdictList<T extends Item>({ label, items, t, onTurn }: { label: string; items: T[]; t: Translate; onTurn: (item: T) => void }) {
  return (
    <ul className="verdict-list" aria-label={label}>
      {items.map((item) => {
        const name = item.names.join(', ');
        const action = t(item.correct ? 'verdictMakeWrong' : 'verdictMakeCorrect');
        return (
          <li key={item.key} data-correct={item.correct}>
            <Icon name={item.correct ? 'check' : 'close'} size="1.2em" label={t(item.correct ? 'buzzerCorrect' : 'buzzerWrong')} />
            <span className="verdict-who"><strong>{name}</strong>{item.said !== undefined && <q>{item.said}</q>}</span>
            <button type="button" className="button button-quiet" aria-label={`${action}: ${name}`} onClick={() => onTurn(item)}>{action}</button>
          </li>
        );
      })}
    </ul>
  );
}
