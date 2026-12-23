import { useEffect, useState, type FocusEventHandler } from 'react';
import { Icon } from '../ui/Icon';
import { CheckRow } from '../ui/CheckRow';
import { getUploadedMedia } from '../media/media';
import { clipEndOf } from '../media/mediaClip';
import { mediaIsVideo } from '../media/mediaKind';
import { normalizeYouTubeVideoId, youtubeLinkSource, YOUTUBE_CLIP_MODES, type PendingMediaUpload, type Question } from '../domain';
import type { TranslationKey } from '../i18n';
import type { EditorText } from './editorText';
import { NumberInput } from './NumberInput';
import { TipField } from './TipField';
import { LabelWithTip } from '../ui/InfoTip';
import { ClipTrimmer } from './ClipTrimmer';
import { linkIn } from './mediaIntake';
import { withClipSource, withYouTube, type ClipSource } from './mediaPatch';

type Translate = (key: TranslationKey, values?: Record<string, string | number>) => string;

const SOURCES: ReadonlyArray<{ id: ClipSource | ''; label: 'avNone' | 'avLink' | 'avYoutube' | 'avUpload' | 'avBase64' }> = [
  { id: '', label: 'avNone' }, { id: 'url', label: 'avLink' }, { id: 'youtube', label: 'avYoutube' }, { id: 'upload', label: 'avUpload' }, { id: 'base64', label: 'avBase64' },
];
/** Long enough not to load a half typed address. */
const SETTLE_MS = 600;

function useUploadedUrl(id: string | undefined) {
  const [state, setState] = useState<{ id: string; url: string; video: boolean } | null>(null);
  useEffect(() => {
    if (!id) return undefined;
    let revoked = false;
    let objectUrl = '';
    void getUploadedMedia(id).then((record) => {
      if (!record || revoked) return;
      objectUrl = URL.createObjectURL(record.blob);
      setState({ id, url: objectUrl, video: record.mimeType.startsWith('video/') });
    }).catch(() => setState(null));
    return () => { revoked = true; if (objectUrl) URL.revokeObjectURL(objectUrl); };
  }, [id]);
  return state && state.id === id ? state : null;
}

function useSettled(value: string): string {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    const timer = window.setTimeout(() => setSettled(value), SETTLE_MS);
    return () => window.clearTimeout(timer);
  }, [value]);
  return settled;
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
    }, SETTLE_MS);
    return () => { window.clearTimeout(timer); controller.abort(); };
  }, [videoId]);
  return result && result.id === videoId ? result.state : null;
}

/** One field for any link while there is no clip: a phone has no dragging, and nowhere else to paste. */
function QuickLink({ tx, onLink }: { tx: EditorText; onLink: (url: string) => void }) {
  const [value, setValue] = useState('');
  const [wrong, setWrong] = useState(false);
  const submit = (text: string) => {
    const url = linkIn(text);
    setWrong(Boolean(text.trim()) && !url);
    if (!url) return;
    setValue('');
    onLink(url);
  };
  return (
    <>
      <label className="quick-link">{tx('quickLinkLabel')}
        <input
          type="url"
          inputMode="url"
          value={value}
          placeholder={tx('quickLinkPlaceholder')}
          onChange={(event) => { setValue(event.target.value); setWrong(false); }}
          onPaste={(event) => {
            const text = event.clipboardData.getData('text/plain');
            if (!linkIn(text)) return;
            event.preventDefault();
            submit(text);
          }}
          onKeyDown={(event) => { if (event.key === 'Enter') { event.preventDefault(); submit(value); } }}
          onBlur={() => submit(value)}
        />
      </label>
      {wrong && <small className="form-error" role="alert">{tx('intakeNotMedia')}</small>}
    </>
  );
}

type Props = {
  onBlur: FocusEventHandler<HTMLElement>;
  question: Question;
  index: number;
  pendingMedia?: PendingMediaUpload;
  issues: string[];
  t: Translate;
  tx: EditorText;
  onChange: (question: Question) => void;
  onUploadMedia: (file: File) => void;
  onLink: (url: string) => void;
};

export function ClipCard({ onBlur, question, index, pendingMedia, issues, t, tx, onChange, onUploadMedia, onLink }: Props) {
  const [linkSource, setLinkSource] = useState<'youtube' | 'music' | null>(null);
  const source = question.audioSourceType ?? '';
  const mode = question.youtubeMode ?? 'both';
  const embedState = useEmbedCheck(source === 'youtube' ? question.youtubeVideoId : undefined);
  const uploaded = useUploadedUrl(source === 'upload' ? question.uploadedMediaId : undefined);
  const address = useSettled(question.audioUrl?.trim() ?? '');
  const videoId = question.youtubeVideoId && normalizeYouTubeVideoId(question.youtubeVideoId) ? question.youtubeVideoId : '';

  const setYouTube = (value: string) => {
    setLinkSource(youtubeLinkSource(value));
    onChange(withYouTube(question, value));
  };
  const trimmer = (from: Parameters<typeof ClipTrimmer>[0]['source']) => (
    <ClipTrimmer
      key={from.kind === 'youtube' ? from.videoId : from.url}
      source={from}
      start={question.audioStartSec}
      end={clipEndOf(question)}
      tx={tx}
      // A start past the end would leave nothing to play.
      onStart={(seconds) => onChange({ ...question, audioStartSec: seconds, audioEndSec: question.audioEndSec !== undefined && question.audioEndSec <= seconds ? undefined : question.audioEndSec })}
      onEnd={(seconds) => onChange({ ...question, audioEndSec: seconds, audioDurationSec: undefined })}
    />
  );
  const linked = (source === 'url' || source === 'base64') && /^(https?:\/\/[^/\s]+\.[^/\s]|data:(audio|video)\/)/i.test(address);

  return (
    <section className="editor-card media-card" aria-labelledby={`av-h-${index}`} onBlur={onBlur}>
      <h3 id={`av-h-${index}`}><Icon name="volumeUp" /> <LabelWithTip label={tx('avTitle')} tip={tx('sourceTip')} /></h3>
      <p className="field-title"><span id={`src-l-${index}`}>{t('audioVideoSource')}</span></p>
      <div className="segmented" role="group" aria-labelledby={`src-l-${index}`}>
        {/* Base64 is how some imported quizzes carry a clip, not something to pick by hand. */}
        {SOURCES.filter((item) => item.id !== 'base64' || source === 'base64').map((item) => <button key={item.id || 'none'} type="button" aria-pressed={source === item.id} onClick={() => source !== item.id && onChange(withClipSource(question, item.id || undefined))}>{tx(item.label)}</button>)}
      </div>
      {!source && <QuickLink tx={tx} onLink={onLink} />}
      {source === 'url' && <>
        <label>{t('audioVideoUrl')}<input type="url" value={question.audioUrl ?? ''} onChange={(event) => {
          // A YouTube page is not a media file: such a link moves to the YouTube source instead of failing in the game.
          if (/^https?:/i.test(event.target.value) && normalizeYouTubeVideoId(event.target.value)) setYouTube(event.target.value);
          else onChange({ ...question, audioUrl: event.target.value });
        }} placeholder="https://…" /></label>
        <small className="field-hint">{tx('avLinkHint')}</small>
      </>}
      {source === 'youtube' && <>
        <label>{t('youtubeVideoId')}<input required value={question.youtubeVideoId ?? ''} onChange={(event) => setYouTube(event.target.value)} placeholder={t('videoIdPlaceholder')} /></label>
        {question.youtubeVideoId && !videoId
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
          <label className="button button-quiet file-button"><Icon name="upload" size="1em" /> {question.uploadedMediaId ? tx('avReplaceFile') : tx('avChooseFile')}<input type="file" accept=".mp3,.mpeg,.ogg,.wav,.webm,.mp4,audio/*,video/mp4,video/webm" aria-label={t('uploadAudioVideo')} onChange={(event) => { const file = event.target.files?.[0]; if (file) onUploadMedia(file); event.target.value = ''; }} /></label>
          <small className="field-hint">{tx('avUploadHint')}</small>
        </div>
      )}
      {videoId && source === 'youtube' && trimmer({ kind: 'youtube', videoId })}
      {uploaded && trimmer({ kind: 'file', url: uploaded.url, video: uploaded.video, label: question.uploadedMediaName })}
      {linked && trimmer({ kind: 'file', url: address, video: mediaIsVideo({ ...question, audioUrl: address }) })}
      {source && (
        <fieldset className="clip-settings">
          <legend>{tx('clipTitle')}</legend>
          <TipField id={`clip-start-${index}`} label={tx('clipStart')} tip={tx('clipStartTip')}><NumberInput id={`clip-start-${index}`} time min={0} step="any" value={question.audioStartSec} onCommit={(value) => value !== undefined && onChange({ ...question, audioStartSec: value })} /></TipField>
          <TipField id={`clip-end-${index}`} label={tx('clipEnd')} tip={tx('clipEndTip')}><NumberInput id={`clip-end-${index}`} time min={0} step="any" value={question.audioEndSec} onCommit={(value) => onChange({ ...question, audioEndSec: value, audioDurationSec: undefined })} optional /></TipField>
          <TipField id={`clip-len-${index}`} label={tx('clipLength')} tip={tx('clipLengthTip')}><NumberInput id={`clip-len-${index}`} min={0.01} step="any" value={question.audioDurationSec} onCommit={(value) => onChange({ ...question, audioDurationSec: value, audioEndSec: undefined })} optional /></TipField>
          {question.delivery !== 'buzzer' && <CheckRow checked={question.answerFromClipStart === true} onChange={(checked) => onChange({ ...question, answerFromClipStart: checked ? true : undefined })} label={tx('clipAnswerFromStart')} tip={tx('clipAnswerFromStartHint')} />}
        </fieldset>
      )}
      {issues.map((message, i) => <small key={i} className="form-error field-error" role="alert">{message}</small>)}
    </section>
  );
}
