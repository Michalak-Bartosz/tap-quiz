import { expect, test, type Page } from '@playwright/test';
import { localizedDemoQuizzes } from '../../src/demo/demoQuizzes';

// Every demo quiz covers each question kind and option; this plays each one through with a Host and a Player.
// Koala runs solo with dynamic scoring; Beaver runs in team mode with fixed scoring.
const demos = [
  { locale: 'en', title: 'Koala quiz', fixed: false },
  { locale: 'en', title: 'Beaver quiz', fixed: true },
] as const;
const KINDS = ['choice', 'tf', 'order', 'image', 'audio', 'video', 'slider', 'text', 'youtube', 'imageaudio', 'slider'];

for (const demo of demos) {
  test(`the "${demo.title}" demo plays end to end, every question type`, async ({ context }) => {
    test.setTimeout(90_000);
    await context.addInitScript((locale) => {
    if (!localStorage.getItem('tapquiz_room_options_v1')) localStorage.setItem('tapquiz_room_options_v1', JSON.stringify({ autoEndWhenAllAnswered: false }));
      if (localStorage.getItem('tapquiz_settings_v1')) return;
      localStorage.setItem('tapquiz_settings_v1', JSON.stringify({ locale, theme: 'light', hapticsEnabled: false }));
    }, demo.locale);
    // Keep the run hermetic: the YouTube clip is skipped from the Host instead of streamed.
    await context.route(/^https:\/\/(www\.youtube\.com|s\.ytimg\.com)\//, (route) => route.abort());
    const host = await context.newPage();
    const errors: string[] = [];
    host.on('pageerror', (error) => errors.push(error.message));
    await host.goto('/');
    await host.locator('.quiz-card').filter({ hasText: demo.title }).locator('.quiz-select').click();
    await host.getByRole('button', { name: /Set up a Room/ }).click();
    if (demo.fixed) {
      await host.getByRole('radio', { name: /Team up/ }).click();
      await host.locator('[aria-labelledby^="setup-scoring-label"]').click();
      await host.getByRole('option', { name: /Fixed/ }).click();
    }
    await host.getByRole('button', { name: /Create Room/ }).click();
    const link = await host.getByRole('textbox', { name: 'Your room link' }).inputValue();

    const phone = await context.newPage();
    await phone.setViewportSize({ width: 360, height: 640 });
    await phone.goto(link);
    await phone.getByLabel('Your name').fill('Ola');
    // In team mode the first Join looks the Room up and then asks for a team.
    if (demo.fixed) {
      await phone.getByRole('button', { name: /Join/ }).click();
      const teamSelect = phone.getByRole('button', { name: /Choose your team/ });
      await expect(teamSelect).toBeVisible({ timeout: 30_000 });
      await teamSelect.click();
      await phone.getByRole('listbox').getByRole('option').first().click();
    }
    await phone.getByRole('button', { name: /Join/ }).click();
    await expect(phone.locator('.player-waiting')).toBeVisible({ timeout: 10_000 });
    // The aborted YouTube preload fails; the Host carries on anyway.
    await host.getByRole('button', { name: 'Continue despite media error' }).click({ timeout: 25_000 }).catch(() => undefined);
    await host.getByRole('button', { name: /Start game/ }).click();

    const seen: string[] = [];
    for (let index = 0; index < KINDS.length; index += 1) {
      await expect(phone.locator('.answering-page, .order-answer')).not.toHaveCount(0, { timeout: 30_000 });
      seen.push(await answer(host, phone, orderItems(demo.title, index), index));
      await host.getByRole('button', { name: /End question/ }).click();
      await expect(phone.locator('.result-page')).toBeVisible({ timeout: 20_000 });
      if (index === 0 && demo.fixed) await expect(phone.locator('.result-page')).toContainText('+1,000');
      if (index < KINDS.length - 1) await host.getByRole('button', { name: /Next question/ }).click();
    }
    expect(seen).toEqual(KINDS);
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
    phone.locator('.is-true-false').waitFor({ timeout: 15_000 }).then(() => 'tf'),
    phone.locator('.answer-option').first().waitFor({ timeout: 15_000 }).then(() => 'tiles'),
  ]);
  if (kind === 'tiles' && index === 8) {
    // The remote YouTube clip never starts in this run; the Host skips it to open the answers.
    await host.getByRole('button', { name: 'Skip audio' }).click();
    await phone.locator('.answer-option').nth(0).click();
    return 'youtube';
  }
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
    await phone.locator('.answer-option').nth(0).click();
    return 'tf';
  }
  const media = host.locator('.host-media-player');
  if (index < 3) {
    await phone.locator('.answer-option').nth(0).click();
    return 'choice';
  }
  // The Host renders the picture or the clip for the current question.
  await expect(media.locator('img, audio, video').first()).toBeAttached({ timeout: 15_000 });
  if (index === 9) await expect(media.locator('audio')).toBeAttached();
  const hasImage = await media.locator('img').count();
  const hasVideo = await media.locator('video').count();
  const hasAudio = await media.locator('audio').count();
  // Media questions wait for the clip; start it from the Host if the browser blocked autoplay.
  if (hasVideo || hasAudio) {
    await media.evaluate((root) => { void (root.querySelector('video, audio') as HTMLMediaElement | null)?.play(); });
    await expect(phone.locator('.answer-option').first()).toBeEnabled({ timeout: 20_000 });
  }
  await phone.locator('.answer-option').nth(0).click();
  return hasImage && hasAudio ? 'imageaudio' : hasImage ? 'image' : hasVideo ? 'video' : hasAudio ? 'audio' : 'choice';
}
