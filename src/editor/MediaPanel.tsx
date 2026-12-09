import { useEffect, useState, type DragEvent } from 'react';
import { Icon } from '../ui/Icon';
import { ImageFileError, imageFileToDataUrl } from '../imageFile';
import { getUploadedMedia } from '../media';
import { normalizeYouTubeVideoId, type PendingMediaUpload, type Question } from '../domain';
import type { TranslationKey } from '../i18n';
import type { EditorText } from './editorText';
import { ImageCropper } from './ImageCropper';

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

function LinkPreview({ url }: { url: string }) {
  if (!/^https?:\/\//i.test(url)) return null;
  return /\.(mp4|webm)(\?|#|$)/i.test(url)
    ? <video className="media-preview-player" src={url} controls preload="none" />
    : <audio className="media-preview-player" src={url} controls preload="none" />;
}

type Props = {
  question: Question;
  index: number;
  pendingMedia?: PendingMediaUpload;
  imageIssue?: string;
  mediaIssues: string[];
  t: Translate;
  tx: EditorText;
  onChange: (question: Question) => void;
  onUploadMedia: (file: File) => void;
};

export function MediaPanel({ question, index, pendingMedia, imageIssue, mediaIssues, t, tx, onChange, onUploadMedia }: Props) {
  const [brokenImage, setBrokenImage] = useState('');
  const [imageError, setImageError] = useState('');
  const [over, setOver] = useState(false);
  const [cropping, setCropping] = useState(false);
  const [showUrl, setShowUrl] = useState(false);
  const [expanded, setExpanded] = useState(false);
  useEffect(() => setExpanded(false), [index]);
  const image = question.imageUrl;
  const isData = Boolean(image?.startsWith('data:'));
  const isGif = Boolean(image?.startsWith('data:image/gif'));
  const validImage = Boolean(image && /^(https?:|data:image\/)/i.test(image));

  const pickImage = async (file: File | undefined) => {
    if (!file) return;
    try {
      onChange({ ...question, imageUrl: await imageFileToDataUrl(file) });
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
      audioUrl: undefined,
      youtubeVideoId: undefined,
      uploadedMediaId: undefined,
      uploadedMediaName: undefined,
      uploadedMediaMimeType: undefined,
    });
  };
  const source = question.audioSourceType ?? '';

  const nothingYet = !image && !source && !pendingMedia && !imageIssue && mediaIssues.length === 0;
  if (nothingYet && !expanded) {
    return (
      <section className="editor-card media-collapsed" aria-label={tx('mediaOptionalTitle')}>
        <div><h3><Icon name="image" /> {tx('mediaOptionalTitle')}</h3><small className="field-hint">{tx('mediaOptionalHint')}</small></div>
        <button type="button" className="button button-quiet" onClick={() => setExpanded(true)}><Icon name="add" size="1em" /> {tx('mediaAdd')}</button>
      </section>
    );
  }

  return (
    <div className="media-grid">
      <section className="editor-card media-card" aria-labelledby={`img-h-${index}`}>
        <h3 id={`img-h-${index}`}><Icon name="image" /> {tx('imageTitle')}</h3>
        {!validImage || brokenImage === image ? (
          <div className={`image-drop${over ? ' over' : ''}`} tabIndex={0} onDragOver={(event) => { event.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)} onDrop={onDrop} onPaste={onPaste}>
            <Icon name="upload" size="1.8em" />
            <span>{tx('imageDrop')}</span>
            <label className="button button-quiet file-button">{t('imageFromDevice')}<input type="file" accept="image/png,image/jpeg,image/webp,image/gif" onChange={(event) => { void pickImage(event.target.files?.[0]); event.target.value = ''; }} /></label>
          </div>
        ) : (
          <div className="image-preview-wrap">
            <img className="editor-image-preview" src={image} alt={t('imagePreviewAlt')} onError={() => setBrokenImage(image ?? '')} />
            <div className="image-actions">
              <label className="button button-quiet file-button"><Icon name="upload" size="1em" /> {tx('imageReplace')}<input type="file" accept="image/png,image/jpeg,image/webp,image/gif" onChange={(event) => { void pickImage(event.target.files?.[0]); event.target.value = ''; }} /></label>
              {isData && !isGif && <button type="button" className="button button-quiet" onClick={() => setCropping(true)}><Icon name="crop" size="1em" /> {tx('imageCrop')}</button>}
              <button type="button" className="text-button danger" onClick={() => { setImageError(''); onChange({ ...question, imageUrl: undefined }); }}>{t('imageRemove')}</button>
            </div>
            {!isData && <small className="field-hint">{tx('imageCropExternal')}</small>}
            {isGif && <small className="field-hint">{tx('imageCropGif')}</small>}
          </div>
        )}
        {image && brokenImage === image && <small className="form-error">{t('imageLoadErrorEditor')}</small>}
        {imageError && <small className="form-error" role="alert">{imageError}</small>}
        {imageIssue && <small className="form-error field-error" role="alert">{imageIssue}</small>}
        {!isData && (
          <div className="image-url">
            {!showUrl && !image ? <button type="button" className="text-button" onClick={() => setShowUrl(true)}>{tx('imageUrlToggle')}</button> : (
              <label>{t('imageUrlOrDataUrl')}<input value={image ?? ''} onChange={(event) => { setImageError(''); setBrokenImage(''); onChange({ ...question, imageUrl: event.target.value }); }} placeholder={t('imageUrlPlaceholder')} /></label>
            )}
          </div>
        )}
        {cropping && image && <ImageCropper src={image} tx={tx} onCancel={() => setCropping(false)} onApply={(imageUrl) => { setCropping(false); onChange({ ...question, imageUrl }); }} />}
      </section>

      <section className="editor-card media-card" aria-labelledby={`av-h-${index}`}>
        <h3 id={`av-h-${index}`}><Icon name="volumeUp" /> {tx('avTitle')}</h3>
        <div className="segmented" role="group" aria-label={t('audioVideoSource')}>
          {SOURCES.map((item) => <button key={item.id || 'none'} type="button" aria-pressed={source === item.id} onClick={() => source !== item.id && setSource(item.id)}>{tx(item.label)}</button>)}
        </div>
        {source === 'url' && <>
          <label>{t('audioVideoUrl')}<input type="url" value={question.audioUrl ?? ''} onChange={(event) => onChange({ ...question, audioUrl: event.target.value })} placeholder="https://…" /></label>
          <small className="field-hint">{tx('avLinkHint')}</small>
          {question.audioUrl && <LinkPreview url={question.audioUrl} />}
        </>}
        {source === 'youtube' && <>
          <label>{t('youtubeVideoId')}<input required value={question.youtubeVideoId ?? ''} onChange={(event) => {
            const value = event.target.value;
            onChange({ ...question, youtubeVideoId: normalizeYouTubeVideoId(value) ?? value });
          }} placeholder={t('videoIdPlaceholder')} /></label>
          {question.youtubeVideoId && !normalizeYouTubeVideoId(question.youtubeVideoId)
            ? <small className="form-error">{t('invalidYoutubeVideoId')}</small>
            : <small className="field-hint">{tx('avYoutubeHint')}</small>}
          {question.youtubeVideoId && normalizeYouTubeVideoId(question.youtubeVideoId) && <img className="youtube-thumb" src={`https://i.ytimg.com/vi/${question.youtubeVideoId}/mqdefault.jpg`} alt="" />}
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
            <label>{tx('clipStart')}<input type="number" min={0} step="any" value={question.audioStartSec} onChange={(event) => onChange({ ...question, audioStartSec: Number(event.target.value) })} /></label>
            <label>{tx('clipEnd')}<input type="number" min={0} step="any" value={question.audioEndSec ?? ''} onChange={(event) => onChange({ ...question, audioEndSec: event.target.value === '' ? undefined : Number(event.target.value), audioDurationSec: undefined })} /></label>
            <label>{tx('clipLength')}<input type="number" min={0.01} step="any" value={question.audioDurationSec ?? ''} onChange={(event) => onChange({ ...question, audioDurationSec: event.target.value === '' ? undefined : Number(event.target.value), audioEndSec: undefined })} /></label>
            <small className="field-hint">{tx('clipHint')}</small>
          </fieldset>
        )}
        {mediaIssues.map((message, i) => <small key={i} className="form-error field-error" role="alert">{message}</small>)}
      </section>
    </div>
  );
}
