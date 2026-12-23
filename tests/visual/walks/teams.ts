import { expect } from '@playwright/test';
import type { Walk } from '../stage';
import { basicQuiz } from './quizzes';

export const teams: Walk = async (stage) => {
  const quiz = basicQuiz(stage);
  await stage.seed([quiz]);
  const host = await stage.openSetup(quiz);
  await host.locator('.setup-options .radio-card').nth(1).click();
  await stage.visit(host, 'setup-teams');
  const link = await stage.createRoom(host);

  const ola = await stage.openJoin(link, 'Ola');
  await ola.locator('.join-card form > .button-primary').click();
  await ola.locator('.join-card [aria-haspopup="listbox"]').click();
  await stage.visit(ola, 'join-team');
  await ola.getByRole('listbox').getByRole('option').nth(0).click();
  await ola.locator('.join-card form > .button-primary').click();
  await expect(ola.locator('.player-waiting')).toBeVisible();
  const bob = await stage.join(link, stage.profile.longText ? 'W'.repeat(20) : 'Bartek', 1);
  await expect(host.locator('.roster-player')).toHaveCount(2);
  await stage.visit(host, 'host-team-lobby');
  await stage.visit(ola, 'player-team-lobby');

  await host.locator('.lobby-start .button-primary').click();
  await ola.locator('.answering-page .answer-option').nth(1).click();
  await bob.locator('.answering-page .answer-option').nth(0).click();
  await host.locator('.host-stage').getByRole('button', { name: stage.exact('endQuestion') }).click();
  await stage.visit(host, 'host-team-results');
  await stage.visit(ola, 'player-team-result');
  await stage.button(host, 'nextQuestion').click();
  await ola.locator('.answering-page .answer-option').nth(1).click();
  await host.locator('.host-stage').getByRole('button', { name: stage.exact('endQuestion') }).click();
  await stage.button(host, 'seeFinalPodium').click();
  await stage.visit(host, 'host-team-podium');
};
