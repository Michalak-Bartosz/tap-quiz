import { expect, test, type Page } from '@playwright/test';
import { expectFitsAtEverySize, fitSizes, orderingPictureQuestions, pageOverflow, pictureQuestions } from './helpers/host-fit';
import { png } from './helpers/media';
import { seedQuiz } from './helpers/room';

// Practice with a picture must not scroll, neither on the question nor on the result (same rules as the Host: host-fit.css).
// Ordering has twelve rows (slots, pool, buttons): it fits the TV and desktop windows and tall tablets; phones and windows under 1000 px wide and shorter than 1000 px
// (except a tablet with short items) still scroll, which is accepted.
const orderingFits = (size: { width: number; height: number }, question: { id: string }, state: string) => size.width >= 1000 || (size.height >= 1000 && !question.id.endsWith('long-4') && state === 'question');
// The round is played once per picture zoom and the window is resized at every state, instead of one round per size.
const GROUPS = (process.env.FIT_SIZES ? [process.env.FIT_SIZES] : ['1280x720,1366x768,1920x1080,3840x2160', '900x700,1100x900,768x1024', '1024x600,390x844,667x375']).map((list) => fitSizes(list));

async function openPractice(page: Page) {
  await page.goto('/');
  await page.locator('.quiz-card').filter({ hasText: 'Fit quiz' }).getByRole('button', { name: /Practice/ }).first().click();
  await page.getByRole('button', { name: /Start practice/ }).click();
}

for (const zoom of [undefined, 2]) for (const SIZES of GROUPS) {
  for (const ordering of [false, true]) test(`Practice with a picture fits without scrolling (${ordering ? 'ordering, ' : ''}${SIZES.map((size) => `${size.width}x${size.height}`).join(', ')}${zoom ? ', zoomed picture' : ''})`, async ({ browser }) => {
    test.setTimeout(60_000);
    const questions = ordering ? orderingPictureQuestions(zoom) : pictureQuestions(true, zoom);
    const context = await browser.newContext({ viewport: SIZES[0] });
    await seedQuiz(context, questions, { title: 'Fit quiz', rules: null });
    const page = await context.newPage();
    await openPractice(page);
    for (let i = 0; i < questions.length; i++) {
      await expect(page.locator('.practice-play .host-question-image, .practice-play img').first()).toBeVisible();
      await expect(page.locator('.practice-play .player-question-text')).toHaveText(questions[i].text);
      await expectFitsAtEverySize(page, SIZES, questions[i], 'question', (size) => !ordering || orderingFits(size, questions[i], 'question'));
      if (ordering) {
        for (let item = 0; item < questions[i].options.length; item++) await page.locator('.order-pool button:not([aria-disabled=true])').first().click();
        await page.locator('.order-actions .button-primary').click();
      } else await page.locator('.answer-board .answer-option').nth(1).click();
      await expect(page.locator('.practice-feedback')).toBeVisible();
      await expectFitsAtEverySize(page, SIZES, questions[i], 'result', (size) => !ordering || orderingFits(size, questions[i], 'result'));
      await page.locator('.practice-feedback .button-primary').click();
    }
    await context.close();
  });
}

// The page used to grow under the content (the empty rows the media column spans shared its height), and a long ordering
// wrapped too much on a 1024x768 projector. Both need long texts and a tall picture to show.
test('Practice with several correct answers or a long ordering beside a tall picture fits without scrolling', async ({ browser }) => {
  const long = {
    text: 'Pytanie: który z poniższych opisów najlepiej pasuje do tego, o czym mówi autor quizu?',
    options: ['Stara latarnia morska na wysokim klifie', 'Drewniany wiatrak', 'Kamienny most nad rzeką w dolinie', 'Mała kaplica'],
    correctOptionIndex: 0, timeLimit: 30, imageUrl: png(120, 210), imageZoom: 2,
  };
  const sizes = fitSizes('1280x720,1024x768,1366x768,1920x1080', true);
  const context = await browser.newContext({ viewport: sizes[0] });
  await seedQuiz(context, [{ ...long, id: 'multi', kind: 'MULTI', correctOptionIndexes: [0, 2] }, { ...long, id: 'order', kind: 'ORDERING', text: 'Pytanie o kolejności: który z poniższych opisów najlepiej pasuje do tego, o czym mówi autor quizu?' }], { title: 'Fit quiz', rules: null, locale: 'pl' });
  const page = await context.newPage();
  await page.goto('/');
  await page.locator('.quiz-card').filter({ hasText: 'Fit quiz' }).getByRole('button', { name: /Ćwicz/ }).first().click();
  await page.getByRole('button', { name: /Zacznij|Rozpocznij|Start/ }).click();
  await expect(page.locator('.multi-answer')).toBeVisible();
  await expectFitsAtEverySize(page, sizes, { id: 'multi' }, 'question');
  await page.locator('.answer-board .answer-option').nth(1).click();
  await page.locator('.multi-answer .button-primary').click();
  await page.locator('.practice-feedback .button-primary').click();
  await expect(page.locator('.order-pool')).toBeVisible();
  await expectFitsAtEverySize(page, sizes, { id: 'order' }, 'question');
  await context.close();
});

// Without media the answer rows followed the window height alone: on a phone the fourth of several correct answers stood under
// "Send answer", and the buttons of an ordering question were cut off at the bottom.
test('Practice with several correct answers or an ordering fits a phone, held upright or sideways', async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 390, height: 664 } });
  await seedQuiz(context, [
    { id: 'multi', text: 'Które z tych miast leżą nad Wisłą?', kind: 'MULTI', options: ['Kraków', 'Toruń', 'Poznań', 'Łódź'], correctOptionIndex: 0, correctOptionIndexes: [0, 1], timeLimit: 60 },
    { id: 'order', text: 'Ułóż planety od najbliższej Słońcu do najdalszej.', kind: 'ORDERING', options: ['Merkury', 'Wenus', 'Ziemia', 'Mars'], correctOptionIndex: 0, timeLimit: 60 },
  ], { title: 'Fit quiz', rules: null, locale: 'pl' });
  const page = await context.newPage();
  await page.goto('/');
  await page.locator('.quiz-card').filter({ hasText: 'Fit quiz' }).getByRole('button', { name: /Ćwicz/ }).first().click();
  await page.getByRole('button', { name: /Zacznij|Rozpocznij|Start/ }).click();
  await expect(page.locator('.multi-answer')).toBeVisible();
  for (const [width, height] of [[390, 664], [360, 640], [412, 800], [740, 360], [844, 390]]) {
    await page.setViewportSize({ width, height });
    await expect.soft.poll(() => pageOverflow(page), `several correct answers at ${width}x${height}`).toBeLessThanOrEqual(1);
  }
  await page.setViewportSize({ width: 390, height: 664 });
  await page.locator('.answer-board .answer-option').nth(0).click();
  await page.locator('.multi-answer .button-primary').click();
  await page.locator('.practice-feedback .button-primary').click();
  await expect(page.locator('.order-pool')).toBeVisible();
  for (const [width, height] of [[390, 664], [360, 640], [412, 800]]) {
    await page.setViewportSize({ width, height });
    await expect.soft.poll(() => pageOverflow(page), `ordering at ${width}x${height}`).toBeLessThanOrEqual(1);
  }
  await context.close();
});
