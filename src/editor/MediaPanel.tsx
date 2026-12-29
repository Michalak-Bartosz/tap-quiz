import { useState, type FocusEventHandler } from 'react';
import { Icon } from '../ui/Icon';
import { CheckRow } from '../ui/CheckRow';
import { LabelWithTip } from '../ui/InfoTip';
import type { PendingMediaUpload, Question } from '../domain';
import type { TranslationKey } from '../i18n';
import { hasStageMedia, isFilm, startsInCinema } from '../media/mediaKind';
import type { EditorText } from './editorText';
import { ImageCard } from './ImageCard';
import { ClipCard } from './ClipCard';
import { withoutClip } from './mediaPatch';
import type { QuestionMedia } from './useQuestionMedia';

type Props = {
  onBlur: FocusEventHandler<HTMLElement>;
  question: Question;
  index: number;
  pendingMedia?: PendingMediaUpload;
  /** Shows the empty picture and clip cards instead of the "Add media" row. */
  startOpen: boolean;
  imageIssue?: string;
  mediaIssues: string[];
  t: (key: TranslationKey, values?: Record<string, string | number>) => string;
  tx: EditorText;
  onChange: (question: Question) => void;
  media: QuestionMedia;
};

export function MediaPanel({ onBlur, question, index, pendingMedia, startOpen, imageIssue, mediaIssues, t, tx, onChange, media }: Props) {
  const [expanded, setExpanded] = useState(startOpen);
  const nothingYet = !question.imageUrl && !question.audioSourceType && !pendingMedia && !imageIssue && mediaIssues.length === 0;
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
      <ImageCard onBlur={onBlur} question={question} index={index} issue={imageIssue} kept={Boolean(question.imageUrl && media.keptLinks.has(question.imageUrl))} t={t} tx={tx} onChange={onChange} onPickFile={(file) => media.pickImage(question.id, file)} onLinked={(url) => void media.embedLinkedImage(question.id, url)} />
      <ClipCard onBlur={onBlur} question={question} index={index} pendingMedia={pendingMedia} issues={mediaIssues} t={t} tx={tx} onChange={onChange} onUploadMedia={(file) => void media.pickClip(question.id, file)} onRemove={() => { setExpanded(true); onChange(withoutClip(question)); }} onLink={(url) => void media.add(question.id, [{ kind: 'link', url }])} />
      {hasStageMedia(question) && <CheckRow card className="media-cinema" checked={startsInCinema(question)}
        // Only a choice that differs from the default is stored, so the question keeps following its media.
        onChange={(checked) => onChange({ ...question, autoCinema: checked === isFilm(question) ? undefined : checked })}
        label={tx('mediaAutoCinema')} tip={tx('mediaAutoCinemaHint')} />}
    </div>
  );
}
