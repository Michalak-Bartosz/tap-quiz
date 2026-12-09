import { expect, test, type Page } from '@playwright/test';

test.beforeEach(async ({ context }) => {
  await context.addInitScript(() => {
    if (localStorage.getItem('tapquiz_settings_v1')) return;
    localStorage.setItem('tapquiz_settings_v1', JSON.stringify({ locale: 'en', theme: 'light', hapticsEnabled: false }));
  });
});

async function answerCurrent(page: Page) {
  const tile = page.locator('.answer-tile').first();
  if (await tile.count()) { await tile.click(); return; }
  if (await page.locator('.order-answer').count()) {
    const pool = page.locator('.order-pool button');
    for (let i = 0; i < await pool.count(); i += 1) await page.locator('.order-pool button:enabled').first().click();
    await page.getByRole('button', { name: /Send|Wyślij/ }).click();
    return;
  }
  if (await page.locator('.text-answer-input').count()) {
    await page.locator('.text-answer-input').fill('nothing');
    await page.getByRole('button', { name: /Send|Wyślij/ }).click();
    return;
  }
  await page.getByRole('button', { name: /Send|Wyślij/ }).click();
}

test('practice solo plays a whole quiz offline-style, then retries the missed questions', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('/');
  await page.locator('.quiz-card').filter({ hasText: 'Koala quiz' }).getByRole('button', { name: /Practice .* solo/ }).click();
  await expect(page.getByRole('heading', { name: /Koala quiz/ })).toBeVisible();
  await page.getByLabel(/Shuffle questions/).check();
  await page.getByLabel(/Shuffle answers/).check();
  await page.getByRole('button', { name: /Start practice/ }).click();

  const total = await (async () => {
    await expect(page.getByText(/Question 1 of \d+/)).toBeVisible();
    return Number((await page.getByText(/Question 1 of \d+/).textContent())!.match(/of (\d+)/)![1]);
  })();
  for (let i = 0; i < total; i += 1) {
    await expect(page.getByText(`Question ${i + 1} of ${total}`)).toBeVisible();
    await answerCurrent(page);
    await expect(page.locator('.practice-feedback')).toBeVisible();
    await page.getByRole('button', { name: i + 1 === total ? /See results/ : /Next question/ }).click();
  }
  await expect(page.getByRole('heading', { name: 'Practice results' })).toBeVisible();
  const retry = page.getByRole('button', { name: /Retry \d+ missed/ });
  await expect(retry).toBeVisible();
  await expect(page.locator('.practice-mistakes li').first()).toBeVisible();
  await retry.click();
  await expect(page.getByText(/Question 1 of \d+/)).toBeVisible();
  await page.getByRole('button', { name: /Quit practice/ }).click();
  await expect(page.getByRole('heading', { name: 'Your quiz library' })).toBeVisible();
  expect(errors).toEqual([]);
});

test('practice from the launch banner works untimed in Polish on a phone', async ({ page, context }) => {
  await context.addInitScript(() => localStorage.setItem('tapquiz_settings_v1', JSON.stringify({ locale: 'pl', theme: 'light', hapticsEnabled: false })));
  await page.setViewportSize({ width: 360, height: 640 });
  await page.goto('/');
  await page.locator('.launch-banner').getByRole('button', { name: /Ćwicz solo/ }).click();
  await page.getByLabel(/Odliczanie czasu/).uncheck();
  await page.getByRole('button', { name: /Zacznij ćwiczyć/ }).click();
  await expect(page.locator('[role=timer]')).toHaveCount(0);
  await answerCurrent(page);
  await expect(page.locator('.practice-feedback')).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});

test('practice shows the audio, video, YouTube and image of media questions', async ({ page }) => {
  await page.goto('/');
  await page.locator('.quiz-card').filter({ hasText: 'Koala quiz' }).getByRole('button', { name: /Practice .* solo/ }).click();
  await page.getByLabel(/Shuffle questions/).uncheck();
  await page.getByLabel(/Countdown/).uncheck();
  await page.getByRole('button', { name: /Start practice/ }).click();
  const seen = new Set<string>();
  for (let i = 0; i < 11; i += 1) {
    await expect(page.getByText(new RegExp(`Question ${i + 1} of`))).toBeVisible();
    const media = page.locator('.practice-media');
    if (await media.count()) {
      // Wait until the player has resolved its source (uploads/base64 are set after mount).
      await expect(media.locator('video, audio, .youtube-player, img').first()).toBeVisible();
      for (const [name, selector] of [['video', 'video'], ['audio', 'audio'], ['youtube', '.youtube-player'], ['image', 'img']]) {
        if (await media.locator(selector).count()) { await expect(media.locator(selector).first()).toBeVisible(); seen.add(name); }
      }
    }
    await answerCurrent(page);
    await page.getByRole('button', { name: i + 1 === 11 ? /See results/ : /Next question/ }).click();
  }
  expect([...seen].sort()).toEqual(['audio', 'image', 'video', 'youtube']);
});
