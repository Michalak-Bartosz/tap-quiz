import { expect, test } from '@playwright/test';

// Regression: on a 4K TV the Host column used to fill about a quarter of the width with tiny text.
for (const size of [{ width: 1920, height: 1080 }, { width: 3840, height: 2160 }]) {
  test(`Host screens scale up on a ${size.width}x${size.height} display`, async ({ browser }) => {
    const context = await browser.newContext({ viewport: size });
    await context.addInitScript(() => {
      if (localStorage.getItem('tapquiz_custom_quizzes_v1')) return;
      localStorage.setItem('tapquiz_settings_v1', JSON.stringify({ locale: 'en', theme: 'light', hapticsEnabled: false }));
      localStorage.setItem('tapquiz_custom_quizzes_v1', JSON.stringify([{
        storageId: 'tv-quiz',
        quiz: { title: 'TV quiz', description: '', questions: [{ id: 'q', text: '2 + 2?', options: ['3', '4', '5', '6'], correctOptionIndex: 1, timeLimit: 30 }] },
      }]));
    });
    const host = await context.newPage();
    await host.goto('/');
    await host.locator('.quiz-card').filter({ hasText: 'TV quiz' }).locator('.quiz-select').click();
    await host.getByRole('button', { name: /Set up a Room/ }).click();
    await host.getByRole('button', { name: /Create Room/ }).click();
    await expect(host.locator('h1:focus')).toHaveText(/Bring your people in/);
    const widthShare = async () => host.locator('.host-room-page').evaluate((element) => element.getBoundingClientRect().width / window.innerWidth);
    expect(await widthShare()).toBeGreaterThan(size.width > 3000 ? 0.6 : 0.5);
    expect(await host.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    const link = await host.getByRole('textbox', { name: 'Your room link' }).inputValue();
    const phone = await context.newPage();
    await phone.setViewportSize({ width: 360, height: 640 });
    await phone.goto(link);
    await phone.getByLabel('Your name').fill('Ola');
    await phone.getByRole('button', { name: /Join/ }).click();
    await expect(host.locator('.roster-player')).toHaveCount(1);
    await host.getByRole('button', { name: /Start game/ }).click();
    await expect(host.locator('.answer-option').first()).toBeVisible();
    expect(await widthShare()).toBeGreaterThan(size.width > 3000 ? 0.6 : 0.5);
    expect(await host.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await context.close();
  });
}
