import { expect, test, type Page } from '@playwright/test';
import { useEnglish } from './helpers/app';
import { openMedia, storedLibrary } from './fixtures';
import { pasteLink, serveClip } from './helpers/media';

const panel = (page: Page) => page.locator('.delivery-panel');
const who = (page: Page) => panel(page).getByRole('group', { name: 'Who answers' });
const chips = (page: Page, name: string) => panel(page).getByRole('group', { name, exact: true });

async function fill(page: Page) {
  await page.getByRole('textbox', { name: 'Quiz title' }).fill('Delivery quiz');
  await page.getByRole('textbox', { name: 'Your question' }).fill('Who sings this?');
  await page.getByRole('textbox', { name: 'Answer A' }).fill('Yes');
  await page.getByRole('textbox', { name: 'Answer B' }).fill('No');
}

async function savedQuestion(page: Page) {
  await page.getByRole('button', { name: 'Save quiz' }).click();
  await expect(page.locator('.quiz-card').filter({ hasText: 'Delivery quiz' })).toBeVisible();
  const library = await storedLibrary(page);
  return library.find((entry) => entry.quiz.title === 'Delivery quiz')!.quiz.questions[0];
}

const reopen = (page: Page) => page.getByRole('button', { name: 'Edit quiz: Delivery quiz' }).click();

test.beforeEach(async ({ page }) => {
  await useEnglish(page);
  await page.goto('/');
  await page.getByRole('button', { name: /Create quiz/ }).click();
  await fill(page);
});

test('the phone preview of a buzzer question shows the buzzer', async ({ page }) => {
  await who(page).getByRole('button', { name: 'First to buzz in' }).click();
  await page.getByRole('button', { name: 'Player phone' }).click();
  // The label is light on the dome's colour: without the dome it is invisible on the preview's background.
  const dome = page.locator('.preview-phone .buzzer-dome');
  await expect(dome).toContainText('BUZZ');
  await expect(dome).not.toHaveCSS('background-image', 'none');
  expect((await dome.boundingBox())!.width).toBeGreaterThan(120);
});

test('buzzer settings are saved with the question and shown again', async ({ page }) => {
  await who(page).getByRole('button', { name: 'First to buzz in' }).click();
  // An auction needs a clip with an end; the reason is said next to the switch.
  await expect(panel(page).getByLabel('Auction before the clip')).toBeDisabled();
  await openMedia(page);
  await serveClip(page);
  await pasteLink(page, 'https://example.com/song.mp3');
  await page.getByLabel('End', { exact: true }).fill('8');
  await panel(page).getByLabel('Time to answer').fill('12');
  await chips(page, 'After a wrong answer').getByRole('button', { name: 'Clip goes on' }).click();
  await panel(page).getByLabel('Wrong tile disappears').check();
  await chips(page, 'Penalty for a wrong answer').getByRole('button', { name: '50%' }).click();
  await panel(page).getByLabel('Auction before the clip').check();
  expect(await savedQuestion(page)).toMatchObject({ delivery: 'buzzer', audioEndSec: 8, buzzer: { answerSec: 12, afterWrong: 'resume', dropWrongTile: true, wrongPenalty: 0.5, bid: true } });

  await reopen(page);
  await expect(panel(page).getByLabel('Time to answer')).toHaveValue('12');
  await expect(chips(page, 'After a wrong answer').getByRole('button', { name: 'Clip goes on' })).toHaveAttribute('aria-pressed', 'true');
  await expect(panel(page).getByLabel('Wrong tile disappears')).toBeChecked();
  await expect(panel(page).getByLabel('Auction before the clip')).toBeChecked();
  // Every setting can be taken back to the Room's own rule.
  await panel(page).getByLabel('Time to answer').fill('');
  await chips(page, 'After a wrong answer').getByRole('button', { name: 'Clip starts over' }).click();
  await panel(page).getByLabel('Wrong tile disappears').uncheck();
  await chips(page, 'Penalty for a wrong answer').getByRole('button', { name: 'As in the Room' }).click();
  await panel(page).getByLabel('Auction before the clip').uncheck();
  const plain = await savedQuestion(page);
  expect(plain.delivery).toBe('buzzer');
  expect(plain.buzzer).toBeUndefined();
});

test('one picked Player: in turns, random or the Host picks', async ({ page }) => {
  await who(page).getByRole('button', { name: 'One picked Player' }).click();
  const asked = chips(page, 'Who is asked');
  await expect(asked.getByRole('button', { name: 'In turns' })).toHaveAttribute('aria-pressed', 'true');
  await asked.getByRole('button', { name: 'Host picks' }).click();
  expect(await savedQuestion(page)).toMatchObject({ delivery: 'single', single: { pick: 'host' } });
  await reopen(page);
  await asked.getByRole('button', { name: 'Random' }).click();
  expect(await savedQuestion(page)).toMatchObject({ single: { pick: 'random' } });
  await reopen(page);
  await asked.getByRole('button', { name: 'In turns' }).click();
  const rotating = await savedQuestion(page);
  expect(rotating.delivery).toBe('single');
  expect(rotating.single).toBeUndefined();
});

test('asking one Player keeps "answering starts with the clip"', async ({ page }) => {
  await openMedia(page);
  await serveClip(page);
  await pasteLink(page, 'https://example.com/song.mp3');
  const fromStart = page.getByLabel('Answer from the start of the clip');
  await expect(fromStart).toBeChecked();
  await who(page).getByRole('button', { name: 'One picked Player' }).click();
  await expect(fromStart).toBeChecked();
});
