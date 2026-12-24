import { formatNumberText } from '../i18n/format';
import type { Locale } from '../i18n';
import { useState } from 'react';
import { sliderStepCount, sliderValueAt, TEXT_MAX_LENGTH, type PublicSliderConfig } from '../quiz/questionTypes';
import type { TranslationKey } from '../i18n';

/** Seconds before the deadline at which an answer not yet sent starts to warn. */
export const UNSENT_WARNING_SEC = 5;

type Translate = (key: TranslationKey, values?: Record<string, string | number>) => string;

/** Slider answer: pick a value on the track, then send it; stays editable until time is up. */
export function SliderAnswer({ slider, sentIndex, locked, onSubmit, locale, t }: {
  slider: PublicSliderConfig;
  locale: Locale;
  sentIndex: number | null;
  locked: boolean;
  onSubmit: (index: number) => void;
  t: Translate;
}) {
  const steps = sliderStepCount(slider);
  const [index, setIndex] = useState(() => sentIndex ?? Math.round(steps / 2));
  const sent = sentIndex === index;
  return (
    <div className="free-answer slider-answer">
      <output className="slider-value" aria-label={t('sliderValueLabel')}>{formatNumberText(sliderValueAt(slider, index), locale)}</output>
      <input
        type="range"
        className="slider-input"
        min={0}
        max={steps}
        step={1}
        value={index}
        disabled={locked}
        aria-label={t('sliderValueLabel')}
        aria-valuetext={formatNumberText(sliderValueAt(slider, index), locale)}
        onChange={(event) => setIndex(Number(event.target.value))}
      />
      <div className="slider-bounds"><span>{formatNumberText(slider.min, locale)}</span><span>{formatNumberText(slider.max, locale)}</span></div>
      <button type="button" className="button button-primary" aria-disabled={locked || sent || undefined} onClick={() => { if (!locked && !sent) onSubmit(index); }}>
        {sent ? t('sliderSent') : sentIndex !== null ? t('sliderUpdate') : t('sliderSend')}
      </button>
    </div>
  );
}

/** Short text answer: type, then send; stays editable until time is up. */
export function TextAnswer({ sentText, locked, secondsLeft = null, onSubmit, t }: {
  sentText: string | null;
  locked: boolean;
  /** Whole seconds left while the clock runs; null while it does not (clip playing, no deadline). */
  secondsLeft?: number | null;
  onSubmit: (text: string) => void;
  t: Translate;
}) {
  const [text, setText] = useState(sentText ?? '');
  const trimmed = text.trim();
  const sent = sentText !== null && sentText === trimmed;
  const unsent = !locked && trimmed !== '' && !sent;
  const warn = unsent && secondsLeft !== null && secondsLeft > 0 && secondsLeft <= UNSENT_WARNING_SEC;
  return (
    <form className="free-answer text-answer" onSubmit={(event) => { event.preventDefault(); if (!locked && trimmed && !sent) onSubmit(trimmed); }}>
      <label>
        <span className="sr-only">{t('textInputLabel')}</span>
        <input
          className={`text-answer-input${warn ? ' is-unsent-warning' : ''}`}
          value={text}
          maxLength={TEXT_MAX_LENGTH}
          disabled={locked}
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          enterKeyHint="send"
          placeholder={t('textInputPlaceholder')}
          onChange={(event) => setText(event.target.value)}
        />
      </label>
      <button type="submit" className="button button-primary" disabled={locked || !trimmed || sent}>
        {sent ? t('textSent') : sentText !== null ? t('textUpdate') : t('textSend')}
      </button>
      {/* The sentence is announced once when it appears; the changing seconds stay silent for screen readers. */}
      {warn && <p className="text-answer-warning" role="alert">{t('textUnsentWarning', { action: sentText !== null ? t('textUpdate') : t('textSend') })} <b aria-hidden="true">{secondsLeft}s</b></p>}
    </form>
  );
}
