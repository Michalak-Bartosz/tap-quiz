import { expect } from '@playwright/test';
import { stubYouTube } from '../../e2e/helpers/youtube';
import type { Walk } from '../stage';
import { quizOf } from './quizzes';

/** A spoken answer on the buzzer with an Oceniający, then an auction on a clip. */
export const buzzer: Walk = async (stage) => {
  const quiz = quizOf(stage, 'buzzer', 'Jaka to melodia', [
    { id: 'oral', kind: 'ORAL', text: stage.text('Jaka to piosenka?'), options: [], correctOptionIndex: 0, timeLimit: 120, delivery: 'buzzer', parts: [{ id: 'title', label: 'Tytuł', value: stage.text('Yesterday') }, { id: 'artist', label: 'Wykonawca', value: stage.text('The Beatles') }] },
    { id: 'auction', kind: 'ORAL', text: stage.text('Po ilu sekundach zgadniesz?'), options: [], correctOptionIndex: 0, timeLimit: 120, delivery: 'buzzer', buzzer: { bid: true }, audioSourceType: 'youtube', youtubeVideoId: 'M7lc1UVf-VE', audioStartSec: 0, audioEndSec: 20, parts: [{ id: 'title', label: 'Tytuł', value: stage.text('Imagine') }] },
  ]);
  await stubYouTube(stage.context);
  await stage.seed([quiz]);
  const host = await stage.openSetup(quiz);
  const link = await stage.createRoom(host);
  await stage.visit(host, 'host-judge-invite');
  const judge = await stage.open('player', await host.locator('.judge-invite-link .link-field').inputValue());
  await expect(judge.locator('.judge-page')).toHaveAttribute('data-status', 'live');
  await stage.visit(judge, 'judge-idle');
  const ola = await stage.join(link, 'Ola');
  const bob = await stage.join(link, 'Bartek');

  await host.locator('.lobby-start .button-primary').click();
  await expect(ola.locator('.buzzer-button')).toBeEnabled();
  await stage.visit(host, 'host-buzzer');
  await stage.visit(ola, 'player-buzzer');
  await ola.locator('.buzzer-button').click();
  await expect(judge.locator('.judge-verdicts')).toBeVisible();
  await stage.visit(host, 'host-buzzer-floor');
  await stage.visit(ola, 'player-buzzer-turn');
  await stage.visit(judge, 'judge-verdicts');
  await judge.locator('.judge-verdicts .button-danger').click();
  await expect(judge.locator('.judge-fixes')).toBeVisible();
  await stage.visit(judge, 'judge-fixes');
  await stage.visit(ola, 'player-buzzer-out');
  await bob.locator('.buzzer-button').click();
  await judge.locator('.judge-verdicts .button-primary').click();
  await expect(host.locator('.buzzer-summary')).toBeVisible();
  await stage.visit(host, 'host-buzzer-summary');
  // One go was rejected and one accepted: either can still be turned around, by the Oceniający or by the Host.
  await stage.visit(judge, 'judge-fixes-accepted');
  await host.locator('.round-corrections').click();
  await stage.visit(host, 'host-corrections-verdicts');
  await host.locator('.verdict-list li[data-correct="true"] button').click();
  await stage.visit(host, 'host-corrections-unsaved');
  await host.locator('.corrections-undo button').last().click();
  await expect(host.locator('.buzzer-summary')).toBeVisible();

  await stage.button(host, 'nextQuestion').click();
  await expect(ola.locator('.bid-panel')).toBeVisible({ timeout: 20_000 });
  await ola.locator('.bid-panel .chip').nth(2).click();
  await stage.visit(host, 'host-auction');
  await stage.visit(bob, 'player-auction');
};
