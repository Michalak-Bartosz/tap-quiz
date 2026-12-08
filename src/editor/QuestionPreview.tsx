import { useState } from 'react';
import { questionKindOf, type Question } from '../domain';
import { Icon } from '../ui/Icon';
import { OPTION_CLASSES, OPTION_ICONS } from '../app/constants';
import type { TranslationKey } from '../i18n';
import type { EditorText } from './editorText';

type Translate = (key: TranslationKey, values?: Record<string, string | number>) => string;
type Props = { question: Question | undefined; index: number; total: number; quizTitle: string; tx: EditorText; t: Translate };

const letter = (i: number) => String.fromCharCode(65 + i);
const safeImage = (url?: string) => (url && /^(https?:|data:image\/)/i.test(url) ? url : undefined);

export function QuestionPreview({ question, index, total, quizTitle, tx, t }: Props) {
  const [mode, setMode] = useState<'host' | 'player'>('host');
  if (!question) return null;
  const kind = questionKindOf(question);
  const image = safeImage(question.imageUrl);
  const text = question.text.trim() || tx('previewNoText');
  const slider = question.slider;
  const options = question.options.map((option, i) => option.trim() || `${tx('previewAnswer')} ${letter(i)}`);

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
            <div className="stage-question"><div className="timer-orb">{question.timeLimit}</div><div><p className="eyebrow">{quizTitle || tx('details')} · {index + 1}/{total}</p><h3>{text}</h3></div></div>
            {image && <div className="host-media-player"><img className="host-question-image" src={image} alt="" /></div>}
            {question.audioSourceType && <p className="preview-media-note"><Icon name="volumeUp" size="1em" /> {tx('previewMediaClip')}</p>}
            {kind === 'SLIDER' || kind === 'TEXT'
              ? <p className="host-free-answer-hint">{kind === 'SLIDER' && slider ? `${slider.min} – ${slider.max}` : tx('previewTextHint')}</p>
              : kind === 'ORDERING'
              ? <ol className="host-order-list preview-order">{options.map((option, i) => <li key={i}>{option}</li>)}</ol>
              : <div className="host-answer-grid">{options.map((option, i) => <div key={i} className={`host-answer ${OPTION_CLASSES[i]}${i === question.correctOptionIndex ? ' is-correct' : ''}`}><span>{letter(i)}</span><strong>{option}</strong>{i === question.correctOptionIndex && <Icon name="checkCircle" size="1.2em" />}</div>)}</div>}
          </div>
        </div>
      ) : (
        <div className="preview-phone" aria-hidden="true">
          <div className="preview-phone-screen player-page">
            <div className="player-topline"><span><b>{index + 1} / {total}</b></span><span className="player-clock">{question.timeLimit}</span></div>
            <div className="player-progress"><span style={{ width: '100%' }} /></div>
            <p className="eyebrow player-round-label">{quizTitle || tx('details')}</p>
            <h1 className="player-question-text">{text}</h1>
            {kind === 'SLIDER' && slider ? (
              <div className="free-answer slider-answer"><output className="slider-value">{slider.min + Math.round((slider.max - slider.min) / slider.step / 2) * slider.step}</output><input type="range" className="slider-input" tabIndex={-1} min={slider.min} max={slider.max} step={slider.step} defaultValue={slider.min} /><div className="slider-bounds"><span>{slider.min}</span><span>{slider.max}</span></div></div>
            ) : kind === 'TEXT' ? (
              <div className="free-answer text-answer"><input className="text-answer-input" tabIndex={-1} readOnly placeholder={t('textInputPlaceholder')} /></div>
            ) : kind === 'ORDERING' ? (
              <ul className="order-pool">{options.map((option, i) => <li key={i}><button type="button" tabIndex={-1}>{option}</button></li>)}</ul>
            ) : (
              <div className={`answer-grid ${kind === 'TRUE_FALSE' ? 'tf-grid' : ''}`}>
                {options.map((option, i) => <button key={i} type="button" tabIndex={-1} className={`answer-tile ${OPTION_CLASSES[i]}`}><span><Icon name={OPTION_ICONS[i] ?? 'dot'} size="1em" /> <b>{letter(i)}</b></span><strong>{option}</strong></button>)}
              </div>
            )}
          </div>
        </div>
      )}
      <ul className="preview-facts">
        <li><Icon name="timer" size="1em" /> {question.timeLimit}{tx('seconds')}</li>
        <li><Icon name="bolt" size="1em" /> ×{question.pointsWeight}</li>
        <li>{t(({ CHOICE: 'kindChoice', TRUE_FALSE: 'kindTrueFalse', ORDERING: 'kindOrdering', SLIDER: 'kindSlider', TEXT: 'kindText' } as const)[kind])}</li>
        {image && <li><Icon name="image" size="1em" /> {tx('previewMediaImage')}</li>}
      </ul>
    </aside>
  );
}
