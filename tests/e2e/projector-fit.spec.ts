import { expect, test } from '@playwright/test';
import { expectFitsAtEverySize, fitSizes } from './helpers/host-fit';
import { png } from './helpers/media';
import { createRoom, openPhone, openSetup, question } from './helpers/room';

const LONG = question('Which of these famous landmarks is shown in this photograph taken from the river at sunset, and in which city is it located?', {
  options: ['The Eiffel Tower in Paris, France', 'The Colosseum in Rome, Italy', 'The Opera House in Sydney, Australia', 'Big Ben in London, United Kingdom'],
});
const PICTURE = question('What is in the picture?', { options: ['Trzy', 'Cztery', 'Pięć', 'Sześć'], imageUrl: png(640, 400), imageZoom: 2 });
/** Projectors and TVs: the sizes the Host screens keep to without scrolling. */
const SIZES = fitSizes('1024x768,1280x720,1920x1080,3840x2160');

test('projector mode keeps the lobby, a long question and its results on one screen', async ({ context }) => {
  test.setTimeout(120_000);
  const host = await openSetup(context, [LONG, PICTURE], { rules: { autoEndWhenAllAnswered: false, getReady: false } });
  await host.setViewportSize({ width: 1280, height: 720 });
  const link = await createRoom(host);
  await host.getByRole('button', { name: 'Projector mode' }).click();
  await expect(host.locator('html')).toHaveAttribute('data-projector', 'on');

  await expectFitsAtEverySize(host, SIZES, { id: 'lobby' }, 'empty lobby');
  await openPhone(context, link, 'Ola');
  await expect(host.locator('.roster-player')).toHaveCount(1);
  await expectFitsAtEverySize(host, SIZES, { id: 'lobby' }, 'lobby');

  await host.getByRole('button', { name: /Start game/ }).click();
  for (const id of ['long', 'picture']) {
    await expect(host.locator('.host-stage .answer-option').first()).toBeVisible();
    // The long question is promised from 720p up.
    await expectFitsAtEverySize(host, SIZES.filter((size) => id !== 'long' || size.height >= 720), { id }, 'question');
    await host.getByRole('button', { name: 'End question' }).click();
    await expect(host.locator('.answer-distribution')).toBeVisible();
    await expectFitsAtEverySize(host, SIZES, { id }, 'results');
    if (id === 'long') await host.getByRole('button', { name: /Next question/ }).click();
  }
  // Beside the picture on a 1024x768 projector the bars are narrow: a short correct answer still stays on one line.
  await host.setViewportSize({ width: 1024, height: 768 });
  const lines = () => host.locator('.distribution-row.is-right > span').evaluate((label) => {
    const range = document.createRange();
    range.selectNodeContents(label);
    // One box per text or icon fragment: fragments on one line overlap vertically.
    const boxes = Array.from(range.getClientRects()).filter((box) => box.width > 0);
    return boxes.some((box) => box.top >= boxes[0]!.bottom - 1) ? 2 : 1;
  });
  await expect.poll(lines).toBe(1);
});
