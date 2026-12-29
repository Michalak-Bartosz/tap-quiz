/** How a question changes when its picture or clip is set; shared by the media cards and by drop and paste. */
import { normalizeYouTubeVideoId, youtubeLinkSource, type Question } from '../domain';
import { youtubeStartSeconds } from './mediaIntake';

export type ClipSource = NonNullable<Question['audioSourceType']>;

/** A new picture starts unframed: the focus and zoom belonged to the old one. */
export const withImage = (question: Question, imageUrl: string | undefined): Question =>
  ({ ...question, imageUrl, imageFocus: undefined, imageZoom: undefined, imageRevealZoomOut: undefined });

/** Another source of the clip, or none. The fragment is kept; `withNewClip` drops it. */
export function withClipSource(question: Question, source: ClipSource | undefined): Question {
  return {
    ...question,
    audioSourceType: source,
    // A new clip answers from its start unless the author turns that off.
    answerFromClipStart: source ? (question.audioSourceType ? question.answerFromClipStart : true) : undefined,
    audioUrl: undefined,
    youtubeVideoId: undefined,
    youtubeMode: undefined,
    // Another kind of clip follows its own default again.
    autoCinema: undefined,
    uploadedMediaId: undefined,
    uploadedMediaName: undefined,
    uploadedMediaMimeType: undefined,
  };
}

/** A different recording: the fragment of the old one says nothing about it. */
export const withNewClip = (question: Question, source: ClipSource): Question =>
  ({ ...withClipSource(question, source), audioStartSec: 0, audioEndSec: undefined, audioDurationSec: undefined });

/** The question without its clip, ready for any other. */
export const withoutClip = (question: Question): Question =>
  ({ ...withClipSource(question, undefined), audioStartSec: 0, audioEndSec: undefined, audioDurationSec: undefined });

/** What was typed or pasted as a YouTube video. A link that points at a moment starts the fragment there. */
export function withYouTube(question: Question, value: string): Question {
  const base = question.audioSourceType === 'youtube' ? question : withClipSource(question, 'youtube');
  const id = normalizeYouTubeVideoId(value) ?? value;
  const start = youtubeStartSeconds(value);
  const moved = start === undefined ? {} : {
    audioStartSec: start,
    audioEndSec: base.audioEndSec !== undefined && base.audioEndSec <= start ? undefined : base.audioEndSec,
  };
  // A music link is most likely a track, so it starts as sound only unless the author already chose a mode.
  const mode = youtubeLinkSource(value) === 'music' && !base.youtubeMode ? { youtubeMode: 'audio' as const } : {};
  return { ...base, youtubeVideoId: id, ...moved, ...mode };
}
