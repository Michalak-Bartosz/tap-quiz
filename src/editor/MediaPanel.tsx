import { useEffect, useState, type DragEvent, type FocusEventHandler } from 'react';
import { Icon } from '../ui/Icon';
import { CheckRow } from '../ui/CheckRow';
import { ImageFileError, imageFileToDataUrl } from '../media/imageFile';
import { getUploadedMedia } from '../media/media';
import { IMAGE_ALT_MAX_LENGTH, normalizeYouTubeVideoId, youtubeLinkSource, YOUTUBE_CLIP_MODES, type PendingMediaUpload, type Question } from '../domain';
import { IMAGE_MAX_SCALE, IMAGE_START_ZOOM_MIN, IMAGE_START_ZOOM_STEP, startViewFractions } from '../media/imageZoom';
import type { TranslationKey } from '../i18n';
import type { EditorText } from './editorText';
import { NumberInput } from './NumberInput';
import { ImageCropper } from './ImageCropper';
import { hasStageMedia, isFilm, startsInCinema } from '../media/mediaKind';
import { TipField } from './TipField';
import { InfoTip, LabelWithTip } from '../ui/InfoTip';

type Translate = (key: TranslationKey, values?: Record<string, string | number>) => string;
type SourceType = NonNullable<Question['audioSourceType']>;
const SOURCES: ReadonlyArray<{ id: SourceType | ''; label: 'avNone' | 'avLink' | 'avYoutube' | 'avUpload' | 'avBase64' }> = [
  { id: '', label: 'avNone' }, { id: 'url', label: 'avLink' }, { id: 'youtube', label: 'avYoutube' }, { id: 'upload', label: 'avUpload' }, { id: 'base64', label: 'avBase64' },
];

function UploadedPreview({ id, name }: { id: string; name?: string }) {
  const [state, setState] = useState<{ url: string; video: boolean } | null>(null);
  useEffect(() => {
    let revoked = false;
    let objectUrl = '';
    void getUploadedMedia(id).then((record) => {
      if (!record || revoked) return;
      objectUrl = URL.createObjectURL(record.blob);
      setState({ url: objectUrl, video: record.mimeType.startsWith('video/') });
    }).catch(() => setState(null));
    return () => { revoked = true; if (objectUrl) URL.revokeObjectURL(objectUrl); };
  }, [id]);
  if (!state) return null;
  return state.video
    ? <video className="media-preview-player" src={state.url} controls preload="metadata" aria-label={name} />
    : <audio className="media-preview-player" src={state.url} controls preload="metadata" aria-label={name} />;
}

/** Asks YouTube's oEmbed endpoint whether the video exists and may be embedded; a network failure says nothing, so it stays silent. */
function useEmbedCheck(videoId: string | undefined): 'blocked' | 'missing' | null {
  const [result, setResult] = useState<{ id: string; state: 'blocked' | 'missing' } | null>(null);
  useEffect(() => {
    if (!videoId || !normalizeYouTubeVideoId(videoId)) return undefined;
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      const watch = encodeURIComponent(`https://www.youtube.com/watch?v=${videoId}`);
      fetch(`https://www.youtube.com/oembed?url=${watch}&format=json`, { signal: controller.signal })
        .then((response) => {
          if (response.status === 401 || response.status === 403) setResult({ id: videoId, state: 'blocked' });
          // oEmbed answers 400 for an id that never existed and 404 for one that is gone.
          else if (response.status === 400 || response.status === 404) setResult({ id: videoId, state: 'missing' });
        })
        .catch(() => undefined);
    }, 600);
    return () => { window.clearTimeout(timer); controller.abort(); };
  }, [videoId]);
  return result && result.id === videoId ? result.state : null;
}

function LinkPreview({ url }: { url: string }) {
  if (!/^https?:\/\//i.test(url)) return null;
  return /\.(mp4|webm)(\?|#|$)/i.test(url)
    ? <video className="media-preview-player" src={url} controls preload="none" />
    : <audio className="media-preview-player" src={url} controls preload="none" />;
}

type Props = {
  onBlur: FocusEventHandler<HTMLElement>;
  question: Question;
  index: number;
  pendingMedia?: PendingMediaUpload;
  /** Shows the empty picture and clip cards instead of the "Add media" row. */
  startOpen: boolean;
  imageIssue?: string;
  mediaIssues: string[];
  t: Translate;
  tx: EditorText;
  onChange: (question: Question) => void;
  onUploadMedia: (file: File) => void;
};

export function MediaPanel({ onBlur, question, index, pendingMedia, startOpen, imageIssue, mediaIssues, t, tx, onChange, onUploadMedia }: Props) {
  const [brokenImage, setBrokenImage] = useState('');
  const [imageError, setImageError] = useState('');
  const [over, setOver] = useState(false);
  const [cropping, setCropping] = useState(false);
  const [showUrl, setShowUrl] = useState(false);
  const [expanded, setExpanded] = useState(startOpen);
  const [linkSource, setLinkSource] = useState<'youtube' | 'music' | null>(null);
  const embedState = useEmbedCheck(question.audioSourceType === 'youtube' ? question.youtubeVideoId : undefined);
  const mode = question.youtubeMode ?? 'both';
  const image = question.imageUrl;
  const isData = Boolean(image?.startsWith('data:'));
  const isGif = Boolean(image?.startsWith('data:image/gif'));
  const startZoom = question.imageZoom ?? 1;
  const start = startViewFractions(startZoom, question.imageFocus);
  const validImage = Boolean(image && /^(https?:|data:image\/)/i.test(image));

  const pickImage = async (file: File | undefined) => {
    if (!file) return;
    try {
      onChange({ ...question, imageUrl: await imageFileToDataUrl(file), imageFocus: undefined, imageZoom: undefined, imageRevealZoomOut: undefined });
      setImageError('');
    } catch (error) {
      const code = error instanceof ImageFileError ? error.code : 'read';
      setImageError(t(code === 'type' ? 'imageNotImage' : code === 'tooLarge' ? 'imageTooLarge' : 'imageReadError'));
    }
  };
  const onDrop = (event: DragEvent) => {
    event.preventDefault();
    setOver(false);
    const files = Array.from(event.dataTransfer.files);
    const picked = files.find((file) => file.type.startsWith('image/'));
    if (!picked && files.length) setImageError(t('imageNotImage'));
    void pickImage(picked);
  };
  const onPaste = (event: React.ClipboardEvent) => {
    const file = Array.from(event.clipboardData.files).find((item) => item.type.startsWith('image/'));
    if (file) { event.preventDefault(); void pickImage(file); }
  };

  const setSource = (value: SourceType | '') => {
    onChange({
      ...question,
      audioSourceType: value || undefined,
      // A new clip answers from its start unless the author turns that off.
      answerFromClipStart: value ? (question.audioSourceType ? question.answerFromClipStart : true) : undefined,
      audioUrl: undefined,
      youtubeVideoId: undefined,
      youtubeMode: undefined,
      // Another kind of clip follows its own default again.
      autoCinema: undefined,
      uploadedMediaId: undefined,
      uploadedMediaName: undefined,
      uploadedMediaMimeType: undefined,
    });
  };
  const setYouTube = (value: string) => {
    const link = youtubeLinkSource(value);
    setLinkSource(link);
    // A music link is most likely a track, so it starts as sound only unless the author already chose a mode.
    onChange({ ...question, audioSourceType: 'youtube', audioUrl: undefined, youtubeVideoId: normalizeYouTubeVideoId(value) ?? value, ...(link === 'music' && !question.youtubeMode ? { youtubeMode: 'audio' as const } : {}) });
  };
  const source = question.audioSourceType ?? '';

  const nothingYet = !image && !source && !pendingMedia && !imageIssue && mediaIssues.length === 0;
  if (nothingYet && !expanded) {
    return (
      <section className="editor-card media-collapsed" aria-label={tx('mediaOptionalTitle')}>
        <div><h3><Icon name="image" /> <LabelWithTip label={tx('mediaOptionalTitle')} tip={tx('sourceTip')} /></h3><small className="field-hint">{tx('mediaOptionalHint')}</small></div>
        <button type="button" className="button button-quiet" onClick={() => setExpanded(true)}><Icon name="add" size="1em" /> {tx('mediaAdd')}</button>
      </section>
    );
  }

  return (
    <div className="media-grid">
      <section className="editor-card media-card" aria-labelledby={`img-h-${index}`} onBlur={onBlur}>
        <h3 id={`img-h-${index}`}><Icon name="image" /> <LabelWithTip label={tx('imageTitle')} tip={tx('imageTip')} /></h3>
        {!validImage || brokenImage === image ? (
          <div className={`image-drop${over ? ' over' : ''}`} tabIndex={0} onDragOver={(event) => { event.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)} onDrop={onDrop} onPaste={onPaste}>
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
              <button type="button" className="text-button danger" onClick={() => { setImageError(''); onChange({ ...question, imageUrl: undefined, imageAlt: undefined, imageFocus: undefined, imageZoom: undefined, imageRevealZoomOut: undefined }); }}>{t('imageRemove')}</button>
              {question.imageFocus && <button type="button" className="text-button" onClick={() => onChange({ ...question, imageFocus: undefined })}>{tx('imageFocusClear')}</button>}
            </div>
            {!isData && <small className="field-hint">{tx('imageCropExternal')}</small>}
            {isGif && <small className="field-hint">{tx('imageCropGif')}</small>}
          </div>
        )}
        {image && brokenImage === image && <small className="form-error">{t(isData ? 'imageLoadErrorFile' : 'imageLoadErrorEditor')}</small>}
        {imageError && <small className="form-error" role="alert">{imageError}</small>}
        {imageIssue && <small className="form-error field-error" role="alert">{imageIssue}</small>}
        {!isData && (
          <div className="image-url">
            {!showUrl && !image ? <button type="button" className="text-button" onClick={() => setShowUrl(true)}>{tx('imageUrlToggle')}</button> : (
              <label>{t('imageUrlOrDataUrl')}<input value={image ?? ''} onChange={(event) => { setImageError(''); setBrokenImage(''); onChange({ ...question, imageUrl: event.target.value }); }} placeholder={t('imageUrlPlaceholder')} /></label>
            )}
          </div>
        )}
        {cropping && image && <ImageCropper src={image} tx={tx} onCancel={() => setCropping(false)} onApply={(imageUrl) => { setCropping(false); onChange({ ...question, imageUrl, imageFocus: undefined, imageZoom: undefined, imageRevealZoomOut: undefined }); }} />}
      </section>

      <section className="editor-card media-card" aria-labelledby={`av-h-${index}`} onBlur={onBlur}>
        <h3 id={`av-h-${index}`}><Icon name="volumeUp" /> <LabelWithTip label={tx('avTitle')} tip={tx('sourceTip')} /></h3>
        <p className="field-title"><span id={`src-l-${index}`}>{t('audioVideoSource')}</span></p>
        <div className="segmented" role="group" aria-labelledby={`src-l-${index}`}>
          {SOURCES.map((item) => <button key={item.id || 'none'} type="button" aria-pressed={source === item.id} onClick={() => source !== item.id && setSource(item.id)}>{tx(item.label)}</button>)}
        </div>
        {source === 'url' && <>
          <label>{t('audioVideoUrl')}<input type="url" value={question.audioUrl ?? ''} onChange={(event) => {
            // A YouTube page is not a media file: such a link moves to the YouTube source instead of failing in the game.
            if (/^https?:/i.test(event.target.value) && normalizeYouTubeVideoId(event.target.value)) setYouTube(event.target.value);
            else onChange({ ...question, audioUrl: event.target.value });
          }} placeholder="https://…" /></label>
          <small className="field-hint">{tx('avLinkHint')}</small>
          {question.audioUrl && <LinkPreview url={question.audioUrl} />}
        </>}
        {source === 'youtube' && <>
          <label>{t('youtubeVideoId')}<input required value={question.youtubeVideoId ?? ''} onChange={(event) => setYouTube(event.target.value)} placeholder={t('videoIdPlaceholder')} /></label>
          {question.youtubeVideoId && !normalizeYouTubeVideoId(question.youtubeVideoId)
            ? <small className="form-error">{t('invalidYoutubeVideoId')}</small>
            : <small className="field-hint">{tx('avYoutubeHint')}</small>}
          {linkSource && <small className="youtube-source-tag">{tx(linkSource === 'music' ? 'avYoutubeSourceMusic' : 'avYoutubeSourceYoutube')}</small>}
          {embedState && <small className="form-error" role="alert">{tx(embedState === 'blocked' ? 'embedBlocked' : 'embedMissing')}</small>}
          <div className="youtube-mode">
            <LabelWithTip id={`mode-l-${index}`} label={tx('clipModeLabel')} tip={tx('clipModeTip')} />
            <div className="segmented" role="group" aria-labelledby={`mode-l-${index}`}>
              {YOUTUBE_CLIP_MODES.map((id) => <button key={id} type="button" aria-pressed={mode === id} onClick={() => mode !== id && onChange({ ...question, youtubeMode: id === 'both' ? undefined : id })}>{tx(id === 'both' ? 'clipModeBoth' : id === 'audio' ? 'clipModeAudio' : 'clipModeVideo')}</button>)}
            </div>
            <small className="field-hint">{tx(mode === 'both' ? 'clipModeHintBoth' : mode === 'audio' ? 'clipModeHintAudio' : 'clipModeHintVideo')}</small>
          </div>
          {question.youtubeVideoId && normalizeYouTubeVideoId(question.youtubeVideoId) && mode !== 'audio' && <img className="youtube-thumb" src={`https://i.ytimg.com/vi/${question.youtubeVideoId}/mqdefault.jpg`} alt="" />}
        </>}
        {source === 'base64' && <>
          <label>{t('audioVideoDataUrl')}<textarea value={question.audioUrl ?? ''} onChange={(event) => onChange({ ...question, audioUrl: event.target.value })} placeholder="data:audio/mpeg;base64,…" rows={3} /></label>
          <small className="field-hint">{tx('avBase64Hint')}</small>
        </>}
        {source === 'upload' && (
          <div className="media-upload">
            {pendingMedia
              ? <p className="inline-alert">{t('missingMediaForQuestion', { name: pendingMedia.expectedName })} {index + 1}.</p>
              : <p>{question.uploadedMediaName ? tx('avSaved', { name: question.uploadedMediaName }) : tx('avNoFile')}</p>}
            {question.uploadedMediaId && <UploadedPreview id={question.uploadedMediaId} name={question.uploadedMediaName} />}
            <label className="button button-quiet file-button"><Icon name="upload" size="1em" /> {question.uploadedMediaId ? tx('avReplaceFile') : tx('avChooseFile')}<input type="file" accept=".mp3,.mpeg,.ogg,.wav,.webm,.mp4,audio/*,video/mp4,video/webm" aria-label={t('uploadAudioVideo')} onChange={(event) => { const file = event.target.files?.[0]; if (file) onUploadMedia(file); event.target.value = ''; }} /></label>
            <small className="field-hint">{tx('avUploadHint')}</small>
          </div>
        )}
        {source && (
          <fieldset className="clip-settings">
            <legend>{tx('clipTitle')}</legend>
            <TipField id={`clip-start-${index}`} label={tx('clipStart')} tip={tx('clipStartTip')}><NumberInput id={`clip-start-${index}`} min={0} step="any" value={question.audioStartSec} onCommit={(value) => value !== undefined && onChange({ ...question, audioStartSec: value })} /></TipField>
            <TipField id={`clip-end-${index}`} label={tx('clipEnd')} tip={tx('clipEndTip')}><NumberInput id={`clip-end-${index}`} min={0} step="any" value={question.audioEndSec} onCommit={(value) => onChange({ ...question, audioEndSec: value, audioDurationSec: undefined })} optional /></TipField>
            <TipField id={`clip-len-${index}`} label={tx('clipLength')} tip={tx('clipLengthTip')}><NumberInput id={`clip-len-${index}`} min={0.01} step="any" value={question.audioDurationSec} onCommit={(value) => onChange({ ...question, audioDurationSec: value, audioEndSec: undefined })} optional /></TipField>
            {question.delivery !== 'buzzer' && <CheckRow checked={question.answerFromClipStart === true} onChange={(checked) => onChange({ ...question, answerFromClipStart: checked ? true : undefined })} label={tx('clipAnswerFromStart')} tip={tx('clipAnswerFromStartHint')} />}
          </fieldset>
        )}
        {mediaIssues.map((message, i) => <small key={i} className="form-error field-error" role="alert">{message}</small>)}
      </section>

      {hasStageMedia(question) && <CheckRow card className="media-cinema" checked={startsInCinema(question)}
        // Only a choice that differs from the default is stored, so the question keeps following its media.
        onChange={(checked) => onChange({ ...question, autoCinema: checked === isFilm(question) ? undefined : checked })}
        label={tx('mediaAutoCinema')} tip={tx('mediaAutoCinemaHint')} />}
    </div>
  );
}
