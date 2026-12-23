import { expect, test, type BrowserContext, type Page } from '@playwright/test';
import { stubYouTube, youtube } from './helpers/youtube';

// A mixed quiz: a spoken-answer question on the buzzer, then an ordinary multiple-choice question for everybody.
async function seed(context: BrowserContext) {
  await context.addInitScript(() => {
    if (localStorage.getItem('tapquiz_custom_quizzes_v1')) return;
    localStorage.setItem('tapquiz_settings_v1', JSON.stringify({ locale: 'en', theme: 'light', hapticsEnabled: false }));
    const tune = {
      id: 'tune', text: 'Name this song', kind: 'ORAL', options: [], correctOptionIndex: 0, timeLimit: 20,
      delivery: 'buzzer', buzzer: { wrongPenalty: 0.5 }, parts: [{ id: 'title', label: 'Title', value: 'Yesterday' }],
    };
    const plain = { id: 'plain', text: 'Which is a fruit?', options: ['Apple', 'Chair'], correctOptionIndex: 0, timeLimit: 20 };
    localStorage.setItem('tapquiz_custom_quizzes_v1', JSON.stringify([{ storageId: 'mix', quiz: { title: 'Mixed quiz', description: '', questions: [tune, plain] } }]));
  });
}

async function joinPhone(context: BrowserContext, link: string, name: string): Promise<Page> {
  const phone = await context.newPage();
  await phone.setViewportSize({ width: 360, height: 640 });
  await phone.goto(link);
  await phone.getByLabel('Your name').fill(name);
  await phone.getByRole('button', { name: /Join/ }).click();
  await expect(phone.locator('.player-waiting')).toBeVisible({ timeout: 10_000 });
  return phone;
}

test('buzzer question: the first to buzz takes the floor, a wrong answer shuts them out, the other wins, then a normal question follows', async ({ context }) => {
  await seed(context);
  const host = await context.newPage();
  await host.goto('/');
  await host.locator('.quiz-card').filter({ hasText: 'Mixed quiz' }).locator('.quiz-select').click();
  await host.getByRole('button', { name: /Set up a Room/ }).click();
  await host.getByRole('button', { name: /Create Room/ }).click();
  const link = await host.getByRole('textbox', { name: 'Your room link' }).inputValue();
  const ola = await joinPhone(context, link, 'Ola');
  const bartek = await joinPhone(context, link, 'Bartek');
  await host.bringToFront();
  await expect(host.locator('.roster-player')).toHaveCount(2);
  await host.getByRole('button', { name: /Start game/ }).click();

  // Both phones offer the buzzer, not answers.
  await expect(ola.locator('.buzzer-button')).toBeEnabled();
  await expect(bartek.locator('.buzzer-button')).toBeEnabled();
  await expect(ola.locator('.answer-option')).toHaveCount(0);
  await expect(host.locator('.buzzer-waiting')).toBeVisible();

  await ola.locator('.buzzer-button').click();
  await expect(host.locator('.buzzer-holder')).toContainText('Ola has the floor');
  await expect(ola.locator('.buzzer-status')).toContainText('Your turn');
  await expect(bartek.locator('.buzzer-status')).toContainText('Ola has the floor');
  await expect(bartek.locator('.buzzer-button')).toBeDisabled();

  // The question clock stands still while Ola has the floor, and Ola's own time to answer is running.
  await expect(host.locator('.stage-question .eyebrow')).toHaveText('Question clock stopped');
  await expect(host.locator('.answer-clock')).toContainText('Time to answer');
  await expect(ola.locator('.answer-clock')).toContainText('Time to answer');
  const stoppedAt = (await host.locator('.timer-orb span').textContent()) ?? '';
  await expect(bartek.locator('.player-clock')).toContainText(`${stoppedAt}s`);
  await host.waitForTimeout(1500);
  await expect(host.locator('.timer-orb span')).toHaveText(stoppedAt);

  // Wrong: Ola is out for this question, the buzzer is armed again for Bartek.
  await host.getByRole('button', { name: 'Wrong' }).click();
  await expect(ola.locator('.buzzer-status')).toContainText('You are out');
  await expect(ola.locator('.buzzer-button')).toBeDisabled();
  await expect(bartek.locator('.buzzer-button')).toBeEnabled();
  await expect(host.locator('.buzzer-shut-out')).toContainText('Ola');

  await bartek.locator('.buzzer-button').click();
  await expect(host.locator('.buzzer-holder')).toContainText('Bartek has the floor');
  await host.getByRole('button', { name: 'Correct' }).click();

  // The round is scored: Bartek wins the flat share, Ola pays the penalty (but never goes below zero).
  await expect(host.locator('.buzzer-summary')).toContainText('Bartek took the round');
  await expect(host.locator('.buzzer-summary')).toContainText('Yesterday');
  await expect(bartek.locator('.result-page h1')).toHaveText('You got it!');
  await expect(bartek.locator('.result-stats')).toContainText('+1,000');
  await expect(ola.locator('.result-page h1')).toHaveText('Answer not accepted');
  await expect(ola.locator('.result-answers')).toContainText('Yesterday');

  // The next question is an ordinary one: everybody answers.
  await host.getByRole('button', { name: /Next question|See final podium/ }).click();
  await expect(ola.locator('.answer-option').first()).toBeVisible();
  await expect(bartek.locator('.buzzer-button')).toHaveCount(0);
  await ola.locator('.answer-option').first().click();
  await bartek.locator('.answer-option').first().click();
  await expect(host.locator('.correct-reveal')).toBeVisible({ timeout: 15_000 });
});

test('a buzzer question nobody answers closes at its deadline with no winner', async ({ context }) => {
  await context.addInitScript(() => {
    if (localStorage.getItem('tapquiz_custom_quizzes_v1')) return;
    localStorage.setItem('tapquiz_settings_v1', JSON.stringify({ locale: 'en', theme: 'light', hapticsEnabled: false }));
    const tune = { id: 'tune', text: 'Name this song', kind: 'ORAL', options: [], correctOptionIndex: 0, timeLimit: 5, delivery: 'buzzer' };
    localStorage.setItem('tapquiz_custom_quizzes_v1', JSON.stringify([{ storageId: 'mix', quiz: { title: 'Quick buzzer', description: '', questions: [tune] } }]));
  });
  const host = await context.newPage();
  await host.goto('/');
  await host.locator('.quiz-card').filter({ hasText: 'Quick buzzer' }).locator('.quiz-select').click();
  await host.getByRole('button', { name: /Set up a Room/ }).click();
  await host.getByRole('button', { name: /Create Room/ }).click();
  const link = await host.getByRole('textbox', { name: 'Your room link' }).inputValue();
  const ola = await joinPhone(context, link, 'Ola');
  await host.bringToFront();
  await host.getByRole('button', { name: /Start game/ }).click();
  await expect(host.locator('.buzzer-summary')).toContainText('Nobody got it', { timeout: 15_000 });
  await expect(ola.locator('.result-page h1')).toHaveText('Round over');
  await expect(ola.locator('.result-mark')).toHaveClass(/neutral/);
});

test('the Host can reload while a Player holds the floor and the verdict still counts', async ({ context }) => {
  await seed(context);
  const host = await context.newPage();
  await host.goto('/');
  await host.locator('.quiz-card').filter({ hasText: 'Mixed quiz' }).locator('.quiz-select').click();
  await host.getByRole('button', { name: /Set up a Room/ }).click();
  await host.getByRole('button', { name: /Create Room/ }).click();
  const link = await host.getByRole('textbox', { name: 'Your room link' }).inputValue();
  const ola = await joinPhone(context, link, 'Ola');
  await host.bringToFront();
  await host.getByRole('button', { name: /Start game/ }).click();
  await ola.locator('.buzzer-button').click();
  await expect(host.locator('.buzzer-holder')).toContainText('Ola has the floor');
  // Wait for the coalesced save before the page goes away.
  await host.waitForTimeout(800);
  await host.reload();
  await host.getByRole('button', { name: /Resume Room/ }).first().click();
  await expect(host.locator('.buzzer-holder')).toContainText('Ola has the floor', { timeout: 15_000 });
  await host.getByRole('button', { name: 'Correct' }).click();
  await expect(host.locator('.buzzer-summary')).toContainText('Ola took the round');
  await expect(ola.locator('.result-page h1')).toHaveText('You got it!', { timeout: 15_000 });
});

test('a judge on a phone sees the answer, gives the verdict, and a wrong link gets nothing', async ({ context }) => {
  await seed(context);
  const host = await context.newPage();
  await host.goto('/');
  await host.locator('.quiz-card').filter({ hasText: 'Mixed quiz' }).locator('.quiz-select').click();
  await host.getByRole('button', { name: /Set up a Room/ }).click();
  await host.getByRole('button', { name: /Create Room/ }).click();
  const link = await host.getByRole('textbox', { name: 'Your room link' }).inputValue();
  const judgeLink = await host.getByRole('textbox', { name: 'Judge on a phone' }).inputValue();
  expect(judgeLink).toContain('&judge=');
  // The rater's link looks like the Room link (WebKit and others would otherwise paint their native field).
  const look = (name: string) => host.getByRole('textbox', { name }).evaluate((field) => {
    const style = getComputedStyle(field);
    return [style.fontSize, style.fontFamily, style.borderTopWidth, style.borderTopColor, style.borderTopLeftRadius];
  });
  expect(await look('Judge on a phone')).toEqual(await look('Your room link'));
  const ola = await joinPhone(context, link, 'Ola');

  const judge = await context.newPage();
  await judge.setViewportSize({ width: 360, height: 640 });
  await judge.goto(judgeLink);
  await expect(judge.locator('.judge-page')).toHaveAttribute('data-status', 'live', { timeout: 10_000 });
  await expect(judge.locator('.judge-note')).toContainText('Nothing to judge');

  // Pasted into the join field instead of opened, the judge link still leads to the judge's page, not to a seat.
  const pasted = await context.newPage();
  await pasted.goto(link);
  await pasted.getByRole('button', { name: 'Paste a different link' }).click();
  await pasted.getByLabel('Invitation link').fill(judgeLink);
  await pasted.getByRole('button', { name: 'Join Room' }).click();
  await expect(pasted.locator('.judge-page')).toHaveAttribute('data-status', 'live', { timeout: 10_000 });
  await pasted.close();

  const stranger = await context.newPage();
  await stranger.goto(judgeLink.replace(/judge=[^&#]+/, 'judge=wrong'));
  await expect(stranger.locator('.judge-page')).toHaveAttribute('data-status', 'invalid', { timeout: 10_000 });
  await expect(stranger.getByText('Yesterday')).toHaveCount(0);

  await host.bringToFront();
  await host.getByRole('button', { name: /Start game/ }).click();
  // The judge sees the correct answer before anybody buzzes; the phones of the players never do.
  await expect(judge.locator('.judge-answers')).toContainText('Yesterday');
  await expect(ola.getByText('Yesterday')).toHaveCount(0);
  await ola.locator('.buzzer-button').click();
  await expect(judge.locator('.judge-holder')).toContainText('Ola has the floor');
  // Who answers stays with the verdict at the bottom of the screen, even where the answer above needs scrolling.
  await judge.setViewportSize({ width: 360, height: 320 });
  await expect(judge.locator('.judge-holder')).toBeInViewport();
  await expect(judge.getByRole('button', { name: 'Correct' })).toBeInViewport();
  await judge.getByRole('button', { name: 'Correct' }).click();
  await expect(host.locator('.buzzer-summary')).toContainText('Ola took the round');
  await expect(ola.locator('.result-page h1')).toHaveText('You got it!', { timeout: 15_000 });
  await expect(judge.locator('.judge-note')).toContainText('Nothing to judge');
});

test('a multiple-choice buzzer question is judged from the tile: a wrong tile disappears and the next to buzz can win', async ({ context }) => {
  await context.addInitScript(() => {
    if (localStorage.getItem('tapquiz_custom_quizzes_v1')) return;
    localStorage.setItem('tapquiz_settings_v1', JSON.stringify({ locale: 'en', theme: 'light', hapticsEnabled: false }));
    const q = {
      id: 'c', text: 'Capital of France?', options: ['Rome', 'Paris', 'Berlin', 'Madrid'], correctOptionIndex: 1, timeLimit: 20,
      delivery: 'buzzer', buzzer: { dropWrongTile: true, wrongPenalty: 0.5 },
    };
    localStorage.setItem('tapquiz_custom_quizzes_v1', JSON.stringify([{ storageId: 'abcd', quiz: { title: 'Fast capitals', description: '', questions: [q] } }]));
  });
  const host = await context.newPage();
  await host.goto('/');
  await host.locator('.quiz-card').filter({ hasText: 'Fast capitals' }).locator('.quiz-select').click();
  await host.getByRole('button', { name: /Set up a Room/ }).click();
  await host.getByRole('button', { name: /Create Room/ }).click();
  const link = await host.getByRole('textbox', { name: 'Your room link' }).inputValue();
  const ola = await joinPhone(context, link, 'Ola');
  const bartek = await joinPhone(context, link, 'Bartek');
  await host.bringToFront();
  await host.getByRole('button', { name: /Start game/ }).click();

  await expect(ola.locator('.answer-option')).toHaveCount(4);
  await expect(ola.locator('.answer-option').first()).toBeDisabled();
  // The question is read first: the buzzer opens a moment after it appears.
  await expect(ola.locator('.buzzer-button')).toBeEnabled();
  await ola.locator('.buzzer-button').click();
  await expect(ola.locator('.buzzer-button')).toHaveCount(0);
  await ola.locator('.answer-option').filter({ hasText: 'Rome' }).click();

  // Wrong: the tile is gone for everybody, and the Host did not have to judge anything.
  await expect(bartek.locator('.answer-option')).toHaveCount(3);
  await expect(bartek.locator('.answer-option').filter({ hasText: 'Rome' })).toHaveCount(0);
  await expect(host.locator('.answer-option')).toHaveCount(3);
  await bartek.locator('.buzzer-button').click();
  await bartek.locator('.answer-option').filter({ hasText: 'Paris' }).click();
  await expect(host.locator('.buzzer-summary')).toContainText('Bartek took the round');
  await expect(bartek.locator('.result-page h1')).toHaveText('You got it!', { timeout: 15_000 });
});

test('a single-delivery question is answered by one picked Player in turns while the others watch', async ({ context }) => {
  await context.addInitScript(() => {
    if (localStorage.getItem('tapquiz_custom_quizzes_v1')) return;
    localStorage.setItem('tapquiz_settings_v1', JSON.stringify({ locale: 'en', theme: 'light', hapticsEnabled: false }));
    const q = (id: string, text: string) => ({ id, text, options: ['Yes', 'No'], correctOptionIndex: 0, timeLimit: 20, delivery: 'single' });
    localStorage.setItem('tapquiz_custom_quizzes_v1', JSON.stringify([{ storageId: 'turns', quiz: { title: 'Turns', description: '', questions: [q('one', 'First turn?'), q('two', 'Second turn?')] } }]));
  });
  const host = await context.newPage();
  await host.goto('/');
  await host.locator('.quiz-card').filter({ hasText: 'Turns' }).locator('.quiz-select').click();
  await host.getByRole('button', { name: /Set up a Room/ }).click();
  await host.getByRole('button', { name: /Create Room/ }).click();
  const link = await host.getByRole('textbox', { name: 'Your room link' }).inputValue();
  const ola = await joinPhone(context, link, 'Ola');
  const bartek = await joinPhone(context, link, 'Bartek');
  await host.bringToFront();
  await host.getByRole('button', { name: /Start game/ }).click();

  await expect(host.locator('.single-target')).toContainText('Ola answers');
  await expect(bartek.locator('.single-waiting')).toContainText('Ola is answering');
  await expect(bartek.locator('.answer-option')).toHaveCount(0);
  await expect(ola.locator('.answer-status')).toContainText('Your turn');
  await ola.locator('.answer-option').first().click();
  // Only the target had to answer, so the question closes by itself.
  await expect(bartek.locator('.result-page')).toContainText('This one was for Ola', { timeout: 15_000 });
  await expect(ola.locator('.result-page h1')).toHaveText('You got it.');

  await host.getByRole('button', { name: /Next question|See final podium/ }).click();
  await expect(host.locator('.single-target')).toContainText('Bartek answers');
  await expect(ola.locator('.single-waiting')).toContainText('Bartek is answering');
  await bartek.locator('.answer-option').first().click();
  await expect(bartek.locator('.result-page h1')).toHaveText('You got it.', { timeout: 15_000 });
});

test('1 z 10: a wrong answer costs the asked Player a life and the last Player standing wins at once', async ({ context }) => {
  await context.addInitScript(() => {
    if (localStorage.getItem('tapquiz_custom_quizzes_v1')) return;
    localStorage.setItem('tapquiz_settings_v1', JSON.stringify({ locale: 'en', theme: 'light', hapticsEnabled: false }));
    localStorage.setItem('tapquiz_room_options_v1', JSON.stringify({ turn: 'single', nominate: true, lives: 1, buzzerFrom: 0 }));
    const q = (id: string) => ({ id, text: `Question ${id}?`, options: ['Right', 'Wrong'], correctOptionIndex: 0, timeLimit: 20 });
    localStorage.setItem('tapquiz_custom_quizzes_v1', JSON.stringify([{ storageId: 'knock', quiz: { title: 'Knockout', description: '', questions: [q('one'), q('two'), q('three')] } }]));
  });
  const host = await context.newPage();
  await host.goto('/');
  await host.locator('.quiz-card').filter({ hasText: 'Knockout' }).locator('.quiz-select').click();
  await host.getByRole('button', { name: /Set up a Room/ }).click();
  await host.getByRole('button', { name: /Create Room/ }).click();
  const link = await host.getByRole('textbox', { name: 'Your room link' }).inputValue();
  const ola = await joinPhone(context, link, 'Ola');
  const bartek = await joinPhone(context, link, 'Bartek');
  await host.bringToFront();
  await host.getByRole('button', { name: /Start game/ }).click();

  // Ola is asked first and has one life: a wrong answer puts her out, which ends the game after one question.
  await expect(host.locator('.single-target')).toContainText('Ola answers');
  await expect(bartek.locator('.single-waiting')).toContainText('Ola is answering');
  await expect(bartek.locator('.lives')).toHaveAttribute('data-lives', '1');
  await ola.locator('.answer-option').nth(1).click();
  await expect(ola.locator('.result-page .lives')).toHaveAttribute('data-lives', '0', { timeout: 15_000 });
  await expect(host.getByRole('button', { name: 'See final podium' })).toBeVisible();
  await host.getByRole('button', { name: 'See final podium' }).click();
  await expect(host.locator('.podium, .podium-stage, [class*="podium"]').first()).toBeVisible();
});

test('1 z 10: whoever answers correctly picks the next Player to be asked', async ({ context }) => {
  await context.addInitScript(() => {
    if (localStorage.getItem('tapquiz_custom_quizzes_v1')) return;
    localStorage.setItem('tapquiz_settings_v1', JSON.stringify({ locale: 'en', theme: 'light', hapticsEnabled: false }));
    localStorage.setItem('tapquiz_room_options_v1', JSON.stringify({ turn: 'single', nominate: true, lives: 2, buzzerFrom: 0 }));
    const q = (id: string) => ({ id, text: `Question ${id}?`, options: ['Right', 'Wrong'], correctOptionIndex: 0, timeLimit: 20 });
    localStorage.setItem('tapquiz_custom_quizzes_v1', JSON.stringify([{ storageId: 'pick', quiz: { title: 'Pick', description: '', questions: [q('one'), q('two'), q('three')] } }]));
  });
  const host = await context.newPage();
  await host.goto('/');
  await host.locator('.quiz-card').filter({ hasText: 'Pick' }).locator('.quiz-select').click();
  await host.getByRole('button', { name: /Set up a Room/ }).click();
  await host.getByRole('button', { name: /Create Room/ }).click();
  const link = await host.getByRole('textbox', { name: 'Your room link' }).inputValue();
  const ola = await joinPhone(context, link, 'Ola');
  const bartek = await joinPhone(context, link, 'Bartek');
  const zosia = await joinPhone(context, link, 'Zosia');
  await host.bringToFront();
  await host.getByRole('button', { name: /Start game/ }).click();

  await expect(host.locator('.single-target')).toContainText('Ola answers');
  await ola.locator('.answer-option').first().click();
  await expect(ola.locator('.result-page')).toContainText('Pick who is asked next', { timeout: 15_000 });
  await expect(bartek.locator('.nominate')).toHaveCount(0);
  // The rotation would ask Bartek; Ola picks Zosia instead.
  await ola.locator('.nominate .chip').filter({ hasText: 'Zosia' }).click();
  await expect(host.locator('.single-target')).toContainText('Zosia was picked');
  await host.getByRole('button', { name: /Next question/ }).click();
  await expect(host.locator('.single-target')).toContainText('Zosia answers');
  await expect(zosia.locator('.answer-status')).toContainText('Your turn');
});

test('1 z 10: with three Players or fewer left the question is fought out on the buzzer and a wrong tile costs a life', async ({ context }) => {
  await context.addInitScript(() => {
    if (localStorage.getItem('tapquiz_custom_quizzes_v1')) return;
    localStorage.setItem('tapquiz_settings_v1', JSON.stringify({ locale: 'en', theme: 'light', hapticsEnabled: false }));
    localStorage.setItem('tapquiz_room_options_v1', JSON.stringify({ turn: 'single', nominate: true, lives: 2, buzzerFrom: 3 }));
    const q = (id: string) => ({ id, text: `Question ${id}?`, options: ['Right', 'Wrong'], correctOptionIndex: 0, timeLimit: 20 });
    localStorage.setItem('tapquiz_custom_quizzes_v1', JSON.stringify([{ storageId: 'final', quiz: { title: 'Showdown', description: '', questions: [q('one'), q('two')] } }]));
  });
  const host = await context.newPage();
  await host.goto('/');
  await host.locator('.quiz-card').filter({ has: host.locator('strong', { hasText: /^Showdown$/ }) }).locator('.quiz-select').click();
  await host.getByRole('button', { name: /Set up a Room/ }).click();
  await host.getByRole('button', { name: /Create Room/ }).click();
  const link = await host.getByRole('textbox', { name: 'Your room link' }).inputValue();
  const ola = await joinPhone(context, link, 'Ola');
  const bartek = await joinPhone(context, link, 'Bartek');
  await host.bringToFront();
  await host.getByRole('button', { name: /Start game/ }).click();

  // Two Players are left, so nobody is asked alone: both can buzz.
  await expect(host.locator('.single-target')).toHaveCount(0);
  await ola.locator('.buzzer-button').click();
  await ola.locator('.answer-option').filter({ hasText: 'Wrong' }).click();
  await expect(bartek.locator('.buzzer-button')).toBeVisible();
  await bartek.locator('.buzzer-button').click();
  await bartek.locator('.answer-option').filter({ hasText: 'Right' }).click();
  await expect(bartek.locator('.result-page h1')).toHaveText('You got it!', { timeout: 15_000 });
  await expect(ola.locator('.result-page .lives')).toHaveAttribute('data-lives', '1');
  await expect(bartek.locator('.result-page .lives')).toHaveAttribute('data-lives', '2');
});

/** A Room on a one-question auction with a stubbed clip, two phones joined, the game started. */
async function startAuction(context: BrowserContext) {
  await context.addInitScript(() => {
    if (localStorage.getItem('tapquiz_custom_quizzes_v1')) return;
    localStorage.setItem('tapquiz_settings_v1', JSON.stringify({ locale: 'en', theme: 'light', hapticsEnabled: false }));
    const q = {
      id: 'a', text: 'Name that tune', options: ['Rome', 'Paris', 'Berlin', 'Madrid'], correctOptionIndex: 1, timeLimit: 20,
      audioSourceType: 'youtube', youtubeVideoId: 'dQw4w9WgXcQ', audioStartSec: 0, audioEndSec: 10,
      delivery: 'buzzer', buzzer: { bid: true },
    };
    localStorage.setItem('tapquiz_custom_quizzes_v1', JSON.stringify([{ storageId: 'auction', quiz: { title: 'Auction', description: '', questions: [q] } }]));
  });
  await stubYouTube(context, { duration: 10, manual: true });
  const host = await context.newPage();
  await host.goto('/');
  await host.locator('.quiz-card').filter({ has: host.locator('strong', { hasText: /^Auction$/ }) }).locator('.quiz-select').click();
  await host.getByRole('button', { name: /Set up a Room/ }).click();
  await host.getByRole('button', { name: /Create Room/ }).click();
  const link = await host.getByRole('textbox', { name: 'Your room link' }).inputValue();
  const ola = await joinPhone(context, link, 'Ola');
  const bartek = await joinPhone(context, link, 'Bartek');
  await host.bringToFront();
  await host.getByRole('button', { name: /Start game/ }).click();
  return { host, ola, bartek };
}

test('an auction question: the lowest bid wins, and after its seconds of the clip that Player answers', async ({ context }) => {
  const { host, ola, bartek } = await startAuction(context);

  await expect(ola.locator('.bid-panel')).toBeVisible();
  await expect(ola.locator('.buzzer-button')).toHaveCount(0);
  await ola.locator('.bid-panel .chip').filter({ hasText: /^6 s$/ }).click();
  await expect(bartek.locator('.bid-best')).toContainText('Ola bid 6 s');
  // Bids only go down: 6 s is no longer on offer, 3 s is.
  await expect(bartek.locator('.bid-panel .chip').filter({ hasText: /^6 s$/ })).toHaveAttribute('aria-disabled', 'true');
  await bartek.locator('.bid-panel .chip').filter({ hasText: /^3 s$/ }).click();
  await expect(host.locator('.buzzer-host')).toContainText('Bartek, 3 s');
  // While bids are open the clip must not start: no play command, and no play button either.
  await host.keyboard.press('Space');
  await host.keyboard.press('KeyR');
  expect((await youtube(host).read()).playRequests).toBe(0);
  await expect(host.getByRole('button', { name: 'Play clip' })).toHaveCount(0);
  // The TV shows the offers, not the clip: no cinema layout, no "Skip audio", and a cover over YouTube's thumbnail and title.
  await host.keyboard.press('KeyF');
  await expect(host.locator('.host-question-body')).not.toHaveClass(/is-cinema/);
  await expect(host.locator('.cinema-toggle')).toHaveCount(0);
  await expect(host.locator('.buzzer-host')).toBeVisible();
  await expect(host.locator('.buzzer-waiting')).toHaveCount(0);
  await expect(host.locator('.youtube-audio-cover')).toBeVisible();
  await expect(host.getByRole('button', { name: /Skip audio/ })).toHaveCount(0);
  // Bidding closes a few seconds after the last bid; then only the 3 s of the clip are played.
  await expect(host.locator('.buzzer-host')).toContainText('Bartek will hear 3 s', { timeout: 15_000 });
  // The player was rebuilt for the 3 s; the stub clip plays and ends.
  await host.waitForTimeout(500);
  expect((await youtube(host).read()).playRequests).toBeGreaterThan(0);
  await expect(host.locator('.youtube-audio-cover')).toHaveCount(0);
  await youtube(host).start();
  await youtube(host).end();
  // The winner has the floor: replaying the clip for them keeps their name and the verdict in view.
  await expect(host.locator('.buzzer-host')).toHaveAttribute('data-holder', 'yes');
  await host.waitForTimeout(900);
  await host.keyboard.press('KeyR');
  await expect(host.locator('.host-question-body')).not.toHaveClass(/is-cinema/);
  await expect(bartek.locator('.answer-option').first()).toBeEnabled({ timeout: 10_000 });
  await bartek.locator('.answer-option').filter({ hasText: 'Paris' }).click();
  await expect(bartek.locator('.result-page h1')).toHaveText('You got it!', { timeout: 15_000 });
  await expect(bartek.locator('.result-stats')).toContainText(/\+2[,\s.]?\d{3}/);
});

test('after a Host reload in an auction the clip still starts by itself when the bidding closes', async ({ context }) => {
  const { host, bartek } = await startAuction(context);
  await bartek.locator('.bid-panel .chip').filter({ hasText: /^3 s$/ }).click();
  await expect(host.locator('.buzzer-host')).toContainText('Bartek, 3 s');
  await host.reload();
  await host.getByRole('button', { name: /Resume Room/ }).click();
  // The auction waits for the Host instead of closing while the phones reconnect.
  await expect(bartek.locator('.buzzer-page')).toHaveAttribute('data-buzzer-state', 'paused');
  await host.getByRole('button', { name: 'Resume', exact: true }).click();
  await expect(host.locator('.buzzer-host')).toContainText('Bartek will hear 3 s', { timeout: 15_000 });
  await expect.poll(async () => (await youtube(host).read()).playRequests).toBeGreaterThan(0);
});

test('a text buzzer question stays shut while it is read: an early buzz is a false start, then the Player can buzz again', async ({ context }) => {
  await context.addInitScript(() => {
    if (localStorage.getItem('tapquiz_custom_quizzes_v1')) return;
    localStorage.setItem('tapquiz_settings_v1', JSON.stringify({ locale: 'en', theme: 'light', hapticsEnabled: false }));
    const q = { id: 'r', text: `Which of these cities is the capital of France, a country in Western Europe? ${'Take your time reading this one. '.repeat(6)}`, options: ['Rome', 'Paris'], correctOptionIndex: 1, timeLimit: 30, delivery: 'buzzer' };
    localStorage.setItem('tapquiz_custom_quizzes_v1', JSON.stringify([{ storageId: 'rd', quiz: { title: 'Read first', description: '', questions: [q] } }]));
  });
  const host = await context.newPage();
  await host.goto('/');
  await host.locator('.quiz-card').filter({ hasText: 'Read first' }).locator('.quiz-select').click();
  await host.getByRole('button', { name: /Set up a Room/ }).click();
  await host.getByRole('button', { name: /Create Room/ }).click();
  const link = await host.getByRole('textbox', { name: 'Your room link' }).inputValue();
  const ola = await joinPhone(context, link, 'Ola');
  await host.bringToFront();
  await host.getByRole('button', { name: /Start game/ }).click();

  await ola.bringToFront();
  await expect(ola.locator('.buzzer-page')).toHaveAttribute('data-buzzer-state', 'reading');
  // The button is aria-disabled while the question is read, but a real finger can still tap it.
  await ola.locator('.buzzer-button').click({ force: true });
  await expect(ola.locator('.buzzer-page')).toHaveAttribute('data-buzzer-state', 'early');
  await expect(ola.locator('.buzzer-status')).toContainText('Too early');
  // Nobody took the floor, and once the false start is over the buzzer works.
  await expect(host.locator('.buzzer-holder')).toHaveCount(0);
  await expect(ola.locator('.buzzer-page')).toHaveAttribute('data-buzzer-state', 'ready', { timeout: 10_000 });
  await ola.locator('.buzzer-button').click();
  await expect(host.locator('.buzzer-holder')).toContainText('Ola has the floor');
});

// A valid 1×1 picture, so the question has a stage that can go full screen.
const PIXEL = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

test('a buzz-in leaves cinema mode, the phone asks for a tile, and a phone without a link has its answers locked', async ({ context }) => {
  await context.addInitScript((imageUrl) => {
    if (localStorage.getItem('tapquiz_custom_quizzes_v1')) return;
    localStorage.setItem('tapquiz_settings_v1', JSON.stringify({ locale: 'en', theme: 'light', hapticsEnabled: false }));
    const fruit = { id: 'fruit', text: 'Which is a fruit?', options: ['Apple', 'Chair'], correctOptionIndex: 0, timeLimit: 60, delivery: 'buzzer', imageUrl };
    localStorage.setItem('tapquiz_custom_quizzes_v1', JSON.stringify([{ storageId: 'mix', quiz: { title: 'Picture buzzer', description: '', questions: [fruit] } }]));
  }, PIXEL);
  const host = await context.newPage();
  await host.goto('/');
  await host.locator('.quiz-card').filter({ hasText: 'Picture buzzer' }).locator('.quiz-select').click();
  await host.getByRole('button', { name: /Set up a Room/ }).click();
  await host.getByRole('button', { name: /Create Room/ }).click();
  const link = await host.getByRole('textbox', { name: 'Your room link' }).inputValue();
  const ola = await joinPhone(context, link, 'Ola');
  await host.bringToFront();
  await expect(host.locator('.roster-player')).toHaveCount(1);
  await host.getByRole('button', { name: /Start game/ }).click();

  // The Host puts the picture full screen, then somebody buzzes in: the stage returns so the room sees who answers.
  await expect(ola.locator('.buzzer-button')).toBeEnabled();
  await host.keyboard.press('f');
  await expect(host.locator('.host-question-body.is-cinema')).toBeVisible();
  await ola.locator('.buzzer-button').click();
  await expect(host.locator('.host-question-body.is-cinema')).toHaveCount(0);
  await expect(host.locator('.buzzer-holder')).toContainText('Ola has the floor');
  await expect(host.locator('.buzzer-hint')).toContainText('Picking an answer on their phone');
  await expect(ola.locator('.buzzer-status')).toContainText('Your turn: pick your answer!');

  const tile = ola.locator('.answer-option').first();
  await expect(tile).toBeEnabled();
  type Net = { __tapquizMockNet: Array<{ drop: () => void; restore: () => void }> };
  await ola.evaluate(() => (window as unknown as Net).__tapquizMockNet.forEach((net) => net.drop()));
  await expect(tile).toBeDisabled();
  await expect(ola.locator('.buzzer-status')).toContainText('answers are locked');
  // The line above the tiles says it, so no toast repeats it over them.
  await expect(ola.getByText('Reconnecting', { exact: true })).toHaveCount(0);
  await ola.evaluate(() => (window as unknown as Net).__tapquizMockNet.forEach((net) => net.restore()));
  await expect(ola.locator('.buzzer-status')).not.toContainText('answers are locked', { timeout: 20_000 });
});

test('removing the Player who has the floor arms the buzzer again for the others', async ({ context }) => {
  await seed(context);
  const host = await context.newPage();
  await host.goto('/');
  await host.locator('.quiz-card').filter({ hasText: 'Mixed quiz' }).locator('.quiz-select').click();
  await host.getByRole('button', { name: /Set up a Room/ }).click();
  await host.getByRole('button', { name: /Create Room/ }).click();
  const link = await host.getByRole('textbox', { name: 'Your room link' }).inputValue();
  const ola = await joinPhone(context, link, 'Ola');
  const bartek = await joinPhone(context, link, 'Bartek');
  await host.bringToFront();
  await expect(host.locator('.roster-player')).toHaveCount(2);
  await host.getByRole('button', { name: /Start game/ }).click();

  await ola.locator('.buzzer-button').click();
  await expect(host.locator('.buzzer-holder')).toContainText('Ola has the floor');
  await host.getByRole('button', { name: 'Remove player: Ola' }).click();
  await host.getByRole('alertdialog').getByRole('button', { name: 'Remove player' }).click();

  await expect(host.locator('.buzzer-waiting')).toBeVisible();
  await expect(host.locator('.buzzer-shut-out')).toHaveCount(0);
  await expect(bartek.locator('.buzzer-button')).toBeEnabled();
  await bartek.locator('.buzzer-button').click();
  await expect(host.locator('.buzzer-holder')).toContainText('Bartek has the floor');
});

test('removing the only Player who could still buzz in ends the round', async ({ context }) => {
  await seed(context);
  const host = await context.newPage();
  await host.goto('/');
  await host.locator('.quiz-card').filter({ hasText: 'Mixed quiz' }).locator('.quiz-select').click();
  await host.getByRole('button', { name: /Set up a Room/ }).click();
  await host.getByRole('button', { name: /Create Room/ }).click();
  const link = await host.getByRole('textbox', { name: 'Your room link' }).inputValue();
  const ola = await joinPhone(context, link, 'Ola');
  await joinPhone(context, link, 'Bartek');
  await host.bringToFront();
  await host.getByRole('button', { name: /Start game/ }).click();

  await ola.locator('.buzzer-button').click();
  await host.getByRole('button', { name: 'Wrong' }).click();
  await expect(host.locator('.buzzer-shut-out')).toContainText('Ola');
  await host.locator('.active-player-list li').filter({ hasText: 'Bartek' }).hover();
  await host.getByRole('button', { name: 'Remove player: Bartek' }).click();
  await host.getByRole('alertdialog').getByRole('button', { name: 'Remove player' }).click();

  await expect(host.getByRole('button', { name: 'Next question' })).toBeVisible();
});
