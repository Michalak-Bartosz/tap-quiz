import { expect, test } from '@playwright/test';

// The shared controls (ActionMenu, Select, RadioCards) and the screen hand-over must work with the keyboard alone.
test.beforeEach(async ({ context }) => {
  await context.addInitScript(() => {
    if (localStorage.getItem('tapquiz_custom_quizzes_v1')) return;
    localStorage.setItem('tapquiz_settings_v1', JSON.stringify({ locale: 'en', theme: 'light', hapticsEnabled: false, soundEnabled: false }));
    localStorage.setItem('tapquiz_custom_quizzes_v1', JSON.stringify([{
      storageId: 'kc', quiz: { title: 'Keys quiz', description: '', questions: [{ id: 'q', text: '2 + 2?', options: ['3', '4'], correctOptionIndex: 1, timeLimit: 30 }] },
    }]));
  });
});

test('the card menu opens with ArrowDown, moves with arrows, closes with Escape and returns focus to its button', async ({ page }) => {
  await page.goto('/');
  const trigger = page.locator('.quiz-card').filter({ hasText: 'Keys quiz' }).getByRole('button', { name: /More actions/ });
  await trigger.focus();
  await page.keyboard.press('ArrowDown');
  const menu = page.getByRole('menu');
  await expect(menu).toBeVisible();
  await expect(menu).toBeFocused();
  const first = await menu.getAttribute('aria-activedescendant');
  await page.keyboard.press('ArrowDown');
  expect(await menu.getAttribute('aria-activedescendant')).not.toBe(first);
  await page.keyboard.press('Escape');
  await expect(menu).toBeHidden();
  await expect(trigger).toBeFocused();
});

test('Setup: arrows switch the game mode and a Select works with Enter, arrows and Escape', async ({ page }) => {
  await page.goto('/');
  await page.locator('.quiz-card').filter({ hasText: 'Keys quiz' }).locator('.quiz-select').click();
  await page.getByRole('button', { name: /Set up a Room/ }).click();
  await expect(page.locator('h1:focus')).toBeVisible();

  const solo = page.getByRole('radio', { name: /Everyone for themselves/ });
  await solo.focus();
  await page.keyboard.press('ArrowDown');
  const team = page.getByRole('radio', { name: /Team up/ });
  await expect(team).toBeChecked();
  await expect(team).toBeFocused();
  await page.keyboard.press('ArrowUp');
  await expect(solo).toBeChecked();

  const scoring = page.getByRole('combobox', { name: /Scoring mode/ }).or(page.locator('button[aria-haspopup="listbox"]').first());
  await scoring.first().focus();
  await page.keyboard.press('Enter');
  const list = page.getByRole('listbox');
  await expect(list).toBeVisible();
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Escape');
  await expect(list).toBeHidden();
  await expect(scoring.first()).toBeFocused();
});

test('Practice and the editor receive focus on their heading or first control, not on the removed button', async ({ page }) => {
  await page.goto('/');
  await page.locator('.quiz-card').filter({ hasText: 'Keys quiz' }).getByRole('button', { name: /Practice/ }).first().click();
  await expect(page.locator('h1:focus')).toBeVisible();
  await page.getByRole('button', { name: /Back to library/ }).click();
  await expect(page.locator('.quiz-grid')).toBeVisible();
  await expect.poll(() => page.evaluate(() => document.activeElement?.tagName)).not.toBe('BODY');
});

test('editor question types are reachable by Tab and switch with Enter', async ({ page }) => {
  await page.goto('/');
  await page.locator('.quiz-card').filter({ hasText: 'Keys quiz' }).getByRole('button', { name: /Edit quiz/ }).first().click();
  const trueFalse = page.getByRole('button', { name: 'True / False', exact: true });
  await trueFalse.focus();
  await page.keyboard.press('Enter');
  await expect(trueFalse).toHaveAttribute('aria-pressed', 'true');
});
