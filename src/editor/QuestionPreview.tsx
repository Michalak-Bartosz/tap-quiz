import { ImageStage } from '../media/ImageStage';
import { formatWeight } from './weightFormat';
import { useState } from 'react';
import { correctOptions, questionKindOf, sliderStepCount, sliderTrackIsValid, sliderValueAt, type Question } from '../domain';
import { formatNumberText } from '../i18n/format';
import { Icon } from '../ui/Icon';
import { AnswerOption } from '../components/AnswerOption';
import { BuzzerDome } from '../components/BuzzerDome';
import type { TranslationKey } from '../i18n';
import type { EditorText } from './editorText';

type Translate = (key: TranslationKey, values?: Record<string, string | number>) => string;
type Props = { question: Question | undefined; index: number; total: number; quizTitle: string; tx: EditorText; t: Translate; locale: string };

const letter = (i: number) => String.fromCharCode(65 + i);
const safeImage = (url?: string) => (url && /^(https?:|data:image\/)/i.test(url) ? url : undefined);

export function QuestionPreview({ question, index, total, quizTitle, tx, t, locale }: Props) {
  const [mode, setMode] = useState<'host' | 'player'>('host');
  if (!question) return null;
  const kind = questionKindOf(question);
  const image = safeImage(question.imageUrl);
  const text = question.text.trim() || tx('previewNoText');
  const slider = question.slider;
  // Where the phone's slider starts: in the middle of its track.
  const middle = slider && sliderTrackIsValid(slider) ? sliderValueAt(slider, Math.round(sliderStepCount(slider) / 2)) : undefined;
  const options = question.options.map((option, i) => option.trim() || (kind === 'ORDERING' ? `${t('orderItemLabel')} ${i + 1}` : `${tx('previewAnswer')} ${letter(i)}`));

  return (
    <aside className="studio-preview" aria-label={tx('tabPreview')}>
      <div className="preview-head">
        <div className="segmented" role="group" aria-label={tx('tabPreview')}>
          <button type="button" aria-pressed={mode === 'host'} onClick={() => setMode('host')}><Icon name="tv" size="1.1em" /> {tx('previewHost')}</button>
          <button type="button" aria-pressed={mode === 'player'} onClick={() => setMode('player')}><Icon name="phone" size="1.1em" /> {tx('previewPlayer')}</button>
        </div>
        <small>{tx('previewNote')}</small>
      </div>
      {mode === 'host' ? (
        <div className="preview-frame preview-host" aria-hidden="true">
          <div className="host-stage">
            <div className="stage-question"><div className="timer-orb">{question.timeLimit}</div><div><p className="eyebrow">{quizTitle.trim() || t('untitledQuiz')} · {index + 1}/{total}</p><h3>{text}</h3></div></div>
            {image && <div className="host-media-player">
              {/* The starting zoom is applied exactly as the Host screen does it. */}
              <div className="preview-image-frame"><ImageStage src={image} alt={question.imageAlt ?? ''} focus={question.imageFocus} startZoom={question.imageZoom} interactive={false} labels={{ error: t('questionImageLoadError'), retry: t('imageLoadRetry'), reset: t('imageZoomReset') }} /></div>
            </div>}
            {question.audioSourceType && <p className="preview-media-note"><Icon name="volumeUp" size="1em" /> {tx('previewMediaClip')}</p>}
            {(kind === 'ORAL' || question.delivery === 'buzzer') && <p className="host-free-answer-hint">{tx('previewBuzz')}</p>}
            {kind === 'ORAL' ? null : kind === 'SLIDER' || kind === 'TEXT'
              ? <p className="host-free-answer-hint">{kind === 'SLIDER' && slider ? `${formatNumberText(slider.min, locale)} – ${formatNumberText(slider.max, locale)}` : tx('previewTextHint')}</p>
              : kind === 'ORDERING'
              ? <ol className="host-order-list preview-order">{options.map((option, i) => <li key={i}>{option}</li>)}</ol>
              : <div className="answer-board">{options.map((option, i) => <AnswerOption key={i} as="div" index={i} text={option} state={correctOptions(question).includes(i) ? 'correct' : undefined} />)}</div>}
          </div>
        </div>
      ) : (
        <div className="preview-phone" aria-hidden="true">
          <div className="preview-phone-screen player-page">
            <div className="player-topline"><span><b>{index + 1} / {total}</b></span><span className="player-clock">{question.timeLimit}</span></div>
            <div className="player-progress"><span style={{ width: '100%' }} /></div>
            <p className="eyebrow player-round-label">{quizTitle.trim() || t('untitledQuiz')}</p>
            <h1 className="player-question-text">{text}</h1>
            {kind === 'ORAL' || question.delivery === 'buzzer' ? (
              <button type="button" className="buzzer-button" tabIndex={-1}><BuzzerDome label={t('buzzerButton')} /></button>
            ) : kind === 'SLIDER' && slider ? (
              <div className="free-answer slider-answer"><output className="slider-value">{middle === undefined ? '–' : formatNumberText(middle, locale)}</output><input type="range" className="slider-input" tabIndex={-1} readOnly min={slider.min} max={slider.max} step={slider.step} value={middle ?? slider.min} /><div className="slider-bounds"><span>{formatNumberText(slider.min, locale)}</span><span>{formatNumberText(slider.max, locale)}</span></div></div>
            ) : kind === 'TEXT' ? (
              <div className="free-answer text-answer"><input className="text-answer-input" tabIndex={-1} readOnly placeholder={t('textInputPlaceholder')} /></div>
            ) : kind === 'ORDERING' ? (
              <ul className="order-pool">{options.map((option, i) => <li key={i}><button type="button" tabIndex={-1}>{option}</button></li>)}</ul>
            ) : (
              <div className={`answer-board ${kind === 'TRUE_FALSE' ? 'is-true-false' : ''}`}>
                {options.map((option, i) => <AnswerOption key={i} index={i} text={option} tabIndex={-1} className={kind === 'MULTI' ? 'is-multi' : undefined} />)}
              </div>
            )}
          </div>
        </div>
      )}
      <ul className="preview-facts">
        <li><Icon name="timer" size="1em" /> {question.timeLimit}{tx('seconds')}</li>
        <li><Icon name="bolt" size="1em" /> {formatWeight(question.pointsWeight, locale)}</li>
        <li>{t(({ CHOICE: 'kindChoice', MULTI: 'kindMulti', TRUE_FALSE: 'kindTrueFalse', ORDERING: 'kindOrdering', SLIDER: 'kindSlider', TEXT: 'kindText', ORAL: 'kindOral' } as const)[kind])}</li>
        {image && <li><Icon name="image" size="1em" /> {tx('previewMediaImage')}</li>}
      </ul>
    </aside>
  );
}
