import type { Page } from '@playwright/test';

/**
 * Waits until fonts are in and every animation that ends has ended. A screen is "visible" while it still slides or grows in, so
 * geometry must not be measured before this: on a busy runner the entrance is still under way when the first read happens.
 */
export async function animationsDone(page: Page): Promise<void> {
  await page.evaluate(async () => {
    await document.fonts.ready;
    await Promise.all(document.getAnimations()
      .filter((animation) => animation.effect?.getTiming().iterations !== Infinity)
      .map((animation) => animation.finished.catch(() => null)));
  });
}
