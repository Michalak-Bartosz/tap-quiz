import { expect, test } from '@playwright/test';

const item = 'Extremely long ordering element number N that keeps going with many words to force wrapping across several lines in the reveal list ok ok ok ok ok ok ok ok ok ok ok ok ok';

// Regression: after an ordering question with long items the "Next question" button sat far below the fold.
test('the Next question button stays reachable on a tall reveal', async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 1024, height: 560 } });
  await context.addInitScript((quiz) => {
    if (localStorage.getItem('tapquiz_custom_quizzes_v1')) return;
    localStorage.setItem('tapquiz_settings_v1', JSON.stringify({ locale: 'en', theme: 'light', hapticsEnabled: false }));
    localStorage.setItem('tapquiz_custom_quizzes_v1', JSON.stringify([{ storageId: 'rv', quiz }]));
  }, { title: 'Reveal quiz', description: '', questions: [
    { id: 'o', text: 'Order these', kind: 'ORDERING', options: [1, 2, 3, 4].map((n) => item.replace('N', String(n)).slice(0, 150)), correctOptionIndex: 0, timeLimit: 30 },
    { id: 'b', text: 'Second?', options: ['a', 'b'], correctOptionIndex: 0, timeLimit: 30 },
  ] });
  const host = await context.newPage();
  await host.goto('/');
  await host.locator('.quiz-card').filter({ hasText: 'Reveal quiz' }).locator('.quiz-select').click();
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
  const next = host.getByRole('button', { name: /Next question/ });
  await expect(next).toBeVisible();
  await expect(host.locator('.host-order-list')).toBeVisible();
  const box = await next.boundingBox();
  expect(box!.y + box!.height).toBeLessThanOrEqual(560);
  const covered = await next.evaluate((button) => {
    const rect = button.getBoundingClientRect();
    return document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2) !== button && !button.contains(document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2));
  });
  expect(covered).toBe(false);
  await next.click();
  await expect(host.locator('.stage-question h2')).toHaveText('Second?');
  await context.close();
});

// The "End question" footer is pinned as well, even when the roster is long.
test('End question stays on screen while a question is active', async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 1024, height: 420 } });
  await context.addInitScript((quiz) => {
    if (localStorage.getItem('tapquiz_custom_quizzes_v1')) return;
    localStorage.setItem('tapquiz_settings_v1', JSON.stringify({ locale: 'en', theme: 'light', hapticsEnabled: false }));
    localStorage.setItem('tapquiz_custom_quizzes_v1', JSON.stringify([{ storageId: 'ft', quiz }]));
  }, { title: 'Footer quiz', description: '', questions: [{ id: 'q', text: item.slice(0, 120), options: [item.slice(0, 100), 'b', 'c', 'd'], correctOptionIndex: 0, timeLimit: 30 }] });
  const host = await context.newPage();
  await host.goto('/');
  await host.locator('.quiz-card').filter({ hasText: 'Footer quiz' }).locator('.quiz-select').click();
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
  const end = host.getByRole('button', { name: /End question/ });
  await expect(end).toBeVisible();
  const box = await end.boundingBox();
  expect(box!.y + box!.height).toBeLessThanOrEqual(420);
  await context.close();
});
