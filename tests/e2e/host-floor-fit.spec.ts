import { expect, test, type BrowserContext, type Page } from '@playwright/test';
import { stubYouTube } from './helpers/youtube';
import { pageOverflow, pictureQuestions } from './helpers/host-fit';
import { createRoom, openPhone, openQuiz, seedQuiz } from './helpers/room';

// A buzzer question: once a Player has the floor, the whole panel with the verdict must be on screen, above the pinned
// footer, on every Host window. Where the window is wide or tall enough, the answer tiles must be on screen too.
// The panel is checked at its tallest: after a wrong answer, so the list of shut-out Players is under the holder.
const SIZES = '1280x720,1366x768,1280x800,1440x900,1536x864,1600x900,1920x1080,2560x1440,3840x2160,1024x768,1280x1024,1600x1200,1024x600,900x700,1100x900,768x1024,800x600'
  .split(',').map((size) => size.split('x').map(Number));

const OPTIONS = ['The Eiffel Tower in Paris, France', 'The Colosseum in Rome, Italy', 'The Opera House in Sydney, Australia', 'Big Ben in London, United Kingdom'];
const TEXT = 'Which of these famous landmarks is the song in this clip about, and in which city is it located?';

async function open(context: BrowserContext, question: object): Promise<Page> {
  await stubYouTube(context);
  await seedQuiz(context, [question], { title: 'Floor quiz', rules: null });
  const host = await openQuiz(context, 'Floor quiz');
  const link = await createRoom(host);
  const phones: Page[] = [];
  for (const name of ['Aleksandra', 'Bartholomew']) {
    const phone = await openPhone(context, link, name, { viewport: null });
    phones.push(phone);
  }
  await expect(host.locator('.roster-player')).toHaveCount(2);
  await host.getByRole('button', { name: /Start game/ }).click();
  await phones[0].locator('.buzzer-button:not([aria-disabled="true"])').click();
  await host.getByRole('button', { name: 'Wrong' }).click();
  await phones[1].locator('.buzzer-button:not([aria-disabled="true"])').click();
  await host.bringToFront();
  await expect(host.locator('.buzzer-holder')).toContainText('Bartholomew has the floor');
  await expect(host.locator('.buzzer-shut-out')).toContainText('Aleksandra');
  return host;
}

const base = { text: TEXT, correctOptionIndex: 0, timeLimit: 30, delivery: 'buzzer', buzzer: { wrongPenalty: 0.5 } };
const clip = { audioSourceType: 'youtube', youtubeVideoId: 'dQw4w9WgXcQ', audioStartSec: 0, audioDurationSec: 10 };
const oral = { kind: 'ORAL', options: [], parts: [{ id: 'title', label: 'Title', value: 'Yesterday' }] };
const picture = { imageUrl: pictureQuestions(false)[0].imageUrl };

const CASES = {
  'clip and tiles': { ...base, ...clip, id: 'clip-tiles', options: OPTIONS },
  'picture and tiles': { ...base, ...picture, id: 'picture-tiles', options: OPTIONS },
  'clip and spoken answer': { ...base, ...clip, ...oral, id: 'clip-oral' },
  'tiles without media': { ...base, id: 'tiles', options: OPTIONS },
};

for (const [name, question] of Object.entries(CASES)) {
  test(`the floor panel is fully visible: ${name}`, async ({ context }) => {
    test.setTimeout(90_000);
    const host = await open(context, question);
    for (const [width, height] of SIZES) {
      await host.setViewportSize({ width, height });
      await host.evaluate(() => window.scrollTo(0, 0));
      // How far the lower edge of an element reaches under the pinned footer or the window edge.
      const hidden = (selector: string) => host.evaluate((query) => {
        const element = document.querySelector(query);
        if (!element) return 0;
        const footer = document.querySelector('.stage-footer')!.getBoundingClientRect();
        return Math.round(element.getBoundingClientRect().bottom - Math.min(footer.top, window.innerHeight));
      }, selector);
      const twoColumns = width >= 1000 && width / height >= 4 / 3;
      for (const selector of ['.buzzer-host', ...(twoColumns || height >= 1000 ? ['.host-question-answers .answer-board'] : [])]) {
        try { await expect.poll(() => hidden(selector), { timeout: 2000 }).toBeLessThanOrEqual(1); } catch { /* reported below */ }
        expect.soft(await hidden(selector), `${width}x${height} ${selector} hidden by (px), page scrolls ${await pageOverflow(host)}`).toBeLessThanOrEqual(1);
      }
    }
  });
}

// Long answers two to a row in half a 1024x768 projector were 150px each: the floor panel and its verdict went under the button.
test('the floor panel stays above the button with long texts, a picture and eight Players with hearts', async ({ context }) => {
  test.slow();
  const options = ['The Eiffel Tower in Paris, the capital of France', 'The Colosseum in Rome, an ancient amphitheatre', 'The Opera House in Sydney, above the harbour', 'The clock tower of Big Ben in London, England'];
  const text = 'Which of the famous buildings seen in this photograph, taken at sunset from across the river, was the very first one to be completed, and in which city does it still stand?';
  await seedQuiz(context, [{ ...base, ...picture, id: 'long', text, options }], { title: 'Floor quiz', rules: { getReady: false, lives: 3 } });
  const host = await openQuiz(context, 'Floor quiz');
  const link = await createRoom(host);
  const names = ['Aleksandra Wisniewsk', 'Bartlomiej Kowalski', 'Maksymilian Zielinsk', 'Malgorzata Dabrowska', 'Ola', 'Bob', 'Kuba', 'Zosia'];
  const phones: Page[] = [];
  for (const name of names) phones.push(await openPhone(context, link, name, { viewport: null }));
  await expect(host.locator('.roster-player')).toHaveCount(names.length);
  await host.getByRole('button', { name: /Start game/ }).click();
  await phones[0].locator('.buzzer-button:not([aria-disabled="true"])').click();
  await host.bringToFront();
  await expect(host.locator('.buzzer-holder')).toContainText('has the floor');
  for (const [width, height] of [[1024, 768], [1024, 600], [1280, 720]]) {
    await host.setViewportSize({ width, height });
    await expect.poll(() => pageOverflow(host), { message: `${width}x${height}` }).toBeLessThanOrEqual(1);
  }
});

// One title of 48 characters in a music quiz: on a laptop window the clock was gone and all four answers shrank to 13px,
// although the column beside the clip was wide enough for them.
test('one long title keeps the clock and readable answers on a laptop window', async ({ context }) => {
  const options = ['Brother Louie – Modern Talking', 'You Can Win If You Want – Modern Talking', 'Cheri, Cheri Lady – Modern Talking', 'You\'re My Heart, You\'re My Soul – Modern Talking'];
  const host = await open(context, { ...base, ...clip, id: 'titles', text: 'Which song is it?', options });
  for (const [width, height] of [[1280, 620], [1366, 650], [1536, 730]]) {
    await host.setViewportSize({ width, height });
    await expect(host.locator('.timer-orb')).toBeVisible();
    for (const text of await host.locator('.host-question-answers .answer-option-text').all()) await expect(text).not.toHaveCSS('font-size', /^1[0-5](\.\d+)?px$/);
    await expect.poll(() => pageOverflow(host), { message: `${width}x${height}` }).toBeLessThanOrEqual(1);
  }
});
