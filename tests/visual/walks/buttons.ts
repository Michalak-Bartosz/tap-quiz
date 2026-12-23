import { expect, type Page } from '@playwright/test';
import { fakeSerial, type FakeMaster } from '../../e2e/helpers/serial';
import type { Walk } from '../stage';
import { choice, quizOf } from './quizzes';

/** Physical buttons on a fake Master: joining in the lobby and taking the floor. */
export const buttons: Walk = async (stage) => {
  const quiz = quizOf(stage, 'buttons', 'Guziki', [choice(stage, 'g', 'Który guzik był pierwszy?', { delivery: 'buzzer' })]);
  await stage.seed([quiz]);
  await stage.context.addInitScript(fakeSerial);
  const host = await stage.openSetup(quiz);
  await stage.createRoom(host);
  const press = (page: Page, number: number) => page.evaluate((n) => (window as unknown as { __master: FakeMaster }).__master.press(n), number);
  await stage.button(host, 'connectButtons').click();
  await stage.button(host, 'buttonsJoin').click();
  for (const number of [1, 2]) await press(host, number);
  await expect(host.locator('.roster-player')).toHaveCount(2);
  await stage.button(host, 'buttonsJoinDone').click();
  await stage.visit(host, 'host-buttons-lobby');
  await host.locator('.lobby-start .button-primary').click();
  await expect(host.locator('.buzzer-waiting')).toBeVisible();
  // A press while the question is still being read is a false start that closes the button for a moment.
  await expect(async () => {
    await press(host, 1);
    await expect(host.locator('.buzzer-holder')).toBeVisible({ timeout: 1000 });
  }).toPass({ timeout: 15_000 });
  await stage.visit(host, 'host-buttons-floor');
};
