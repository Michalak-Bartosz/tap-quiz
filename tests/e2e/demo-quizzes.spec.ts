import { expect, test, type Page } from '@playwright/test';
import { localizedDemoQuizzes } from '../../src/demoQuizzes';

// Every demo quiz has one question of each kind; this plays each one through with a Host and a Player.
const demos = [
  { locale: 'en', title: 'Koala quiz' },
  { locale: 'en', title: 'Beaver quiz' },
] as const;

for (const demo of demos) {
  test(`the "${demo.title}" demo plays end to end, every question type`, async ({ context }) => {
    await context.addInitScript((locale) => {
      if (localStorage.getItem('tapquiz_settings_v1')) return;
      localStorage.setItem('tapquiz_settings_v1', JSON.stringify({ locale, theme: 'light', hapticsEnabled: false }));
    }, demo.locale);
    const host = await context.newPage();
    const errors: string[] = [];
    host.on('pageerror', (error) => errors.push(error.message));
    await host.goto('/');
    await host.locator('.quiz-card').filter({ hasText: demo.title }).locator('.quiz-select').click();
    await host.getByRole('button', { name: /Set up a Room/ }).click();
    await host.getByRole('button', { name: /Create Room/ }).click();
    const link = await host.getByRole('textbox', { name: 'Your room link' }).inputValue();

    const phone = await context.newPage();
    await phone.setViewportSize({ width: 360, height: 640 });
    await phone.goto(link);
    await phone.getByLabel('Your name').fill('Ola');
    await phone.getByRole('button', { name: /Join/ }).click();
    await expect(phone.locator('.player-waiting')).toBeVisible({ timeout: 10_000 });
    await host.getByRole('button', { name: /Start game/ }).click();

    const seen: string[] = [];
    for (let index = 0; index < 8; index += 1) {
      await expect(phone.locator('.answering-page, .order-answer')).not.toHaveCount(0, { timeout: 30_000 });
      seen.push(await answer(host, phone, orderItems(demo.title, index), index));
      await host.getByRole('button', { name: /End question/ }).click();
      await expect(phone.locator('.result-page')).toBeVisible({ timeout: 20_000 });
      if (index < 7) await host.getByRole('button', { name: /Next question/ }).click();
    }
    expect(seen).toEqual(['choice', 'tf', 'order', 'image', 'audio', 'video', 'slider', 'text']);
    expect(errors).toEqual([]);
  });
}

function orderItems(title: string, index: number): string[] {
  const quiz = localizedDemoQuizzes('en').find((candidate) => candidate.title === title);
  return quiz?.questions[index].options ?? [];
}

/** Answers the current question on the phone the right way for its type; returns which type it was. */
async function answer(host: Page, phone: Page, orderNames: string[], index: number): Promise<string> {
  const kind = await Promise.race([
    phone.locator('.order-answer').waitFor({ timeout: 15_000 }).then(() => 'order'),
    phone.locator('.slider-answer').waitFor({ timeout: 15_000 }).then(() => 'slider'),
    phone.locator('.text-answer').waitFor({ timeout: 15_000 }).then(() => 'text'),
    phone.locator('.tf-grid').waitFor({ timeout: 15_000 }).then(() => 'tf'),
    phone.locator('.answer-tile').first().waitFor({ timeout: 15_000 }).then(() => 'tiles'),
  ]);
  if (kind === 'order') {
    for (const name of orderNames) await phone.locator('.order-pool button', { hasText: name }).first().click();
    await phone.locator('.order-answer button.button-primary, .order-answer .send-order').last().click();
    return 'order';
  }
  if (kind === 'slider') {
    await phone.getByRole('button', { name: 'Send value' }).click();
    return 'slider';
  }
  if (kind === 'text') {
    await phone.locator('.text-answer-input').fill('Hello');
    await phone.getByRole('button', { name: 'Send answer' }).click();
    return 'text';
  }
  if (kind === 'tf') {
    await phone.locator('.answer-tile').nth(0).click();
    return 'tf';
  }
  const media = host.locator('.host-media-player');
  if (!(await host.locator('.host-media-player').count()) && index < 3) return 'choice';
  // The Host renders the picture or the clip for the current question.
  await expect(media.locator('img, audio, video').first()).toBeAttached({ timeout: 15_000 });
  const hasImage = await media.locator('img').count();
  const hasVideo = await media.locator('video').count();
  const hasAudio = await media.locator('audio').count();
  // Media questions wait for the clip; start it from the Host if the browser blocked autoplay.
  if (hasVideo || hasAudio) {
    await media.evaluate((root) => { void (root.querySelector('video, audio') as HTMLMediaElement | null)?.play(); });
    await expect(phone.locator('.answer-tile').first()).toBeEnabled({ timeout: 20_000 });
  }
  await phone.locator('.answer-tile').nth(0).click();
  return hasImage ? 'image' : hasVideo ? 'video' : hasAudio ? 'audio' : 'choice';
}
