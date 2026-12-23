import { expect, test, type BrowserContext, type Page } from '@playwright/test';

test.use({ hasTouch: true, isMobile: true, viewport: { width: 360, height: 740 } });

const NAMES = ['Alexandra Montgomery', 'Bart'];

async function openGame(context: BrowserContext): Promise<{ host: Page; players: Page[] }> {
  await context.addInitScript(() => {
    if (localStorage.getItem('tapquiz_settings_v1')) return;
    localStorage.setItem('tapquiz_settings_v1', JSON.stringify({ locale: 'en', theme: 'light', hapticsEnabled: false }));
    localStorage.setItem('tapquiz_custom_quizzes_v1', JSON.stringify([{
      storageId: 'phone-layout',
      quiz: { title: 'Phone layout', description: '', questions: [
        { id: 'q1', text: 'Name a city', kind: 'ORAL', options: [], correctOptionIndex: 0, timeLimit: 60, delivery: 'buzzer', buzzer: {} },
      ] },
    }]));
  });
  const host = await context.newPage();
  await host.goto('/');
  await host.locator('.quiz-card').filter({ hasText: 'Phone layout' }).locator('.quiz-select').click();
  await host.getByRole('button', { name: 'Set up a Room' }).click();
  await host.getByRole('button', { name: 'Create Room' }).click();
  const link = await host.getByRole('textbox', { name: 'Your room link' }).inputValue();
  const players: Page[] = [];
  for (const name of NAMES) {
    const player = await context.newPage();
    await player.goto(link);
    await player.getByLabel('Your name').fill(name);
    await player.getByRole('button', { name: 'Join Room' }).click();
    await expect(player.locator('.player-waiting')).toBeVisible();
    players.push(player);
  }
  return { host, players };
}

const width = (page: Page, selector: string) => page.locator(selector).first().evaluate((el) => el.getBoundingClientRect().width);

test('on a phone the judge link stays out of the way, names stay readable and the waiting buzzer keeps its size', async ({ context }) => {
  const { host, players: [first, second] } = await openGame(context);

  // The block that sticks to the bottom of the screen holds Start game only: with the link inside it covered the roster.
  await expect(host.locator('.judge-invite')).toBeVisible();
  await expect(host.locator('.lobby-start .judge-invite')).toHaveCount(0);
  // The code to show others comes first, and Start game is on screen with the number of Players, before any scrolling.
  await host.bringToFront();
  await expect(host.locator('.qr-wrap')).toBeInViewport();
  const start = host.getByRole('button', { name: 'Start game' });
  await expect(start).toBeInViewport({ ratio: 1 });
  await expect(start).toContainText('2 players');

  await host.getByRole('button', { name: 'Start game' }).click();
  await first.bringToFront();
  await first.locator('.buzzer-button:not([aria-disabled="true"])').click();
  await expect(first.locator('.buzzer-page[data-buzzer-state="mine"]')).toBeVisible();
  await second.bringToFront();
  await expect(second.locator('.buzzer-page[data-buzzer-state="other"]')).toBeVisible();
  expect(await second.locator('.buzzer-button').evaluate((el) => el.getBoundingClientRect().height)).toBeGreaterThanOrEqual(150);

  await host.bringToFront();
  await host.getByRole('button', { name: 'Correct' }).click();
  await expect(host.locator('.stage-scores')).toBeVisible();
  // A name used to be squeezed to one letter per line between the rank and the points.
  expect(await width(host, '.stage-scores strong')).toBeGreaterThan(160);

  await host.getByRole('button', { name: /final podium/ }).click();
  await expect(host.locator('.final-standing-row')).toHaveCount(2);
  expect(await width(host, '.final-standing-row strong')).toBeGreaterThan(140);
});
