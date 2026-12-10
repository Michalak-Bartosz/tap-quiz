import { expect, test, type Browser, type BrowserContext, type Page } from '@playwright/test';

/** A fresh browser context per device: separate storage, as on real phones. Counts the peer connections the page opens. */
async function device(browser: Browser, quiz?: string): Promise<BrowserContext> {
  const context = await browser.newContext();
  await context.addInitScript((title) => {
    const peers: RTCPeerConnection[] = [];
    (window as unknown as { __peers: RTCPeerConnection[] }).__peers = peers;
    const Native = window.RTCPeerConnection;
    window.RTCPeerConnection = new Proxy(Native, {
      construct(target, args) { const pc = Reflect.construct(target, args) as RTCPeerConnection; peers.push(pc); return pc; },
    });
    if (localStorage.getItem('tapquiz_settings_v1')) return;
    localStorage.setItem('tapquiz_settings_v1', JSON.stringify({ locale: 'en', theme: 'light', hapticsEnabled: false }));
    localStorage.setItem('tapquiz_room_options_v1', JSON.stringify({ autoEndWhenAllAnswered: false }));
    if (!title) return;
    const q = (text: string) => ({ id: text, text, options: ['3', '4', '5', '6'], correctOptionIndex: 1, timeLimit: 30 });
    localStorage.setItem('tapquiz_custom_quizzes_v1', JSON.stringify([{
      storageId: 'rtc-quiz', quiz: { title, description: '', questions: [q('2 + 2?'), q('1 + 3?')] },
    }]));
  }, quiz ?? '');
  return context;
}

async function openRoom(browser: Browser) {
  const context = await device(browser, 'Real quiz');
  const host = await context.newPage();
  await host.goto('/');
  await host.locator('.quiz-card').filter({ hasText: 'Real quiz' }).locator('.quiz-select').click();
  await host.getByRole('button', { name: /Set up a Room/ }).click();
  await host.getByRole('button', { name: /Create Room/ }).click();
  const link = await host.getByRole('textbox', { name: 'Your room link' }).inputValue();
  return { host, link };
}

async function joinPlayer(browser: Browser, link: string, name: string): Promise<Page> {
  const phone = await (await device(browser)).newPage();
  await phone.setViewportSize({ width: 360, height: 640 });
  await phone.goto(link);
  await phone.getByLabel('Your name').fill(name);
  await phone.getByRole('button', { name: /Join/ }).click();
  await expect(phone.locator('.player-waiting')).toBeVisible({ timeout: 30_000 });
  return phone;
}

/** True when the page holds at least one peer connection that reached "connected" (so it was not a stub). */
const hasLiveConnection = (page: Page) => page.evaluate(() =>
  (window as unknown as { __peers: RTCPeerConnection[] }).__peers.some((pc) => pc.connectionState === 'connected'));

test('two phones join a Room over real WebRTC, play two rounds and see the podium', async ({ browser }) => {
  test.setTimeout(120_000);
  const { host, link } = await openRoom(browser);
  const ola = await joinPlayer(browser, link, 'Ola');
  const kuba = await joinPlayer(browser, link, 'Kuba');
  await expect(host.getByRole('button', { name: 'Remove player' })).toHaveCount(2);
  expect(await hasLiveConnection(host)).toBe(true);
  expect(await hasLiveConnection(ola)).toBe(true);

  for (let round = 0; round < 2; round += 1) {
    if (round === 0) await host.getByRole('button', { name: /Start game/ }).click();
    else await host.getByRole('button', { name: /Next question|podium/i }).click();
    await expect(ola.locator('.answering-page')).toBeVisible({ timeout: 15_000 });
    await expect(kuba.locator('.answering-page')).toBeVisible({ timeout: 15_000 });
    await ola.locator('.answer-option').nth(1).click();
    await kuba.locator('.answer-option').nth(round === 1 ? 0 : 1).click();
    await expect(host.locator('.stage-progress')).toContainText('2 / 2', { timeout: 15_000 });
    await host.getByRole('button', { name: /End question/ }).click();
    await expect(ola.locator('.result-page')).toBeVisible({ timeout: 15_000 });
    await expect(kuba.locator('.result-page')).toBeVisible({ timeout: 15_000 });
  }
  await expect(ola.locator('.result-stats')).toContainText('#1 of 2');
  await expect(kuba.locator('.result-stats')).toContainText('#2 of 2');
  await host.getByRole('button', { name: /podium/i }).click();
  await expect(host.locator('.podium-card.place-1')).toContainText('Ola', { timeout: 15_000 });
  await expect(host.locator('.podium-card.place-2')).toContainText('Kuba');
});

test('a phone that reloads mid-question reconnects over a new WebRTC connection and keeps its answer', async ({ browser }) => {
  test.setTimeout(120_000);
  const { host, link } = await openRoom(browser);
  const phone = await joinPlayer(browser, link, 'Ola');
  await host.getByRole('button', { name: /Start game/ }).click();
  await expect(phone.locator('.answering-page')).toBeVisible({ timeout: 15_000 });
  await phone.locator('.answer-option').nth(1).click();
  await expect(phone.locator('.answer-option.is-selected')).toHaveCount(1);

  await phone.reload();
  await expect(phone.locator('.answering-page')).toBeVisible({ timeout: 30_000 });
  await expect(phone.locator('.answer-option.is-selected')).toHaveCount(1);
  expect(await hasLiveConnection(phone)).toBe(true);

  await host.getByRole('button', { name: /End question/ }).click();
  await expect(phone.locator('.result-page')).toBeVisible({ timeout: 15_000 });
  await expect(phone.getByText('You got it')).toBeVisible();
});

test('the Host reloads and resumes the Room: the phone reconnects and the round finishes', async ({ browser }) => {
  test.setTimeout(120_000);
  const { host, link } = await openRoom(browser);
  const phone = await joinPlayer(browser, link, 'Ola');
  await host.getByRole('button', { name: /Start game/ }).click();
  await expect(phone.locator('.answering-page')).toBeVisible({ timeout: 15_000 });
  await phone.locator('.answer-option').nth(1).click();

  await host.reload();
  await host.getByRole('button', { name: /Resume Room/ }).first().click();
  await expect(host.getByRole('button', { name: /End question/ })).toBeVisible({ timeout: 30_000 });
  await expect(host.locator('.stage-progress')).toContainText('1', { timeout: 30_000 });
  await host.getByRole('button', { name: /End question/ }).click();
  await expect(phone.locator('.result-page')).toBeVisible({ timeout: 30_000 });
  await expect(phone.getByText('You got it')).toBeVisible();
});
