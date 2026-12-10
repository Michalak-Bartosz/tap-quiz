import { expect, test, type BrowserContext, type Page } from '@playwright/test';

// A whole game on the transport stub with deterministic "bad luck": Players reload, lose the network and come back,
// the Host reloads between steps. Whatever happens, an answer the phone showed as sent must be scored, and the game
// must reach the podium with everybody still in it.
type MockNet = { __tapquizMockNet?: Array<{ drop: () => void; restore: () => void }> };
const cut = (page: Page) => page.evaluate(() => (window as unknown as MockNet).__tapquizMockNet?.forEach((net) => net.drop()));
const restore = (page: Page) => page.evaluate(() => (window as unknown as MockNet).__tapquizMockNet?.forEach((net) => net.restore()));

const SEED = Number(process.env.CHAOS_SEED) || 7;
function random(seed: number) {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 2 ** 32;
  };
}

test('a game survives reloads, network drops and a Host reload and everyone reaches the podium', async ({ context }) => {
  test.setTimeout(240_000);
  const next = random(SEED);
  await context.addInitScript(() => {
    if (!localStorage.getItem('tapquiz_room_options_v1')) localStorage.setItem('tapquiz_room_options_v1', JSON.stringify({ autoEndWhenAllAnswered: false }));
    if (localStorage.getItem('tapquiz_settings_v1')) return;
    localStorage.setItem('tapquiz_settings_v1', JSON.stringify({ locale: 'en', theme: 'light', hapticsEnabled: false }));
    const q = (text: string) => ({ id: text, text, options: ['3', '4', '5', '6'], correctOptionIndex: 1, timeLimit: 60 });
    localStorage.setItem('tapquiz_custom_quizzes_v1', JSON.stringify([{
      storageId: 'chaos-quiz',
      quiz: { title: 'Chaos quiz', description: '', questions: [q('2 + 2?'), q('1 + 3?'), q('0 + 4?'), q('3 + 1?')] },
    }]));
  });
  const errors: string[] = [];
  const host = await context.newPage();
  host.on('pageerror', (error) => errors.push(`host: ${error.message}`));
  await host.goto('/');
  await host.locator('.quiz-card').filter({ hasText: 'Chaos quiz' }).locator('.quiz-select').click();
  await host.getByRole('button', { name: /Set up a Room/ }).click();
  await host.getByRole('button', { name: /Create Room/ }).click();
  const link = await host.getByRole('textbox', { name: 'Your room link' }).inputValue();

  const phones: Page[] = [];
  for (const name of ['Ala', 'Bob', 'Cyd', 'Dan']) {
    const phone = await context.newPage();
    phone.on('pageerror', (error) => errors.push(`${name}: ${error.message}`));
    await phone.setViewportSize({ width: 360, height: 640 });
    await phone.goto(link);
    await phone.getByLabel('Your name').fill(name);
    await phone.getByRole('button', { name: /Join/ }).click();
    await expect(phone.locator('.player-waiting')).toBeVisible({ timeout: 15_000 });
    phones.push(phone);
  }
  await expect(host.getByRole('button', { name: 'Remove player' })).toHaveCount(4);

  for (let round = 0; round < 4; round += 1) {
    if (round === 0) await host.getByRole('button', { name: /Start game/ }).click();
    else await host.getByRole('button', { name: /Next question|podium/i }).click();
    for (const phone of phones) await expect(phone.locator('.answering-page')).toBeVisible({ timeout: 20_000 });
    for (const phone of phones) {
      const luck = next();
      if (luck < 0.25) await phone.reload();
      else if (luck < 0.5) { await cut(phone); await phone.waitForTimeout(300); await restore(phone); }
      await expect(phone.locator('.answering-page')).toBeVisible({ timeout: 30_000 });
      await expect(async () => {
        if (await phone.locator('.answer-option.is-selected').count() === 0) await phone.locator('.answer-option').nth(1).click();
        await expect(phone.locator('.answer-option.is-selected')).toHaveCount(1, { timeout: 1_000 });
      }).toPass({ timeout: 30_000 });
    }
    await expect(host.locator('.stage-progress')).toContainText('4', { timeout: 20_000 });
    if (next() < 0.4) {
      await host.reload();
      await host.getByRole('button', { name: /Resume Room/ }).first().click();
      await expect(host.getByRole('button', { name: /End question/ })).toBeVisible({ timeout: 15_000 });
      await expect(host.locator('.stage-progress')).toContainText('4', { timeout: 30_000 });
    }
    await host.getByRole('button', { name: /End question/ }).click();
    for (const phone of phones) {
      await expect(phone.locator('.result-page')).toBeVisible({ timeout: 30_000 });
      await expect(phone.getByText('You got it')).toBeVisible();
    }
  }
  await host.getByRole('button', { name: /podium/i }).click();
  await expect(host.locator('.podium-card.place-1')).toBeVisible({ timeout: 10_000 });
  for (const phone of phones) {
    await phone.getByRole('button', { name: /See the podium/ }).click({ timeout: 3000 }).catch(() => undefined);
    await expect(phone.locator('.player-podium')).toBeVisible({ timeout: 20_000 });
  }
  expect(errors).toEqual([]);
});

test('the Host losing its own network mid-question: Players come back, answers survive and the game goes on', async ({ context }) => {
  test.setTimeout(120_000);
  await context.addInitScript(() => {
    if (!localStorage.getItem('tapquiz_room_options_v1')) localStorage.setItem('tapquiz_room_options_v1', JSON.stringify({ autoEndWhenAllAnswered: false }));
    if (localStorage.getItem('tapquiz_settings_v1')) return;
    localStorage.setItem('tapquiz_settings_v1', JSON.stringify({ locale: 'en', theme: 'light', hapticsEnabled: false }));
    const q = (text: string) => ({ id: text, text, options: ['3', '4', '5', '6'], correctOptionIndex: 1, timeLimit: 60 });
    localStorage.setItem('tapquiz_custom_quizzes_v1', JSON.stringify([{
      storageId: 'chaos-quiz',
      quiz: { title: 'Chaos quiz', description: '', questions: [q('2 + 2?'), q('1 + 3?')] },
    }]));
  });
  const host = await context.newPage();
  await host.goto('/');
  await host.locator('.quiz-card').filter({ hasText: 'Chaos quiz' }).locator('.quiz-select').click();
  await host.getByRole('button', { name: /Set up a Room/ }).click();
  await host.getByRole('button', { name: /Create Room/ }).click();
  const link = await host.getByRole('textbox', { name: 'Your room link' }).inputValue();
  const phones: Page[] = [];
  for (const name of ['Ala', 'Bob']) {
    const phone = await context.newPage();
    await phone.setViewportSize({ width: 360, height: 640 });
    await phone.goto(link);
    await phone.getByLabel('Your name').fill(name);
    await phone.getByRole('button', { name: /Join/ }).click();
    await expect(phone.locator('.player-waiting')).toBeVisible({ timeout: 15_000 });
    phones.push(phone);
  }
  await host.getByRole('button', { name: /Start game/ }).click();
  for (const phone of phones) await expect(phone.locator('.answering-page')).toBeVisible({ timeout: 15_000 });
  await phones[0].locator('.answer-option').nth(1).click();
  await expect(phones[0].locator('.answer-option.is-selected')).toHaveCount(1);
  await cut(host);
  await host.waitForTimeout(1500);
  await restore(host);
  await expect(async () => {
    if (await phones[1].locator('.answer-option.is-selected').count() === 0) await phones[1].locator('.answer-option').nth(1).click();
    await expect(phones[1].locator('.answer-option.is-selected')).toHaveCount(1, { timeout: 1_000 });
  }).toPass({ timeout: 40_000 });
  await expect(host.locator('.stage-progress')).toContainText('2 / 2', { timeout: 40_000 });
  await host.getByRole('button', { name: /End question/ }).click();
  for (const phone of phones) {
    await expect(phone.locator('.result-page')).toBeVisible({ timeout: 30_000 });
    await expect(phone.getByText('You got it')).toBeVisible();
  }
});
