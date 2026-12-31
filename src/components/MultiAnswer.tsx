import { useEffect, useRef, useState } from 'react';
import { AnswerOption } from './AnswerOption';
import { UNSENT_WARNING_SEC } from './FreeAnswerInputs';
import { decodeChoices, encodeChoices } from '../quiz/questionTypes';
import type { TranslationKey } from '../i18n';

type Translate = (key: TranslationKey, values?: Record<string, string | number>) => string;

/** Several correct answers: tick the tiles, then send; a sent choice stays editable until time is up. */
export function MultiAnswer({ options, sentCode, locked, secondsLeft = null, hotkeys = false, preview = false, onSubmit, t }: {
  options: string[];
  sentCode: number | null;
  locked: boolean;
  /** Whole seconds left while the clock runs; null while it does not. */
  secondsLeft?: number | null;
  /** Number keys tick the tiles and Enter sends (Practice on a computer). */
  hotkeys?: boolean;
  /** The buzzer's tiles before the floor is won: compact, like those of a single choice. */
  preview?: boolean;
  onSubmit: (code: number) => void;
  t: Translate;
}) {
  const [picked, setPicked] = useState<number[]>(() => sentCode !== null ? decodeChoices(sentCode) : []);
  const sent = sentCode !== null && encodeChoices(picked) === sentCode;
  const canSend = !locked && !sent && picked.length > 0;
  const action = sentCode !== null ? t('multiUpdate') : t('multiSend');
  const warn = canSend && secondsLeft !== null && secondsLeft > 0 && secondsLeft <= UNSENT_WARNING_SEC;
  const toggle = (index: number) => {
    if (!locked) setPicked((current) => current.includes(index) ? current.filter((item) => item !== index) : [...current, index]);
  };
  const send = () => { if (canSend) onSubmit(encodeChoices(picked)); };
  const keys = useRef({ toggle, send });
  keys.current = { toggle, send };
  useEffect(() => {
    if (!hotkeys) return undefined;
    const onKey = (event: KeyboardEvent) => {
      if (event.repeat || event.ctrlKey || event.metaKey || event.altKey || event.target instanceof HTMLInputElement) return;
      const number = Number(event.key);
      if (Number.isInteger(number) && number >= 1 && number <= options.length) keys.current.toggle(number - 1);
      // On a focused button Enter already presses it.
      else if (event.key === 'Enter' && !(event.target instanceof HTMLButtonElement)) keys.current.send();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [hotkeys, options.length]);
  return (
    <div className="multi-answer">
      <div className={preview ? 'answer-board is-preview' : 'answer-board'}>
        {options.map((option, index) => (
          <AnswerOption key={index} index={index} text={option} className="is-multi" disabled={locked}
            state={picked.includes(index) ? 'selected' : undefined} aria-pressed={picked.includes(index)} onClick={() => toggle(index)} />
        ))}
      </div>
      <button type="button" className="button button-primary button-wide multi-send" aria-disabled={!canSend || undefined} onClick={send}>
        {sent ? t('multiSent') : action}
      </button>
      {warn && <p className="text-answer-warning" role="alert">{t('textUnsentWarning', { action })} <b aria-hidden="true">{secondsLeft}s</b></p>}
    </div>
  );
}
