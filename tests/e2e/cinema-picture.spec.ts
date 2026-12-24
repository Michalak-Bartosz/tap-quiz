import { expect, test, type Page } from '@playwright/test';
import { png, wav } from './helpers/media';
import { createRoom, joinPhone, openQuiz, seedQuiz } from './helpers/room';
import { animationsDone } from './helpers/settle';

// The bar with the question used to lie over the top of the picture in cinema mode.
const question = (imageUrl: string, extra: object = {}) => ({
  id: 'p', text: 'Which of the two towers shown on this photograph was finished first, and by roughly how many years, if you had to guess?',
  options: ['A', 'B', 'C', 'D'], correctOptionIndex: 1, timeLimit: 60, imageUrl, ...extra,
});

/** How far the picture is from where it should be: under the bar, on the screen, and as tall or as wide as the room allows. */
async function expectPictureUnder(page: Page, bar: string) {
  await animationsDone(page);
  await expect.poll(() => page.evaluate((selector) => {
    const picture = document.querySelector('.image-stage')!.getBoundingClientRect();
    const player = document.querySelector('.host-media-player')!.getBoundingClientRect();
    const strip = document.querySelector(selector)!.getBoundingClientRect();
    const others = document.querySelector('.host-media-player')!.children.length > 1;
    const toggle = document.querySelector('.cinema-toggle')!.getBoundingClientRect();
    return {
      underSwitch: toggle.left < picture.right && toggle.right > picture.left && toggle.top < picture.bottom && toggle.bottom > picture.top,
      covered: Math.max(0, Math.round(strip.bottom - picture.top)),
      below: Math.max(0, Math.round(picture.bottom - innerHeight)),
      fills: others || Math.abs(picture.height - player.height) <= 2 || Math.abs(picture.width - player.width) <= 2,
    };
  }, bar)).toEqual({ underSwitch: false, covered: 0, below: 0, fills: true });
}

for (const viewport of [{ width: 1280, height: 720 }, { width: 1920, height: 1080 }, { width: 390, height: 844 }]) {
  for (const [shape, picture] of [['wide', png(1600, 900)], ['tall', png(900, 1600)]] as const) {
    test(`Host cinema mode shows a ${shape} picture under the question (${viewport.width}x${viewport.height})`, async ({ context }) => {
      await seedQuiz(context, [question(picture)], { title: 'Picture quiz', rules: null });
      const host = await openQuiz(context, 'Picture quiz', (page) => page.setViewportSize(viewport));
      await joinPhone(context, await createRoom(host), 'Ola');
      await host.bringToFront();
      await host.getByRole('button', { name: /Start game/ }).click();
      await expect(host.locator('.image-stage img')).toBeVisible();
      await host.keyboard.press('f');
      await expect(host.locator('.host-question-body')).toHaveClass(/is-cinema/);
      await expectPictureUnder(host, '.host-question-body > .stage-question');
      // Wide screens: the switch stays in the top corner, on the bar.
      if (viewport.width > 600) expect((await host.locator('.cinema-toggle').boundingBox())!.y).toBeLessThan(viewport.height * 0.1);
      await host.screenshot({ path: `test-results/cinema-picture-${shape}-${viewport.width}.png` });
    });
  }
}

test('Host cinema mode shows a picture with a sound file under the question', async ({ context }) => {
  await seedQuiz(context, [question(png(900, 1600), { audioSourceType: 'base64', audioUrl: `data:audio/wav;base64,${wav(20).toString('base64')}` })], { title: 'Picture quiz', rules: null });
  const host = await openQuiz(context, 'Picture quiz', (page) => page.setViewportSize({ width: 1280, height: 720 }));
  await joinPhone(context, await createRoom(host), 'Ola');
  await host.bringToFront();
  await host.getByRole('button', { name: /Start game/ }).click();
  await expect(host.locator('.image-stage img')).toBeVisible();
  // A sound clip may open in cinema mode by itself.
  if (!(await host.locator('.host-question-body.is-cinema').count())) await host.keyboard.press('f');
  await expect(host.locator('.host-question-body')).toHaveClass(/is-cinema/);
  await expectPictureUnder(host, '.host-question-body > .stage-question');
  await host.screenshot({ path: 'test-results/cinema-picture-sound.png' });
  await expect.poll(() => host.evaluate(() => Math.max(...[...document.querySelectorAll('.host-media-player > *')].map((part) => part.getBoundingClientRect().bottom)) - innerHeight)).toBeLessThanOrEqual(0);
});

for (const viewport of [{ width: 1280, height: 720 }, { width: 844, height: 390 }, { width: 390, height: 844 }]) {
  test(`Practice cinema mode shows a picture under its top line (${viewport.width}x${viewport.height})`, async ({ context }) => {
    // A very wide picture reaches the corners of a wide screen, a tall one the top and bottom of a phone's.
    await seedQuiz(context, [question(viewport.width > viewport.height ? png(2000, 900) : png(900, 1600))], { title: 'Picture quiz' });
    const page = await context.newPage();
    await page.setViewportSize(viewport);
    await page.goto('./');
    await page.locator('.quiz-card').filter({ hasText: 'Picture quiz' }).getByRole('button', { name: /Practice/ }).first().click();
    await page.getByRole('button', { name: /Start practice/ }).click();
    await expect(page.locator('.image-stage img')).toBeVisible();
    await page.keyboard.press('f');
    await expect(page.locator('.practice-play')).toHaveClass(/is-cinema/);
    await expectPictureUnder(page, '.practice-topline');
    await page.screenshot({ path: `test-results/cinema-practice-picture-${viewport.width}.png` });
  });
}
