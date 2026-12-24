import { expect, test, type BrowserContext, type Page } from '@playwright/test';
import { DEMO_QUIZZES, questionKindOf, type Question } from '../../src/domain';
import { mockDemoMedia } from './fixtures';
import { keepQuestionsOpen } from './helpers/rules';
import { createRoom, joinPhone, openQuiz } from './helpers/room';
import { useEnglish } from './helpers/app';

// The four built-in demos each suggest their own rules. Koala (everybody answers) is played to the end, question by
// question; the others get a Room set up the way their rules ask and their first question played the way it is meant to.
const demo = (id: string) => DEMO_QUIZZES.find((quiz) => quiz.id === id)!;

async function prepare(context: BrowserContext) {
  await mockDemoMedia(context);
  // Keep the run hermetic: YouTube clips are skipped from the Host instead of streamed.
  await context.route(/^https:\/\/(www\.youtube\.com|s\.ytimg\.com)\//, (route) => route.abort());
  await useEnglish(context);
}

/** What the Host's media area shows for a question: a picture, a video file or a YouTube clip. */
function mediaOf(question: Question): 'youtube' | 'video' | 'image' | null {
  if (question.audioSourceType === 'youtube') return 'youtube';
  if (question.audioSourceType === 'url') return 'video';
  return question.imageUrl ? 'image' : null;
}

test('the Koala demo suggests the lesson rules and plays end to end, every question type', async ({ context }) => {
  test.setTimeout(150_000);
  const quiz = demo('demo-koala');
  await prepare(context);
  const host = await openQuiz(context, 'Koala quiz');
  await expect(host.locator('.suggested-rules-note')).toContainText('Lesson');
  // The Host ends every question in this run.
  await keepQuestionsOpen(host);
  const link = await createRoom(host);
  const phone = await joinPhone(context, link, 'Ola');
  await host.getByRole('button', { name: 'Continue despite media error' }).click({ timeout: 3_000 }).catch(() => undefined);
  await host.getByRole('button', { name: /Start game/ }).click();

  const errors: string[] = [];
  host.on('pageerror', (error) => errors.push(error.message));
  for (const [index, question] of quiz.questions.entries()) {
    await expect(phone.locator('.answering-page, .order-answer, .result-page')).not.toHaveCount(0, { timeout: 30_000 });
    if (await phone.locator('.result-page').count() === 0) await answerOnPhone(host, phone, question);
    await expect(phone.locator('.result-page')).toBeVisible({ timeout: 30_000 });
    if (index < quiz.questions.length - 1) await host.getByRole('button', { name: /Next question/ }).click();
  }
  expect(errors).toEqual([]);
});

/** Answers the current question on the phone the way its type asks, starting its media from the Host first. */
async function answerOnPhone(host: Page, phone: Page, question: Question) {
  const media = mediaOf(question);
  const stage = host.locator('.host-media-player');
  if (media === 'youtube') {
    // The blocked clip may give up by itself, and then the button leaves before the click lands.
    await host.getByRole('button', { name: 'Skip audio' }).click({ timeout: 5_000 }).catch(() => undefined);
  } else if (media === 'video') {
    await expect(stage.locator('video').first()).toBeAttached({ timeout: 15_000 });
    await stage.evaluate((root) => { void (root.querySelector('video') as HTMLMediaElement | null)?.play(); });
  } else if (media === 'image') {
    await expect(stage.locator('img').first()).toBeAttached({ timeout: 15_000 });
  }
  const kind = questionKindOf(question);
  if (kind === 'ORDERING') {
    await expect(phone.locator('.order-answer')).toBeVisible({ timeout: 20_000 });
    for (const name of question.options) await phone.locator('.order-pool button', { hasText: name }).first().click();
    await phone.getByRole('button', { name: /Send order/ }).click();
  } else if (kind === 'SLIDER') {
    await expect(phone.locator('.slider-answer')).toBeVisible({ timeout: 20_000 });
    await phone.getByRole('button', { name: 'Send value' }).click();
  } else if (kind === 'TEXT') {
    await expect(phone.locator('.text-answer')).toBeVisible({ timeout: 20_000 });
    await phone.locator('.text-answer-input').fill(question.acceptedAnswers![0]);
    await phone.getByRole('button', { name: 'Send answer' }).click();
  } else {
    await expect(phone.locator('.answer-option').first()).toBeEnabled({ timeout: 25_000 });
    await expect(phone.locator('.answer-option')).toHaveCount(question.options.length);
    if (kind === 'TRUE_FALSE') await expect(phone.locator('.is-true-false')).toBeVisible();
    await phone.locator('.answer-option').filter({ hasText: question.options[question.correctOptionIndex] }).first().click();
  }
  await host.getByRole('button', { name: /End question/ }).click();
}

test('the Beaver demo suggests the party rules and lets each question decide who answers', async ({ context }) => {
  const quiz = demo('demo-beaver');
  await prepare(context);
  const host = await openQuiz(context, 'Beaver quiz');
  await expect(host.locator('.suggested-rules-note')).toContainText('Party');
  const link = await createRoom(host);
  const ola = await joinPhone(context, link, 'Ola');
  const bartek = await joinPhone(context, link, 'Bartek');
  await host.getByRole('button', { name: 'Continue despite media error' }).click({ timeout: 3_000 }).catch(() => undefined);
  await host.getByRole('button', { name: /Start game/ }).click();
  // The party rules shuffle the questions: whichever comes first, both phones show it in a way its delivery allows.
  const shown = await Promise.race([
    ola.locator('.buzzer-button').waitFor({ timeout: 20_000 }).then(() => 'buzzer'),
    ola.locator('.answering-page, .order-answer').first().waitFor({ timeout: 20_000 }).then(() => 'answer'),
  ]);
  expect(['buzzer', 'answer']).toContain(shown);
  await expect(host.locator('body')).toContainText(new RegExp(quiz.questions.map((question) => question.text.slice(0, 20).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')));
  await expect(bartek.locator('.player-question-text, .buzzer-button, .single-watch').first()).toBeVisible({ timeout: 20_000 });
});

test('the Buzzer demo plays its spoken-answer question: the first to buzz in is judged by the Host', async ({ context }) => {
  await prepare(context);
  const host = await openQuiz(context, 'Buzzer round');
  await expect(host.locator('.suggested-rules-note')).toContainText('Name that tune');
  const link = await createRoom(host);
  const ola = await joinPhone(context, link, 'Ola');
  const bartek = await joinPhone(context, link, 'Bartek');
  await host.getByRole('button', { name: 'Continue despite media error' }).click({ timeout: 5_000 }).catch(() => undefined);
  await host.getByRole('button', { name: /Start game/ }).click();
  await expect(host.locator('.buzzer-waiting')).toBeVisible({ timeout: 15_000 });
  await expect(ola.locator('.buzzer-button')).toBeEnabled();
  await bartek.locator('.buzzer-button').click();
  await expect(host.locator('.buzzer-holder')).toContainText('Bartek has the floor');
  await host.getByRole('button', { name: 'Correct' }).click();
  await expect(host.locator('.buzzer-summary')).toContainText('Bartek took the round');
  await expect(host.locator('.buzzer-summary')).toContainText('Koala');
  await expect(bartek.locator('.result-page h1')).toHaveText('You got it!');
});

test('the Showdown demo suggests the elimination rules: three lives, one Player at a time', async ({ context }) => {
  await prepare(context);
  const host = await openQuiz(context, 'Koala vs beaver showdown');
  await expect(host.locator('.suggested-rules-note')).toContainText('Elimination');
  const link = await createRoom(host);
  const ola = await joinPhone(context, link, 'Ola');
  await host.getByRole('button', { name: /Start game/ }).click();
  await expect(ola.locator('.answering-page')).toBeVisible({ timeout: 15_000 });
  await expect(ola.locator('.lives')).toHaveAttribute('data-lives', '3');
  // "Koalas and beavers both live in Australia" is false: the wrong answer costs a life.
  await ola.locator('.answer-option').filter({ hasText: 'True' }).click();
  await expect(ola.locator('.result-page .lives')).toHaveAttribute('data-lives', '2', { timeout: 20_000 });
});
