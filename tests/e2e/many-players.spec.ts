import { expect, test } from '@playwright/test';

// A busy team Room on the transport stub. PLAYERS=40 reproduces a big classroom locally (the sandbox gets flaky beyond that);
// the default keeps CI memory modest.
const PLAYERS = Number(process.env.PLAYERS) || 12;

test('Host roster shows every Player during a question and team mode works on a phone', async ({ context }, testInfo) => {
  test.setTimeout(240_000);
  await context.addInitScript(() => {
    if (localStorage.getItem('tapquiz_settings_v1')) return;
    localStorage.setItem('tapquiz_settings_v1', JSON.stringify({ locale: 'en', theme: 'light', hapticsEnabled: false }));
    localStorage.setItem('tapquiz_custom_quizzes_v1', JSON.stringify([{
      storageId: 'crowd-quiz',
      quiz: { title: 'Crowd quiz', description: '', questions: [{ id: 'q', text: '2 + 2?', options: ['3', '4', '5', '6'], correctOptionIndex: 1, timeLimit: 60 }] },
    }]));
  });
  const host = await context.newPage();
  await host.setViewportSize({ width: 1280, height: 720 });
  await host.goto('/');
  await host.locator('.quiz-card').filter({ hasText: 'Crowd quiz' }).locator('.quiz-select').click();
  await host.getByRole('button', { name: /Set up a Room/ }).click();
  await host.locator('.mode-option').nth(1).click();
  await host.getByRole('button', { name: /Create Room/ }).click();
  const link = await host.getByRole('textbox', { name: 'Your room link' }).inputValue();

  const phones = [];
  for (let index = 0; index < PLAYERS; index += 1) {
    const phone = await context.newPage();
    await phone.setViewportSize({ width: 360, height: 640 });
    await phone.goto(link);
    await phone.bringToFront();
    await phone.getByLabel('Your name').fill(`Player ${index + 1}`);
    await phone.getByRole('button', { name: /Join/ }).click();
    const teamSelect = phone.getByRole('button', { name: /Choose your team/ });
    await expect(teamSelect).toBeVisible({ timeout: 30_000 });
    await teamSelect.click();
    const teamOptions = phone.getByRole('listbox').getByRole('option');
    await teamOptions.nth(index % await teamOptions.count()).click();
    if (index === 0) {
      await phone.screenshot({ path: testInfo.outputPath('phone-team-join.png') });
      expect(await phone.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    }
    await phone.getByRole('button', { name: /Join/ }).click();
    phones.push(phone);
  }
  await expect(host.locator('.host-lobby, .host-stage, main').first()).toBeVisible();
  await expect(host.getByText(`Player ${PLAYERS}`).first()).toBeVisible({ timeout: 60_000 });
  await phones[0].screenshot({ path: testInfo.outputPath('phone-lobby.png') });

  await host.getByRole('button', { name: /Start game/ }).click();
  const roster = host.locator('.active-player-list');
  await expect(roster.locator('li')).toHaveCount(PLAYERS, { timeout: 60_000 });
  const metrics = await roster.evaluate((element) => ({
    scrolls: element.scrollHeight > element.clientHeight + 1,
    lastBottom: (element.lastElementChild as HTMLElement).getBoundingClientRect().bottom,
    viewport: window.innerHeight,
  }));
  expect(metrics.scrolls).toBe(false);
  await host.screenshot({ path: testInfo.outputPath('host-roster.png'), fullPage: true });
  await expect(roster.locator('li').last()).toBeVisible();
});
