import type { Page } from '@playwright/test';

/**
 * Waits until fonts are in and every animation that ends has ended. A screen is "visible" while it still slides or grows in, so
 * geometry must not be measured before this: on a busy runner the entrance is still under way when the first read happens.
 *
 * It asks frame by frame instead of awaiting `animation.finished`: after a resize Chromium can leave that promise unresolved
 * for a transition that has already ended, when nothing makes it draw another frame.
 */
export async function animationsDone(page: Page): Promise<void> {
  await page.evaluate(async () => {
    await document.fonts.ready;
    // A time limit draining ends with the limit, not with the screen settling: DeadlineBar runs for the whole limit, and the
    // countdown ring and the phone's progress bar start a new one-second transition on every tick, with no frame between them.
    const timeLimit = (animation: Animation) => {
      if ((animation as CSSAnimation).animationName?.startsWith('deadline-')) return true;
      const property = (animation as CSSTransition).transitionProperty;
      const target = (animation.effect as KeyframeEffect | null)?.target;
      return (property === 'stroke-dashoffset' && !!target?.matches('.countdown-ring-arc'))
        || (property === 'width' && !!target?.matches('.player-progress > span'));
    };
    const moving = () => document.getAnimations()
      .some((animation) => animation.effect?.getTiming().iterations !== Infinity && !timeLimit(animation) && (animation.playState === 'running' || animation.pending));
    do await new Promise(requestAnimationFrame);
    while (moving());
  });
}
