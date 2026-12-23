import { expect, test } from '@playwright/test';
import { mockDemoMedia } from './fixtures';
import { keepQuestionsOpen } from './helpers/rules';
import { stubYouTube } from './helpers/youtube';

test('a Polish Player sees the translated quiz while the Host stays in English', async ({ context }) => {
  await mockDemoMedia(context);
  // The Room preloads the quiz's YouTube clips before it lets the game start: a stand-in keeps that off the network.
  await stubYouTube(context);
  await context.addInitScript(() => {
    if (!localStorage.getItem('tapquiz_settings_v1')) {
      localStorage.setItem('tapquiz_settings_v1', JSON.stringify({ locale: 'en', theme: 'light', hapticsEnabled: false }));
    }
  });
  const host = await context.newPage();
  await host.goto('/');
  await host.locator('.quiz-card').filter({ hasText: 'Koala quiz' }).locator('.quiz-select').click();
  await host.getByRole('button', { name: /Set up a Room/ }).click();
  await expect(host.getByText('Quiz language on the Host screen')).toBeVisible();
  await keepQuestionsOpen(host);
  await host.getByRole('button', { name: /Create Room/ }).click();
  const link = await host.getByRole('textbox', { name: 'Your room link' }).inputValue();

  const phone = await context.newPage();
  await phone.setViewportSize({ width: 360, height: 640 });
  await phone.goto(link);
  await phone.getByRole('button', { name: 'Polski' }).click();
  await phone.getByLabel('Twoje imię').fill('Ola');
  await phone.getByRole('button', { name: /Dołącz/ }).click();
  await expect(phone.locator('.player-waiting')).toBeVisible({ timeout: 10_000 });
  await host.getByRole('button', { name: /Start game/ }).click();

  await expect(phone.locator('.answering-page')).toBeVisible({ timeout: 10_000 });
  await expect(phone.locator('.answering-page')).toContainText('Gdzie żyją dzikie koale?');
  await expect(phone.locator('.answer-option').filter({ hasText: 'We wschodniej i południowo-wschodniej Australii' })).toHaveCount(1);
  await expect(host.locator('body')).toContainText('Where do wild koalas live?');
  // Switching the phone's language mid-game switches the question too, and back.
  await phone.getByRole('button', { name: /English/ }).click();
  await expect(phone.locator('.answering-page')).toContainText('Where do wild koalas live?');
  await phone.getByRole('button', { name: /Polski/ }).click();
  await expect(phone.locator('.answering-page')).toContainText('Gdzie żyją dzikie koale?');
  // The language switched to still holds after the phone reconnects to a reloaded Host.
  await phone.getByRole('button', { name: /English/ }).click();
  await host.reload();
  await host.getByRole('button', { name: /Resume Room/ }).click();
  await host.getByRole('button', { name: 'Resume', exact: true }).click();
  await expect(phone.locator('.answering-page')).not.toContainText('locked', { timeout: 20_000 });
  await expect(phone.locator('.answering-page')).toContainText('Where do wild koalas live?');
  await phone.getByRole('button', { name: /Polski/ }).click();
  await expect(phone.locator('.answering-page')).toContainText('Gdzie żyją dzikie koale?');
  // Answer codes are language independent: the same tile is correct in both languages (the Koala quiz shuffles the tiles).
  await phone.locator('.answer-option').filter({ hasText: 'We wschodniej i południowo-wschodniej Australii' }).click();
  await host.getByRole('button', { name: /End question/ }).click();
  await expect(phone.locator('.result-page')).toBeVisible({ timeout: 20_000 });
  await expect(phone.locator('.result-page')).toContainText(/Brawo|Dobrze|Poprawn|Trafione|Udało/i);
});
