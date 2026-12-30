/** The arithmetic of the fragment slider: what a drag or a key makes of a question's clip. */
import { clipEndOf } from '../media/mediaClip';
import type { Question } from '../domain';

/** The two handles, or the whole fragment between them. */
export type ClipPart = 'start' | 'end' | 'move';
export type ClipRange = { start: number; end: number };

/** The shortest fragment the handles leave, in seconds. */
const MIN_FRAGMENT = 0.5;

const tenth = (seconds: number) => Math.round(seconds * 10) / 10;
const between = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));
/** Down to a tenth, so the end of a recording never lies past it. */
const lengthOf = (duration: number) => Math.floor(duration * 10 + 1e-6) / 10;
const gapOf = (duration: number) => Math.min(MIN_FRAGMENT, lengthOf(duration));

/** The fragment as it can be drawn on a recording this long: a clip with no end runs to the end of it. */
export function shownRange(start: number, end: number | undefined, duration: number): ClipRange {
  const length = lengthOf(duration);
  const from = between(start, 0, length - gapOf(duration));
  return { start: from, end: between(end ?? length, from + gapOf(duration), length) };
}

/** `range` with one handle, or all of it, put at `to` (for `move`, `to` is the new start). */
export function movedRange(range: ClipRange, part: ClipPart, to: number, duration: number): ClipRange {
  const length = lengthOf(duration);
  const gap = gapOf(duration);
  if (part === 'start') return { start: tenth(between(to, 0, range.end - gap)), end: range.end };
  if (part === 'end') return { start: range.start, end: tenth(between(to, range.start + gap, length)) };
  const span = range.end - range.start;
  const start = tenth(between(to, 0, length - span));
  return { start, end: tenth(start + span) };
}

/**
 * The question with the fragment the slider now shows. Only what the move changes is written: a clip that runs to the end
 * of its recording keeps doing so until its end handle is moved, and a moved fragment keeps being told by its length.
 */
export function withClipRange(question: Question, part: ClipPart, range: ClipRange): Question {
  const open = clipEndOf(question) === undefined;
  if (part === 'move' && question.audioDurationSec !== undefined && question.audioEndSec === undefined) return { ...question, audioStartSec: range.start };
  return {
    ...question,
    audioStartSec: range.start,
    audioEndSec: part !== 'end' && open ? undefined : range.end,
    audioDurationSec: undefined,
  };
}
