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
    // A time limit draining (DeadlineBar) ends with the limit, not with the screen settling.
    const moving = () => document.getAnimations()
      .some((animation) => animation.effect?.getTiming().iterations !== Infinity && !(animation as CSSAnimation).animationName?.startsWith('deadline-')
        && (animation.playState === 'running' || animation.pending));
    do await new Promise(requestAnimationFrame);
    while (moving());
  });
}
