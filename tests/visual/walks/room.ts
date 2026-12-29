import { expect } from '@playwright/test';
import type { Walk } from '../stage';
import { basicQuiz } from './quizzes';

/** A whole game on a Host display and two phones, with the pause, the corrections and the countdown. */
export const room: Walk = async (stage) => {
  const quiz = basicQuiz(stage);
  await stage.seed([quiz], { getReady: true });
  const host = await stage.openSetup(quiz);
  await stage.visit(host, 'setup');
  await host.locator('details.room-advanced > summary').click();
  await stage.visit(host, 'setup-advanced');
  // A full list of saved rules: saving one more asks before the oldest goes. The list is read again at the save.
  await host.evaluate((oldest) => {
    const options = JSON.parse(localStorage.getItem('tapquiz_room_options_v1')!);
    const sets = Array.from({ length: 12 }, (_, index) => ({ id: `id${index}`, name: index ? `Set ${index}` : oldest, options }));
    localStorage.setItem('tapquiz_rule_presets_v1', JSON.stringify(sets));
  }, stage.profile.longText ? 'W'.repeat(30) : 'Piątkowy wieczór');
  await host.locator('.save-rules').click();
  await host.locator('.save-rules-form input').fill('Quiz');
  await host.locator('.save-rules-form button').click();
  await stage.visit(host, 'setup-rules-full');
  await host.getByRole('alertdialog').getByRole('button', { name: stage.exact('confirmCancel') }).click();
  await host.evaluate(() => localStorage.removeItem('tapquiz_rule_presets_v1'));
  const link = await stage.createRoom(host);
  await stage.visit(host, 'host-lobby-empty');
  const ola = await stage.join(link, 'Ola');
  const bob = await stage.join(link, stage.profile.longText ? 'W'.repeat(20) : 'Bartek');
  await expect(host.locator('.roster-player')).toHaveCount(2);
  await ola.locator('.reaction-button').first().click();
  await stage.visit(host, 'host-lobby');
  await stage.visit(ola, 'player-lobby');
  await stage.button(host, 'changeQuiz').click();
  await stage.visit(host, 'host-pick-quiz');
  await host.keyboard.press('Escape');
  await stage.button(host, 'changeRules').click();
  await stage.visit(host, 'host-room-rules');
  await host.keyboard.press('Escape');

  await host.locator('.lobby-start .button-primary').click();
  // The countdown lasts three seconds: one look at each side.
  await stage.visit(host, 'host-countdown');
  await stage.visit(bob, 'player-countdown');
  await expect(ola.locator('.answering-page .answer-option').first()).toBeEnabled({ timeout: 15_000 });
  await stage.visit(host, 'host-question');
  await stage.visit(ola, 'player-answering');

  await stage.button(host, 'pauseQuestion').click();
  await expect(ola.locator('.answer-option').first()).toBeDisabled();
  await stage.visit(host, 'host-paused');
  await stage.visit(ola, 'player-paused');
  await stage.button(host, 'resumeQuestion').click();
  await expect(ola.locator('.answer-option').first()).toBeEnabled();

  await ola.locator('.answer-option').nth(1).click();
  await expect(ola.locator('.answer-option.is-selected')).toBeVisible();
  await stage.visit(ola, 'player-answered');
  await bob.locator('.answer-option').nth(0).click();
  await host.locator('.host-stage').getByRole('button', { name: stage.exact('endQuestion') }).click();
  await expect(host.locator('.answer-distribution')).toBeVisible();
  await stage.visit(host, 'host-results');
  await expect(ola.locator('.result-page')).toBeVisible({ timeout: 10_000 });
  await stage.visit(ola, 'player-result');

  await host.locator('.round-corrections').click();
  await host.locator('.manual-points summary').click();
  await stage.visit(host, 'host-corrections');
  await host.keyboard.press('Escape');
  await stage.button(host, 'closeRoom').click();
  await stage.visit(host, 'host-close-confirm');
  await host.getByRole('alertdialog').getByRole('button', { name: stage.exact('confirmCancel') }).click();

  await stage.button(host, 'nextQuestion').click();
  await expect(ola.locator('.answering-page .answer-option').first()).toBeEnabled({ timeout: 15_000 });
  await ola.locator('.answer-option').nth(1).click();
  await bob.locator('.answer-option').nth(1).click();
  await host.locator('.host-stage').getByRole('button', { name: stage.exact('endQuestion') }).click();
  await stage.button(host, 'seeFinalPodium').click();
  await stage.visit(host, 'host-podium');
  await host.locator('.stats-section > summary').evaluateAll((items) => items.forEach((item) => item.parentElement?.setAttribute('open', '')));
  await stage.visit(host, 'host-statistics');
  const seePodium = ola.getByRole('button', { name: stage.exact('seePodium') });
  await expect(ola.locator('.player-podium').or(seePodium).first()).toBeVisible();
  if (await seePodium.isVisible()) await seePodium.click();
  await stage.visit(ola, 'player-podium');
};
