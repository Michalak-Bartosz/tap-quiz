import { expect, test, type BrowserContext, type Page } from '@playwright/test';
import { stubYouTube, youtube } from './helpers/youtube';

/*
 * The Host's buttons on the cinema stage share the screen with the player's own layer, which covers the whole picture.
 * Being visible is not enough there: each button has to be the thing the pointer really lands on.
 */
async function startCinema(context: BrowserContext) {
  await context.addInitScript(() => {
    if (localStorage.getItem('tapquiz_custom_quizzes_v1')) return;
    localStorage.setItem('tapquiz_settings_v1', JSON.stringify({ locale: 'en', theme: 'light', hapticsEnabled: false }));
    const question = { id: 'a', text: 'Which song is this, and who sings it in the video?', options: ['A', 'B', 'C', 'D'], correctOptionIndex: 1, timeLimit: 60, audioSourceType: 'youtube', youtubeVideoId: 'dQw4w9WgXcQ', audioStartSec: 0, audioDurationSec: 30 };
    localStorage.setItem('tapquiz_custom_quizzes_v1', JSON.stringify([{ storageId: 'yt', quiz: { title: 'Cinema quiz', description: '', questions: [question] } }]));
  });
  await stubYouTube(context);
  const page = await context.newPage();
  await page.goto('/');
  await page.locator('.quiz-card').filter({ hasText: 'Cinema quiz' }).locator('.quiz-select').click();
  await page.getByRole('button', { name: /Set up a Room/ }).click();
  await page.getByRole('button', { name: /Create Room/ }).click();
  const link = await page.getByRole('textbox', { name: 'Your room link' }).inputValue();
  const phone = await context.newPage();
  await phone.setViewportSize({ width: 360, height: 640 });
  await phone.goto(link);
  await phone.getByLabel('Your name').fill('Ola');
  await phone.getByRole('button', { name: /Join/ }).click();
  await expect(phone.locator('.player-waiting')).toBeVisible({ timeout: 10_000 });
  await page.bringToFront();
  await page.getByRole('button', { name: /Start game/ }).click();
  await expect(page.locator('.host-question-body')).toHaveClass(/is-cinema/);
  return page;
}

/** What the pointer would hit at the middle and near the corners of every Host button on the stage. */
const covered = (page: Page) => page.locator('.host-question-body.is-cinema > .host-question-media').evaluate((media) =>
  [...media.querySelectorAll<HTMLButtonElement>('button.button')].filter((button) => button.offsetParent !== null).flatMap((button) => {
    const { left, right, top, bottom, width, height } = button.getBoundingClientRect();
    // Inside the rounded corners, which grow with the TV zoom (a point outside the curve lands on what is behind).
    const inset = 12;
    const points = [[left + width / 2, top + height / 2], [left + inset, top + inset], [right - inset, top + inset], [left + inset, bottom - inset], [right - inset, bottom - inset]];
    return points.flatMap(([x, y]) => {
      const hit = document.elementFromPoint(x, y);
      return hit && button.contains(hit) ? [] : [`${button.textContent?.trim()} at ${Math.round(x)},${Math.round(y)} is under ${hit?.className}`];
    });
  }));

const viewports = [{ width: 1440, height: 900 }, { width: 1280, height: 720 }, { width: 1920, height: 1080 }, { width: 1024, height: 768 }, { width: 2560, height: 1080 }, { width: 3840, height: 2160 }, { width: 800, height: 1100 }];

for (const viewport of viewports) {
  test(`Skip audio takes a real click in cinema mode (${viewport.width}x${viewport.height})`, async ({ browser }) => {
    const context = await browser.newContext({ viewport });
    const page = await startCinema(context);
    await youtube(page).start();
    const skip = page.getByRole('button', { name: 'Skip audio' });
    await expect(skip).toBeVisible();
    // With the player's bar hidden and again after the pointer has woken it.
    await expect.poll(() => covered(page)).toEqual([]);
    await page.mouse.move(viewport.width / 2, viewport.height / 2);
    await expect(page.locator('.youtube-controls')).toHaveClass(/is-active/);
    await expect.poll(() => covered(page)).toEqual([]);
    // A raw mouse click lands on whatever is on top, exactly like the Host's.
    const area = (await skip.boundingBox())!;
    await page.mouse.click(area.x + area.width / 2, area.y + area.height / 2);
    await expect(skip).toBeHidden();
    await expect(page.locator('.answer-board')).toBeVisible();
    await context.close();
  });
}
