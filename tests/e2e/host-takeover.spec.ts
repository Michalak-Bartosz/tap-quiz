import { expect, test } from '@playwright/test';

test('a second tab stays passive until the Host takes over control', async ({ context }) => {
  await context.addInitScript(() => {
    if (!localStorage.getItem('tapquiz_settings_v1')) {
      localStorage.setItem('tapquiz_settings_v1', JSON.stringify({ locale: 'en', theme: 'light', hapticsEnabled: false }));
    }
  });

  const active = await context.newPage();
  await active.goto('/');
  await active.locator('.quiz-card').filter({ hasText: 'Koala quiz' }).locator('.quiz-select').click();
  await active.getByRole('button', { name: /Set up a Room/ }).click();
  await active.getByRole('button', { name: /Create Room/ }).click();
  await expect.poll(() => active.evaluate(() => localStorage.getItem('tapquiz_host_session_v1'))).not.toBeNull();

  const passive = await context.newPage();
  await passive.goto('/');
  await expect(passive.getByText(/Another tab is controlling this Room/)).toBeVisible({ timeout: 10_000 });
  const takeOver = passive.getByRole('button', { name: /Take over control/ });
  await expect(takeOver).toBeVisible();
  await expect(passive.getByRole('button', { name: /Resume Room/ })).toHaveCount(0);

  await takeOver.click();
  await expect(active.getByText('Host controls moved to another tab.')).toBeVisible();
  await expect(active.getByRole('button', { name: /Resume Room|Take over control/ }).first()).toBeVisible();
});

test('closing the Room from a second tab closes it in the tab that hosts it', async ({ context }) => {
  await context.addInitScript(() => {
    if (!localStorage.getItem('tapquiz_settings_v1')) {
      localStorage.setItem('tapquiz_settings_v1', JSON.stringify({ locale: 'en', theme: 'light', hapticsEnabled: false }));
    }
  });
  const active = await context.newPage();
  await active.goto('/');
  await active.locator('.quiz-card').filter({ hasText: 'Koala quiz' }).locator('.quiz-select').click();
  await active.getByRole('button', { name: /Set up a Room/ }).click();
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
