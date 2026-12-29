import type { Question } from '../domain';

/** Uploads and links that point at a video file; everything else with a clip is audio only. */
export function mediaIsVideo(question: Question, mimeType?: string): boolean {
  if (mimeType?.startsWith('video/') || question.uploadedMediaMimeType?.startsWith('video/')) return true;
  if (/^data:video\//i.test(question.audioUrl ?? '')) return true;
  const source = question.audioUrl ?? question.uploadedMediaName ?? '';
  // A link may point at any film a browser can show, not only at the two kinds an upload takes.
  return /\.(mp4|m4v|mov|ogv|webm)(?:$|[?#])/i.test(source);
}

/** Cinema mode (the media takes the stage) only makes sense for video; an audio player is a thin bar. */
export const hasCinemaMedia = (question: Question): boolean =>
  question.audioSourceType === 'youtube' || (Boolean(question.audioSourceType) && mediaIsVideo(question));

/** A clip with something to watch: a video file, or YouTube unless only its sound plays. */
export const isFilm = (question: Question): boolean =>
  hasCinemaMedia(question) && !(question.audioSourceType === 'youtube' && question.youtubeMode === 'audio');

/** A question has something cinema mode can show: a clip with a picture, or a still picture. */
export const hasStageMedia = (question: Question): boolean => hasCinemaMedia(question) || Boolean(question.imageUrl);

/** Whether the media takes the stage by itself. The author decides per question; left alone, only films do. */
export const startsInCinema = (question: Question): boolean => question.autoCinema ?? isFilm(question);
