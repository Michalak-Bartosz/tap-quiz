import { expect } from '@playwright/test';
import type { Walk } from '../stage';
import { basicQuiz } from './quizzes';

/** Waiting for approval, being removed, losing the Host, and coming back after closing the tab. */
export const recovery: Walk = async (stage) => {
  const quiz = basicQuiz(stage);
  await stage.seed([quiz], { manualApproval: true });
  const host = await stage.openSetup(quiz);
  const link = await stage.createRoom(host);

  const ola = await stage.openJoin(link, 'Ola');
  await ola.locator('.join-card form > .button-primary').click();
  await stage.visit(ola, 'player-awaiting');
  await stage.visit(host, 'host-join-request');
  await host.getByRole('button', { name: stage.exact('approveJoin') }).first().click();
  await expect(ola.locator('.player-waiting')).toBeVisible();

  const bob = await stage.openJoin(link, 'Bartek');
  await bob.locator('.join-card form > .button-primary').click();
  await host.getByRole('button', { name: stage.exact('approveJoin') }).first().click();
  await expect(bob.locator('.player-waiting')).toBeVisible();
  await host.getByRole('button', { name: new RegExp(`${stage.t('kickPlayer')}: Bartek`) }).click();
  const confirm = host.getByRole('alertdialog');
  if (await confirm.isVisible()) await confirm.getByRole('button').last().click();
  await expect(bob.locator('.player-waiting')).toHaveCount(0);
  await stage.visit(bob, 'player-removed');
  // The phones of one browser context share an entry per Room, which a real phone has to itself: the removed tab must not
  // stay around to clear what Ola's tab writes there.
  await bob.close();

  // The Host's tab goes away: the phone says so, and the library offers the Room back.
  await host.close({ runBeforeUnload: false });
  await stage.visit(ola, 'player-offline');
  const again = await stage.open('host');
  await stage.visit(again, 'library-saved-room');
  await again.locator('.resume-banner .danger').click();
  await stage.visit(again, 'library-close-room');
  await again.getByRole('alertdialog').getByRole('button', { name: stage.exact('confirmCancel') }).click();
  await again.locator('.quiz-card').filter({ hasText: quiz.quiz.title }).locator('.quiz-select').click();
  await again.locator('.quiz-card.selected .quiz-launch').click();
  await stage.visit(again, 'setup-saved-room');
  await stage.button(again, 'resumeRoom').click();
  await expect(ola.locator('.player-waiting')).toBeVisible({ timeout: 30_000 });
  // Removing Bartek cleared the shared entry: Ola's is back with the Host.
  await expect.poll(() => again.evaluate(() => Object.keys(localStorage).some((name) => name.startsWith('tapquiz_player_session_v2:') && localStorage.getItem(name)!.includes('"nickname":"Ola"'))), { timeout: 30_000 }).toBe(true);

  await ola.close();
  // A session untouched for a while is offered in the library instead of being resumed on its own.
  await again.evaluate(() => {
    for (const key of Object.keys(localStorage).filter((name) => name.startsWith('tapquiz_player_session_v2:'))) {
      localStorage.setItem(key, JSON.stringify({ ...JSON.parse(localStorage.getItem(key)!), seenAt: Date.now() - 600_000, beat: 0, owner: undefined }));
    }
  });
  const back = await stage.open('player');
  await stage.visit(back, 'library-resume');
  await stage.button(back, 'returnToRoom').click();
  await expect(back.locator('.player-waiting')).toBeVisible({ timeout: 30_000 });

  // The Host drops out again, this time with a result on the phone's screen.
  await again.locator('.lobby-start .button-primary').click();
  await back.locator('.answering-page .answer-option').first().click();
  await again.locator('.host-stage').getByRole('button', { name: stage.exact('endQuestion') }).click();
  await expect(back.locator('.result-page')).toBeVisible();
  await again.close({ runBeforeUnload: false });
  await stage.visit(back, 'player-offline-game');
  const third = await stage.open('host');
  await third.locator('.resume-banner .button-primary').click();
  await expect(back.locator('.toast-item')).toHaveCount(0, { timeout: 45_000 });
  await stage.button(third, 'closeRoom').click();
  await third.getByRole('alertdialog').getByRole('button', { name: stage.exact('closeRoom') }).click();
  await expect(back.locator('.join-page')).toBeVisible({ timeout: 30_000 });
  await stage.visit(back, 'player-room-closed');
};
