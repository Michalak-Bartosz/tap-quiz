import { expect, test } from '@playwright/test';
import { createRoom, openPhone, openQuiz, seedQuiz } from './helpers/room';
import { png } from './helpers/media';

// Regression: scaling the Host up for a TV also scaled the image cap, so a tall picture pushed the answer tiles off a 1080p screen.
test('a tall question image leaves the answer tiles on screen at 1080p', async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 1920, height: 1080 } });
  await seedQuiz(context, [{ id: 'a', text: 'Tall image?', options: ['a', 'b', 'c', 'd'], correctOptionIndex: 0, timeLimit: 30, imageUrl: png(300, 900) }], { title: 'Tall image quiz', rules: null });
  const host = await openQuiz(context, 'Tall image quiz');
  const link = await createRoom(host);
  await openPhone(context, link, 'Ola', { viewport: null });
  await expect(host.locator('.roster-player')).toHaveCount(1);
  await host.getByRole('button', { name: /Start game/ }).click();
  const image = host.locator('.host-question-image');
  await expect(image).toBeVisible();
  const box = await image.boundingBox();
  // Two columns at 1080p: the picture is big (it used to be capped at 34% of the height) but never pushes the tiles off screen.
  expect(box!.height).toBeGreaterThanOrEqual(1080 * 0.4);
  expect(box!.height).toBeLessThanOrEqual(1080 * 0.75);
  const lastTile = await host.locator('.answer-option').last().boundingBox();
  expect(lastTile!.y + lastTile!.height).toBeLessThanOrEqual(1080);
  await context.close();
});
