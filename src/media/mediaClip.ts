import type { Question } from '../domain';

/** End of the playable clip in seconds, or undefined when the clip runs to the end of the media. */
export function clipEndOf(question: Question): number | undefined {
  return question.audioEndSec ??
    (question.audioDurationSec !== undefined ? question.audioStartSec + question.audioDurationSec : undefined);
}

/** Length of the playable clip in seconds, from its end or length, else from the media's own duration; undefined if unknown. */
export function clipSecondsOf(question: Question, mediaDurationSec?: number): number | undefined {
  const end = clipEndOf(question) ?? mediaDurationSec;
  if (end === undefined || !Number.isFinite(end)) return undefined;
  const seconds = end - question.audioStartSec;
  return seconds > 0 ? seconds : undefined;
}

/** The same question with a fragment of its clip's length that ends by `limitSec`, the video's start at the earliest. */
export function firstMinuteOf(question: Question, limitSec: number): Question {
  const seconds = Math.min(limitSec, clipSecondsOf(question) ?? limitSec);
  const start = Math.min(question.audioStartSec, limitSec - seconds);
  return { ...question, audioStartSec: start, audioDurationSec: undefined, audioEndSec: start + seconds };
}

/** m:ss for clip positions; negative or non-finite input reads as 0:00. */
export function formatClock(seconds: number): string {
  const whole = Number.isFinite(seconds) && seconds > 0 ? Math.floor(seconds) : 0;
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`;
}

/** The keys a slider moves with; every other key is free for shortcuts while a seek or volume bar has the focus. */
const SLIDER_KEYS = /^(Arrow|Page|Home$|End$)/;

/** Keyboard events aimed at a text field, a slider, a menu or a dialog belong to that control, not to the clip. */
export function eventBelongsToOtherControl(event: KeyboardEvent, allowButtons: boolean): boolean {
  const target = event.target instanceof Element ? event.target : null;
  const freeKey = !!target?.closest('input[type="range"]') && !SLIDER_KEYS.test(event.key);
  if (!freeKey && target?.closest('input, textarea, select, [contenteditable=""], [contenteditable="true"]')) return true;
  if (target?.closest('[role="listbox"], [role="dialog"], dialog')) return true;
  if (!allowButtons && target?.closest('button, a[href], summary, [role="button"]')) return true;
  return !!document.querySelector('[aria-modal="true"], dialog[open]');
}
