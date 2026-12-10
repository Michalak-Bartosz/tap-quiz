import { useEffect, useState, type DragEvent } from 'react';
import { Icon } from '../ui/Icon';
import { ImageFileError, imageFileToDataUrl } from '../imageFile';
import { getUploadedMedia } from '../media';
import { normalizeYouTubeVideoId, youtubeLinkSource, YOUTUBE_CLIP_MODES, type PendingMediaUpload, type Question } from '../domain';
import './youtube-mode.css';
import type { TranslationKey } from '../i18n';
import type { EditorText } from './editorText';
import { NumberInput } from './NumberInput';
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
          else if (response.status === 404) setResult({ id: videoId, state: 'missing' });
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
  const [linkSource, setLinkSource] = useState<'youtube' | 'music' | null>(null);
  const embedState = useEmbedCheck(question.audioSourceType === 'youtube' ? question.youtubeVideoId : undefined);
  const mode = question.youtubeMode ?? 'both';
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
      youtubeMode: undefined,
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
            const source = youtubeLinkSource(value);
            setLinkSource(source);
            // A music link is most likely a track, so it starts as sound only unless the author already chose a mode.
            onChange({ ...question, youtubeVideoId: normalizeYouTubeVideoId(value) ?? value, ...(source === 'music' && !question.youtubeMode ? { youtubeMode: 'audio' as const } : {}) });
          }} placeholder={t('videoIdPlaceholder')} /></label>
          {question.youtubeVideoId && !normalizeYouTubeVideoId(question.youtubeVideoId)
            ? <small className="form-error">{t('invalidYoutubeVideoId')}</small>
            : <small className="field-hint">{tx('avYoutubeHint')}</small>}
          {linkSource && <small className="youtube-source-tag">{tx(linkSource === 'music' ? 'avYoutubeSourceMusic' : 'avYoutubeSourceYoutube')}</small>}
          {embedState && <small className="form-error" role="alert">{tx(embedState === 'blocked' ? 'embedBlocked' : 'embedMissing')}</small>}
          <div className="youtube-mode">
            <span className="field-label" id={`mode-l-${index}`}>{tx('clipModeLabel')}</span>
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
            <label>{tx('clipStart')}<NumberInput min={0} step="any" value={question.audioStartSec} onCommit={(value) => value !== undefined && onChange({ ...question, audioStartSec: value })} /></label>
            <label>{tx('clipEnd')}<NumberInput min={0} step="any" value={question.audioEndSec} onCommit={(value) => onChange({ ...question, audioEndSec: value, audioDurationSec: undefined })} optional /></label>
            <label>{tx('clipLength')}<NumberInput min={0.01} step="any" value={question.audioDurationSec} onCommit={(value) => onChange({ ...question, audioDurationSec: value, audioEndSec: undefined })} optional /></label>
            <small className="field-hint">{tx('clipHint')}</small>
          </fieldset>
        )}
        {mediaIssues.map((message, i) => <small key={i} className="form-error field-error" role="alert">{message}</small>)}
      </section>
    </div>
  );
}
