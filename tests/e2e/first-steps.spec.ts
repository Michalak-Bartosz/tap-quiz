import { expect, test } from '@playwright/test';
import { useEnglish } from './helpers/app';
import { createRoom, joinPhone, openRoom, openSetup, question } from './helpers/room';

// What somebody who has never seen the app looks for first: playing any quiz, the button that starts, joining, and an ending.

test('every quiz card sets up a Room with its own quiz', async ({ page }) => {
  await useEnglish(page);
  await page.goto('./');
  await page.locator('.quiz-card').filter({ hasText: 'Beaver quiz' }).getByRole('button', { name: /Set up a Room/ }).click();
  await expect(page.locator('.setup-quiz-card')).toContainText('Beaver quiz');
});

test('the start buttons are on screen without scrolling', async ({ page }) => {
  await useEnglish(page);
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto('./');
  await page.locator('.quiz-card.selected .quiz-launch').click();
  await expect(page.getByRole('button', { name: /Create Room/ })).toBeInViewport({ ratio: 1 });

  await page.setViewportSize({ width: 390, height: 740 });
  await page.goto('./');
  await page.locator('.quiz-card').first().getByRole('button', { name: /Practice solo/ }).click();
  await expect(page.getByRole('button', { name: /Start practice/ })).toBeInViewport({ ratio: 1 });
});

test('a toast on a phone sits above the pinned start button', async ({ page }) => {
  await useEnglish(page);
  await page.setViewportSize({ width: 390, height: 740 });
  await page.goto('./');
  // An error toast stays until it is dismissed, so it follows the visitor to the next screen.
  await page.locator('input[type=file]').first().setInputFiles({ name: 'broken.json', mimeType: 'application/json', buffer: Buffer.from('{nope') });
  await expect(page.locator('.toast-item')).toBeVisible();
  await page.locator('.quiz-card').first().getByRole('button', { name: /Set up a Room/ }).click();
  const button = page.getByRole('button', { name: /Create Room/ });
  await expect(button).toBeInViewport({ ratio: 1 });
  await expect.poll(async () => {
    const [toast, box] = [await page.locator('.toast-item').boundingBox(), await button.boundingBox()];
    return toast && box ? box.y - (toast.y + toast.height) : -1;
  }).toBeGreaterThanOrEqual(0);
});

test('joining is offered on the library itself', async ({ page }) => {
  await useEnglish(page);
  await page.goto('./');
  await page.getByRole('button', { name: 'Join a game' }).click();
  await expect(page.getByLabel(/^Invitation link/)).toBeVisible();
  // Nobody invited this visitor yet.
  await expect(page.getByText('YOU’RE INVITED')).toHaveCount(0);
});

test('the Host screen shows one spelling of a typed answer', async ({ context }) => {
  const typed = question('Largest rodent?', { kind: 'TEXT', options: [], correctOptionIndex: 0, acceptedAnswers: ['Capybara', 'Capybaras', 'The capybara'] });
  const { host, link } = await openRoom(context, [typed]);
  await joinPhone(context, link, 'Ola');
  await host.getByRole('button', { name: /Start game/ }).click();
  await host.getByRole('button', { name: /End question/ }).click();
  await expect(host.locator('.host-stage').getByText('Capybara', { exact: true })).toBeVisible();
  await expect(host.getByText('Capybaras')).toHaveCount(0);
});

test('a phone whose Room was closed sees the game has ended, with nothing to fill in', async ({ context }) => {
  const host = await openSetup(context);
  const phone = await joinPhone(context, await createRoom(host), 'Ola');
  await host.getByRole('button', { name: 'Close Room' }).click();
  await host.getByRole('alertdialog').getByRole('button', { name: 'Close Room' }).click();
  await expect(phone.getByRole('heading', { name: 'Game over.' })).toBeVisible();
  await expect(phone.getByRole('textbox')).toHaveCount(0);
  // The decoration in the corner covers no letter of the heading, with large browser text either.
  const cdp = await context.newCDPSession(phone);
  await cdp.send('Page.setFontSizes', { fontSizes: { standard: 24, fixed: 24 } });
  await phone.setViewportSize({ width: 390, height: 780 });
  expect(await phone.locator('.join-head h1').evaluate((title) => {
    const star = document.querySelector('.player-illustration svg')!.getBoundingClientRect();
    const letters = document.createRange();
    letters.selectNodeContents(title);
    return [...letters.getClientRects()].some((line) => line.right > star.left && line.left < star.right && line.bottom > star.top && line.top < star.bottom);
  })).toBe(false);
  await phone.getByRole('button', { name: 'Back to library' }).click();
  await expect(phone.getByRole('heading', { name: 'Your quiz library' })).toBeVisible();
});
