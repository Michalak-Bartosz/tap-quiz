import { expect, test } from '@playwright/test';
import { createRoom, joinPhone, openQuiz, seedQuiz } from './helpers/room';

// A clip that cannot be preloaded blocks the start in the lobby (with a way to continue); once the game runs the
// warning must not come back for the clips that are still ahead.
test('the media preload warning shows in the lobby only, not again during the game', async ({ context }) => {
  const base = { options: ['A', 'B', 'C', 'D'], correctOptionIndex: 1, timeLimit: 20, audioStartSec: 0 };
  const questions = [
    { ...base, id: 'a', text: 'Plain', },
    { ...base, id: 'b', text: 'Broken clip', audioSourceType: 'url', audioUrl: 'http://127.0.0.1:9/missing.mp3' },
  ];
  await seedQuiz(context, questions, { title: 'Preload quiz', rules: null });
  const page = await openQuiz(context, 'Preload quiz');
  const link = await createRoom(page);
  await joinPhone(context, link, 'Ola', { viewport: null });
  await page.bringToFront();
  const warning = page.getByRole('button', { name: 'Continue despite media error' });
  await expect(warning).toBeVisible({ timeout: 20_000 });
  // The warning sits next to Start game, not over the page controls: Close Room stays reachable.
  const close = page.getByRole('button', { name: /Close Room/ });
  const box = (await close.boundingBox())!;
  expect(await page.evaluate(([x, y]) => document.elementFromPoint(x, y)?.closest('button')?.textContent ?? '', [box.x + box.width / 2, box.y + box.height / 2])).toContain('Close Room');
  await warning.click();
  await expect(warning).toHaveCount(0);
  await page.getByRole('button', { name: /Start game/ }).click();
  await expect(page.locator('.host-question-body')).toBeVisible();
  await page.waitForTimeout(2500);
  await expect(warning).toHaveCount(0);
});
