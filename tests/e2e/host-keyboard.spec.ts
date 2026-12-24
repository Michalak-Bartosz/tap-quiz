import { expect, test } from '@playwright/test';
import { halfMinute, joinPhone, openQuiz, seedQuiz } from './helpers/room';

test('Host screens hand keyboard focus to their heading and results are reachable by Tab', async ({ browser }) => {
  const context = await browser.newContext({ reducedMotion: 'reduce' });
  await seedQuiz(context, halfMinute('2 + 2?'), { title: 'Keyboard quiz' });
  const host = await openQuiz(context, 'Keyboard quiz');
  await expect(host.locator('h1:focus')).toBeVisible();
  await host.getByRole('button', { name: /Create Room/ }).click();
  await expect(host.locator('h1:focus')).toHaveText(/Bring your people in/);
  const link = await host.getByRole('textbox', { name: 'Your room link' }).inputValue();

  const phone = await joinPhone(context, link, 'Ola');
  await expect(host.locator('.roster-player')).toHaveCount(1);

  await host.getByRole('button', { name: /Start game/ }).click();
  await expect(host.locator('h1:focus')).toHaveText(/The Room is playing/);
  await phone.locator('.answer-option').nth(1).click();
  await host.getByRole('button', { name: /End question/ }).click();
  await expect(host.locator('h1:focus')).toBeVisible();
  await host.getByRole('button', { name: /podium|finish|results/i }).first().click();
  await expect(host.locator('h1:focus')).toHaveText(/What a finish/);

  // The result downloads are a lazy chunk: wait for it, or Tab can run past the last button before it exists.
  await expect(host.getByRole('button', { name: /Full results \(JSON\)/ })).toBeVisible();

  // Reduced motion shows the podium at once.
  await expect(host.locator('.podium-card.place-1')).toHaveCSS('animation-delay', '0s');
  for (const name of [/Export this quiz/, /Share podium image/, /^End/, /Play again/, /Results \(CSV/, /Full results \(JSON\)/]) {
    await host.keyboard.press('Tab');
    await expect(host.getByRole('button', { name }), 'focus order').toBeFocused();
  }
  await context.close();
});
