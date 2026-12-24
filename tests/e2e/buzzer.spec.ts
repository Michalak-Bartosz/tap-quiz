import { expect, test, type BrowserContext, type Page } from '@playwright/test';
import { stubYouTube, youtube } from './helpers/youtube';
import { askToRemove, createRoom, joinPhone, leaveHostPage, openQuiz, openRoom, seedQuiz, skewedClock } from './helpers/room';

// A mixed quiz: a spoken-answer question on the buzzer, then an ordinary multiple-choice question for everybody.
async function seed(context: BrowserContext) {
  const tune = {
    id: 'tune', text: 'Name this song', kind: 'ORAL', options: [], correctOptionIndex: 0, timeLimit: 20,
    delivery: 'buzzer', buzzer: { wrongPenalty: 0.5 }, parts: [{ id: 'title', label: 'Title', value: 'Yesterday' }],
  };
  const plain = { id: 'plain', text: 'Which is a fruit?', options: ['Apple', 'Chair'], correctOptionIndex: 0, timeLimit: 20 };
  await seedQuiz(context, [tune, plain], { title: 'Mixed quiz', rules: null });
}

test('buzzer question: the first to buzz takes the floor, a wrong answer shuts them out, the other wins, then a normal question follows', async ({ context }) => {
  await seed(context);
  const host = await openQuiz(context, 'Mixed quiz');
  const link = await createRoom(host);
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
  const tune = { id: 'tune', text: 'Name this song', kind: 'ORAL', options: [], correctOptionIndex: 0, timeLimit: 5, delivery: 'buzzer' };
  await seedQuiz(context, [tune], { title: 'Quick buzzer', rules: null });
  const host = await openQuiz(context, 'Quick buzzer');
  const link = await createRoom(host);
  const ola = await joinPhone(context, link, 'Ola');
  await host.bringToFront();
  await host.getByRole('button', { name: /Start game/ }).click();
  await expect(host.locator('.buzzer-summary')).toContainText('Nobody got it', { timeout: 15_000 });
  await expect(ola.locator('.result-page h1')).toHaveText('Round over');
  await expect(ola.locator('.result-mark')).toHaveClass(/neutral/);
});

test('the Host can reload while a Player holds the floor and the verdict still counts', async ({ context }) => {
  await seed(context);
  const host = await openQuiz(context, 'Mixed quiz');
  const link = await createRoom(host);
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
  const host = await openQuiz(context, 'Mixed quiz');
  const link = await createRoom(host);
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
  const q = {
    id: 'c', text: 'Capital of France?', options: ['Rome', 'Paris', 'Berlin', 'Madrid'], correctOptionIndex: 1, timeLimit: 20,
    delivery: 'buzzer', buzzer: { dropWrongTile: true, wrongPenalty: 0.5 },
  };
  await seedQuiz(context, [q], { title: 'Fast capitals', rules: null });
  const host = await openQuiz(context, 'Fast capitals');
  const link = await createRoom(host);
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
  const q = (id: string, text: string) => ({ id, text, options: ['Yes', 'No'], correctOptionIndex: 0, timeLimit: 20, delivery: 'single' });
  await seedQuiz(context, [q('one', 'First turn?'), q('two', 'Second turn?')], { title: 'Turns', rules: null });
  const host = await openQuiz(context, 'Turns');
  const link = await createRoom(host);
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
  const q = (id: string) => ({ id, text: `Question ${id}?`, options: ['Right', 'Wrong'], correctOptionIndex: 0, timeLimit: 20 });
  await seedQuiz(context, [q('one'), q('two'), q('three')], { title: 'Knockout', rules: { turn: 'single', nominate: true, lives: 1, buzzerFrom: 0 } });
  const host = await openQuiz(context, 'Knockout');
  const link = await createRoom(host);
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
  const q = (id: string) => ({ id, text: `Question ${id}?`, options: ['Right', 'Wrong'], correctOptionIndex: 0, timeLimit: 20 });
  await seedQuiz(context, [q('one'), q('two'), q('three')], { title: 'Pick', rules: { turn: 'single', nominate: true, lives: 2, buzzerFrom: 0 } });
  const host = await openQuiz(context, 'Pick');
  const link = await createRoom(host);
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
  // The phone marks who was picked, also after changing the mind.
  const chip = (name: string) => ola.locator('.nominate .chip').filter({ hasText: name });
  await expect(chip('Zosia')).toHaveAttribute('aria-pressed', 'true');
  await chip('Bartek').click();
  await expect(chip('Bartek')).toHaveAttribute('aria-pressed', 'true');
  await expect(chip('Zosia')).toHaveAttribute('aria-pressed', 'false');
  await chip('Zosia').click();
  await expect(chip('Zosia')).toHaveAttribute('aria-pressed', 'true');
  await host.getByRole('button', { name: /Next question/ }).click();
  await expect(host.locator('.single-target')).toContainText('Zosia answers');
  await expect(zosia.locator('.answer-status')).toContainText('Your turn');
});

test('1 z 10: with three Players or fewer left the question is fought out on the buzzer and a wrong tile costs a life', async ({ context }) => {
  const q = (id: string) => ({ id, text: `Question ${id}?`, options: ['Right', 'Wrong'], correctOptionIndex: 0, timeLimit: 20 });
  await seedQuiz(context, [q('one'), q('two')], { title: 'Showdown', rules: { turn: 'single', nominate: true, lives: 2, buzzerFrom: 3 } });
  const host = await openQuiz(context, /^Showdown$/);
  const link = await createRoom(host);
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
  const q = {
    id: 'a', text: 'Name that tune', options: ['Rome', 'Paris', 'Berlin', 'Madrid'], correctOptionIndex: 1, timeLimit: 20,
    audioSourceType: 'youtube', youtubeVideoId: 'dQw4w9WgXcQ', audioStartSec: 0, audioEndSec: 10,
    delivery: 'buzzer', buzzer: { bid: true },
  };
  await seedQuiz(context, [q], { title: 'Auction', rules: null });
  await stubYouTube(context, { duration: 10, manual: true });
  const host = await openQuiz(context, /^Auction$/);
  const link = await createRoom(host);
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
  const q = { id: 'r', text: `Which of these cities is the capital of France, a country in Western Europe? ${'Take your time reading this one. '.repeat(6)}`, options: ['Rome', 'Paris'], correctOptionIndex: 1, timeLimit: 30, delivery: 'buzzer' };
  await seedQuiz(context, [q], { title: 'Read first', rules: null });
  const host = await openQuiz(context, 'Read first');
  const link = await createRoom(host);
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

// The buzzer's moments are on the Host's clock: a phone set minutes wrong must still open and lock with everybody else.
for (const [wrong, skew] of [['ahead of', 90_000], ['behind', -90_000]] as const) {
  test(`a phone whose clock is ${wrong} the Host's sees the buzzer shut while the question is read, then open`, async ({ context }) => {
    const q = { id: 'r', text: `Which of these cities is the capital of France? ${'Take your time reading this one. '.repeat(6)}`, options: ['Rome', 'Paris'], correctOptionIndex: 1, timeLimit: 30, delivery: 'buzzer' };
    await seedQuiz(context, [q], { title: 'Skewed', rules: null });
    const host = await openQuiz(context, 'Skewed');
    const link = await createRoom(host);
    const ola = await joinPhone(context, link, 'Ola', { before: skewedClock(skew) });
    await host.bringToFront();
    await host.getByRole('button', { name: /Start game/ }).click();

    await ola.bringToFront();
    const page = ola.locator('.buzzer-page');
    await expect(page).toHaveAttribute('data-buzzer-state', 'reading');
    await ola.locator('.buzzer-button').click({ force: true });
    await expect(page).toHaveAttribute('data-buzzer-state', 'early');
    await expect(page).toHaveAttribute('data-buzzer-state', 'ready', { timeout: 12_000 });
  });
}

// The judge's phone hears from the Host every second: a bar that took its length from what was left refilled each time.
test('the answer bars on the phone and the judge drain from the whole time to answer, as the Host\'s does', async ({ context }) => {
  const q = { id: 'o', text: 'Name a Beatles song', options: [], correctOptionIndex: 0, kind: 'ORAL', delivery: 'buzzer', timeLimit: 30, parts: [{ id: 'title', label: 'Title', value: 'Yesterday' }], buzzer: { answerSec: 20 } };
  const { host, link } = await openRoom(context, [q]);
  const judge = await context.newPage();
  await judge.goto(await host.getByRole('textbox', { name: 'Judge on a phone' }).inputValue());
  await expect(judge.locator('.judge-page')).toHaveAttribute('data-status', 'live', { timeout: 10_000 });
  const ola = await joinPhone(context, link, 'Ola');
  await host.bringToFront();
  await host.getByRole('button', { name: /Start game/ }).click();
  await ola.locator('.buzzer-button').click();
  // `left` is what is seen: the share of the bar still filled. The style alone does not tell, as it changes only when the deadline does.
  const bar = async (page: Page) => page.locator('.answer-clock .deadline-bar').evaluate((element: HTMLElement) => ({
    total: element.style.getPropertyValue('--deadline-total'),
    left: element.firstElementChild!.getBoundingClientRect().width / element.getBoundingClientRect().width,
  }));
  await expect(judge.locator('.answer-clock')).toBeVisible();
  await expect(ola.locator('.answer-clock')).toBeVisible();
  // A few of the Host's heartbeats later.
  await host.waitForTimeout(3000);
  for (const page of [host, ola, judge]) expect((await bar(page)).total).toBe('20000ms');
  // Over two of the twenty seconds are gone: a bar that had refilled would be nearly full.
  await judge.bringToFront();
  expect((await bar(judge)).left).toBeLessThanOrEqual(0.9);
});

test('the time-low announcement waits while somebody has the floor and the clock stands still', async ({ context }) => {
  const q = { id: 'o', text: 'Name a Beatles song', options: [], correctOptionIndex: 0, kind: 'ORAL', delivery: 'buzzer', timeLimit: 9, parts: [{ id: 'title', label: 'Title', value: 'Yesterday' }] };
  const { host, link } = await openRoom(context, [q]);
  const ola = await joinPhone(context, link, 'Ola');
  await joinPhone(context, link, 'Jan');
  await host.bringToFront();
  await host.getByRole('button', { name: /Start game/ }).click();
  await ola.locator('.buzzer-button').click();
  await expect(host.locator('.buzzer-holder')).toContainText('Ola has the floor');
  // Past the moment the question would have had 5 seconds left, had its clock run.
  await host.waitForTimeout(5500);
  const timeLow = (page: Page) => page.locator('[aria-live="polite"][aria-atomic="true"]').filter({ hasText: '5 seconds left' });
  for (const page of [host, ola]) await expect(timeLow(page)).toHaveCount(0);
  // The clock runs on for the others, and is announced when it really is low.
  await host.getByRole('button', { name: 'Wrong' }).click();
  await expect(timeLow(host)).toHaveCount(1);
});

// The Host adds the time it takes to read a buzzer question to its limit: the phone's clock must count the same seconds.
test('the phone counts the same seconds as the Host on a buzzer question that takes a while to read', async ({ context }) => {
  const q = { id: 'r', text: `Which of these cities is the capital of France? ${'Take your time reading this one. '.repeat(6)}`, options: ['Rome', 'Paris'], correctOptionIndex: 1, timeLimit: 10, delivery: 'buzzer' };
  const { host, link } = await openRoom(context, [q]);
  const ola = await joinPhone(context, link, 'Ola');
  await host.bringToFront();
  await host.getByRole('button', { name: /Start game/ }).click();
  await expect(ola.locator('.buzzer-page')).toHaveAttribute('data-buzzer-state', 'reading');

  const seconds = async () => ({
    host: Number(await host.locator('.timer-orb span').textContent()),
    phone: Number.parseInt(await ola.locator('.player-clock').textContent() ?? '', 10),
  });
  // Time for every message about the new question to have arrived.
  await host.waitForTimeout(1500);
  const shown = await seconds();
  expect(shown.host).toBeGreaterThan(q.timeLimit);
  expect(Math.abs(shown.host - shown.phone)).toBeLessThanOrEqual(1);
});

// A valid 1×1 picture, so the question has a stage that can go full screen.
const PIXEL = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

test('a buzz-in leaves cinema mode, the phone asks for a tile, and a phone without a link has its answers locked', async ({ context }) => {
  const fruit = { id: 'fruit', text: 'Which is a fruit?', options: ['Apple', 'Chair'], correctOptionIndex: 0, timeLimit: 60, delivery: 'buzzer', imageUrl: PIXEL };
  await seedQuiz(context, [fruit], { title: 'Picture buzzer', rules: null });
  const host = await openQuiz(context, 'Picture buzzer');
  const link = await createRoom(host);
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
  const host = await openQuiz(context, 'Mixed quiz');
  const link = await createRoom(host);
  const ola = await joinPhone(context, link, 'Ola');
  const bartek = await joinPhone(context, link, 'Bartek');
  await host.bringToFront();
  await expect(host.locator('.roster-player')).toHaveCount(2);
  await host.getByRole('button', { name: /Start game/ }).click();

  await ola.locator('.buzzer-button').click();
  await expect(host.locator('.buzzer-holder')).toContainText('Ola has the floor');
  await askToRemove(host, 'Ola');
  await host.getByRole('alertdialog').getByRole('button', { name: 'Remove player' }).click();

  await expect(host.locator('.buzzer-waiting')).toBeVisible();
  await expect(host.locator('.buzzer-shut-out')).toHaveCount(0);
  await expect(bartek.locator('.buzzer-button')).toBeEnabled();
  await bartek.locator('.buzzer-button').click();
  await expect(host.locator('.buzzer-holder')).toContainText('Bartek has the floor');
});

test('removing the only Player who could still buzz in ends the round', async ({ context }) => {
  await seed(context);
  const host = await openQuiz(context, 'Mixed quiz');
  const link = await createRoom(host);
  const ola = await joinPhone(context, link, 'Ola');
  await joinPhone(context, link, 'Bartek');
  await host.bringToFront();
  await host.getByRole('button', { name: /Start game/ }).click();

  await ola.locator('.buzzer-button').click();
  await host.getByRole('button', { name: 'Wrong' }).click();
  await expect(host.locator('.buzzer-shut-out')).toContainText('Ola');
  await askToRemove(host, 'Bartek');
  await host.getByRole('alertdialog').getByRole('button', { name: 'Remove player' }).click();

  await expect(host.getByRole('button', { name: 'Next question' })).toBeVisible();
});

test('a buzz that never reached the Host can be given again once the phone is back', async ({ context }) => {
  await seedQuiz(context, [{ id: 'tune', text: 'Name this song', kind: 'ORAL', options: [], correctOptionIndex: 0, timeLimit: 120, delivery: 'buzzer' }], { title: 'Buzz again', rules: null });
  const host = await openQuiz(context, 'Buzz again');
  const link = await createRoom(host);
  const ola = await joinPhone(context, link, 'Ola');
  await host.getByRole('button', { name: /Start game/ }).click();
  const button = ola.locator('.buzzer-button');
  await expect(button).not.toHaveAttribute('aria-disabled', 'true');

  // A link that is dead without knowing it swallows the tap; the phone gives it up after 15 s of silence.
  type Net = { __tapquizMockNet: Array<{ blackhole: () => void; restore: () => void }> };
  await ola.evaluate(() => (window as unknown as Net).__tapquizMockNet.forEach((net) => net.blackhole()));
  await button.click();
  await expect(ola.locator('.buzzer-status')).toContainText('answers are locked', { timeout: 30_000 });
  await ola.evaluate(() => (window as unknown as Net).__tapquizMockNet.forEach((net) => net.restore()));
  await expect(ola.locator('.buzzer-status')).not.toContainText('answers are locked', { timeout: 25_000 });

  await expect(button).not.toHaveAttribute('aria-disabled', 'true');
  await button.click();
  await expect(host.locator('.buzzer-holder')).toContainText('Ola has the floor');
});

test('an answer of the floor holder that never reached the Host can be picked again', async ({ context }) => {
  await seedQuiz(context, [{ id: 'pick', text: 'Which is a fruit?', options: ['Apple', 'Chair'], correctOptionIndex: 0, timeLimit: 120, delivery: 'buzzer', buzzer: { answerSec: 120 } }], { title: 'Pick again', rules: null });
  const host = await openQuiz(context, 'Pick again');
  const link = await createRoom(host);
  const ola = await joinPhone(context, link, 'Ola');
  await host.getByRole('button', { name: /Start game/ }).click();
  await ola.locator('.buzzer-button').click();
  const apple = ola.locator('.answer-option').filter({ hasText: 'Apple' });
  await expect(apple).toBeEnabled();

  type Net = { __tapquizMockNet: Array<{ blackhole: () => void; restore: () => void }> };
  await ola.evaluate(() => (window as unknown as Net).__tapquizMockNet.forEach((net) => net.blackhole()));
  await apple.click();
  await expect(ola.locator('.buzzer-status')).toContainText('answers are locked', { timeout: 30_000 });
  await ola.evaluate(() => (window as unknown as Net).__tapquizMockNet.forEach((net) => net.restore()));
  await expect(ola.locator('.buzzer-status')).not.toContainText('answers are locked', { timeout: 25_000 });

  await expect(apple).toBeEnabled();
  await apple.click();
  await expect(host.locator('.buzzer-summary')).toContainText('Ola took the round');
});

// A tablet Host is left for a call while the tap is still on its way: the Host pauses, then refuses what arrives.
test('a buzz and a pick that reach a Host who has just paused can be given again after resuming', async ({ context }) => {
  await seedQuiz(context, [{ id: 'sum', text: '2 + 2?', options: ['3', '4'], correctOptionIndex: 1, timeLimit: 30, delivery: 'buzzer' }], { title: 'Pause buzz', rules: null });
  const host = await openQuiz(context, 'Pause buzz');
  const link = await createRoom(host);
  const ola = await joinPhone(context, link, 'Ola');
  await host.bringToFront();
  await host.getByRole('button', { name: /Start game/ }).click();
  await expect(ola.locator('.buzzer-button')).toBeEnabled();

  type Net = { __tapquizMockNet: Array<{ hold: () => void; release: () => void }> };
  const tapThenPause = async (tap: () => Promise<void>) => {
    await ola.evaluate(() => (window as unknown as Net).__tapquizMockNet.forEach((net) => net.hold()));
    await tap();
    await leaveHostPage(host, 'coarse');
    await expect(ola.locator('.buzzer-page')).toHaveAttribute('data-buzzer-state', 'paused');
    await ola.evaluate(() => (window as unknown as Net).__tapquizMockNet.forEach((net) => net.release()));
    await host.waitForTimeout(500);
    await host.getByRole('button', { name: 'Resume' }).click();
  };

  await tapThenPause(() => ola.locator('.buzzer-button').click());
  await expect(host.locator('.buzzer-holder')).toHaveCount(0);
  await ola.locator('.buzzer-button').click();
  await expect(host.locator('.buzzer-holder')).toContainText('Ola has the floor');

  const four = ola.locator('.answer-option').nth(1);
  await expect(four).toBeEnabled();
  await tapThenPause(() => four.click());
  await four.click();
  await expect(ola.locator('.result-page h1')).toHaveText('You got it!');
});
