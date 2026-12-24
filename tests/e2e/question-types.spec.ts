import { expect, test } from '@playwright/test';
import { createRoom, joinPhone, openQuiz, seedQuiz } from './helpers/room';

test('Players answer true/false and ordering questions', async ({ context }) => {
  await seedQuiz(context, [
    { id: 'tf', text: 'The sky is blue?', kind: 'TRUE_FALSE', options: ['True', 'False'], correctOptionIndex: 0, timeLimit: 5 },
    { id: 'ord', text: 'Order the numbers', kind: 'ORDERING', options: ['One', 'Two', 'Three'], correctOptionIndex: 0, timeLimit: 5 },
  ], { title: 'Kinds quiz' });
  const host = await openQuiz(context, 'Kinds quiz');
  const link = await createRoom(host);

  const phone = await joinPhone(context, link, 'Ola');

  await host.getByRole('button', { name: /Start game/ }).click();
  await expect(phone.locator('.is-true-false .answer-option')).toHaveCount(2, { timeout: 10_000 });
  await phone.locator('.answer-option').nth(0).click();
  await expect(phone.locator('.result-page')).toBeVisible({ timeout: 60_000 });
  await expect(phone.getByText('You got it')).toBeVisible();

  await host.getByRole('button', { name: /Next question/ }).click();
  await expect(phone.locator('.order-answer')).toBeVisible({ timeout: 10_000 });
  await expect(phone.locator('.player-question-text')).toHaveText('Order the numbers');
  // A wrong order is sent first, then edited: tapping a placed item removes it and the ones after it.
  // Filling a slot must not change its height, or the items below move under the finger.
  const poolTop = () => phone.locator('.order-pool').evaluate((el) => (el as HTMLElement).offsetTop);
  const emptyTop = await poolTop();
  for (const name of ['Three', 'Two', 'One']) await phone.locator('.order-pool button', { hasText: name }).click();
  expect(await poolTop()).toBe(emptyTop);
  await phone.getByRole('button', { name: 'Send order' }).click();
  await expect(phone.getByRole('button', { name: 'Order sent' })).toBeDisabled();
  await phone.locator('.order-slot-item').first().click();
  await expect(phone.locator('.order-slot-item')).toHaveCount(0);
  // By keyboard: focus never lands on a disabled button, it moves on to the next free item and finally to the send button.
  await phone.locator('.order-pool button', { hasText: 'One' }).focus();
  await phone.keyboard.press('Enter');
  await expect(phone.locator('.order-pool button', { hasText: 'Two' })).toBeFocused();
  await phone.keyboard.press('Enter');
  await phone.keyboard.press('Enter');
  await expect(phone.getByRole('button', { name: 'Update order' })).toBeFocused();
  await phone.getByRole('button', { name: 'Update order' }).click();
  await expect(phone.getByRole('button', { name: 'Order sent' })).toBeDisabled();
  await expect(phone.locator('.result-page')).toBeVisible({ timeout: 60_000 });
  await expect(phone.getByText('You got it')).toBeVisible();
  await expect(host.locator('.host-order-list li')).toHaveText(['One', 'Two', 'Three']);
});

test('the editor switches a question to true/false and ordering', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('tapquiz_settings_v1', JSON.stringify({ locale: 'en', theme: 'light', hapticsEnabled: false }));
  });
  await page.goto('/');
  await page.getByRole('button', { name: /Create quiz|New quiz|Create/i }).first().click();
  await page.getByRole('button', { name: 'True / False' }).click();
  await expect(page.locator('.tf-choice')).toHaveCount(2);
  await page.getByRole('button', { name: 'Put in order' }).click();
  await expect(page.locator('.order-move').first()).toBeVisible();
});
