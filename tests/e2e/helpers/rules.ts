import { expect, type Page } from '@playwright/test';

/**
 * Keeps a question open until the Host ends it, for a game played through the Setup screen with a demo quiz. Seeding localStorage
 * is not enough, because the preset a quiz suggests replaces the remembered room options when the screen opens. Both ways a
 * question closes by itself make the Host's "End question" button disappear under the click on slower runners:
 * - with one Player, 1.8 s after the answer, so the early end is turned off;
 * - at the time limit (10-15 s in the demos), so every question gets 90 s, more than a test lasts.
 */
export async function keepQuestionsOpen(host: Page): Promise<void> {
  const advanced = host.locator('details.room-advanced');
  if (!(await advanced.evaluate((element) => (element as HTMLDetailsElement).open))) await advanced.locator('summary').click();
  const autoEnd = host.getByRole('checkbox', { name: 'End the question when everyone has answered' });
  await autoEnd.uncheck();
  await expect(autoEnd).not.toBeChecked();
  const time = host.getByRole('button', { name: /^Time per question/ }).filter({ has: host.locator('.select-value') });
  await time.click();
  await host.getByRole('option', { name: '90 s for every question' }).click();
  await expect(time).toContainText('90 s');
}
