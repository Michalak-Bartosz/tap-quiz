import type { Question } from './domain';

/** Uploads and links that point at a video file; everything else with a clip is audio only. */
export function mediaIsVideo(question: Question, mimeType?: string): boolean {
  if (mimeType?.startsWith('video/')) return true;
  const source = question.audioUrl ?? question.uploadedMediaName ?? '';
  return /\.(mp4|webm)(?:$|[?#])/i.test(source);
}

/** Cinema mode (the media takes the stage) only makes sense for video; an audio player is a thin bar. */
export const hasCinemaMedia = (question: Question): boolean =>
  question.audioSourceType === 'youtube' || (Boolean(question.audioSourceType) && mediaIsVideo(question));
