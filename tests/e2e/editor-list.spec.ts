import { expect, test } from '@playwright/test';
import { question, seedQuiz } from './helpers/room';

/** Everything a row of the question list can carry at once: its own time, a multiplier, a clip and one person who answers. */
const crowded = (text: string, extra: Record<string, unknown> = {}) =>
  question(text, { timeLimit: 120, pointsWeight: 1.5, audioSourceType: 'url', audioUrl: 'https://example.invalid/clip.mp3', ...extra });

// The selected row also shows its four buttons, which leaves the words the least room.
for (const fontSize of [16, 24]) test(`the question list names every type of question in full (${fontSize}px letters)`, async ({ page, context, browserName }) => {
  test.skip(fontSize !== 16 && browserName !== 'chromium', 'The default font size is set through the Chrome DevTools Protocol.');
  await seedQuiz(context, [
    crowded('Buzz for this one', { delivery: 'buzzer' }),
    crowded('How many hours does a koala sleep in a day?', { kind: 'SLIDER', delivery: 'single', options: [], correctOptionIndex: 0, slider: { min: 0, max: 24, step: 1, correct: 20, tolerance: 0 } }),
  ]);
  if (fontSize !== 16) {
    const session = await context.newCDPSession(page);
    await session.send('Page.enable');
    await session.send('Page.setFontSizes', { fontSizes: { standard: fontSize } });
  }
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto('./');
  await page.getByRole('button', { name: 'Edit quiz: Room quiz' }).click();
  const rows = page.locator('.sidebar-select');
  await expect(rows).toHaveCount(2);
  for (const index of [0, 1]) {
    await rows.nth(index).click();
    await expect(rows.nth(index)).toHaveAttribute('aria-current', 'true');
    for (const name of await page.locator('.sidebar-copy small').all()) {
      await expect.poll(() => name.evaluate((element) => element.scrollWidth - element.clientWidth)).toBeLessThanOrEqual(0);
    }
  }
  // The rest of what is set stays on the row, over its picture.
  await expect(rows.first()).toContainText('120s');
  await expect(rows.first()).toContainText('×1.5');
  // A clip and the buzzer, each with its mark.
  await expect(rows.first().locator('.thumb-flags [title]')).toHaveCount(2);
});
