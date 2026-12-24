import { expect, test, type BrowserContext } from '@playwright/test';
import { stubYouTube } from './helpers/youtube';
import { askToRemove, createRoom, halfMinute, joinPhone, openQuiz, openRoom, openSetup, seedQuiz } from './helpers/room';

function startRoom(context: BrowserContext) {
  return openRoom(context, halfMinute('2 + 2?'), { title: 'Host quiz' });
}

test('the Host shows answered progress, confirms removals, and the podium shows tied winners', async ({ context }) => {
  test.setTimeout(90_000); // a whole game with three phones and both exports: about 50 s on software-rendered WebKit
  const { host, link } = await startRoom(context);
  const ola = await joinPhone(context, link, 'Ola');
  const bob = await joinPhone(context, link, 'Bob');
  const eve = await joinPhone(context, link, 'Eve');
  await expect(host.locator('.roster-player')).toHaveCount(3);

  // Removing a Player in the lobby needs no confirmation.
  await host.bringToFront();
  await host.locator('.roster-player').filter({ hasText: 'Eve' }).getByRole('button', { name: 'Remove player' }).click();
  await expect(host.locator('.roster-player')).toHaveCount(2);
  await expect(eve.locator('.join-page')).toBeVisible({ timeout: 10_000 });

  await host.bringToFront();
  await host.getByRole('button', { name: /Start game/ }).click();
  await expect(ola.locator('.answering-page')).toBeVisible({ timeout: 10_000 });
  await expect(host.locator('.stage-progress')).toHaveText('Answered: 0 / 2');
  await expect(host.locator('.timer-orb .countdown-ring')).toBeVisible();
  await ola.locator('.answer-option').nth(1).click();
  await expect(host.locator('.stage-progress')).toHaveText('Answered: 1 / 2');
  await bob.locator('.answer-option').nth(1).click();
  await expect(host.locator('.stage-progress')).toHaveText('Answered: 2 / 2');

  // Removing a Player mid-game asks first; cancelling keeps them.
  await host.bringToFront();
  await askToRemove(host, 'Bob');
  await expect(host.getByRole('alertdialog')).toContainText('Remove Bob?');
  await host.bringToFront();
  await host.getByRole('button', { name: 'Cancel' }).click();
  await expect(host.getByRole('alertdialog')).toHaveCount(0);
  await expect(host.locator('.active-player-list > li')).toHaveCount(2);

  await host.bringToFront();
  await host.getByRole('button', { name: /End question/ }).click();
  await expect(host.locator('.answer-distribution')).toBeVisible();
  await host.bringToFront();
  await host.getByRole('button', { name: /podium|finish|results/i }).first().click();

  // Both Players answered correctly within the same second, so scores may differ, but the
  // final standings must list every Player and the podium must render all tied winners.
  await expect(host.locator('.final-standing-row')).toHaveCount(2);
  const ranks = await host.locator('.final-standing-row .rank-number').allTextContents();
  await expect(host.locator('.podium-stage .confetti')).toBeAttached();
  await expect(host.locator('.podium-card')).toHaveCount(ranks.filter((rank) => Number(rank) <= 3).length);

  // The post-game statistics summarise the finished question.
  await expect(host.getByRole('heading', { name: 'Quiz statistics' })).toBeVisible();
  // Statistics start collapsed so the standings and the actions stay in front.
  await expect(host.locator('.stats-section[open]')).toHaveCount(0);
  await host.bringToFront();
  await host.locator('.stats-section > summary').last().click();
  await expect(host.locator('.quiz-stats-card')).toBeVisible();
  await expect(host.locator('.quiz-stats-card')).toHaveCount(1);
  await expect(host.locator('.quiz-stats-bar.is-correct')).toContainText('4');
  await expect(host.locator('.quiz-stats-facts')).toContainText('2 of 2 correct');

  // The players section lists everyone with their accuracy.
  await host.locator('.stats-section > summary').filter({ hasText: 'Players and teams' }).click();
  await expect(host.locator('.player-stats-table tbody tr').first()).toContainText('1/1');
  // The scrollable table is a labelled, keyboard-focusable region (axe scrollable-region-focusable).
  const playersRegion = host.getByRole('region', { name: 'Players' });
  await expect(playersRegion).toHaveAttribute('tabindex', '0');

  // The podium can be saved as a picture (headless has no share sheet, so it downloads).
  const imageDownload = host.waitForEvent('download');
  await host.getByRole('button', { name: 'Share podium image' }).click();
  expect((await imageDownload).suggestedFilename()).toMatch(/-podium-\d{4}-\d{2}-\d{2}\.png$/);

  // The Host can save the results as CSV and JSON.
  const csvDownload = host.waitForEvent('download');
  await host.bringToFront();
  await host.getByRole('button', { name: /Results \(CSV/ }).click();
  const csv = await csvDownload;
  expect(csv.suggestedFilename()).toMatch(/^[a-z0-9-]+-results-\d{4}-\d{2}-\d{2}\.csv$/);
  const jsonDownload = host.waitForEvent('download');
  await host.bringToFront();
  await host.getByRole('button', { name: /Full results \(JSON/ }).click();
  expect((await jsonDownload).suggestedFilename()).toMatch(/-results-.*\.json$/);

  await host.bringToFront();
  await host.getByRole('button', { name: /^End/ }).click();
  await expect(host.locator('.library-page, .quiz-card').first()).toBeVisible();
});

test('closing a running Room asks for confirmation first', async ({ context }) => {
  const { host, link } = await startRoom(context);
  const ola = await joinPhone(context, link, 'Ola');
  // Closing an empty lobby skips the confirmation, so wait until the Host has actually seen Ola.
  await expect(host.getByText('Ola').first()).toBeVisible();
  await host.bringToFront();
  await host.getByRole('button', { name: 'Close Room' }).click();
  await expect(host.getByRole('alertdialog')).toContainText('Close this Room?');
  await host.bringToFront();
  await host.getByRole('button', { name: 'Cancel' }).click();
  await expect(host.getByRole('button', { name: /Start game/ })).toBeVisible();
  await host.bringToFront();
  await host.getByRole('button', { name: 'Close Room' }).click();
  await host.getByRole('alertdialog').getByRole('button', { name: 'Close Room' }).click();
  await expect(host.getByRole('button', { name: /Start game/ })).toHaveCount(0);
  await expect(ola.locator('.join-page, .room-error, [role="alert"]').first()).toBeVisible({ timeout: 10_000 });
});

test('the lobby roster uses the height next to the invite panel instead of a fixed cap', async ({ context }) => {
  test.setTimeout(90_000);
  const { host, link } = await startRoom(context);
  await host.setViewportSize({ width: 1600, height: 1000 });
  for (let index = 1; index <= 7; index += 1) await joinPhone(context, link, `Player ${index}`);
  await host.bringToFront();
  await expect(host.locator('.roster-player')).toHaveCount(7);
  const list = host.locator('.player-list');
  const metrics = await list.evaluate((element) => ({ client: element.clientHeight, scroll: element.scrollHeight }));
  // Seven rows are about 350px tall: a fixed 260px cap would hide the last two behind a scrollbar.
  expect(metrics.scroll).toBeLessThanOrEqual(metrics.client);
});

test('a missing uploaded media file is reported in the Host language', async ({ context }) => {
  const question = { id: 'u', text: 'Jaki utwór?', options: ['A', 'B', 'C', 'D'], correctOptionIndex: 1, timeLimit: 20, audioSourceType: 'upload', uploadedMediaId: 'gone-from-this-browser', uploadedMediaName: 'clip.mp3', audioStartSec: 0 };
  await seedQuiz(context, [question], { title: 'Quiz z plikiem', rules: null, locale: 'pl' });
  const host = await context.newPage();
  await host.goto('/');
  await host.locator('.quiz-card').filter({ hasText: 'Quiz z plikiem' }).locator('.quiz-select').click();
  await host.getByRole('button', { name: /Skonfiguruj pokój/ }).click();
  await host.getByRole('button', { name: /Utwórz pokój/ }).click();
  const link = await host.getByRole('textbox', { name: /link do pokoju/i }).inputValue();
  await joinPhone(context, link, 'Ola', { joinLabel: /Dołącz/, nameLabel: 'Twoje imię' });
  await host.bringToFront();
  await host.getByRole('button', { name: /Rozpocznij grę/ }).click();
  await expect(host.locator('.media-error')).toHaveText('Dodanego pliku multimedialnego brakuje w tej przeglądarce.');
});

test('the QR code stays dark on white in the dark theme so every scanner reads it', async ({ context }) => {
  await seedQuiz(context, halfMinute('2 + 2?'), { title: 'Host quiz', rules: null, theme: 'dark' });
  const host = await openQuiz(context, 'Host quiz');
  await host.getByRole('button', { name: /Create Room/ }).click();
  const qr = host.locator('.qr-wrap');
  await expect(qr.locator('svg')).toBeVisible();
  await expect(qr).toHaveCSS('background-color', 'rgb(255, 255, 255)');
  await expect(qr).toHaveCSS('color', 'rgb(0, 0, 0)');
});

test('while an audio clip plays the Host timer shows the full time limit, and Skip audio before the player is ready keeps the screen alive', async ({ context }) => {
  const question = { id: 'a', text: 'Which song?', options: ['A', 'B', 'C', 'D'], correctOptionIndex: 1, timeLimit: 20, audioSourceType: 'youtube', youtubeVideoId: 'dQw4w9WgXcQ', audioStartSec: 0, audioDurationSec: 10 };
  await seedQuiz(context, [question], { title: 'Audio quiz', rules: null });
  // The hidden preloader cues at once; the visible embed never becomes ready (a slow connection), so its Player object has no
  // methods yet when Skip audio is pressed.
  await stubYouTube(context, { neverReady: true });
  const host = await context.newPage();
  const crashes: string[] = [];
  host.on('pageerror', (error) => crashes.push(error.message));
  await host.goto('/');
  await host.locator('.quiz-card').filter({ hasText: 'Audio quiz' }).locator('.quiz-select').click();
  await host.getByRole('button', { name: /Set up a Room/ }).click();
  const link = await createRoom(host);
  await joinPhone(context, link, 'Ola');
  await host.bringToFront();
  await host.getByRole('button', { name: /Start game/ }).click();
  await expect(host.getByRole('button', { name: /Skip audio/ })).toBeVisible();
  await expect(host.locator('.timer-orb span')).toHaveText('20');
  await host.bringToFront();
  await host.getByRole('button', { name: /Skip audio/ }).click();
  await expect(host.locator('.timer-orb span')).toHaveText(/^(20|19)$/);
  expect(crashes).toEqual([]);
});

// Regression: for an uploaded clip the Host briefly showed "No uploaded media is attached" while the file was still loading.
test('an uploaded clip shows loading, never "no media", while it is read from storage', async ({ context }) => {
  const question = { id: 'u', text: 'Which song?', options: ['A', 'B', 'C', 'D'], correctOptionIndex: 1, timeLimit: 20, audioSourceType: 'upload', uploadedMediaId: 'gone-from-this-browser', uploadedMediaName: 'clip.mp3', audioStartSec: 0 };
  await seedQuiz(context, [question], { title: 'Upload loading quiz', rules: null });
  await context.addInitScript(() => {
    (window as unknown as { seenMediaTexts: string[] }).seenMediaTexts = [];
    new MutationObserver(() => {
      document.querySelectorAll('.host-media-player p').forEach((element) => (window as unknown as { seenMediaTexts: string[] }).seenMediaTexts.push(element.textContent ?? ''));
    }).observe(document, { subtree: true, childList: true, characterData: true });
  });
  const host = await openQuiz(context, 'Upload loading quiz');
  const link = await createRoom(host);
  await joinPhone(context, link, 'Ola');
  await host.bringToFront();
  await host.getByRole('button', { name: /Start game/ }).click();
  await expect(host.locator('.media-error')).toHaveText('The uploaded media file is missing from this browser.');
  const seen = await host.evaluate(() => (window as unknown as { seenMediaTexts: string[] }).seenMediaTexts);
  expect(seen.length).toBeGreaterThan(0);
  expect(seen.some((text) => /No uploaded media is attached/.test(text))).toBe(false);
});

test('a polite live region announces joins, the question and the pause; the skip link moves focus to the content', async ({ context }) => {
  const { host, link } = await startRoom(context);
  const status = host.locator('.app-shell > [role="status"][aria-live="polite"]');
  await joinPhone(context, link, 'Ola');
  await host.bringToFront();
  await expect(status).toHaveText('Ola joined');

  const skip = host.getByRole('button', { name: 'Skip to content' });
  await skip.focus();
  await expect(skip).toBeInViewport();
  await host.keyboard.press('Enter');
  await expect(host.locator('main').first()).toBeFocused();

  await host.getByRole('button', { name: /Start/ }).first().click();
  await expect(status).toHaveText('Question 1 of 1');
  // The question cannot be paused during the 3-2-1 countdown.
  await expect(host.locator('[data-get-ready]')).toHaveCount(0, { timeout: 10_000 });
  await host.keyboard.press('p');
  await expect(status).toHaveText('Question paused');
  await host.keyboard.press('p');
  await expect(status).toHaveText('Question resumed');
});

test('leaving the Setup screen while the Room is connecting opens no Room', async ({ context }) => {
  const host = await openSetup(context);
  let release!: () => void;
  const released = new Promise<void>((resolve) => { release = resolve; });
  await host.route('**/assets/p2p-*.js', async (route) => { await released; await route.continue(); });
  await host.getByRole('button', { name: /Create Room/ }).click();
  await host.getByRole('button', { name: 'Back to library' }).click();
  const arrived = host.waitForResponse(/\/assets\/p2p-/);
  release();
  await arrived;
  // Time for the Room to open over the library, if it were going to.
  await host.waitForTimeout(500);
  await expect(host.locator('.library-page')).toBeVisible();
  await expect(host.getByRole('textbox', { name: 'Your room link' })).toHaveCount(0);
  // Setting up again starts afresh, and that Room opens.
  await host.getByRole('button', { name: /Set up a Room/ }).click();
  await createRoom(host);
});
