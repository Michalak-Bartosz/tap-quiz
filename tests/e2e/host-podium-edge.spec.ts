import { expect, test } from '@playwright/test';

// Regression: when nobody scored, every Player tied for first and the Host crowned them all with confetti.
test('the podium does not crown champions when nobody scored', async ({ browser }) => {
  const context = await browser.newContext();
  await context.addInitScript(() => {
    if (localStorage.getItem('tapquiz_custom_quizzes_v1')) return;
    localStorage.setItem('tapquiz_settings_v1', JSON.stringify({ locale: 'en', theme: 'light', hapticsEnabled: false }));
    localStorage.setItem('tapquiz_custom_quizzes_v1', JSON.stringify([{
      storageId: 'zero-quiz',
      quiz: { title: 'Zero quiz', description: '', questions: [{ id: 'q', text: '2 + 2?', options: ['3', '4', '5', '6'], correctOptionIndex: 1, timeLimit: 30 }] },
    }]));
  });
  const host = await context.newPage();
  await host.goto('/');
  await host.locator('.quiz-card').filter({ hasText: 'Zero quiz' }).locator('.quiz-select').click();
  await host.getByRole('button', { name: /Set up a Room/ }).click();
  await host.getByRole('button', { name: /Create Room/ }).click();
  const link = await host.getByRole('textbox', { name: 'Your room link' }).inputValue();
  const phone = await context.newPage();
  await phone.setViewportSize({ width: 360, height: 640 });
  await phone.goto(link);
  await phone.getByLabel('Your name').fill('Ola');
  await phone.getByRole('button', { name: /Join/ }).click();
  await expect(host.locator('.roster-player')).toHaveCount(1);
  await host.getByRole('button', { name: /Start game/ }).click();
  await host.getByRole('button', { name: /End question/ }).click();
  await host.getByRole('button', { name: /podium|finish|results/i }).first().click();
  await expect(host.locator('h1:focus')).toHaveText(/What a finish/);
  await expect(host.locator('.podium-card')).toHaveCount(0);
  await expect(host.locator('.podium-nobody')).toContainText('Nobody scored');
  await expect(host.locator('.final-standing-row .rank-number')).toHaveText('–');
  await expect(phone.getByText('Nobody scored, everyone is tied')).toBeVisible();
  await expect(host.locator('.champion-ribbon')).toHaveCount(0);
  await expect(host.locator('.podium-stage .confetti')).toHaveCount(0);
  await context.close();
});

// Regression: a nickname was cut to "Bartłom…" on a wide Host screen, and a lone winner's card stretched across the whole page.
test('a small Room shows whole nicknames and a lone winner keeps the width of one podium place', async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 1366, height: 768 } });
  await context.addInitScript(() => {
    if (localStorage.getItem('tapquiz_custom_quizzes_v1')) return;
    localStorage.setItem('tapquiz_settings_v1', JSON.stringify({ locale: 'en', theme: 'light', hapticsEnabled: false }));
    localStorage.setItem('tapquiz_room_options_v1', JSON.stringify({ autoEndWhenAllAnswered: false }));
    localStorage.setItem('tapquiz_custom_quizzes_v1', JSON.stringify([{
      storageId: 'names-quiz',
      quiz: { title: 'Names quiz', description: '', questions: [{ id: 'q', text: '2 + 2?', options: ['3', '4'], correctOptionIndex: 1, timeLimit: 30 }] },
    }]));
  });
  const host = await context.newPage();
  await host.goto('/');
  await host.locator('.quiz-card').filter({ hasText: 'Names quiz' }).locator('.quiz-select').click();
  await host.getByRole('button', { name: /Set up a Room/ }).click();
  await host.getByRole('button', { name: /Create Room/ }).click();
  const link = await host.getByRole('textbox', { name: 'Your room link' }).inputValue();
  const phone = await context.newPage();
  await phone.setViewportSize({ width: 360, height: 640 });
  await phone.goto(link);
  await phone.getByLabel('Your name').fill('Bartłomiej Żółć');
  await phone.getByRole('button', { name: /Join/ }).click();
  await expect(host.locator('.roster-player')).toHaveCount(1);
  await host.getByRole('button', { name: /Start game/ }).click();
  await phone.locator('.answer-option').nth(1).click();
  await expect(host.locator('.active-player-list > li.answered')).toHaveCount(1);
  expect(await host.locator('.active-player-name').evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
  await host.getByRole('button', { name: /End question/ }).click();
  await host.getByRole('button', { name: /podium|finish|results/i }).first().click();
  await expect(host.locator('.podium-card')).toHaveCount(1);
  expect(await host.locator('.podium-card').evaluate((el) => (el as HTMLElement).offsetWidth)).toBeLessThanOrEqual(272);
  await context.close();
});
