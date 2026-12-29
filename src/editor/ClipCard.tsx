import { useEffect, useState, type FocusEventHandler } from 'react';
import { Icon, type IconName } from '../ui/Icon';
import { CheckRow } from '../ui/CheckRow';
import { InfoTip, LabelWithTip } from '../ui/InfoTip';
import { getUploadedMedia } from '../media/media';
import { clipEndOf } from '../media/mediaClip';
import { mediaIsVideo } from '../media/mediaKind';
import { checkVideo } from '../media/youtubeCheck';
import { normalizeYouTubeVideoId, YOUTUBE_CLIP_MODES, type PendingMediaUpload, type Question } from '../domain';
import type { TranslationKey } from '../i18n';
import type { EditorText } from './editorText';
import { NumberInput } from './NumberInput';
import { TipField } from './TipField';
import { ClipTrimmer } from './ClipTrimmer';
import { linkIn } from './mediaIntake';
import { clipOrigin, readLink, type ClipOrigin } from './linkService';
import { linkProblem } from './linkProblem';

type Translate = (key: TranslationKey, values?: Record<string, string | number>) => string;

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

/** Whether the video may be embedded; a network failure says nothing, so it stays silent. */
function useEmbedCheck(videoId: string | undefined): 'blocked' | 'missing' | null {
  const [result, setResult] = useState<{ id: string; state: 'blocked' | 'missing' } | null>(null);
  useEffect(() => {
    if (!videoId) return undefined;
    const controller = new AbortController();
    void checkVideo(videoId, controller.signal).then(({ state }) => {
      if (state === 'blocked' || state === 'missing') setResult({ id: videoId, state });
    });
    return () => controller.abort();
  }, [videoId]);
  return result && result.id === videoId ? result.state : null;
}

/** The one field every link goes into; which service it is, the app reads from the address. */
function LinkField({ tx, onLink }: { tx: EditorText; onLink: (url: string) => Promise<boolean> }) {
  const [value, setValue] = useState('');
  const [problem, setProblem] = useState('');
  const submit = (text: string) => {
    const url = linkIn(text);
    const wrong = !text.trim() ? '' : url ? linkProblem(readLink(url), tx) : tx('intakeNotMedia');
    setProblem(wrong);
    if (!url || wrong) return;
    setValue('');
    // A link refused only after it was asked about comes back, to be corrected or tried again.
    void onLink(url).then((taken) => { if (!taken) setValue((typed) => typed || url); });
  };
  return (
    <>
      <label className="quick-link">{tx('quickLinkLabel')}
        <input
          type="url"
          inputMode="url"
          value={value}
          placeholder={tx('quickLinkPlaceholder')}
          aria-invalid={problem ? true : undefined}
          onChange={(event) => { setValue(event.target.value); setProblem(''); }}
          onPaste={(event) => {
            const text = event.clipboardData.getData('text/plain');
            if (!linkIn(text)) return;
            event.preventDefault();
            setValue(text.trim());
            submit(text);
          }}
          onKeyDown={(event) => { if (event.key === 'Enter') { event.preventDefault(); submit(value); } }}
          onBlur={() => submit(value)}
        />
      </label>
      {problem && <small className="form-error" role="alert">{problem}</small>}
    </>
  );
}

const ORIGIN_ICONS: Record<ClipOrigin['kind'] | 'upload', IconName> = {
  youtube: 'playArrow', soundcloud: 'musicNote', jamendo: 'musicNote', wikimedia: 'link', data: 'link', link: 'link', upload: 'upload',
};

/** What the clip is and where it comes from, with the one way to take it away. */
function ClipSource({ kind, name, href, tx, onRemove }: { kind: ClipOrigin['kind'] | 'upload'; name: string; href?: string; tx: EditorText; onRemove: () => void }) {
  const service = kind === 'youtube' ? 'YouTube' : kind === 'soundcloud' ? 'SoundCloud' : kind === 'jamendo' ? 'Jamendo' : kind === 'wikimedia' ? 'Wikimedia Commons'
    : tx(kind === 'upload' ? 'clipFromDevice' : kind === 'data' ? 'clipFromData' : 'clipFromLink');
  return (
    <div className="clip-source">
      <Icon name={ORIGIN_ICONS[kind]} />
      <strong>{service}</strong>
      {/* Before the button: after adding with the keyboard the focus lands on the address, not on an info tip. */}
      {href ? <a className="clip-source-name" href={href} target="_blank" rel="noreferrer">{name}</a> : <span className="clip-source-name">{name}</span>}
      <button type="button" className="text-button danger" onClick={onRemove}>{tx('clipRemove')}</button>
    </div>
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
  /** Takes the clip away, leaving the field for another one. */
  onRemove: () => void;
  onLink: (url: string) => Promise<boolean>;
};

export function ClipCard({ onBlur, question, index, pendingMedia, issues, t, tx, onChange, onUploadMedia, onRemove, onLink }: Props) {
  const source = question.audioSourceType;
  const mode = question.youtubeMode ?? 'both';
  const videoId = source === 'youtube' && question.youtubeVideoId && normalizeYouTubeVideoId(question.youtubeVideoId) ? question.youtubeVideoId : '';
  const embedState = useEmbedCheck(videoId || undefined);
  const uploaded = useUploadedUrl(source === 'upload' ? question.uploadedMediaId : undefined);
  const address = source === 'youtube' ? question.youtubeVideoId?.trim() : question.audioUrl?.trim();
  const origin = source && source !== 'upload' && address ? clipOrigin(source, address) : null;
  /** An upload is a clip even while its file is missing. */
  const filled = source === 'upload' || Boolean(origin);

  const trimmer = (from: Parameters<typeof ClipTrimmer>[0]['source']) => (
    <ClipTrimmer
      key={from.kind === 'youtube' ? from.videoId : from.kind === 'soundcloud' ? from.track : from.url}
      source={from}
      start={question.audioStartSec}
      end={clipEndOf(question)}
      tx={tx}
      // A start past the end would leave nothing to play.
      onStart={(seconds) => onChange({ ...question, audioStartSec: seconds, audioEndSec: question.audioEndSec !== undefined && question.audioEndSec <= seconds ? undefined : question.audioEndSec })}
      onEnd={(seconds) => onChange({ ...question, audioEndSec: seconds, audioDurationSec: undefined })}
    />
  );
  const linked = (source === 'url' || source === 'base64') && /^(https?:\/\/[^/\s]+\.[^/\s]|data:(audio|video)\/)/i.test(address ?? '');
  const chooseFile = (label: string) => (
    <label className="button button-quiet file-button"><Icon name="upload" size="1em" /> {label}<input type="file" accept=".mp3,.mpeg,.ogg,.wav,.webm,.mp4,audio/*,video/mp4,video/webm" onChange={(event) => { const file = event.target.files?.[0]; if (file) onUploadMedia(file); event.target.value = ''; }} /></label>
  );

  return (
    <section className="editor-card media-card" aria-labelledby={`av-h-${index}`} onBlur={onBlur}>
      <h3 id={`av-h-${index}`}><Icon name="volumeUp" /> <LabelWithTip label={tx('avTitle')} tip={tx('sourceTip')} /></h3>
      {filled
        ? <ClipSource
            kind={origin?.kind ?? 'upload'}
            name={origin?.name ?? question.uploadedMediaName ?? pendingMedia?.expectedName ?? ''}
            href={origin?.href}
            tx={tx}
            onRemove={onRemove}
          />
        : <>
            <LinkField tx={tx} onLink={onLink} />
            <div className="clip-file">{chooseFile(tx('avChooseFile'))}<InfoTip text={tx('avUploadHint')} /></div>
          </>}
      {source === 'youtube' && filled && <>
        {!videoId && <small className="form-error">{t('invalidYoutubeVideoId')}</small>}
        {embedState && <small className="form-error" role="alert">{tx(embedState === 'blocked' ? 'embedBlocked' : 'embedMissing')}</small>}
        <div className="youtube-mode">
          <LabelWithTip id={`mode-l-${index}`} label={tx('clipModeLabel')} tip={tx('clipModeTip')} />
          <div className="segmented" role="group" aria-labelledby={`mode-l-${index}`}>
            {YOUTUBE_CLIP_MODES.map((id) => <button key={id} type="button" aria-pressed={mode === id} onClick={() => mode !== id && onChange({ ...question, youtubeMode: id === 'both' ? undefined : id })}>{tx(id === 'both' ? 'clipModeBoth' : id === 'audio' ? 'clipModeAudio' : 'clipModeVideo')}</button>)}
          </div>
          <small className="field-hint">{tx(mode === 'both' ? 'clipModeHintBoth' : mode === 'audio' ? 'clipModeHintAudio' : 'clipModeHintVideo')}</small>
        </div>
      </>}
      {source === 'upload' && (
        <div className="media-upload">
          {pendingMedia && <p className="inline-alert">{t('missingMediaForQuestion', { name: pendingMedia.expectedName })} {index + 1}.</p>}
          {chooseFile(tx(question.uploadedMediaId ? 'avReplaceFile' : 'avChooseFile'))}
        </div>
      )}
      {videoId && trimmer({ kind: 'youtube', videoId })}
      {source === 'soundcloud' && origin && trimmer({ kind: 'soundcloud', track: address! })}
      {uploaded && trimmer({ kind: 'file', url: uploaded.url, video: uploaded.video, label: question.uploadedMediaName })}
      {linked && trimmer({ kind: 'file', url: address!, video: mediaIsVideo(question) })}
      {filled && (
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
