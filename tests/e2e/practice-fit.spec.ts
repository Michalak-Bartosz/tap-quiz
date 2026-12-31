import { expect, test, type Page } from '@playwright/test';
import { expectFitsAtEverySize, fitSizes, orderingPictureQuestions, pageOverflow, pictureQuestions } from './helpers/host-fit';
import { png, wav } from './helpers/media';
import { seedQuiz } from './helpers/room';
import { stubYouTube } from './helpers/youtube';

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

// With a picture the fourth answer stood below a phone's screen (the score line and the cinema switch took their own rows), the
// Polish way out wrapped under the clock and pushed an ordering's buttons off a 360x640 phone, and after a miss "Next question"
// was cut off in a laptop's window.
test('Practice with pictures fits a phone with browser bars, and an ordering fits it and a laptop window', async ({ browser }) => {
  const picture = { imageUrl: png(240, 135), timeLimit: 60 };
  const context = await browser.newContext({ viewport: { width: 390, height: 664 } });
  await seedQuiz(context, [
    { ...picture, id: 'choice', text: 'Która z tych rzek przepływa przez Warszawę, Toruń i Grudziądz, a uchodzi do Bałtyku?', options: ['Wisła, najdłuższa rzeka w Polsce', 'Odra', 'Warta', 'Narew'], correctOptionIndex: 0 },
    { ...picture, id: 'multi', text: 'Które z poniższych miast były kiedyś stolicą Polski? Zaznacz wszystkie.', kind: 'MULTI', options: ['Kraków', 'Toruń', 'Poznań', 'Łódź'], correctOptionIndex: 0, correctOptionIndexes: [0, 1] },
    { id: 'order', text: 'Ułóż wydarzenia od najwcześniejszego do najpóźniejszego.', kind: 'ORDERING', options: ['Bitwa pod Grunwaldem', 'Unia lubelska', 'Konstytucja 3 maja', 'Powstanie listopadowe'], correctOptionIndex: 0, timeLimit: 60 },
  ], { title: 'Fit quiz', rules: null, locale: 'pl' });
  const page = await context.newPage();
  await page.goto('/');
  await page.locator('.quiz-card').filter({ hasText: 'Fit quiz' }).getByRole('button', { name: /Ćwicz/ }).first().click();
  await page.getByRole('button', { name: /Zacznij|Rozpocznij|Start/ }).click();
  const phones = [[390, 664], [360, 640], [412, 800]];
  const fits = async (what: string, sizes: number[][]) => {
    for (const [width, height] of sizes) {
      await page.setViewportSize({ width, height });
      await expect.soft.poll(() => pageOverflow(page), `${what} at ${width}x${height}`).toBeLessThanOrEqual(2);
    }
    await page.setViewportSize({ width: 390, height: 664 });
  };
  await expect(page.locator('.practice-media img').first()).toBeVisible();
  await fits('a picture question', phones);
  await page.locator('.answer-board .answer-option').first().click();
  await page.locator('.practice-feedback .button-primary').click();
  await expect(page.locator('.multi-answer')).toBeVisible();
  await fits('a picture with several correct answers', phones);
  await page.locator('.answer-board .answer-option').first().click();
  await page.locator('.multi-answer .button-primary').click();
  await page.locator('.practice-feedback .button-primary').click();
  await expect(page.locator('.order-pool')).toBeVisible();
  await fits('an ordering', phones);
  for (const item of [0, 2, 3, 1]) await page.locator('.order-pool button').nth(item).click();
  await page.locator('.order-actions .button-primary').click();
  await expect(page.locator('.practice-feedback')).toBeVisible();
  await fits('a missed ordering', [[1366, 650], [1280, 610]]);
  await context.close();
});

// A clip's player and buttons take far more than a picture: the fourth answer of a music quiz stood below a phone's screen.
test('Practice with a clip fits a phone with browser bars', async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 390, height: 664 } });
  await stubYouTube(context);
  await seedQuiz(context, [
    { id: 'music', text: 'Jaka to melodia?', options: ['Dzisiaj w Betlejem', 'Przybieżeli do Betlejem', 'Do szopy, hej pasterze', 'Pójdźmy wszyscy do stajenki'], correctOptionIndex: 0, timeLimit: 60, audioSourceType: 'youtube', youtubeVideoId: 'dQw4w9WgXcQ', youtubeMode: 'audio' },
    { id: 'multi', text: 'Które z tych utworów nagrał ten sam zespół co ten fragment?', kind: 'MULTI', options: ['Wehikuł czasu', 'Autobiografia', 'Jolka, Jolka', 'Czerwony jak cegła'], correctOptionIndex: 0, correctOptionIndexes: [0, 1], timeLimit: 60, audioSourceType: 'base64', audioUrl: `data:audio/wav;base64,${wav(20).toString('base64')}` },
  ], { title: 'Fit quiz', rules: null, locale: 'pl' });
  const page = await context.newPage();
  await page.goto('/');
  await page.locator('.quiz-card').filter({ hasText: 'Fit quiz' }).getByRole('button', { name: /Ćwicz/ }).first().click();
  await page.getByRole('button', { name: /Zacznij|Rozpocznij|Start/ }).click();
  const fits = async (what: string) => {
    for (const [width, height] of [[390, 664], [360, 640]]) {
      await page.setViewportSize({ width, height });
      await expect.soft.poll(() => pageOverflow(page), `${what} at ${width}x${height}`).toBeLessThanOrEqual(2);
    }
    await page.setViewportSize({ width: 390, height: 664 });
  };
  await expect(page.locator('.youtube-player')).toBeVisible();
  await fits('a music question');
  // The cinema switch shares the row of the clip's buttons without covering one.
  const toggle = (await page.locator('.cinema-toggle').boundingBox())!;
  for (const button of await page.locator('.media-clip-actions button').all()) {
    const box = (await button.boundingBox())!;
    expect(box.x + box.width <= toggle.x || box.y + box.height <= toggle.y).toBe(true);
  }
  await page.locator('.answer-board .answer-option').first().click();
  await page.locator('.practice-feedback .button-primary').click();
  await expect(page.locator('.multi-answer')).toBeVisible();
  await fits('a clip with several correct answers');
  await context.close();
});

test('a missed order of long titles leaves Next question on a 360x640 phone', async ({ browser }) => {
  const films = ['Spider-Man: Całkiem nowy dzień', 'Odyseja', 'Toy Story 5', 'Diabeł ubiera się u Prady 2'];
  const context = await browser.newContext({ viewport: { width: 360, height: 640 }, hasTouch: true });
  await seedQuiz(context, [{ id: 'films', kind: 'ORDERING', text: 'Ułóż filmy z 2026 roku od największych do najmniejszych wpływów z kin na świecie.', options: films, correctOptionIndex: 0, timeLimit: 40 }], { title: 'Fit quiz', rules: null, locale: 'pl' });
  const page = await context.newPage();
  await page.goto('/');
  await page.locator('.quiz-card').filter({ hasText: 'Fit quiz' }).getByRole('button', { name: /Ćwicz/ }).first().click();
  await page.getByRole('button', { name: /Zacznij|Rozpocznij|Start/ }).click();
  for (const film of [...films].reverse()) await page.locator('.order-pool button', { hasText: film }).click();
  await page.locator('.order-actions .button-primary').click();
  await expect(page.locator('.practice-feedback .result-answers > :nth-child(2)')).toBeVisible();
  await expect.poll(() => pageOverflow(page)).toBeLessThanOrEqual(1);
  await context.close();
});
