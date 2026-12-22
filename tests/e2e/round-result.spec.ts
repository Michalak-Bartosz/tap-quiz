import { expect, test, type BrowserContext, type Page } from '@playwright/test';

async function joinPlayer(context: BrowserContext, link: string, name: string, team?: number): Promise<Page> {
  const phone = await context.newPage();
  await phone.setViewportSize({ width: 360, height: 640 });
  await phone.goto(link);
  await phone.getByLabel('Your name').fill(name);
  await phone.getByRole('button', { name: /Join/ }).click();
  if (team !== undefined) {
    await phone.getByRole('button', { name: /Choose your team/ }).click();
    await phone.getByRole('listbox').getByRole('option').nth(team).click();
    await phone.getByRole('button', { name: /Join/ }).click();
  }
  await expect(phone.locator('.player-waiting')).toBeVisible({ timeout: 10_000 });
  return phone;
}

async function startRoom(context: BrowserContext, teams: boolean) {
  await context.addInitScript(() => {
    if (localStorage.getItem('tapquiz_settings_v1')) return;
    localStorage.setItem('tapquiz_settings_v1', JSON.stringify({ locale: 'en', theme: 'light', hapticsEnabled: false }));
    localStorage.setItem('tapquiz_room_options_v1', JSON.stringify({ autoEndWhenAllAnswered: false }));
    localStorage.setItem('tapquiz_custom_quizzes_v1', JSON.stringify([{
      storageId: 'result-quiz',
      quiz: {
        title: 'Result quiz', description: '',
        questions: [
          { id: 'q1', text: 'Pick four?', options: ['3', '4', '5', '6'], correctOptionIndex: 1, timeLimit: 30 },
          { id: 'q2', text: 'How many minutes?', kind: 'SLIDER', options: [], correctOptionIndex: 0, slider: { min: 0, max: 30, step: 1, correct: 15, tolerance: 3 }, delivery: 'single', single: { pick: 'rotate' }, timeLimit: 30 },
        ],
      },
    }]));
  });
  const host = await context.newPage();
  await host.goto('/');
  await host.locator('.quiz-card').filter({ hasText: 'Result quiz' }).locator('.quiz-select').click();
  await host.getByRole('button', { name: /Set up a Room/ }).click();
  if (teams) await host.locator('.radio-card').nth(1).click();
  await host.getByRole('button', { name: /Create Room/ }).click();
  const link = await host.getByRole('textbox', { name: 'Your room link' }).inputValue();
  return { host, link };
}

for (const teams of [false, true]) {
  test(`${teams ? 'team' : 'solo'} round result shows the correct answer to a Player who did not answer`, async ({ context }) => {
    const { host, link } = await startRoom(context, teams);
    const ola = await joinPlayer(context, link, 'Ola', teams ? 0 : undefined);
    const kuba = await joinPlayer(context, link, 'Kuba', teams ? 1 : undefined);
    await expect(host.getByRole('button', { name: 'Remove player' })).toHaveCount(2);
    await host.getByRole('button', { name: /Start game/ }).click();
    await expect(ola.locator('.answering-page')).toBeVisible({ timeout: 10_000 });
    await host.getByRole('button', { name: /End question/ }).click();
    // The Host's tab names the round result, not the question.
    await expect(host).toHaveTitle(/Round results/);
    for (const phone of [ola, kuba]) {
      await expect(phone.locator('.result-page')).toBeVisible({ timeout: 10_000 });
      await expect(phone.locator('.result-page')).toContainText('No answer submitted');
      await expect(phone.locator('.result-page .correct-answer', { hasText: '4' })).toHaveCount(1);
      await expect(phone.getByText('CORRECT ANSWER')).toHaveCount(1);
    }
    await host.getByRole('button', { name: /Next/ }).click();
    // Question 2 is asked of one Player (single delivery); everybody sees the key after it ends.
    await expect(host).toHaveTitle(/Question/);
    await host.getByRole('button', { name: /End question/ }).click({ timeout: 15_000 });
    for (const phone of [ola, kuba]) {
      await expect(phone.locator('.result-page')).toBeVisible({ timeout: 10_000 });
      await expect(phone.locator('.result-page .correct-answer', { hasText: '15' })).toHaveCount(1);
      await expect(phone.getByText('CORRECT ANSWER')).toHaveCount(1);
    }
  });
}

test('a phone held sideways shows the whole round result without scrolling', async ({ context }) => {
  const { host, link } = await startRoom(context, true);
  const ola = await joinPlayer(context, link, 'Ola', 0);
  const bob = await joinPlayer(context, link, 'Bob', 1);
  await host.bringToFront();
  await host.getByRole('button', { name: /Start game/ }).click();
  await ola.locator('.answer-option').nth(1).click();
  await bob.locator('.answer-option').nth(0).click();
  await host.getByRole('button', { name: /End question/ }).click();
  for (const phone of [ola, bob]) {
    await expect(phone.locator('.result-page')).toBeVisible();
    for (const size of [{ width: 667, height: 375 }, { width: 740, height: 360 }, { width: 844, height: 390 }]) {
      await phone.setViewportSize(size);
      await expect.poll(() => phone.evaluate(() => document.documentElement.scrollHeight - window.innerHeight), { message: `${size.width}x${size.height}` }).toBeLessThanOrEqual(1);
      await expect(phone.locator('.result-stats')).toBeInViewport({ ratio: 1 });
    }
  }
});
