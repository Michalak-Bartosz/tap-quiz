import { expect, test, type BrowserContext, type Page } from '@playwright/test';

async function openRoom(context: BrowserContext, roomOptions: Record<string, unknown>): Promise<{ host: Page; link: string }> {
  await context.addInitScript((options) => {
    if (localStorage.getItem('tapquiz_settings_v1')) return;
    localStorage.setItem('tapquiz_settings_v1', JSON.stringify({ locale: 'en', theme: 'light', hapticsEnabled: false }));
    localStorage.setItem('tapquiz_room_options_v1', JSON.stringify(options));
    localStorage.setItem('tapquiz_custom_quizzes_v1', JSON.stringify([{ storageId: 'react', quiz: { title: 'React quiz', description: '', questions: [
      { id: 'a', text: 'Pick four?', options: ['3', '4', '5', '6'], correctOptionIndex: 1, timeLimit: 30 },
    ] } }]));
  }, roomOptions);
  const host = await context.newPage();
  await host.goto('/');
  await host.locator('.quiz-card').filter({ hasText: 'React quiz' }).locator('.quiz-select').click();
  await host.getByRole('button', { name: /Set up a Room/ }).click();
  await host.getByRole('button', { name: /Create Room/ }).click();
  const link = await host.getByRole('textbox', { name: 'Your room link' }).inputValue();
  return { host, link };
}

async function joinPlayer(context: BrowserContext, link: string, name: string): Promise<Page> {
  const phone = await context.newPage();
  await phone.setViewportSize({ width: 360, height: 640 });
  await phone.goto(link);
  await phone.getByLabel('Your name').fill(name);
  await phone.getByRole('button', { name: /Join/ }).click();
  await expect(phone.locator('.player-waiting')).toBeVisible({ timeout: 10_000 });
  return phone;
}

test('a reaction from the lobby floats over the Host screen, and the phone rests before the next one', async ({ context }) => {
  const { host, link } = await openRoom(context, { autoEndWhenAllAnswered: false });
  const ola = await joinPlayer(context, link, 'Ola');
  await expect(host.getByRole('button', { name: 'Remove player' })).toHaveCount(1);
  await ola.getByRole('button', { name: 'Fire' }).click();
  await expect(host.locator('.reaction-float')).toContainText('Ola', { timeout: 10_000 });
  await expect(host.locator('.reaction-float')).toContainText('🔥');
  // The emoji stay inside the roster panel: they never cover the QR code.
  const layer = await host.locator('.reaction-layer').boundingBox();
  const qr = await host.locator('.qr-wrap').boundingBox();
  const roster = await host.locator('.roster-panel').boundingBox();
  expect(layer && qr && roster).toBeTruthy();
  expect(layer!.x).toBeGreaterThanOrEqual(roster!.x - 1);
  expect(layer!.x + layer!.width).toBeLessThanOrEqual(roster!.x + roster!.width + 1);
  expect(layer!.y + layer!.height <= qr!.y || layer!.y >= qr!.y + qr!.height || layer!.x >= qr!.x + qr!.width).toBe(true);
  await expect(ola.getByRole('button', { name: 'Applause' })).toHaveAttribute('aria-disabled', 'true');
  await expect(ola.getByRole('button', { name: 'Applause' })).not.toHaveAttribute('aria-disabled', 'true', { timeout: 5_000 });
  await expect(host.locator('.reaction-float')).toHaveCount(0, { timeout: 6_000 });
});

test('with reactions turned off the phone offers none', async ({ context }) => {
  const { host, link } = await openRoom(context, { autoEndWhenAllAnswered: false, reactions: false });
  const ola = await joinPlayer(context, link, 'Ola');
  await expect(host.getByRole('button', { name: 'Remove player' })).toHaveCount(1);
  await expect(ola.locator('.reaction-bar')).toHaveCount(0);
});

test('reactions are not offered while a question is open, and return on the results and the podium', async ({ context }) => {
  const { host, link } = await openRoom(context, { autoEndWhenAllAnswered: false });
  const ola = await joinPlayer(context, link, 'Ola');
  await expect(host.getByRole('button', { name: 'Remove player' })).toHaveCount(1);
  await expect(ola.locator('.reaction-bar')).toBeVisible();
  await host.getByRole('button', { name: /Start game/ }).click();
  await expect(ola.locator('.answering-page')).toBeVisible({ timeout: 10_000 });
  await expect(ola.locator('.reaction-bar')).toHaveCount(0);
  await host.getByRole('button', { name: /End question/ }).click();
  // Round results take reactions too: the row sits on the phone's result screen and the emoji float over the Host's.
  await expect(ola.locator('.result-page')).toBeVisible({ timeout: 10_000 });
  await ola.getByRole('button', { name: 'Laugh' }).click();
  await expect(host.locator('.host-room-page .reaction-float')).toContainText('😂', { timeout: 10_000 });
  await expect(ola.getByRole('button', { name: 'Laugh' })).toBeInViewport();
  await host.getByRole('button', { name: /See final podium/ }).click();
  await expect(ola.locator('.player-podium')).toBeVisible({ timeout: 10_000 });
  // The Host takes one reaction per Player in a while: the earlier one has floated away by then.
  await expect(host.locator('.reaction-float')).toHaveCount(0, { timeout: 6_000 });
  await ola.getByRole('button', { name: 'Party' }).click();
  await expect(host.locator('.podium-page .reaction-float')).toContainText('🎉', { timeout: 10_000 });
  // Sharing the podium picture sits with the main actions, in the first screenful.
  await host.setViewportSize({ width: 1920, height: 1080 });
  const share = host.getByRole('button', { name: 'Share podium image' });
  await expect(share).toBeInViewport();
  await expect(host.locator('.podium-actions')).toContainText('Share podium image');
});

test('keyboard focus stays on a reaction button after pressing it, and taps during the rest are ignored', async ({ context }) => {
  const { host, link } = await openRoom(context, { autoEndWhenAllAnswered: false });
  const ola = await joinPlayer(context, link, 'Ola');
  await expect(host.getByRole('button', { name: 'Remove player' })).toHaveCount(1);
  const fire = ola.getByRole('button', { name: 'Fire' });
  await fire.focus();
  await ola.keyboard.press('Enter');
  await expect(host.locator('.reaction-float')).toHaveCount(1, { timeout: 10_000 });
  await expect(fire).toBeFocused();
  await ola.keyboard.press('Enter');
  await expect(fire).toBeFocused();
  await expect(host.locator('.reaction-float')).toHaveCount(1);
  await expect(fire).not.toHaveAttribute('aria-disabled', 'true', { timeout: 5_000 });
  await expect(fire).toBeFocused();
});
