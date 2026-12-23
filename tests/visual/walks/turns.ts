import { expect } from '@playwright/test';
import type { Walk } from '../stage';
import { choice, quizOf } from './quizzes';

/** One Player answers at a time, with one life: the other watches, and a wrong answer ends the game for its Player. */
export const turns: Walk = async (stage) => {
  const quiz = quizOf(stage, 'turns', 'Jeden z dziesięciu', ['a', 'b', 'c'].map((id) => choice(stage, id, `Pytanie ${id}: ile to dwa plus dwa?`)));
  await stage.seed([quiz], { turn: 'single', lives: 1 });
  const host = await stage.openSetup(quiz);
  const link = await stage.createRoom(host);
  const ola = await stage.join(link, 'Ola');
  const bob = await stage.join(link, stage.profile.longText ? 'W'.repeat(20) : 'Bartek');
  await stage.join(link, 'Zosia');
  await host.locator('.lobby-start .button-primary').click();
  await expect(ola.locator('.answering-page .answer-option').first()).toBeEnabled();
  await expect(bob.locator('.watching-card')).toBeVisible();
  await stage.visit(host, 'host-single');
  await stage.visit(bob, 'player-watching');
  await ola.locator('.answer-option').nth(0).click();
  const end = host.locator('.host-stage').getByRole('button', { name: stage.exact('endQuestion') });
  await end.or(host.locator('.answer-distribution')).first().waitFor();
  if (await end.isVisible()) await end.click();
  await expect(ola.locator('.result-page .lives')).toHaveAttribute('data-lives', '0');
  await stage.visit(ola, 'player-out-of-lives');
};
