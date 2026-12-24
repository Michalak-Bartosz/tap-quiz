import { useRef, useState, type FocusEventHandler } from 'react';
import { Icon } from '../ui/Icon';
import { CheckRow } from '../ui/CheckRow';
import { ImageFileError, imageFileToDataUrl } from '../media/imageFile';
import { IMAGE_ALT_MAX_LENGTH, type Question } from '../domain';
import { IMAGE_MAX_SCALE, IMAGE_START_ZOOM_MIN, IMAGE_START_ZOOM_STEP, startViewFractions } from '../media/imageZoom';
import type { TranslationKey } from '../i18n';
import type { EditorText } from './editorText';
import { ImageCropper } from './ImageCropper';
import { TipField } from './TipField';
import { InfoTip, LabelWithTip } from '../ui/InfoTip';
import { withImage } from './mediaPatch';

type Props = {
  onBlur: FocusEventHandler<HTMLElement>;
  question: Question;
  index: number;
  issue?: string;
  /** The linked picture could not be copied into the quiz. */
  kept: boolean;
  t: (key: TranslationKey) => string;
  tx: EditorText;
  onChange: (question: Question) => void;
  /** A link was typed in: the picture is copied into the quiz where its site allows it. */
  onLinked: (url: string) => void;
};

export function ImageCard({ onBlur, question, index, issue, kept, t, tx, onChange, onLinked }: Props) {
  const [brokenImage, setBrokenImage] = useState('');
  const [imageError, setImageError] = useState('');
  const [cropping, setCropping] = useState(false);
  const [showUrl, setShowUrl] = useState(false);
  /** Only a link typed here is copied: leaving the field of a quiz that already links its picture changes nothing. */
  const typedLink = useRef(false);
  const image = question.imageUrl;
  const isData = Boolean(image?.startsWith('data:'));
  const isGif = Boolean(image?.startsWith('data:image/gif'));
  const startZoom = question.imageZoom ?? 1;
  const start = startViewFractions(startZoom, question.imageFocus);
  const validImage = Boolean(image && /^(https?:|data:image\/)/i.test(image));

  // A big photo takes a moment to shrink, and the author goes on writing: the picture joins the question as it is then.
  const latest = useRef({ question, onChange });
  latest.current = { question, onChange };

  const pickImage = async (file: File | undefined) => {
    if (!file) return;
    try {
      const data = await imageFileToDataUrl(file);
      latest.current.onChange(withImage(latest.current.question, data));
      setImageError('');
    } catch (error) {
      const code = error instanceof ImageFileError ? error.code : 'read';
      setImageError(t(code === 'type' ? 'imageNotImage' : code === 'tooLarge' ? 'imageTooLarge' : 'imageReadError'));
    }
  };

  return (
    <section className="editor-card media-card" aria-labelledby={`img-h-${index}`} onBlur={onBlur}>
      <h3 id={`img-h-${index}`}><Icon name="image" /> <LabelWithTip label={tx('imageTitle')} tip={tx('imageTip')} /></h3>
      {!validImage || brokenImage === image ? (
        <div className="image-drop">
          <Icon name="upload" size="1.8em" />
          <span>{tx('imageDrop')}</span>
          <label className="button button-quiet file-button">{t('imageFromDevice')}<input type="file" accept="image/png,image/jpeg,image/webp,image/gif" onChange={(event) => { void pickImage(event.target.files?.[0]); event.target.value = ''; }} /></label>
        </div>
      ) : (
        <div className="image-preview-wrap">
          <div
            className="image-focus-pick"
            role="group"
            tabIndex={0}
            aria-label={tx('imageFocusPoint')}
            onClick={(event) => {
              const rect = event.currentTarget.getBoundingClientRect();
              if (!rect.width || !rect.height) return;
              onChange({ ...question, imageFocus: { x: Math.round(Math.min(1, Math.max(0, (event.clientX - rect.left) / rect.width)) * 100) / 100, y: Math.round(Math.min(1, Math.max(0, (event.clientY - rect.top) / rect.height)) * 100) / 100 } });
            }}
            onKeyDown={(event) => {
              const move = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[event.key];
              if (!move) return;
              event.preventDefault();
              const at = question.imageFocus ?? { x: 0.5, y: 0.5 };
              const next = (value: number, delta: number) => Math.round(Math.min(1, Math.max(0, value + delta * 0.05)) * 100) / 100;
              onChange({ ...question, imageFocus: { x: next(at.x, move[0]), y: next(at.y, move[1]) } });
            }}
          >
            <img className="editor-image-preview" src={image} alt={t('imagePreviewAlt')} onError={() => setBrokenImage(image ?? '')} />
            {question.imageFocus && <span className="image-focus-dot" aria-hidden="true" style={{ left: `${question.imageFocus.x * 100}%`, top: `${question.imageFocus.y * 100}%` }} />}
          </div>
          <small className="field-hint">{tx('imageFocusHint')}</small>
          <div className="image-start-zoom">
            <div className="zoom-row">
              <span className="label-with-tip"><label htmlFor={`zoom-${index}`}>{tx('imageStartZoom')}</label><InfoTip text={tx('imageStartZoomHint')} /></span>
              <input
                id={`zoom-${index}`}
                type="range"
                min={1}
                max={IMAGE_MAX_SCALE}
                step={IMAGE_START_ZOOM_STEP}
                value={question.imageZoom ?? 1}
                aria-valuetext={startZoom > 1 ? `×${startZoom}` : tx('imageStartZoomOff')}
                onChange={(event) => {
                  const value = Number(event.target.value);
                  onChange({ ...question, imageZoom: value < IMAGE_START_ZOOM_MIN ? undefined : value });
                }}
              />
              <output>{startZoom > 1 ? `×${startZoom.toLocaleString(document.documentElement.lang || undefined)}` : tx('imageStartZoomOff')}</output>
            </div>
            {startZoom > 1 && (
              <figure className="image-start-preview">
                <div className="image-start-frame" data-testid="start-zoom-preview">
                  <img src={image} alt="" style={{ transform: `translate(${start.x * 100}%, ${start.y * 100}%) scale(${start.scale})` }} />
                </div>
                <figcaption>{tx('imageStartZoomPreview')}</figcaption>
              </figure>
            )}
            {startZoom > 1 && <CheckRow checked={question.imageRevealZoomOut !== false} onChange={(checked) => onChange({ ...question, imageRevealZoomOut: checked ? undefined : false })} label={tx('imageRevealZoomOut')} tip={tx('imageRevealZoomOutHint')} />}
          </div>
          <TipField id={`alt-${index}`} label={tx('imageAltLabel')} tip={tx('imageAltTip')} className="image-alt-field"><input id={`alt-${index}`} value={question.imageAlt ?? ''} maxLength={IMAGE_ALT_MAX_LENGTH} placeholder={tx('imageAltPlaceholder')} onChange={(event) => onChange({ ...question, imageAlt: event.target.value || undefined })} /></TipField>
          <div className="image-actions">
            <label className="button button-quiet file-button"><Icon name="upload" size="1em" /> {tx('imageReplace')}<input type="file" accept="image/png,image/jpeg,image/webp,image/gif" onChange={(event) => { void pickImage(event.target.files?.[0]); event.target.value = ''; }} /></label>
            {isData && !isGif && <button type="button" className="button button-quiet" onClick={() => setCropping(true)}><Icon name="crop" size="1em" /> {tx('imageCrop')}</button>}
            <button type="button" className="text-button danger" onClick={() => { setImageError(''); onChange({ ...withImage(question, undefined), imageAlt: undefined }); }}>{t('imageRemove')}</button>
            {question.imageFocus && <button type="button" className="text-button" onClick={() => onChange({ ...question, imageFocus: undefined })}>{tx('imageFocusClear')}</button>}
          </div>
          {!isData && <small className="field-hint">{tx(kept ? 'imageKeptAsLink' : 'imageCropExternal')}</small>}
          {isGif && <small className="field-hint">{tx('imageCropGif')}</small>}
        </div>
      )}
      {image && brokenImage === image && <small className="form-error">{t(isData ? 'imageLoadErrorFile' : 'imageLoadErrorEditor')}</small>}
      {imageError && <small className="form-error" role="alert">{imageError}</small>}
      {issue && <small className="form-error field-error" role="alert">{issue}</small>}
      {!isData && (
        <div className="image-url">
          {!showUrl && !image ? <button type="button" className="text-button" onClick={() => setShowUrl(true)}>{tx('imageUrlToggle')}</button> : (
            <label>{t('imageUrlOrDataUrl')}<input value={image ?? ''} onChange={(event) => { setImageError(''); setBrokenImage(''); typedLink.current = true; onChange({ ...question, imageUrl: event.target.value }); }} onBlur={(event) => { if (typedLink.current) onLinked(event.target.value); typedLink.current = false; }} placeholder={t('imageUrlPlaceholder')} /></label>
          )}
        </div>
      )}
      {cropping && image && <ImageCropper src={image} tx={tx} onCancel={() => setCropping(false)} onApply={(imageUrl) => { setCropping(false); onChange(withImage(question, imageUrl)); }} />}
    </section>
  );
}
