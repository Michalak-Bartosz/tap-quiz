import { expect } from '@playwright/test';
import { stubYouTube } from '../../e2e/helpers/youtube';
import type { Walk } from '../stage';
import { choice, quizOf } from './quizzes';

/** A question with a picture and one with a clip, on the Host, a phone and in practice. */
export const media: Walk = async (stage) => {
  await stubYouTube(stage.context);
  const blank = await stage.context.newPage();
  const picture = await stage.picture(blank);
  await blank.close();
  const image = `data:image/png;base64,${picture.buffer.toString('base64')}`;
  const quiz = quizOf(stage, 'media', 'Obrazy i klipy', [
    choice(stage, 'picture', 'Co widać na obrazku?', { imageUrl: image, imageAlt: 'Żółte koło na zielonym tle', imageZoom: 2.5, imageFocus: { x: 0.5, y: 0.3 } }),
    choice(stage, 'clip', 'Z jakiego filmu jest ta muzyka?', { audioSourceType: 'youtube', youtubeVideoId: 'M7lc1UVf-VE', audioStartSec: 0, audioEndSec: 20 }),
  ]);
  await stage.seed([quiz]);

  const solo = await stage.open('player');
  await solo.getByRole('button', { name: stage.exact('practiceSoloLabel', { name: quiz.quiz.title }) }).click();
  await stage.button(solo, 'practiceStart').click();
  await stage.visit(solo, 'practice-picture');
  await solo.close();

  const host = await stage.openSetup(quiz);
  const link = await stage.createRoom(host);
  const ola = await stage.join(link, 'Ola');
  await host.locator('.lobby-start .button-primary').click();
  await expect(host.locator('.host-stage img').first()).toBeVisible();
  await stage.visit(host, 'host-picture');
  await stage.visit(ola, 'player-picture');
  await ola.locator('.answer-option').nth(1).click();
  await host.locator('.host-stage').getByRole('button', { name: stage.exact('endQuestion') }).click();
  await stage.visit(host, 'host-picture-results');
  await stage.button(host, 'nextQuestion').click();
  await expect(ola.locator('.answering-page .answer-option').first()).toBeEnabled({ timeout: 20_000 });
  await stage.visit(host, 'host-clip');
};
