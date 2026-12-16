import { useState } from 'react';
import { Icon } from '../ui/Icon';
import { decodeSequence, encodeSequence } from '../quiz/questionTypes';
import type { TranslationKey } from '../i18n';

type Translate = (key: TranslationKey, values?: Record<string, string | number>) => string;

/** Ordering answer: tap the items in order, then send; a sent order stays editable until time is up. */
export function OrderingAnswer({ options, sentCode, locked, onSubmit, t }: {
  options: string[];
  sentCode: number | null;
  locked: boolean;
  onSubmit: (code: number) => void;
  t: Translate;
}) {
  const [picked, setPicked] = useState<number[]>(() => sentCode !== null ? decodeSequence(sentCode, options.length) : []);
  const sent = sentCode !== null && picked.length === options.length && encodeSequence(picked) === sentCode;
  return (
    <div className="order-answer">
      <ol className="order-slots">{options.map((_, position) => (
        <li key={position} className={`order-slot ${picked[position] !== undefined ? 'filled' : ''}`}>
          <b>{position + 1}</b>
          {picked[position] !== undefined
            ? <button type="button" className="order-slot-item" disabled={locked} aria-label={`${t('orderRemoveItem')}: ${options[picked[position]]}`}
              onClick={() => setPicked(picked.slice(0, position))}>{options[picked[position]]}<Icon name="close" size="1em" /></button>
            : null}
        </li>
      ))}</ol>
      <ul className="order-pool">{options.map((option, index) => (
        <li key={index}><button type="button" disabled={locked || picked.includes(index)} onClick={() => setPicked([...picked, index])}>{option}</button></li>
      ))}</ul>
      <div className="order-actions">
        <button type="button" className="button button-quiet" disabled={locked || picked.length === 0} onClick={() => setPicked([])}>{t('orderResetAnswer')}</button>
        <button type="button" className="button button-primary" disabled={locked || sent || picked.length !== options.length} onClick={() => onSubmit(encodeSequence(picked))}>{sent ? t('orderAnswerSent') : sentCode !== null ? t('orderUpdateAnswer') : t('orderSendAnswer')}</button>
      </div>
    </div>
  );
}
