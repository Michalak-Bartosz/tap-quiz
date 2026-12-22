import { useEffect, useRef, useState } from 'react';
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
  const poolRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const sendRef = useRef<HTMLButtonElement | null>(null);
  // Buttons stay focusable (aria-disabled, not disabled) and focus is handed on explicitly, so keyboard users never lose their place.
  const pendingFocus = useRef<'pool' | 'send' | null>(null);
  useEffect(() => {
    const target = pendingFocus.current;
    pendingFocus.current = null;
    if (!target) return;
    const free = poolRefs.current.find((button, index) => button && !picked.includes(index));
    (target === 'send' && picked.length === options.length ? sendRef.current : free ?? sendRef.current)?.focus();
  }, [picked, options.length]);
  const update = (next: number[]) => {
    pendingFocus.current = next.length === options.length ? 'send' : 'pool';
    setPicked(next);
  };
  const sent = sentCode !== null && picked.length === options.length && encodeSequence(picked) === sentCode;
  return (
    <div className="order-answer">
      <ol className="order-slots">{options.map((_, position) => (
        <li key={position} className={`order-slot ${picked[position] !== undefined ? 'filled' : ''}`}>
          <b>{position + 1}</b>
          {picked[position] !== undefined
            ? <button type="button" className="order-slot-item" aria-disabled={locked || undefined} aria-label={`${t('orderRemoveItem')}: ${options[picked[position]]}`}
              onClick={() => { if (!locked) update(picked.slice(0, position)); }}>{options[picked[position]]}<Icon name="close" size="1em" /></button>
            : null}
        </li>
      ))}</ol>
      <ul className="order-pool">{options.map((option, index) => (
        <li key={index}><button type="button" ref={(node) => { poolRefs.current[index] = node; }} aria-disabled={locked || picked.includes(index) || undefined}
          onClick={() => { if (!locked && !picked.includes(index)) update([...picked, index]); }}>{option}</button></li>
      ))}</ul>
      <div className="order-actions">
        <button type="button" className="button button-quiet" aria-disabled={locked || picked.length === 0 || undefined} onClick={() => { if (!locked && picked.length > 0) update([]); }}>{t('orderResetAnswer')}</button>
        <button type="button" ref={sendRef} className="button button-primary" aria-disabled={locked || sent || picked.length !== options.length || undefined}
          onClick={() => { if (!locked && !sent && picked.length === options.length) onSubmit(encodeSequence(picked)); }}>{sent ? t('orderAnswerSent') : sentCode !== null ? t('orderUpdateAnswer') : t('orderSendAnswer')}</button>
      </div>
    </div>
  );
}
