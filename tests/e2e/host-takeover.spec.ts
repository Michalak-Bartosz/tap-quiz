import { expect, test } from '@playwright/test';
import { openQuiz } from './helpers/room';
import { useEnglish } from './helpers/app';

test('a second tab stays passive until the Host takes over control', async ({ context }) => {
  await useEnglish(context);

  const active = await openQuiz(context, 'Koala quiz');
  await active.getByRole('button', { name: /Create Room/ }).click();
  await expect.poll(() => active.evaluate(() => localStorage.getItem('tapquiz_host_session_v1'))).not.toBeNull();

  const passive = await context.newPage();
  await passive.goto('/');
  await expect(passive.getByText(/Another tab is controlling this Room/)).toBeVisible({ timeout: 10_000 });
  const takeOver = passive.getByRole('button', { name: /Take over control/ });
  await expect(takeOver).toBeVisible();
  await expect(passive.getByRole('button', { name: /Resume Room/ })).toHaveCount(0);

  // Said in the language picked in the hosting tab since it was opened.
  const polish = active.locator('.language-option').filter({ hasText: /PL/ }).first();
  await polish.click();
  await expect(polish).toHaveAttribute('aria-pressed', 'true'); // the Polish table loads first
  await takeOver.click();
  await expect(active.getByText('Sterowanie pokojem przeniesiono do innej karty.')).toBeVisible();
  await expect(active.getByRole('button', { name: /Wznów pokój|Przejmij sterowanie/ }).first()).toBeVisible();
});

test('closing the Room from a second tab closes it in the tab that hosts it', async ({ context }) => {
  await useEnglish(context);
  const active = await openQuiz(context, 'Koala quiz');
  await active.getByRole('button', { name: /Create Room/ }).click();
  await expect.poll(() => active.evaluate(() => localStorage.getItem('tapquiz_host_session_v1'))).not.toBeNull();
  const phone = await context.newPage();
  await phone.goto(await active.getByRole('textbox', { name: 'Your room link' }).inputValue());
  await phone.getByLabel('Your name').fill('Ola');
  await phone.getByRole('button', { name: /Join/ }).click();
  await expect(phone.locator('.player-waiting')).toBeVisible();

  const passive = await context.newPage();
  await passive.goto('/');
  await expect(passive.getByText(/Another tab is controlling this Room/)).toBeVisible({ timeout: 10_000 });
  await passive.getByRole('button', { name: 'Close Room' }).click();
  await passive.getByRole('alertdialog').getByRole('button', { name: 'Close Room' }).click();

  await expect(active.getByText('The Host has closed this Room.')).toBeVisible();
  await expect(active.getByRole('button', { name: /Resume Room|Take over control/ })).toHaveCount(0);
  await expect(phone.getByText('The Host has closed this Room.')).toBeVisible();
  await expect.poll(() => active.evaluate(() => localStorage.getItem('tapquiz_host_session_v1'))).toBeNull();
});

test('a lone tab offers a plain resume when no other tab is hosting', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('tapquiz_settings_v1', JSON.stringify({ locale: 'en', theme: 'light', hapticsEnabled: false }));
  });
  await page.goto('/');
  await page.locator('.quiz-card').filter({ hasText: 'Koala quiz' }).locator('.quiz-select').click();
  await page.getByRole('button', { name: /Set up a Room/ }).click();
  await page.getByRole('button', { name: /Create Room/ }).click();
  await expect.poll(() => page.evaluate(() => localStorage.getItem('tapquiz_host_session_v1'))).not.toBeNull();

  await page.reload();
  await expect(page.getByRole('button', { name: /Resume Room/ }).first()).toBeVisible();
  await expect(page.getByText(/Another tab is controlling this Room/)).toHaveCount(0);
});
