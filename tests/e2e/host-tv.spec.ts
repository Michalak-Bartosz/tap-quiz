import { expect, test } from '@playwright/test';
import { openPhone, openQuiz, seedQuiz } from './helpers/room';

// Regression: on a 4K TV the Host column used to fill about a quarter of the width with tiny text.
for (const size of [{ width: 1920, height: 1080 }, { width: 3840, height: 2160 }]) {
  test(`Host screens scale up on a ${size.width}x${size.height} display`, async ({ browser }) => {
    const context = await browser.newContext({ viewport: size });
    await seedQuiz(context, [{ id: 'q', text: '2 + 2?', options: ['3', '4', '5', '6'], correctOptionIndex: 1, timeLimit: 30 }], { title: 'TV quiz', rules: null });
    const host = await openQuiz(context, 'TV quiz');
    await host.getByRole('button', { name: /Create Room/ }).click();
    await expect(host.locator('h1:focus')).toHaveText(/Bring your people in/);
    const widthShare = async () => host.locator('.host-room-page').evaluate((element) => element.getBoundingClientRect().width / window.innerWidth);
    expect(await widthShare()).toBeGreaterThan(0.7);
    expect(await host.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    const link = await host.getByRole('textbox', { name: 'Your room link' }).inputValue();
    await openPhone(context, link, 'Ola');
    await expect(host.locator('.roster-player')).toHaveCount(1);
    await host.getByRole('button', { name: /Start game/ }).click();
    await expect(host.locator('.answer-option').first()).toBeVisible();
    expect(await widthShare()).toBeGreaterThan(0.7);
    expect(await host.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await context.close();
  });
}
