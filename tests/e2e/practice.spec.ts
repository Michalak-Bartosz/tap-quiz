import { expect, test, type Page } from '@playwright/test';
import { DEFAULT_DEMO_QUIZ } from '../../src/domain';
import { mockDemoMedia } from './fixtures';
import { stubYouTube } from './helpers/youtube';
import { useEnglish } from './helpers/app';

const QUESTIONS = DEFAULT_DEMO_QUIZ.questions.length;

test.beforeEach(async ({ context }) => {
  await mockDemoMedia(context);
  await useEnglish(context);
});

// The click is dispatched on the tile itself: media above it changes height while it loads (a pointer click aimed just before
// that lands on the player) and a playing clip hides the tiles for a moment (a key press would go nowhere).
async function answerCurrent(page: Page) {
  const tile = page.locator('.answer-option').first();
  if (await tile.count()) { await tile.dispatchEvent('click'); return; }
  if (await page.locator('.order-answer').count()) {
    const pool = page.locator('.order-pool button');
    for (let i = 0; i < await pool.count(); i += 1) await page.locator('.order-pool button:not([aria-disabled="true"])').first().dispatchEvent('click');
    await page.getByRole('button', { name: /Send|Wyślij/ }).dispatchEvent('click');
    return;
  }
  if (await page.locator('.text-answer-input').count()) {
    await page.locator('.text-answer-input').fill('nothing');
    await page.getByRole('button', { name: /Send|Wyślij/ }).click();
    return;
  }
  await page.getByRole('button', { name: /Send|Wyślij/ }).click();
}

test('practice solo plays a whole quiz offline-style, then retries the missed questions', async ({ page }) => {
  const errors: string[] = [];
  // Firefox reports a cross-origin access error thrown inside the YouTube widget script (not our code).
  page.on('pageerror', (error) => { if (!/Permission denied to access property/.test(error.message)) errors.push(error.message); });
  // Offline-style: the run must not depend on the live YouTube player.
  await page.route(/youtube\.com|ytimg\.com/, (route) => route.abort());
  await page.goto('/');
  await page.locator('.quiz-card').filter({ hasText: 'Koala quiz' }).getByRole('button', { name: /Practice solo/ }).click();
  await expect(page.getByRole('heading', { name: /Koala quiz/ })).toBeVisible();
  await page.locator('.room-advanced > summary').click();
  await page.getByLabel(/Shuffle question order/).check();
  await page.getByLabel(/Shuffle answer order/).check();
  await page.getByRole('button', { name: /Start practice/ }).click();

  const total = await (async () => {
    await expect(page.getByText(/Question 1 of \d+/)).toBeVisible();
    return Number((await page.getByText(/Question 1 of \d+/).textContent())!.match(/of (\d+)/)![1]);
  })();
  for (let i = 0; i < total; i += 1) {
    await expect(page.getByText(`Question ${i + 1} of ${total}`)).toBeVisible();
    await answerCurrent(page);
    await expect(page.locator('.practice-feedback')).toBeVisible();
    await page.getByRole('button', { name: i + 1 === total ? /See results/ : /Next question/ }).click();
  }
  await expect(page.getByRole('heading', { name: 'Practice results' })).toBeVisible();
  const retry = page.getByRole('button', { name: /Retry \d+ missed/ });
  await expect(retry).toBeVisible();
  await expect(page.locator('.practice-mistakes li').first()).toBeVisible();
  await retry.click();
  await expect(page.getByText(/Question 1 of \d+/)).toBeVisible();
  await page.getByRole('button', { name: /Quit practice/ }).click();
  await expect(page.getByRole('alertdialog')).toContainText('Quit this practice?');
  await page.getByRole('button', { name: 'Keep practising' }).click();
  await expect(page.getByRole('alertdialog')).toHaveCount(0);
  await expect(page.getByText(/Question 1 of \d+/)).toBeVisible();
  await page.getByRole('button', { name: /Quit practice/ }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Quit practice' }).click();
  await expect(page.getByRole('heading', { name: 'Your quiz library' })).toBeVisible();
  expect(errors).toEqual([]);
});

test('practice from the launch banner works untimed in Polish on a phone', async ({ page, context }) => {
  await context.addInitScript(() => localStorage.setItem('tapquiz_settings_v1', JSON.stringify({ locale: 'pl', theme: 'light', hapticsEnabled: false })));
  await page.setViewportSize({ width: 360, height: 640 });
  await page.goto('/');
  await page.locator('.quiz-card.selected').getByRole('button', { name: /Ćwicz solo/ }).click();
  await page.locator('.room-advanced > summary').click();
  await page.getByLabel(/Odliczanie czasu/).uncheck();
  await page.getByRole('button', { name: /Zacznij ćwiczyć/ }).click();
  await expect(page.locator('[role=timer]')).toHaveCount(0);
  await answerCurrent(page);
  await expect(page.locator('.practice-feedback')).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});

test('practice quit dialog freezes the clock and the 1-4 shortcuts', async ({ page }) => {
  await page.goto('/');
  await page.locator('.quiz-card').filter({ hasText: 'Koala quiz' }).getByRole('button', { name: /Practice solo/ }).click();
  await page.getByRole('button', { name: /Start practice/ }).click();
  await expect(page.getByText(`Question 1 of ${QUESTIONS}`)).toBeVisible();
  await page.getByRole('button', { name: /Quit practice/ }).click();
  await page.keyboard.press('1');
  await page.waitForTimeout(300);
  await expect(page.getByRole('alertdialog')).toBeVisible();
  await expect(page.locator('.practice-feedback')).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(page.getByText(`Question 1 of ${QUESTIONS}`)).toBeVisible();
});

test('time spent in the quit dialog does not cost the speed bonus', async ({ page }) => {
  await page.clock.install();
  await page.goto('/');
  await page.locator('.quiz-card').filter({ hasText: 'Koala quiz' }).getByRole('button', { name: /Practice solo/ }).click();
  await page.getByRole('button', { name: /Start practice/ }).click();
  await expect(page.getByText(`Question 1 of ${QUESTIONS}`)).toBeVisible();
  await page.getByRole('button', { name: /Quit practice/ }).click();
  await page.clock.runFor(19_900);
  await page.keyboard.press('Escape');
  // The Koala quiz shuffles its tiles, so pick the right one by its text.
  const first = DEFAULT_DEMO_QUIZ.questions[0];
  await page.locator('.answer-option').filter({ hasText: first.options[first.correctOptionIndex] }).click();
  await expect(page.locator('.practice-feedback')).toBeVisible();
  await expect(page.locator('.result-timing')).toContainText(/bonus/i);
});

test('typed text that is not sent warns before the practice time runs out', async ({ page, context }) => {
  await context.addInitScript(() => {
    localStorage.setItem('tapquiz_custom_quizzes_v1', JSON.stringify([{ storageId: 'typed', quiz: { title: 'Typed quiz', description: '', questions: [{ id: 'a', text: 'Capital of France?', kind: 'TEXT', options: [], correctOptionIndex: 0, acceptedAnswers: ['Paris'], timeLimit: 20 }] } }]));
  });
  await page.clock.install();
  await page.goto('/');
  await page.locator('.quiz-card').filter({ hasText: 'Typed quiz' }).getByRole('button', { name: /Practice solo/ }).click();
  await page.getByRole('button', { name: /Start practice/ }).click();
  await page.locator('.text-answer-input').fill('Paris');
  await expect(page.locator('.text-answer-warning')).toHaveCount(0);
  await page.clock.runFor(16_000);
  await expect(page.locator('.text-answer-warning')).toBeVisible();
});

test('Polish practice times use a decimal comma; untimed practice shows no average time', async ({ page, context }) => {
  // A two-question quiz: it is played twice, and the whole demo quiz did not fit the timeout on software-rendered WebKit.
  await context.addInitScript(() => {
    localStorage.setItem('tapquiz_settings_v1', JSON.stringify({ locale: 'pl', theme: 'light', hapticsEnabled: false }));
    const question = (id: string) => ({ id, text: `2 + 2 = ${id}`, options: ['3', '4'], correctOptionIndex: 1, timeLimit: 30 });
    localStorage.setItem('tapquiz_custom_quizzes_v1', JSON.stringify([{ storageId: 'two-q', quiz: { title: 'Short quiz', description: '', questions: [question('a'), question('b')] } }]));
  });
  const start = () => page.locator('.quiz-card').filter({ hasText: 'Short quiz' }).getByRole('button', { name: /Ćwicz solo/ }).click();
  const finish = async () => {
    for (let i = 0; i < 2; i += 1) {
      await answerCurrent(page);
      await page.locator('.practice-feedback .button-primary').click();
    }
  };
  await page.goto('/');
  await start();
  await page.getByRole('button', { name: /Zacznij ćwiczyć/ }).click();
  await finish();
  await expect(page.getByText('Średni czas odpowiedzi')).toBeVisible();
  await expect(page.locator('.practice-summary .result-stats')).toContainText(/\d,\d s/);
  await page.getByRole('button', { name: 'Wróć do biblioteki' }).click();
  await start();
  await page.locator('.room-advanced > summary').click();
  await page.getByLabel(/Odliczanie czasu/).uncheck();
  await page.getByRole('button', { name: /Zacznij ćwiczyć/ }).click();
  await finish();
  await expect(page.getByRole('heading', { name: 'Wyniki ćwiczenia' })).toBeVisible();
  await expect(page.getByText('Średni czas odpowiedzi')).toHaveCount(0);
});

test('a 300-character question is shown in full in practice on a small phone', async ({ page, context }) => {
  const text = `${'Dlaczego zwierzęta w tym długim pytaniu nie mieszczą się w trzech wierszach? '.repeat(4)}`.slice(0, 300);
  await context.addInitScript((long) => {
    localStorage.setItem('tapquiz_settings_v1', JSON.stringify({ locale: 'en', theme: 'light', hapticsEnabled: false }));
    localStorage.setItem('tapquiz_custom_quizzes_v1', JSON.stringify([{ storageId: 'long-q', quiz: { title: 'Long quiz', description: '', questions: [
      { id: 'l', text: long, options: ['One', 'Two'], correctOptionIndex: 0, timeLimit: 30 },
    ] } }]));
  }, text);
  await page.setViewportSize({ width: 360, height: 640 });
  await page.goto('/');
  await page.locator('.quiz-card').filter({ hasText: 'Long quiz' }).getByRole('button', { name: /Practice solo/ }).click();
  await page.getByRole('button', { name: /Start practice/ }).click();
  const heading = page.locator('.player-question-text');
  await expect(heading).toHaveText(text);
  expect(await heading.evaluate((element) => element.scrollHeight <= element.clientHeight + 1)).toBe(true);
});

test('practice shows the video, YouTube and image of media questions', async ({ page }) => {
  await stubYouTube(page);
  await page.goto('/');
  await page.locator('.quiz-card').filter({ hasText: 'Koala quiz' }).getByRole('button', { name: /Practice solo/ }).click();
  await page.locator('.room-advanced > summary').click();
  await page.getByLabel(/Shuffle question order/).uncheck();
  await page.getByLabel(/Countdown/).uncheck();
  await page.getByRole('button', { name: /Start practice/ }).click();
  const seen = new Set<string>();
  for (let i = 0; i < QUESTIONS; i += 1) {
    await expect(page.getByText(new RegExp(`Question ${i + 1} of`))).toBeVisible();
    const media = page.locator('.practice-media');
    if (await media.count()) {
      // Wait until the player has resolved its source (uploads/base64 are set after mount).
      await expect(media.locator('video, audio, .youtube-player, img').first()).toBeVisible();
      for (const [name, selector] of [['video', 'video'], ['audio', 'audio'], ['youtube', '.youtube-player'], ['image', 'img']]) {
        if (await media.locator(selector).count()) { await expect(media.locator(selector).first()).toBeVisible(); seen.add(name); }
      }
    }
    await answerCurrent(page);
    await page.getByRole('button', { name: i + 1 === QUESTIONS ? /See results/ : /Next question/ }).click();
  }
  expect([...seen].sort()).toEqual(['image', 'video', 'youtube']);
});

test('practice with long unbroken words stays inside a 320px phone on every screen', async ({ page }) => {
  await page.addInitScript(() => {
    const word = 'Pneumonoultramicroscopicsilicovolcanoconiosis';
    localStorage.setItem('tapquiz_custom_quizzes_v1', JSON.stringify([{
      storageId: 'wide-practice',
      quiz: { title: 'Wide practice', description: '', questions: [
        { id: 'a', text: `${word}_${word}_${word}`, options: [`${word}${word}`, 'B'], correctOptionIndex: 1, timeLimit: 30 },
      ] },
    }]));
  });
  await page.setViewportSize({ width: 1200, height: 800 });
  await page.goto('/');
  await page.getByRole('button', { name: /Practice solo: Wide practice/ }).click();
  await page.setViewportSize({ width: 320, height: 568 });
  const fits = () => page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth);
  await page.getByRole('button', { name: /Start practice/ }).click();
  await expect(page.locator('.answer-option').first()).toBeVisible();
  expect(await fits()).toBe(true);
  await page.locator('.answer-option').first().click();
  await expect(page.locator('.practice-question-recap')).toBeVisible();
  expect(await fits()).toBe(true);
  await page.getByRole('button', { name: /See results|Finish|Next question/ }).click();
  await expect(page.locator('.practice-mistakes')).toBeVisible();
  expect(await fits()).toBe(true);
});

test('a spoken question in practice shows its answer on request and the Player says whether they knew it', async ({ page, context }) => {
  await context.addInitScript(() => {
    if (localStorage.getItem('tapquiz_custom_quizzes_v1')) return;
    const tune = { id: 'tune', text: 'Name this song', kind: 'ORAL', options: [], correctOptionIndex: 0, timeLimit: 30, delivery: 'buzzer',
      parts: [{ id: 'title', label: 'Title', value: 'Yesterday' }] };
    const plain = { id: 'plain', text: 'Which is a fruit?', options: ['Apple', 'Chair'], correctOptionIndex: 0, timeLimit: 20, delivery: 'buzzer' };
    localStorage.setItem('tapquiz_custom_quizzes_v1', JSON.stringify([{ storageId: 'mix', quiz: { title: 'Mixed quiz', description: '', questions: [tune, plain] } }]));
  });
  await page.goto('/');
  await page.locator('.quiz-card').filter({ hasText: 'Mixed quiz' }).getByRole('button', { name: /Practice solo/ }).click();
  await page.getByRole('button', { name: /Start practice/ }).click();
  await expect(page.getByText('Yesterday')).toHaveCount(0);
  await page.getByRole('button', { name: 'Show the answer' }).click();
  await expect(page.getByText('Yesterday')).toBeVisible();
  await page.getByRole('button', { name: 'I knew it' }).click();
  await expect(page.locator('.practice-feedback h1')).toHaveText('Correct!');
  await page.getByRole('button', { name: /Next/ }).click();
  // A choice question that uses the buzzer in a Room is a plain choice in practice.
  await page.locator('.answer-option').first().click();
  await page.getByRole('button', { name: /See results|Results/ }).click();
  await expect(page.getByRole('heading', { name: 'Practice results' })).toBeVisible();
});

test('practice rules: Elimination gives three lives and ends the run when they are gone', async ({ page }) => {
  await page.clock.install();
  await page.goto('/');
  await page.locator('.quiz-card').filter({ hasText: 'Koala quiz' }).getByRole('button', { name: /Practice solo/ }).click();
  await page.getByRole('button', { name: 'Elimination' }).click();
  await expect(page.locator('.rules-summary')).toContainText('lives: 3');
  await page.getByRole('button', { name: /Start practice/ }).click();
  await expect(page.getByRole('img', { name: /3/ }).first()).toBeVisible();
  // Running out of time costs a life, like a wrong answer does.
  for (let life = 0; life < 3; life += 1) {
    await expect(page.getByText(`Question ${life + 1} of ${QUESTIONS}`)).toBeVisible();
    await page.clock.runFor(125_000);
    await expect(page.locator('.practice-feedback')).toBeVisible();
    await page.getByRole('button', { name: life === 2 ? /See results/ : /Next question/ }).click();
  }
  await expect(page.getByRole('heading', { name: 'Practice results' })).toBeVisible();
  await expect(page.locator('.practice-ending')).toContainText('Out of lives');
  await expect(page.locator('.practice-ending')).toContainText(`after 3 of ${QUESTIONS} questions`);
});

test('practice remembers its rules', async ({ page }) => {
  // A quiz without suggested rules (the demos suggest their own) starts with the rules of the last run.
  await page.addInitScript(() => {
    if (localStorage.getItem('tapquiz_custom_quizzes_v1')) return;
    localStorage.setItem('tapquiz_custom_quizzes_v1', JSON.stringify([{
      storageId: 'plain-practice', createdAt: 1, updatedAt: 1,
      quiz: { title: 'Plain practice', description: '', language: 'en', questions: Array.from({ length: 3 }, (_, i) => ({ id: `p${i}`, text: `Question ${i}?`, options: ['a', 'b'], correctOptionIndex: 0, timeLimit: 20 })) },
    }]));
  });
  await page.goto('/');
  const open = async () => page.locator('.quiz-card').filter({ hasText: 'Plain practice' }).getByRole('button', { name: /Practice solo/ }).click();
  await open();
  await page.getByRole('button', { name: 'Sprint' }).click();
  await expect(page.locator('.rules-summary')).toContainText('10 s per question');
  await page.getByRole('button', { name: /Start practice/ }).click();
  await expect(page.getByText('Question 1 of 3')).toBeVisible();
  await page.reload();
  await open();
  await expect(page.getByRole('button', { name: 'Sprint' })).toHaveAttribute('aria-pressed', 'true');
  // The extra rules stay folded, so the start button is not pushed off a phone; the summary names what is in use.
  await expect(page.locator('.room-advanced')).toHaveJSProperty('open', false);
  await expect(page.locator('.room-advanced')).toContainText('10 s for every question');
});

test('practice saves its own rules and brings them back with one tap', async ({ page }) => {
  await page.goto('/');
  await page.locator('.quiz-card').filter({ hasText: 'Koala quiz' }).getByRole('button', { name: /Practice solo/ }).click();
  await page.locator('.room-advanced > summary').click();
  await page.getByLabel('Lives', { exact: true }).click();
  await page.getByRole('option', { name: '2', exact: true }).click();
  await page.getByRole('button', { name: 'Save these rules' }).click();
  await page.getByPlaceholder('Name').fill('Two lives');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Two lives', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: 'Sprint' }).click();
  await expect(page.getByRole('button', { name: 'Two lives', exact: true })).toHaveAttribute('aria-pressed', 'false');
  await page.getByRole('button', { name: 'Two lives', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Two lives', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('.rules-summary')).toContainText('lives: 2');
  // Rules that only make sense with rivals are not offered alone.
  await expect(page.getByLabel('Who answers')).toHaveCount(0);
});

test('the browser Back button in a practice run asks before dropping it', async ({ page }) => {
  await page.goto('/');
  await page.locator('.quiz-card').filter({ hasText: 'Koala quiz' }).getByRole('button', { name: /Practice solo/ }).click();
  await page.getByRole('button', { name: /Start practice/ }).click();
  await expect(page.getByText(`Question 1 of ${QUESTIONS}`)).toBeVisible();
  await page.goBack();
  await expect(page.getByRole('alertdialog')).toBeVisible();
  // A second Back closes the question, as Back closes any dialog, and the run goes on.
  await page.goBack();
  await expect(page.getByRole('alertdialog')).toHaveCount(0);
  await answerCurrent(page);
  await expect(page.locator('.practice-feedback')).toBeVisible();
  await page.goBack();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Quit practice' }).click();
  await expect(page.getByRole('heading', { name: 'Pick a quiz. Make it a moment.' })).toBeVisible();
});

test('the TapQuiz logo asks in a practice run too, and just leaves before one', async ({ page }) => {
  await page.goto('/');
  const practice = page.locator('.quiz-card').filter({ hasText: 'Koala quiz' }).getByRole('button', { name: /Practice solo/ });
  await practice.click();
  await page.locator('.topbar .brand').click();
  await expect(page.getByRole('heading', { name: 'Pick a quiz. Make it a moment.' })).toBeVisible();
  await practice.click();
  await page.getByRole('button', { name: /Start practice/ }).click();
  await answerCurrent(page);
  await page.locator('.topbar .brand').click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Keep practising' }).click();
  await expect(page.locator('.practice-feedback')).toBeVisible();
  await page.locator('.topbar .brand').click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Quit practice' }).click();
  await expect(page.getByRole('heading', { name: 'Pick a quiz. Make it a moment.' })).toBeVisible();
});
