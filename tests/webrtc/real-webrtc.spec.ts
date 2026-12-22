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

/** Seeds a quiz and room rules into a context that has not been used yet. */
async function seededDevice(browser: Browser, quiz: unknown, options: unknown): Promise<BrowserContext> {
  const context = await browser.newContext();
  await context.addInitScript(([q, o]) => {
    if (localStorage.getItem('tapquiz_settings_v1')) return;
    localStorage.setItem('tapquiz_settings_v1', JSON.stringify({ locale: 'en', theme: 'light', hapticsEnabled: false }));
    localStorage.setItem('tapquiz_room_options_v1', JSON.stringify(o));
    if (q) localStorage.setItem('tapquiz_custom_quizzes_v1', JSON.stringify([{ storageId: 'seed', quiz: q }]));
  }, [quiz, options] as const);
  return context;
}

async function openSeededRoom(browser: Browser, quiz: { title: string }, options: unknown) {
  const context = await seededDevice(browser, quiz, options);
  const host = await context.newPage();
  await host.goto('/');
  await host.locator('.quiz-card').filter({ hasText: quiz.title }).locator('.quiz-select').click();
  await host.getByRole('button', { name: /Set up a Room/ }).click();
  await host.getByRole('button', { name: /Create Room/ }).click();
  const link = await host.getByRole('textbox', { name: 'Your room link' }).inputValue();
  const judgeLink = await host.getByRole('textbox', { name: 'Judge on a phone' }).inputValue({ timeout: 2_000 }).catch(() => '');
  return { host, link, judgeLink };
}

test('buzzer over real WebRTC: a phone judge gives the verdict and the Host reload keeps the floor', async ({ browser }) => {
  test.setTimeout(150_000);
  const tune = {
    id: 'tune', text: 'Name this song', kind: 'ORAL', options: [], correctOptionIndex: 0, timeLimit: 30,
    delivery: 'buzzer', parts: [{ id: 'title', label: 'Title', value: 'Yesterday', visibility: 'hidden' }],
  };
  const { host, link, judgeLink } = await openSeededRoom(browser, { title: 'Tune', description: '', questions: [tune] }, { autoEndWhenAllAnswered: false });
  expect(judgeLink).toContain('judge=');
  const ola = await joinPlayer(browser, link, 'Ola');
  const bartek = await joinPlayer(browser, link, 'Bartek');
  const judge = await (await device(browser)).newPage();
  await judge.setViewportSize({ width: 360, height: 640 });
  await judge.goto(judgeLink);
  await expect(judge.locator('.judge-page')).toHaveAttribute('data-status', 'live', { timeout: 30_000 });

  await host.getByRole('button', { name: /Start game/ }).click();
  await expect(judge.locator('.judge-answers')).toContainText('Yesterday', { timeout: 15_000 });
  await expect(ola.getByText('Yesterday')).toHaveCount(0);
  await ola.locator('.buzzer-button').click();
  await expect(host.locator('.buzzer-holder')).toContainText('Ola has the floor');
  await expect(bartek.locator('.buzzer-button')).toBeDisabled();
  await host.waitForTimeout(800);
  await host.reload();
  await host.getByRole('button', { name: /Resume Room/ }).first().click();
  await expect(host.locator('.buzzer-holder')).toContainText('Ola has the floor', { timeout: 30_000 });
  await expect(judge.locator('.judge-holder')).toContainText('Ola has the floor', { timeout: 30_000 });
  await judge.getByRole('button', { name: 'Correct' }).click();
  await expect(host.locator('.buzzer-summary')).toContainText('Ola took the round', { timeout: 15_000 });
  await expect(ola.locator('.result-page h1')).toHaveText('You got it!', { timeout: 15_000 });
  await expect(bartek.locator('.result-page h1')).toHaveText('Not this time', { timeout: 15_000 });
});

test('1 z 10 over real WebRTC: lives, nomination and a phone that reloads on its turn', async ({ browser }) => {
  test.setTimeout(150_000);
  const q = (id: string) => ({ id, text: `Question ${id}?`, options: ['Right', 'Wrong'], correctOptionIndex: 0, timeLimit: 30 });
  const { host, link } = await openSeededRoom(browser, { title: 'Knock', description: '', questions: [q('one'), q('two'), q('three')] },
    { turn: 'single', nominate: true, lives: 2, buzzerFrom: 0 });
  const ola = await joinPlayer(browser, link, 'Ola');
  const bartek = await joinPlayer(browser, link, 'Bartek');
  const zosia = await joinPlayer(browser, link, 'Zosia');
  await host.getByRole('button', { name: /Start game/ }).click();
  await expect(host.locator('.single-target')).toContainText('Ola answers', { timeout: 15_000 });
  await ola.reload();
  await expect(ola.locator('.answer-status')).toContainText('Your turn', { timeout: 30_000 });
  await ola.locator('.answer-option').nth(1).click();
  await expect(ola.locator('.result-page .lives')).toHaveAttribute('data-lives', '1', { timeout: 15_000 });
  await expect(bartek.locator('.result-page')).toBeVisible();
  await host.getByRole('button', { name: /Next question/ }).click();
  await expect(host.locator('.single-target')).toContainText('Bartek answers', { timeout: 15_000 });
  await bartek.locator('.answer-option').first().click();
  await expect(bartek.locator('.result-page')).toContainText('Pick who is asked next', { timeout: 15_000 });
  await bartek.locator('.nominate .chip').filter({ hasText: 'Zosia' }).click();
  await expect(host.locator('.single-target')).toContainText('Zosia was picked', { timeout: 15_000 });
  await host.getByRole('button', { name: /Next question/ }).click();
  await expect(zosia.locator('.answer-status')).toContainText('Your turn', { timeout: 15_000 });
});

test('a phone that tries to join while offline is told so, with a guide link, and joins once the network is back', async ({ browser }) => {
  test.setTimeout(120_000);
  const { host, link } = await openRoom(browser);
  const context = await device(browser);
  const phone = await context.newPage();
  await phone.setViewportSize({ width: 360, height: 640 });
  await phone.goto(link);
  await phone.getByLabel('Your name').fill('Ola');
  await context.setOffline(true);
  await phone.getByRole('button', { name: /Join/ }).click();
  await expect(phone.getByRole('alert').filter({ hasText: 'offline' })).toBeVisible({ timeout: 15_000 });
  await expect(phone.getByRole('link', { name: /Connection troubleshooting/ })).toHaveAttribute('href', /docs\/troubleshooting\/$/);
  // The phone notices the network is back and finishes the join on its own, without another tap.
  await context.setOffline(false);
  await expect(phone.locator('.player-waiting')).toBeVisible({ timeout: 45_000 });
  await expect(host.getByRole('button', { name: 'Remove player' })).toHaveCount(1);
});
